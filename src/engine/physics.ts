import RAPIER from '@dimforge/rapier3d-compat';
import { MaterialKind, MaterialPhysicsSpec, Vec3, WorldItem } from './types';

export const MATERIAL_SPECS: Record<MaterialKind, MaterialPhysicsSpec> = {
  flint_nodule: {
    kind: 'flint_nodule',
    label: 'Flint Nodule',
    massKg: 1.1,
    hardness: 0.85,
    brittleness: 0.82,
    flammability: 0,
    ignitionTempC: 9999,
    nutrition: 0,
    hydration: 0,
    toxicity: 0,
    cuttingEfficiency: 0.12,
    radius: 0.22,
  },
  granite_cobble: {
    kind: 'granite_cobble',
    label: 'Granite Cobble',
    massKg: 2.2,
    hardness: 0.92,
    brittleness: 0.25,
    flammability: 0,
    ignitionTempC: 9999,
    nutrition: 0,
    hydration: 0,
    toxicity: 0,
    cuttingEfficiency: 0.05,
    radius: 0.28,
  },
  sandstone: {
    kind: 'sandstone',
    label: 'Sandstone',
    massKg: 1.6,
    hardness: 0.35,
    brittleness: 0.45,
    flammability: 0,
    ignitionTempC: 9999,
    nutrition: 0,
    hydration: 0,
    toxicity: 0,
    cuttingEfficiency: 0.04,
    radius: 0.25,
  },
  sharp_flake: {
    kind: 'sharp_flake',
    label: 'Fractured Sharp Flake',
    massKg: 0.32,
    hardness: 0.88,
    brittleness: 0.35,
    flammability: 0,
    ignitionTempC: 9999,
    nutrition: 0,
    hydration: 0,
    toxicity: 0,
    cuttingEfficiency: 0.88,
    radius: 0.14,
  },
  dry_stick: {
    kind: 'dry_stick',
    label: 'Dry Branch Stick',
    massKg: 0.65,
    hardness: 0.42,
    brittleness: 0.28,
    flammability: 0.72,
    ignitionTempC: 240,
    nutrition: 0,
    hydration: 0,
    toxicity: 0,
    cuttingEfficiency: 0.08,
    radius: 0.18,
  },
  dry_tinder: {
    kind: 'dry_tinder',
    label: 'Dry Grass Tinder',
    massKg: 0.15,
    hardness: 0.05,
    brittleness: 0.1,
    flammability: 0.98,
    ignitionTempC: 175,
    nutrition: 0,
    hydration: 0,
    toxicity: 0,
    cuttingEfficiency: 0,
    radius: 0.16,
  },
  wood_log: {
    kind: 'wood_log',
    label: 'Fallen Timber Log',
    massKg: 5.5,
    hardness: 0.55,
    brittleness: 0.15,
    flammability: 0.55,
    ignitionTempC: 280,
    nutrition: 0,
    hydration: 0,
    toxicity: 0,
    cuttingEfficiency: 0,
    radius: 0.36,
  },
  berry_cluster: {
    kind: 'berry_cluster',
    label: 'Wild Berries',
    massKg: 0.18,
    hardness: 0.05,
    brittleness: 0.05,
    flammability: 0.05,
    ignitionTempC: 400,
    nutrition: 0.36,
    hydration: 0.22,
    toxicity: 0,
    cuttingEfficiency: 0,
    radius: 0.14,
  },
  edible_root: {
    kind: 'edible_root',
    label: 'Wild Tuber Root',
    massKg: 0.35,
    hardness: 0.18,
    brittleness: 0.1,
    flammability: 0.08,
    ignitionTempC: 380,
    nutrition: 0.45,
    hydration: 0.12,
    toxicity: 0,
    cuttingEfficiency: 0,
    radius: 0.16,
  },
  toxic_mushroom: {
    kind: 'toxic_mushroom',
    label: 'Pale Woodland Fungus',
    massKg: 0.12,
    hardness: 0.06,
    brittleness: 0.2,
    flammability: 0.05,
    ignitionTempC: 400,
    nutrition: 0.06,
    hydration: 0.05,
    toxicity: 0.68,
    cuttingEfficiency: 0,
    radius: 0.13,
  },
  bone_shard: {
    kind: 'bone_shard',
    label: 'Animal Bone Shard',
    massKg: 0.42,
    hardness: 0.68,
    brittleness: 0.35,
    flammability: 0.05,
    ignitionTempC: 550,
    nutrition: 0,
    hydration: 0,
    toxicity: 0,
    cuttingEfficiency: 0.45,
    radius: 0.16,
  },
  raw_meat: {
    kind: 'raw_meat',
    label: 'Fresh Carcass Meat',
    massKg: 1.2,
    hardness: 0.12,
    brittleness: 0.05,
    flammability: 0.1,
    ignitionTempC: 450,
    nutrition: 0.72,
    hydration: 0.18,
    toxicity: 0.08,
    cuttingEfficiency: 0,
    radius: 0.22,
  },
};

