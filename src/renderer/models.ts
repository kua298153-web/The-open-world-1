import * as THREE from 'three';
import { AnimalSpecies, FloraKind, MaterialKind } from '../engine/types';
import { ProceduralTextures } from './textures';

export interface HumanRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  head: THREE.Mesh;
  carriedSocket: THREE.Group;
  selectionRing: THREE.Mesh;
  hitProxy: THREE.Mesh;
}

export interface AnimalRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  legs: THREE.Mesh[];
  wings?: THREE.Mesh[];
  selectionRing: THREE.Mesh;
  hitProxy: THREE.Mesh;
}

export interface FloraRig {
  root: THREE.Group;
  canopyGroup: THREE.Group;
  fruitMeshes: THREE.Mesh[];
}

export interface FireRig {
  root: THREE.Group;
  flame1: THREE.Mesh;
  flame2: THREE.Mesh;
  emberCore: THREE.Mesh;
  light: THREE.PointLight | null;
}

export function createSharedMaterials(tex: ProceduralTextures) {
  return {
    barkOak: new THREE.MeshStandardMaterial({
      color: 0x4b382a,
      roughness: 0.92,
      metalness: 0.0,
      bumpMap: tex.barkBump,
      bumpScale: 0.08,
    }),
    barkPine: new THREE.MeshStandardMaterial({
      color: 0x3b2c22,
      roughness: 0.94,
      metalness: 0.0,
      bumpMap: tex.barkBump,
      bumpScale: 0.09,
    }),
    leafOak: new THREE.MeshStandardMaterial({
      color: 0x3b6e35,
      roughness: 0.78,
      metalness: 0.0,
    }),
    leafPine: new THREE.MeshStandardMaterial({
      color: 0x234c33,
      roughness: 0.82,
      metalness: 0.0,
    }),
    bushLeaf: new THREE.MeshStandardMaterial({
      color: 0x457b3b,
      roughness: 0.8,
    }),
    berryFruit: new THREE.MeshStandardMaterial({
      color: 0xc82838,
      roughness: 0.35,
      metalness: 0.05,
    }),
    nightshadeLeaf: new THREE.MeshStandardMaterial({
      color: 0x354d38,
      roughness: 0.85,
    }),
    toxicCap: new THREE.MeshStandardMaterial({
      color: 0xd9d2b8,
      roughness: 0.45,
    }),
    rockGranite: new THREE.MeshStandardMaterial({
      color: 0x6b7280,
      roughness: 0.88,
      metalness: 0.05,
      bumpMap: tex.stoneBump,
      bumpScale: 0.06,
    }),
    rockFlint: new THREE.MeshStandardMaterial({
      color: 0x272a30,
      roughness: 0.32,
      metalness: 0.14,
      bumpMap: tex.stoneBump,
      bumpScale: 0.03,
    }),
    rockSandstone: new THREE.MeshStandardMaterial({
      color: 0xb08b5c,
      roughness: 0.9,
      metalness: 0.0,
      bumpMap: tex.stoneBump,
      bumpScale: 0.07,
    }),
    dryWood: new THREE.MeshStandardMaterial({
      color: 0x6d5037,
      roughness: 0.9,
    }),
    dryTinder: new THREE.MeshStandardMaterial({
      color: 0xc5a86a,
      roughness: 0.95,
    }),
    boneMat: new THREE.MeshStandardMaterial({
      color: 0xe6dec8,
      roughness: 0.55,
    }),
    meatMat: new THREE.MeshStandardMaterial({
      color: 0x992b2b,
      roughness: 0.45,
    }),
    contactShadow: new THREE.MeshBasicMaterial({
      map: tex.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
    hitProxy: new THREE.MeshBasicMaterial({
      visible: false,
    }),
  };
}

export type SharedMaterials = ReturnType<typeof createSharedMaterials>;

export function buildCaveOutcrop(mats: SharedMaterials): THREE.Group {
  const g = new THREE.Group();
  const rockMat = mats.rockGranite.clone();
  rockMat.flatShading = true;
  const capMat = mats.rockSandstone.clone();
  capMat.flatShading = true;
  const cavernMat = new THREE.MeshBasicMaterial({ color: 0x10131a });

  const baseGeo = new THREE.DodecahedronGeometry(3.6, 0);

  const leftPillar = new THREE.Mesh(baseGeo, rockMat);
  leftPillar.position.set(-3.4, 2.0, 0.2);
  leftPillar.scale.set(0.95, 1.35, 1.15);
  leftPillar.rotation.set(0.15, 0.4, -0.1);
  leftPillar.castShadow = true;
  leftPillar.receiveShadow = true;
  g.add(leftPillar);

  const rightPillar = new THREE.Mesh(baseGeo, rockMat);
  rightPillar.position.set(3.3, 1.8, 0.4);
  rightPillar.scale.set(1.05, 1.25, 1.05);
  rightPillar.rotation.set(-0.1, -0.5, 0.12);
  rightPillar.castShadow = true;
  rightPillar.receiveShadow = true;
  g.add(rightPillar);

  const backWall = new THREE.Mesh(baseGeo, rockMat);
  backWall.position.set(0, 2.5, -2.8);
  backWall.scale.set(1.85, 1.45, 0.95);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  g.add(backWall);

  const cavernMouth = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.1, 2.6, 7), cavernMat);
  cavernMouth.position.set(0, 1.3, -1.1);
  cavernMouth.rotation.x = Math.PI / 2;
  g.add(cavernMouth);

  const archRoof = new THREE.Mesh(baseGeo, rockMat);
  archRoof.position.set(0.1, 5.0, -0.5);
  archRoof.scale.set(2.15, 0.68, 1.45);
  archRoof.rotation.set(0.08, 0.25, 0.05);
  archRoof.castShadow = true;
  archRoof.receiveShadow = true;
  g.add(archRoof);

  const capStone = new THREE.Mesh(new THREE.DodecahedronGeometry(2.0, 0), capMat);
  capStone.position.set(-1.6, 5.9, -0.9);
  capStone.scale.set(1.2, 0.65, 1.0);
  capStone.rotation.y = 0.7;
  capStone.castShadow = true;
  g.add(capStone);

  // Surrounding scree boulders
  const screeOffsets = [
    [-5.6, 0.6, 2.2, 1.1],
    [5.2, 0.5, 2.4, 0.95],
    [-4.2, 0.4, 3.8, 0.7],
  ];
  for (const [sx, sy, sz, sr] of screeOffsets) {
    const b = new THREE.Mesh(new THREE.DodecahedronGeometry(sr, 0), rockMat);
    b.position.set(sx, sy, sz);
    b.rotation.set(sx, sz, sy);
    b.castShadow = true;
    g.add(b);
  }

  return g;
}

