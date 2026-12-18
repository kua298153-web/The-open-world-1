import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AnimalAgent, HumanAgent, WorldState } from '../engine/types';
import { sampleGroundHeight, WATER_LEVEL_Y, WORLD_RADIUS } from '../engine/world';
import {
  AnimalRig,
  buildAnimalRig,
  buildCaveOutcrop,
  buildFireRig,
  buildFloraRig,
  buildHumanRig,
  buildItemMesh,
  createSharedMaterials,
  FireRig,
  FloraRig,
  HumanRig,
  SharedMaterials,
} from './models';
import { createProceduralTextures, ProceduralTextures } from './textures';

export type CameraPreset = 'overview' | 'clearing' | 'river' | 'ridge';

export interface SelectionTarget {
  type: 'human' | 'animal';
  id: string;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _skyDay = new THREE.Color(0x9dc7e8);
const _skyDusk = new THREE.Color(0xd9835c);
const _skyNight = new THREE.Color(0x0d1526);
const _skyRain = new THREE.Color(0x526173);
const _fogColor = new THREE.Color();

export function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class WorldRenderer {
  public readonly isSoftwareGl: boolean;
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private textures: ProceduralTextures;
  private mats: SharedMaterials;
  private terrainMesh: THREE.Mesh | null = null;
  private waterMesh: THREE.Mesh | null = null;
  private caveGroup: THREE.Group | null = null;
  private rainPoints: THREE.Points | null = null;

  private floraRigs = new Map<string, FloraRig>();
  private humanRigs = new Map<string, HumanRig>();
  private animalRigs = new Map<string, AnimalRig>();
  private itemMeshes = new Map<string, { kind: string; mesh: THREE.Group }>();
  private fireRigs = new Map<string, FireRig>();

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };

  private cameraPresetTarget: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  private followTarget: SelectionTarget | null = null;
  private selectedTarget: SelectionTarget | null = null;
  private onSelectCallback: (sel: SelectionTarget | null) => void;
  private currentSeed = -1;

  private resizeObserver: ResizeObserver;
  private disposed = false;

  constructor(container: HTMLElement, onSelect: (sel: SelectionTarget | null) => void) {
    this.container = container;
    this.onSelectCallback = onSelect;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9dc7e8);
    this.scene.fog = new THREE.FogExp2(0x9dc7e8, 0.0085);

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(48, aspect, 0.3, 280);
    // Initial spawn vista framing the forest clearing, river bend, and northern cave outcrop landmark
    this.camera.position.set(24, 15, 28);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.465;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 95;
    this.controls.target.set(0, 1.4, -2);
    this.controls.update();

    this.controls.addEventListener('start', () => {
      // Cancel scripted preset glide immediately when user interacts
      this.cameraPresetTarget = null;
    });