export interface FractureResult {
  fractured: boolean;
  producedKind: MaterialKind | null;
  impactEnergyJ: number;
}

/**
 * Computes genuine physical stone-knapping fracture outcome from collision impulse,
 * relative hardness, and brittleness. Zero scripted recipes!
 */
export function evaluateCollisionFracture(
  striker: MaterialKind,
  anvil: MaterialKind,
  strikeVelocityMs: number,
  randomRoll: number,
): FractureResult {
  const sSpec = MATERIAL_SPECS[striker];
  const aSpec = MATERIAL_SPECS[anvil];
  const reducedMass = (sSpec.massKg * aSpec.massKg) / (sSpec.massKg + aSpec.massKg);
  const impactEnergyJ = 0.5 * reducedMass * strikeVelocityMs * strikeVelocityMs;

  // Anvil must be harder or comparable, and target stone must be brittle enough
  const hardnessRatio = aSpec.hardness / Math.max(0.2, sSpec.hardness);
  const fractureThresholdJ = (1.15 - sSpec.brittleness) * 14.0;

  if (impactEnergyJ >= fractureThresholdJ && hardnessRatio >= 0.85) {
    if (sSpec.brittleness >= 0.7 && sSpec.hardness >= 0.75) {
      // Conchoidal fracture produces a sharp flake with probability scaled by excess energy
      const p = Math.min(0.9, 0.35 + (impactEnergyJ - fractureThresholdJ) * 0.04);
      if (randomRoll < p) {
        return { fractured: true, producedKind: 'sharp_flake', impactEnergyJ };
      }
    }
    return { fractured: true, producedKind: null, impactEnergyJ };
  }

  return { fractured: false, producedKind: null, impactEnergyJ };
}

/**
 * Computes frictional heat rise from rubbing wood against tinder/wood.
 * Moisture from rain dramatically increases cooling/heat loss.
 */
export function evaluateFrictionHeating(
  currentTempC: number,
  ambientTempC: number,
  rainIntensity: number,
  normalForceN: number,
  rubSpeedMs: number,
  dt: number,
): number {
  const frictionCoeff = Math.max(0.08, 0.55 - rainIntensity * 0.48);
  const powerWatts = frictionCoeff * normalForceN * rubSpeedMs;
  const heatCapacity = 28.0; // J/°C effective contact zone
  const coolingRate = (0.14 + rainIntensity * 0.9) * (currentTempC - ambientTempC);
  const deltaT = ((powerWatts * 0.42) / heatCapacity - coolingRate) * dt;
  return Math.max(ambientTempC, Math.min(420, currentTempC + deltaT));
}

export class RapierPhysicsBridge {
  private world: RAPIER.World | null = null;
  private itemBodies = new Map<string, RAPIER.RigidBody>();
  private initialized = false;
  private initializing = false;

  async init(groundSampler: (x: number, z: number) => number, worldRadius: number): Promise<boolean> {
    if (this.initialized) return true;
    if (this.initializing) return false;
    this.initializing = true;
    try {
      await RAPIER.init();
      this.world = new RAPIER.World({ x: 0.0, y: -9.81, z: 0.0 });

      // Build heightfield collider matching exact procedural terrain
      const nrows = 64;
      const ncols = 64;
      const heights = new Float32Array((nrows + 1) * (ncols + 1));
      const size = worldRadius * 2;
      for (let r = 0; r <= nrows; r++) {
        for (let c = 0; c <= ncols; c++) {
          const x = -worldRadius + (c / ncols) * size;
          const z = -worldRadius + (r / nrows) * size;
          heights[r * (ncols + 1) + c] = groundSampler(x, z);
        }
      }
      const hfDesc = RAPIER.ColliderDesc.heightfield(nrows, ncols, heights, {
        x: size,
        y: 1.0,
        z: size,
      });
      this.world.createCollider(hfDesc);
      this.initialized = true;
      return true;
    } catch {
      // Fallback remains active if WASM cannot initialize in a restricted environment
      this.world = null;
      this.initialized = false;
      return false;
    } finally {
      this.initializing = false;
    }
  }