/**
 * Composite 3–6 part Flora (Oak, Pine, Berry Bush, Nightshade, Root Clump, Grass)
 */
export function buildFloraRig(kind: FloraKind, scale: number, mats: SharedMaterials): FloraRig {
  const root = new THREE.Group();
  const canopyGroup = new THREE.Group();
  const fruitMeshes: THREE.Mesh[] = [];

  if (kind === 'oak_tree') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 3.1, 8), mats.barkOak);
    trunk.position.y = 1.55;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    root.add(trunk);

    const rootFlare = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.75, 7), mats.barkOak);
    rootFlare.position.y = 0.36;
    root.add(rootFlare);

    const crownOffsets = [
      [0, 3.7, 0, 1.65],
      [-1.05, 3.1, 0.6, 1.2],
      [1.0, 3.25, -0.5, 1.15],
      [0.2, 4.45, 0.45, 1.1],
    ];
    for (const [x, y, z, r] of crownOffsets) {
      const lobe = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mats.leafOak);
      lobe.position.set(x, y, z);
      lobe.castShadow = true;
      lobe.receiveShadow = true;
      canopyGroup.add(lobe);
    }
    root.add(canopyGroup);
  } else if (kind === 'pine_tree') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 3.4, 7), mats.barkPine);
    trunk.position.y = 1.7;
    trunk.castShadow = true;
    root.add(trunk);

    const tiers = [
      [1.8, 1.9, 2.0],
      [1.4, 1.7, 3.1],
      [0.95, 1.5, 4.15],
    ];
    for (const [r, h, y] of tiers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), mats.leafPine);
      cone.position.y = y;
      cone.castShadow = true;
      cone.receiveShadow = true;
      canopyGroup.add(cone);
    }
    root.add(canopyGroup);
  } else if (kind === 'berry_bush') {
    const shrubOffsets = [
      [0, 0.45, 0, 0.56],
      [-0.36, 0.34, 0.22, 0.42],
      [0.35, 0.36, -0.18, 0.44],
    ];
    for (const [x, y, z, r] of shrubOffsets) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mats.bushLeaf);
      m.position.set(x, y, z);
      m.castShadow = true;
      canopyGroup.add(m);
    }
    const berryGeo = new THREE.SphereGeometry(0.08, 6, 6);
    const berryPos = [
      [0.32, 0.68, 0.32],
      [-0.28, 0.62, 0.34],
      [0.12, 0.85, -0.25],
      [-0.38, 0.48, -0.18],
      [0.42, 0.48, 0.05],
      [0.0, 0.72, 0.45],
    ];
    for (const [x, y, z] of berryPos) {
      const b = new THREE.Mesh(berryGeo, mats.berryFruit);
      b.position.set(x, y, z);
      fruitMeshes.push(b);
      canopyGroup.add(b);
    }
    root.add(canopyGroup);
  } else if (kind === 'nightshade_patch') {
    const base = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), mats.nightshadeLeaf);
    base.position.y = 0.22;
    base.scale.set(1.2, 0.55, 1.2);
    canopyGroup.add(base);

    const stemGeo = new THREE.CylinderGeometry(0.03, 0.04, 0.22, 6);
    const capGeo = new THREE.ConeGeometry(0.14, 0.1, 7);
    const locs = [
      [-0.22, 0.2, 0.18],
      [0.24, 0.22, -0.12],
      [0.04, 0.24, 0.28],
      [-0.1, 0.2, -0.24],
    ];
    for (const [x, y, z] of locs) {
      const stem = new THREE.Mesh(stemGeo, mats.boneMat);
      stem.position.set(x, y, z);
      const cap = new THREE.Mesh(capGeo, mats.toxicCap);
      cap.position.set(x, y + 0.12, z);
      fruitMeshes.push(cap);
      canopyGroup.add(stem, cap);
    }
    root.add(canopyGroup);
  } else {
    // tall_grass or root_clump
    const bladeMat = kind === 'root_clump' ? mats.bushLeaf : mats.dryTinder;
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.65, 5), bladeMat);
      const a = (i / 4) * Math.PI * 2;
      blade.position.set(Math.cos(a) * 0.18, 0.3, Math.sin(a) * 0.18);
      blade.rotation.z = Math.cos(a) * 0.22;
      blade.rotation.x = Math.sin(a) * 0.22;
      canopyGroup.add(blade);
    }
    root.add(canopyGroup);
  }

  root.scale.setScalar(scale);
  return { root, canopyGroup, fruitMeshes };
}