    // Studio environment IBL for PBR water, wet stone, and flint glint
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm sun key + cool hemisphere fill
    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    this.sunLight.position.set(35, 48, 22);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 140;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0xa5d8ff, 0x3b442b, 0.78);
    this.scene.add(this.hemiLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.mats = createSharedMaterials(this.textures);

    this.raycaster.layers.set(1);

    this.buildRainSystem();
    this.bindPointerEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private bindPointerEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointerup', this.onPointerUp);
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerUp = (e: PointerEvent) => {
    const moveDist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (moveDist > 6) return; // Ignore orbit drags

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const proxies: THREE.Object3D[] = [];
    for (const r of this.humanRigs.values()) proxies.push(r.hitProxy);
    for (const r of this.animalRigs.values()) proxies.push(r.hitProxy);

    const hits = this.raycaster.intersectObjects(proxies, false);
    if (hits.length > 0) {
      const ud = hits[0].object.userData;
      if (ud && ud.entityId) {
        const sel: SelectionTarget = { type: ud.entityType, id: ud.entityId };
        this.setSelected(sel);
        this.onSelectCallback(sel);
        return;
      }
    }
  };

  private buildTerrainAndWater(seed: number): void {
    if (this.terrainMesh) {
      this.scene.remove(this.terrainMesh);
      this.terrainMesh.geometry.dispose();
    }
    if (this.waterMesh) {
      this.scene.remove(this.waterMesh);
      this.waterMesh.geometry.dispose();
    }
    if (this.caveGroup) {
      this.scene.remove(this.caveGroup);
    }

    const size = WORLD_RADIUS * 3.1;
    const segs = 144;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const posAttr = geo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);

    const cSand = new THREE.Color(0xc2b280);
    const cGrass = new THREE.Color(0x4a7038);
    const cLush = new THREE.Color(0x3a612d);
    const cRock = new THREE.Color(0x6d6a64);
    const cTmp = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const y = sampleGroundHeight(x, z, seed);
      posAttr.setY(i, y);

      if (y < WATER_LEVEL_Y + 0.18) {
        cTmp.copy(cSand);
      } else if (y < 2.2) {
        const t = Math.max(0, Math.min(1, (y - WATER_LEVEL_Y) / 2.2));
        cTmp.copy(cLush).lerp(cGrass, t);
      } else if (y < 5.0) {
        const t = (y - 2.2) / 2.8;
        cTmp.copy(cGrass).lerp(cRock, t * 0.85);
      } else {
        cTmp.copy(cRock);
      }
      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      bumpMap: this.textures.terrainBump,
      bumpScale: 0.09,
    });
    this.terrainMesh = new THREE.Mesh(geo, terrainMat);
    this.terrainMesh.receiveShadow = true;
    this.scene.add(this.terrainMesh);

    // Translucent river/pond water surface
    const waterGeo = new THREE.PlaneGeometry(size, size, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x266d7c,
      roughness: 0.12,
      metalness: 0.08,
      transparent: true,
      opacity: 0.78,
      clearcoat: 0.8,
      clearcoatRoughness: 0.15,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.y = WATER_LEVEL_Y;
    this.waterMesh.receiveShadow = true;
    this.scene.add(this.waterMesh);

    // Northern rocky cave landmark at (-18, -32)
    this.caveGroup = buildCaveOutcrop(this.mats);
    const cy = sampleGroundHeight(-18, -32, seed);
    this.caveGroup.position.set(-18, cy - 0.6, -32);
    this.caveGroup.rotation.y = 0.45;
    this.scene.add(this.caveGroup);
  }

  private buildRainSystem(): void {
    const count = 650;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 85;
      positions[i * 3 + 1] = Math.random() * 26;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 85;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: this.textures.rainDrop,
      color: 0xdbeafe,
      size: 0.65,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(geo, mat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
  }

  public setSelected(sel: SelectionTarget | null): void {
    this.selectedTarget = sel;
    for (const [id, rig] of this.humanRigs) {
      rig.selectionRing.visible = sel?.type === 'human' && sel.id === id;
    }
    for (const [id, rig] of this.animalRigs) {
      rig.selectionRing.visible = sel?.type === 'animal' && sel.id === id;
    }
  }

  public setFollow(sel: SelectionTarget | null): void {
    this.followTarget = sel;
    if (sel) {
      this.cameraPresetTarget = null;
    }
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.followTarget = null;
    if (preset === 'overview') {
      this.cameraPresetTarget = { pos: new THREE.Vector3(26, 17, 30), look: new THREE.Vector3(0, 1.4, -2) };
    } else if (preset === 'clearing') {
      this.cameraPresetTarget = { pos: new THREE.Vector3(-12, 8.5, 16), look: new THREE.Vector3(0, 1.2, 0) };
    } else if (preset === 'river') {
      this.cameraPresetTarget = { pos: new THREE.Vector3(28, 7.5, 22), look: new THREE.Vector3(14, 0, 12) };
    } else {
      this.cameraPresetTarget = { pos: new THREE.Vector3(-8, 12, -14), look: new THREE.Vector3(-18, 4.5, -31) };
    }
  }

  private clearDynamicMeshes(): void {
    for (const r of this.floraRigs.values()) this.scene.remove(r.root);
    this.floraRigs.clear();
    for (const r of this.humanRigs.values()) this.scene.remove(r.root);
    this.humanRigs.clear();
    for (const r of this.animalRigs.values()) this.scene.remove(r.root);
    this.animalRigs.clear();
    for (const r of this.itemMeshes.values()) this.scene.remove(r.mesh);
    this.itemMeshes.clear();
    for (const r of this.fireRigs.values()) this.scene.remove(r.root);
    this.fireRigs.clear();
  }

  public syncAndRender(state: WorldState, frameDt: number): void {
    if (this.disposed) return;

    // Rebuild static terrain & flora if seed changed
    if (this.currentSeed !== state.env.seed) {
      this.currentSeed = state.env.seed;
      this.clearDynamicMeshes();
      this.buildTerrainAndWater(state.env.seed);
      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }
    }

    // 1. Update Sky, Sun, and Fog from EnvironmentState
    const { env } = state;
    const sunAngle = (env.timeOfDay - 0.25) * Math.PI * 2;
    this.sunLight.position.set(Math.cos(sunAngle) * 52, Math.max(8, Math.sin(sunAngle) * 56), 24);
    const sunStrength = Math.max(0.18, env.solarIntensity * (1 - env.rainIntensity * 0.55));
    this.sunLight.intensity = sunStrength * 2.4;
    this.hemiLight.intensity = 0.28 + env.solarIntensity * 0.65;

    if (env.solarIntensity < 0.08) {
      _fogColor.copy(_skyNight);
    } else if (env.solarIntensity < 0.35) {
      _fogColor.copy(_skyNight).lerp(_skyDusk, env.solarIntensity / 0.35);
    } else {
      _fogColor.copy(_skyDusk).lerp(_skyDay, (env.solarIntensity - 0.35) / 0.65);
    }
    if (env.rainIntensity > 0.1) {
      _fogColor.lerp(_skyRain, env.rainIntensity * 0.65);
    }
    (this.scene.background as THREE.Color).copy(_fogColor);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_fogColor);
      this.scene.fog.density = 0.011 + env.rainIntensity * 0.008;
    }

    // Rain particle update
    if (this.rainPoints) {
      this.rainPoints.visible = env.rainIntensity > 0.15;
      if (this.rainPoints.visible) {
        const pos = this.rainPoints.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          let y = pos.getY(i) - frameDt * (16 + env.rainIntensity * 12);
          if (y < 0) y = 24;
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
      }
    }

    // 2. Sync Flora
    for (const f of state.flora) {
      let rig = this.floraRigs.get(f.id);
      if (!rig) {
        rig = buildFloraRig(f.kind, f.scale, this.mats);
        rig.root.position.set(f.position.x, f.position.y, f.position.z);
        this.scene.add(rig.root);
        this.floraRigs.set(f.id, rig);
      }
      const s = f.scale * (0.65 + f.biomass * 0.35);
      rig.root.scale.setScalar(s);
      for (let i = 0; i < rig.fruitMeshes.length; i++) {
        rig.fruitMeshes[i].visible = i < f.fruitCount;
      }
    }

    // 3. Sync Items
    const activeItemIds = new Set<string>();
    for (const it of state.items) {
      if (it.carriedById) continue;
      activeItemIds.add(it.id);
      let entry = this.itemMeshes.get(it.id);
      if (!entry || entry.kind !== it.kind) {
        if (entry) this.scene.remove(entry.mesh);
        const mesh = buildItemMesh(it.kind, this.mats);
        this.scene.add(mesh);
        entry = { kind: it.kind, mesh };
        this.itemMeshes.set(it.id, entry);
      }
      entry.mesh.position.set(it.position.x, it.position.y, it.position.z);
    }
    for (const [id, entry] of this.itemMeshes) {
      if (!activeItemIds.has(id)) {
        this.scene.remove(entry.mesh);
        this.itemMeshes.delete(id);
      }
    }

    // 4. Sync Hearth Fires
    const activeFireIds = new Set<string>();
    for (const fire of state.fires) {
      activeFireIds.add(fire.id);
      let rig = this.fireRigs.get(fire.id);
      if (!rig) {
        rig = buildFireRig(this.mats, !this.isSoftwareGl && this.fireRigs.size < 3);
        this.scene.add(rig.root);
        this.fireRigs.set(fire.id, rig);
      }
      rig.root.position.set(fire.position.x, fire.position.y, fire.position.z);
      const flicker = 0.85 + Math.sin(env.simSeconds * 14 + fire.position.x) * 0.18;
      const scale = (0.45 + fire.intensity * 0.85) * flicker;
      rig.flame1.scale.set(scale, scale * 1.15, scale);
      rig.flame2.scale.set(scale * 0.9, scale * 1.25, scale * 0.9);
      if (rig.light) {
        rig.light.intensity = 2.6 * fire.intensity * flicker;
      }
    }
    for (const [id, rig] of this.fireRigs) {
      if (!activeFireIds.has(id)) {
        this.scene.remove(rig.root);
        this.fireRigs.delete(id);
      }
    }

    // 5. Sync Humans
    const activeHumanIds = new Set<string>();
    for (const h of state.humans) {
      if (!h.alive) continue;
      activeHumanIds.add(h.id);
      let rig = this.humanRigs.get(h.id);
      if (!rig) {
        rig = buildHumanRig(h.id, h.skinTone, h.hairTone, this.mats);
        rig.selectionRing.visible = this.selectedTarget?.type === 'human' && this.selectedTarget.id === h.id;
        this.scene.add(rig.root);
        this.humanRigs.set(h.id, rig);
      }
      this.animateHumanRig(rig, h, state);
    }
    for (const [id, rig] of this.humanRigs) {
      if (!activeHumanIds.has(id)) {
        this.scene.remove(rig.root);
        this.humanRigs.delete(id);
      }
    }

    // 6. Sync Animals
    const activeAnimalIds = new Set<string>();
    for (const a of state.animals) {
      if (!a.alive) continue;
      activeAnimalIds.add(a.id);
      let rig = this.animalRigs.get(a.id);
      if (!rig) {
        rig = buildAnimalRig(a.id, a.species, this.mats);
        rig.selectionRing.visible = this.selectedTarget?.type === 'animal' && this.selectedTarget.id === a.id;
        this.scene.add(rig.root);
        this.animalRigs.set(a.id, rig);
      }
      this.animateAnimalRig(rig, a, env.simSeconds);
    }
    for (const [id, rig] of this.animalRigs) {
      if (!activeAnimalIds.has(id)) {
        this.scene.remove(rig.root);
        this.animalRigs.delete(id);
      }
    }

    // 7. Smooth camera preset or follow tracking
    const dampAlpha = 1 - Math.exp(-5.5 * Math.min(0.1, frameDt));
    if (this.followTarget) {
      const targetEntity =
        this.followTarget.type === 'human'
          ? state.humans.find((h) => h.id === this.followTarget?.id && h.alive)
          : state.animals.find((a) => a.id === this.followTarget?.id && a.alive);
      if (targetEntity) {
        _vec3A.set(targetEntity.position.x, targetEntity.position.y + 1.1, targetEntity.position.z);
        _vec3B.subVectors(_vec3A, this.controls.target).multiplyScalar(dampAlpha);
        this.controls.target.add(_vec3B);
        this.camera.position.add(_vec3B);
      }
    } else if (this.cameraPresetTarget) {
      this.camera.position.lerp(this.cameraPresetTarget.pos, dampAlpha);
      this.controls.target.lerp(this.cameraPresetTarget.look, dampAlpha);
      if (this.camera.position.distanceTo(this.cameraPresetTarget.pos) < 0.15) {
        this.cameraPresetTarget = null;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  private animateHumanRig(rig: HumanRig, h: HumanAgent, state: WorldState): void {
    rig.root.position.set(h.position.x, h.position.y, h.position.z);
    rig.bodyPivot.rotation.y = h.heading;

    const speed = Math.hypot(h.velocity.x, h.velocity.z);
    const swing = speed > 0.1 ? Math.sin(h.gaitPhase) * 0.52 : 0;

    if (h.currentAction === 'resting') {
      rig.bodyPivot.position.y = -0.35;
      rig.leftLeg.rotation.x = -0.8;
      rig.rightLeg.rotation.x = -0.8;
      rig.leftArm.rotation.x = -0.4;
      rig.rightArm.rotation.x = -0.4;
    } else if (h.currentAction === 'striking_stones' || h.currentAction === 'rubbing_sticks') {
      rig.bodyPivot.position.y = -0.18;
      const strikeOsc = Math.sin(state.env.simSeconds * 9) * 0.65;
      rig.rightArm.rotation.x = -1.05 + strikeOsc;
      rig.leftArm.rotation.x = -0.85;
      rig.leftLeg.rotation.x = 0.15;
      rig.rightLeg.rotation.x = -0.15;
    } else {
      rig.bodyPivot.position.y = 0;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = -swing * 0.75;
      rig.rightArm.rotation.x = h.carriedItemId ? -0.65 : swing * 0.75;
    }

    // Update carried visual item inside hand socket
    const carried = h.carriedItemId ? state.items.find((i) => i.id === h.carriedItemId) : null;
    if (!carried) {
      rig.carriedSocket.clear();
    } else if (rig.carriedSocket.userData.itemId !== carried.id || rig.carriedSocket.userData.kind !== carried.kind) {
      rig.carriedSocket.clear();
      rig.carriedSocket.add(buildItemMesh(carried.kind, this.mats));
      rig.carriedSocket.userData = { itemId: carried.id, kind: carried.kind };
    }
  }

  private animateAnimalRig(rig: AnimalRig, a: AnimalAgent, simSec: number): void {
    rig.root.position.set(a.position.x, a.position.y, a.position.z);
    rig.bodyGroup.rotation.y = a.heading;
    const speed = Math.hypot(a.velocity.x, a.velocity.z);
    const phase = simSec * (4 + speed * 2.5);
    if (rig.legs.length === 4) {
      const amp = speed > 0.1 ? 0.45 : 0.04;
      rig.legs[0].rotation.x = Math.sin(phase) * amp;
      rig.legs[1].rotation.x = -Math.sin(phase) * amp;
      rig.legs[2].rotation.x = -Math.sin(phase) * amp;
      rig.legs[3].rotation.x = Math.sin(phase) * amp;
    }
    if (rig.wings && rig.wings.length === 2) {
      const flap = Math.sin(simSec * 16) * 0.55;
      rig.wings[0].rotation.z = flap;
      rig.wings[1].rotation.z = -flap;
    }
  }

  public getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointerup', this.onPointerUp);
    this.controls.dispose();
    this.clearDynamicMeshes();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