  isReady(): boolean {
    return this.initialized && this.world !== null;
  }

  syncItemBody(item: WorldItem, groundY: number): void {
    if (!this.world) return;
    let body = this.itemBodies.get(item.id);
    if (item.carriedById) {
      if (body) {
        this.world.removeRigidBody(body);
        this.itemBodies.delete(item.id);
      }
      return;
    }

    const spec = MATERIAL_SPECS[item.kind];
    if (!body) {
      const desc = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(item.position.x, Math.max(item.position.y, groundY + spec.radius), item.position.z)
        .setLinearDamping(0.85)
        .setAngularDamping(0.85);
      body = this.world.createRigidBody(desc);
      const col = RAPIER.ColliderDesc.ball(spec.radius)
        .setMass(spec.massKg)
        .setFriction(0.75)
        .setRestitution(0.18);
      this.world.createCollider(col, body);
      this.itemBodies.set(item.id, body);
    }
  }

  removeItemBody(itemId: string): void {
    if (!this.world) return;
    const body = this.itemBodies.get(itemId);
    if (body) {
      this.world.removeRigidBody(body);
      this.itemBodies.delete(itemId);
    }
  }

  applyImpulse(itemId: string, impulse: Vec3): void {
    const body = this.itemBodies.get(itemId);
    if (body) {
      body.applyImpulse(impulse, true);
    }
  }

  step(
    dt: number,
    items: WorldItem[],
    groundSampler: (x: number, z: number) => number,
    worldRadius: number,
  ): void {
    if (this.world) {
      // Ensure dynamic bodies exist for dropped items
      for (const item of items) {
        if (!item.carriedById) {
          const gy = groundSampler(item.position.x, item.position.z);
          this.syncItemBody(item, gy);
        } else {
          this.removeItemBody(item.id);
        }
      }

      this.world.timestep = Math.min(0.05, Math.max(0.005, dt));
      this.world.step();

      for (const item of items) {
        if (item.carriedById) continue;
        const body = this.itemBodies.get(item.id);
        if (!body) continue;
        const t = body.translation();
        const lv = body.linvel();
        const spec = MATERIAL_SPECS[item.kind];
        const minY = groundSampler(t.x, t.z) + spec.radius;
        if (t.y < minY) {
          body.setTranslation({ x: t.x, y: minY, z: t.z }, true);
        }
        // Keep within natural world basin
        const dist = Math.hypot(t.x, t.z);
        if (dist > worldRadius - 2) {
          const scale = (worldRadius - 2) / dist;
          body.setTranslation({ x: t.x * scale, y: Math.max(t.y, minY), z: t.z * scale }, true);
        }
        const nt = body.translation();
        item.position.x = nt.x;
        item.position.y = nt.y;
        item.position.z = nt.z;
        item.velocity.x = lv.x;
        item.velocity.y = lv.y;
        item.velocity.z = lv.z;
      }
    } else {
      // Deterministic lightweight ballistic/gravity step (also used in fast Node unit tests)
      for (const item of items) {
        if (item.carriedById) continue;
        const spec = MATERIAL_SPECS[item.kind];
        item.velocity.y -= 9.81 * dt;
        item.position.x += item.velocity.x * dt;
        item.position.y += item.velocity.y * dt;
        item.position.z += item.velocity.z * dt;
        const minY = groundSampler(item.position.x, item.position.z) + spec.radius;
        if (item.position.y <= minY) {
          item.position.y = minY;
          item.velocity.y = 0;
          item.velocity.x *= Math.max(0, 1 - 6 * dt);
          item.velocity.z *= Math.max(0, 1 - 6 * dt);
        }
      }
    }
  }

  dispose(): void {
    if (this.world) {
      this.world.free();
      this.world = null;
    }
    this.itemBodies.clear();
    this.initialized = false;
  }
}