/**
 * Composite 9-part Articulated Humanoid Rig (bottom-center grounded)
 */
export function buildHumanRig(id: string, skinHex: string, hairHex: string, mats: SharedMaterials): HumanRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.72, metalness: 0.02 });
  const tunicMat = new THREE.MeshStandardMaterial({ color: 0x5c4a38, roughness: 0.92, metalness: 0.0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.88 });

  // Ground contact shadow
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  // Selection ring (visible only when selected by observer)
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.48, 0.58, 24),
    new THREE.MeshBasicMaterial({ color: 0x06b6d4, side: THREE.DoubleSide }),
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.04;
  selectionRing.visible = false;
  root.add(selectionRing);

  // Pelvis + Torso + Chest
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.28, 8), tunicMat);
  pelvis.position.y = 0.72;
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.16, 0.52, 8), skinMat);
  torso.position.y = 1.08;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Head + Hair crown
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), skinMat);
  head.position.y = 1.48;
  head.castShadow = true;
  bodyPivot.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.175, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat,
  );
  hair.position.set(0, 1.5, -0.02);
  hair.rotation.x = -0.2;
  bodyPivot.add(hair);

  // Arms (pivoted at shoulder)
  const armGeo = new THREE.CapsuleGeometry(0.055, 0.42, 4, 8);
  armGeo.translate(0, -0.22, 0);
  const leftArm = new THREE.Mesh(armGeo, skinMat);
  leftArm.position.set(-0.26, 1.3, 0);
  leftArm.castShadow = true;
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, skinMat);
  rightArm.position.set(0.26, 1.3, 0);
  rightArm.castShadow = true;
  bodyPivot.add(rightArm);

  const carriedSocket = new THREE.Group();
  carriedSocket.position.set(0, -0.45, 0.08);
  rightArm.add(carriedSocket);

  // Legs (pivoted at hip)
  const legGeo = new THREE.CapsuleGeometry(0.072, 0.5, 4, 8);
  legGeo.translate(0, -0.28, 0);
  const leftLeg = new THREE.Mesh(legGeo, skinMat);
  leftLeg.position.set(-0.11, 0.62, 0);
  leftLeg.castShadow = true;
  bodyPivot.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, skinMat);
  rightLeg.position.set(0.11, 0.62, 0);
  rightLeg.castShadow = true;
  bodyPivot.add(rightLeg);

  // Raycast hit proxy (layer 1)
  const hitProxy = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.85, 8), mats.hitProxy);
  hitProxy.position.y = 0.92;
  hitProxy.layers.set(1);
  hitProxy.userData = { entityType: 'human', entityId: id };
  root.add(hitProxy);

  return {
    root,
    bodyPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    head,
    carriedSocket,
    selectionRing,
    hitProxy,
  };
}

/**
 * Composite Multi-part Animal Rigs (Deer, Rabbit, Wolf, Bird)
 */
export function buildAnimalRig(id: string, species: AnimalSpecies, mats: SharedMaterials): AnimalRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const legs: THREE.Mesh[] = [];
  const wings: THREE.Mesh[] = [];

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(species === 'rabbit' || species === 'bird' ? 0.22 : 0.45, 12), mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.54, 20),
    new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide }),
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.04;
  selectionRing.visible = false;
  root.add(selectionRing);

  if (species === 'deer') {
    const coat = new THREE.MeshStandardMaterial({ color: 0x9b6b43, roughness: 0.85 });
    const belly = new THREE.MeshStandardMaterial({ color: 0xd6c7b2, roughness: 0.88 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.68, 4, 10), coat);
    torso.rotation.x = Math.PI / 2;
    torso.position.y = 0.78;
    torso.castShadow = true;
    bodyGroup.add(torso);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.42, 8), coat);
    neck.position.set(0, 1.04, 0.36);
    neck.rotation.x = 0.38;
    bodyGroup.add(neck);

    const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.18, 4, 8), coat);
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 1.24, 0.52);
    bodyGroup.add(head);

    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 5), belly);
    earL.position.set(-0.1, 1.35, 0.44);
    earL.rotation.z = 0.45;
    const earR = earL.clone();
    earR.position.x = 0.1;
    earR.rotation.z = -0.45;
    bodyGroup.add(earL, earR);

    const legGeo = new THREE.CylinderGeometry(0.045, 0.035, 0.68, 6);
    legGeo.translate(0, -0.34, 0);
    for (const [lx, lz] of [
      [-0.14, 0.28],
      [0.14, 0.28],
      [-0.14, -0.28],
      [0.14, -0.28],
    ]) {
      const leg = new THREE.Mesh(legGeo, coat);
      leg.position.set(lx, 0.68, lz);
      leg.castShadow = true;
      legs.push(leg);
      bodyGroup.add(leg);
    }
  } else if (species === 'wolf') {
    const fur = new THREE.MeshStandardMaterial({ color: 0x525760, roughness: 0.9 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: 0x717782, roughness: 0.85 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.56, 4, 10), fur);
    torso.rotation.x = Math.PI / 2;
    torso.position.y = 0.56;
    torso.castShadow = true;
    bodyGroup.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), fur);
    head.position.set(0, 0.68, 0.4);
    bodyGroup.add(head);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 7), snoutMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.65, 0.56);
    bodyGroup.add(snout);

    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.13, 4), fur);
    earL.position.set(-0.08, 0.84, 0.36);
    const earR = earL.clone();
    earR.position.x = 0.08;
    bodyGroup.add(earL, earR);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.38, 6), fur);
    tail.position.set(0, 0.58, -0.44);
    tail.rotation.x = -0.9;
    bodyGroup.add(tail);

    const legGeo = new THREE.CylinderGeometry(0.045, 0.035, 0.48, 6);
    legGeo.translate(0, -0.24, 0);
    for (const [lx, lz] of [
      [-0.12, 0.22],
      [0.12, 0.22],
      [-0.12, -0.22],
      [0.12, -0.22],
    ]) {
      const leg = new THREE.Mesh(legGeo, fur);
      leg.position.set(lx, 0.48, lz);
      leg.castShadow = true;
      legs.push(leg);
      bodyGroup.add(leg);
    }
  } else if (species === 'rabbit') {
    const fur = new THREE.MeshStandardMaterial({ color: 0xa6947c, roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), fur);
    body.scale.set(0.85, 0.9, 1.25);
    body.position.y = 0.16;
    bodyGroup.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), fur);
    head.position.set(0, 0.26, 0.16);
    bodyGroup.add(head);
    const earL = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.12, 3, 5), fur);
    earL.position.set(-0.04, 0.38, 0.14);
    const earR = earL.clone();
    earR.position.x = 0.04;
    bodyGroup.add(earL, earR);
  } else {
    // Bird
    const feather = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.14, 4, 6), feather);
    body.rotation.x = Math.PI / 2;
    bodyGroup.add(body);
    const wingGeo = new THREE.BoxGeometry(0.24, 0.02, 0.1);
    const wL = new THREE.Mesh(wingGeo, feather);
    wL.position.set(-0.14, 0.02, 0);
    const wR = wL.clone();
    wR.position.x = 0.14;
    wings.push(wL, wR);
    bodyGroup.add(wL, wR);
  }

  const hitProxy = new THREE.Mesh(
    new THREE.SphereGeometry(species === 'deer' || species === 'wolf' ? 0.72 : 0.45, 8, 8),
    mats.hitProxy,
  );
  hitProxy.position.y = species === 'bird' ? 0.1 : 0.55;
  hitProxy.layers.set(1);
  hitProxy.userData = { entityType: 'animal', entityId: id };
  root.add(hitProxy);

  return { root, bodyGroup, legs, wings, selectionRing, hitProxy };
}

export function buildItemMesh(kind: MaterialKind, mats: SharedMaterials): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'flint_nodule') {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), mats.rockFlint);
    m.scale.set(1.2, 0.78, 0.95);
    g.add(m);
  } else if (kind === 'granite_cobble') {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 1), mats.rockGranite);
    m.scale.set(1.1, 0.75, 1.0);
    g.add(m);
  } else if (kind === 'sandstone') {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), mats.rockSandstone);
    m.scale.set(1.15, 0.65, 1.0);
    g.add(m);
  } else if (kind === 'sharp_flake') {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 3), mats.rockFlint);
    m.rotation.z = Math.PI / 2;
    m.scale.set(0.45, 1.0, 0.9);
    g.add(m);
  } else if (kind === 'dry_stick') {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.62, 6), mats.dryWood);
    m.rotation.z = Math.PI / 2;
    g.add(m);
  } else if (kind === 'wood_log') {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.15, 8), mats.barkOak);
    m.rotation.z = Math.PI / 2;
    g.add(m);
  } else if (kind === 'dry_tinder') {
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 5), mats.dryTinder);
      m.position.set((i - 1) * 0.06, 0, 0);
      m.rotation.z = (i - 1) * 0.35;
      g.add(m);
    }
  } else if (kind === 'berry_cluster') {
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), mats.berryFruit);
      b.position.set((i - 1) * 0.05, i === 1 ? 0.04 : 0, 0);
      g.add(b);
    }
  } else if (kind === 'toxic_mushroom') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.14, 5), mats.boneMat);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.08, 7), mats.toxicCap);
    cap.position.y = 0.09;
    g.add(stem, cap);
  } else if (kind === 'bone_shard') {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.34, 6), mats.boneMat);
    m.rotation.z = Math.PI / 2;
    g.add(m);
  } else if (kind === 'raw_meat') {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), mats.meatMat);
    m.scale.set(1.2, 0.7, 0.9);
    g.add(m);
  } else {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), mats.dryWood);
    g.add(m);
  }
  return g;
}

export function buildFireRig(mats: SharedMaterials, allowPointLight: boolean): FireRig {
  const root = new THREE.Group();

  // Ring of 6 hearth stones
  const stoneGeo = new THREE.DodecahedronGeometry(0.14, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const s = new THREE.Mesh(stoneGeo, mats.rockGranite);
    s.position.set(Math.cos(a) * 0.45, 0.08, Math.sin(a) * 0.45);
    root.add(s);
  }

  // Crossed wood sticks
  for (let i = 0; i < 3; i++) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.65, 6), mats.dryWood);
    stick.rotation.z = Math.PI / 2 - 0.32;
    stick.rotation.y = (i / 3) * Math.PI;
    stick.position.y = 0.14;
    root.add(stick);
  }

  const emberCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff5500 }),
  );
  emberCore.position.y = 0.12;
  root.add(emberCore);

  const flameMat1 = new THREE.MeshBasicMaterial({ color: 0xff9500, transparent: true, opacity: 0.88 });
  const flameMat2 = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85 });
  const flame1 = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.68, 6), flameMat1);
  flame1.position.y = 0.42;
  const flame2 = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.5, 5), flameMat2);
  flame2.position.set(0.04, 0.38, -0.02);
  root.add(flame1, flame2);

  let light: THREE.PointLight | null = null;
  if (allowPointLight) {
    light = new THREE.PointLight(0xff8c2a, 3.2, 16, 1.8);
    light.position.y = 0.7;
    root.add(light);
  }

  return { root, flame1, flame2, emberCore, light };
}

export function buildBoulderMesh(radius: number, height: number, mats: SharedMaterials): THREE.Mesh {
  const geo = new THREE.DodecahedronGeometry(radius, 0);
  const mesh = new THREE.Mesh(geo, mats.rockGranite);
  mesh.scale.set(1.0, Math.max(0.65, height / Math.max(0.5, radius * 1.6)), 0.92);
  mesh.position.y = radius * 0.45;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildCarcassMesh(
  species: AnimalSpecies | 'human',
  stage: 'fresh' | 'cooling' | 'bloated' | 'decayed' | 'bones',
  mats: SharedMaterials,
): THREE.Group {
  const g = new THREE.Group();
  const baseScale =
    species === 'deer' || species === 'human' ? 1.0 : species === 'wolf' ? 0.78 : species === 'rabbit' ? 0.42 : 0.25;

  if (stage === 'bones') {
    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.36, 5), mats.boneMat);
      rib.rotation.z = Math.PI / 2;
      rib.rotation.y = (i - 1.5) * 0.35;
      rib.position.set((i - 1.5) * 0.14, 0.04, (i % 2 === 0 ? 1 : -1) * 0.06);
      g.add(rib);
    }
    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), mats.boneMat);
    skull.position.set(0.32, 0.09, 0);
    g.add(skull);
  } else {
    const color =
      stage === 'fresh' || stage === 'cooling'
        ? species === 'wolf'
          ? 0x4b5058
          : species === 'deer'
            ? 0x7c5334
            : 0x6b5a4a
        : 0x57534e;
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.92 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.46, 4, 8), mat);
    body.rotation.z = Math.PI / 2;
    body.scale.set(0.75, 1.0, 1.1);
    body.position.y = 0.14;
    g.add(body);
  }

  g.scale.setScalar(baseScale);
  return g;
}

