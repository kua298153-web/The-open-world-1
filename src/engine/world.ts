import { fbm2D, SeededRNG } from './prng';
import {
  ChronicleEvent,
  EnvironmentState,
  FloraEntity,
  FloraKind,
  HearthFire,
  MaterialKind,
  Season,
  Vec3,
  WeatherType,
  WorldItem,
  WorldState,
} from './types';

export const WORLD_RADIUS = 72; // 144m across walkable forest valley + outer natural ridge
export const WATER_LEVEL_Y = -0.35;
export const DAY_DURATION_SECONDS = 180; // 3 minutes per full day-night cycle at 1x speed
export const DAYS_PER_SEASON = 4;

/**
 * Deterministic procedural terrain height sampler.
 * Produces:
 * - A gentle central forest clearing & valley floor
 * - A winding river channel flowing into a freshwater pond at (x ~ 16, z ~ 14)
 * - Natural rocky hills and a northern mountain ridge with a cave outcrop at (x ~ -18, z ~ -32)
 * - Outer perimeter mountain/cliff ring so the world never drops into an artificial void
 */
export function sampleGroundHeight(x: number, z: number, seed: number): number {
  const n1 = fbm2D(x * 0.025 + 10, z * 0.025 + 10, seed, 4);
  const n2 = fbm2D(x * 0.08 - 5, z * 0.08 + 7, seed + 17, 3);

  // Base undulating hills
  let h = (n1 - 0.45) * 7.5 + (n2 - 0.5) * 1.4;

  // Gentle central valley flattening around clearing (-10..10)
  const centerDist = Math.hypot(x, z);
  const valleyMask = Math.exp(-(centerDist * centerDist) / (34 * 34));
  h = h * (1 - valleyMask * 0.55) + 0.65 * valleyMask;

  // Winding river channel carving through the valley toward the pond
  const riverCenterX = Math.sin(z * 0.065) * 11 + 14;
  const distToRiver = Math.abs(x - riverCenterX);
  const riverCarve = Math.exp(-(distToRiver * distToRiver) / (4.8 * 4.8));
  h -= riverCarve * 1.85;

  // Freshwater pond basin around (15, 14)
  const pondDist = Math.hypot(x - 15, z - 14);
  const pondCarve = Math.exp(-(pondDist * pondDist) / (10.5 * 10.5));
  h -= pondCarve * 2.1;

  // Northern rocky ridge & cave hill around (-18, -30)
  const ridgeDist = Math.hypot((x + 18) * 0.85, z + 32);
  const ridgeLift = Math.exp(-(ridgeDist * ridgeDist) / (18 * 18)) * 7.8;
  h += ridgeLift;

  // Natural perimeter hills starting beyond radius 56
  if (centerDist > 54) {
    const rim = (centerDist - 54) / 22;
    h += rim * rim * 12.5;
  }

  return h;
}

export function isWaterAt(x: number, z: number, seed: number): boolean {
  return sampleGroundHeight(x, z, seed) < WATER_LEVEL_Y + 0.04;
}

export function findNearestWaterPoint(from: Vec3, seed: number): Vec3 {
  // Sample candidate points along the river & pond contour without giving agents a global map
  let bestPos: Vec3 = { x: 15, y: WATER_LEVEL_Y, z: 14 };
  let bestDist = Infinity;
  for (let z = -44; z <= 44; z += 4) {
    const rx = Math.sin(z * 0.065) * 11 + 14;
    const gy = sampleGroundHeight(rx, z, seed);
    if (gy < WATER_LEVEL_Y + 0.05) {
      const d = Math.hypot(rx - from.x, z - from.z);
      if (d < bestDist) {
        bestDist = d;
        bestPos = { x: rx, y: WATER_LEVEL_Y, z };
      }
    }
  }
  return bestPos;
}

export function computeSeason(day: number): Season {
  const idx = Math.floor(((day - 1) / DAYS_PER_SEASON) % 4);
  if (idx === 0) return 'Spring';
  if (idx === 1) return 'Summer';
  if (idx === 2) return 'Autumn';
  return 'Winter';
}

export function updateEnvironment(env: EnvironmentState, dt: number, rng: SeededRNG): void {
  env.simSeconds += dt;
  const totalDays = env.simSeconds / DAY_DURATION_SECONDS + 0.35;
  env.day = Math.floor(totalDays) + 1;
  env.timeOfDay = totalDays - Math.floor(totalDays);
  env.season = computeSeason(env.day);

  // Solar elevation: peak at noon (0.5), zero at night
  const sunAngle = (env.timeOfDay - 0.25) * Math.PI * 2;
  const rawSun = Math.sin(sunAngle);
  env.solarIntensity = Math.max(0, rawSun);

  // Weather Markov transition
  if (rng.next() < dt * 0.028) {
    const roll = rng.next();
    const seasonRainBias = env.season === 'Spring' || env.season === 'Autumn' ? 0.14 : env.season === 'Winter' ? 0.08 : 0.0;
    if (roll < 0.48 - seasonRainBias) env.weather = 'Clear';
    else if (roll < 0.74) env.weather = 'Overcast';
    else if (roll < 0.92) env.weather = 'Rain';
    else env.weather = 'Storm';
  }

  const targetRain =
    env.weather === 'Storm' ? 0.92 : env.weather === 'Rain' ? 0.55 : env.weather === 'Overcast' ? 0.05 : 0;
  env.rainIntensity += (targetRain - env.rainIntensity) * Math.min(1, dt * 0.35);

  const targetWind =
    env.weather === 'Storm' ? 9.5 : env.weather === 'Rain' ? 4.8 : env.weather === 'Overcast' ? 2.6 : 1.4;
  env.windSpeedMs += (targetWind - env.windSpeedMs) * Math.min(1, dt * 0.3);
  env.windAngleRad += (rng.next() - 0.5) * 0.15 * dt;

  // Ambient temperature from season + diurnal solar wave + rain cooling
  const seasonBaseTemp =
    env.season === 'Summer' ? 24 : env.season === 'Spring' ? 16 : env.season === 'Autumn' ? 12 : 3;
  const diurnalSwing = Math.sin((env.timeOfDay - 0.3) * Math.PI * 2) * 7.5;
  const rainCooling = env.rainIntensity * 4.5 + env.windSpeedMs * 0.25;
  env.ambientTempC = Number((seasonBaseTemp + diurnalSwing - rainCooling).toFixed(1));
}

export function generateInitialFloraAndItems(seed: number): {
  flora: FloraEntity[];
  items: WorldItem[];
} {
  const rng = new SeededRNG(seed + 101);
  const flora: FloraEntity[] = [];
  const items: WorldItem[] = [];

  let floraIdx = 0;
  let itemIdx = 0;

  const placeOnLand = (minR: number, maxR: number): Vec3 | null => {
    for (let attempt = 0; attempt < 25; attempt++) {
      const angle = rng.range(0, Math.PI * 2);
      const r = rng.range(minR, maxR);
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const y = sampleGroundHeight(x, z, seed);
      if (y > WATER_LEVEL_Y + 0.22 && y < 6.5) {
        return { x, y, z };
      }
    }
    return null;
  };

  // 1. Forest trees (oak & pine groves, keeping central clearing lightly open)
  for (let i = 0; i < 68; i++) {
    const pos = placeOnLand(9, 54);
    if (!pos) continue;
    const isHigh = pos.y > 2.2;
    const kind: FloraKind = isHigh || rng.next() < 0.42 ? 'pine_tree' : 'oak_tree';
    flora.push({
      id: `flora_${floraIdx++}`,
      kind,
      position: pos,
      scale: rng.range(0.82, 1.32),
      biomass: 1,
      fruitCount: 0,
      maxFruit: 0,
      growthRate: 0.015,
      regrowTimer: 0,
    });
  }

  // 2. Berry bushes (edible fruit resource)
  for (let i = 0; i < 26; i++) {
    const pos = placeOnLand(4, 44);
    if (!pos) continue;
    const maxFruit = rng.int(3, 6);
    flora.push({
      id: `flora_${floraIdx++}`,
      kind: 'berry_bush',
      position: pos,
      scale: rng.range(0.85, 1.2),
      biomass: 1,
      fruitCount: maxFruit,
      maxFruit,
      growthRate: 0.035,
      regrowTimer: 0,
    });
  }

  // 3. Nightshade / toxic mushroom patches (must be learned by experience!)
  for (let i = 0; i < 14; i++) {
    const pos = placeOnLand(6, 42);
    if (!pos) continue;
    flora.push({
      id: `flora_${floraIdx++}`,
      kind: 'nightshade_patch',
      position: pos,
      scale: rng.range(0.8, 1.15),
      biomass: 1,
      fruitCount: rng.int(2, 4),
      maxFruit: 4,
      growthRate: 0.025,
      regrowTimer: 0,
    });
  }

  // 4. Edible root clumps & tall dry grass patches
  for (let i = 0; i < 22; i++) {
    const pos = placeOnLand(5, 42);
    if (!pos) continue;
    flora.push({
      id: `flora_${floraIdx++}`,
      kind: i % 2 === 0 ? 'root_clump' : 'tall_grass',
      position: pos,
      scale: rng.range(0.85, 1.25),
      biomass: 1,
      fruitCount: i % 2 === 0 ? 2 : 0,
      maxFruit: 2,
      growthRate: 0.03,
      regrowTimer: 0,
    });
  }

  // 5. Natural raw stones, flint nodules, sticks, tinder, and fallen logs
  const spawnItem = (kind: MaterialKind, pos: Vec3) => {
    items.push({
      id: `item_${itemIdx++}`,
      kind,
      position: { x: pos.x, y: pos.y + 0.18, z: pos.z },
      velocity: { x: 0, y: 0, z: 0 },
      temperatureC: 16,
      condition: 1,
      carriedById: null,
      ageSeconds: 0,
    });
  };

  for (let i = 0; i < 18; i++) {
    const pos = placeOnLand(3, 38);
    if (pos) spawnItem('flint_nodule', pos);
  }
  for (let i = 0; i < 16; i++) {
    const pos = placeOnLand(3, 40);
    if (pos) spawnItem('granite_cobble', pos);
  }
  for (let i = 0; i < 10; i++) {
    const pos = placeOnLand(4, 38);
    if (pos) spawnItem('sandstone', pos);
  }
  for (let i = 0; i < 22; i++) {
    const pos = placeOnLand(3, 36);
    if (pos) spawnItem('dry_stick', pos);
  }
  for (let i = 0; i < 16; i++) {
    const pos = placeOnLand(3, 34);
    if (pos) spawnItem('dry_tinder', pos);
  }
  for (let i = 0; i < 8; i++) {
    const pos = placeOnLand(6, 40);
    if (pos) spawnItem('wood_log', pos);
  }
  // A few fallen berries & mushrooms on the ground near clearing
  for (let i = 0; i < 8; i++) {
    const pos = placeOnLand(3, 24);
    if (pos) spawnItem('berry_cluster', pos);
  }
  for (let i = 0; i < 6; i++) {
    const pos = placeOnLand(5, 26);
    if (pos) spawnItem('toxic_mushroom', pos);
  }

  return { flora, items };
}

/**
 * Independent ecological growth, fruit ripening, wood/tinder shedding,
 * and physical fire fuel/rain extinction. Runs identically whether humans exist or not.
 */
export function stepFloraAndFires(
  state: WorldState,
  dt: number,
  rng: SeededRNG,
  emitEvent: (ev: Omit<ChronicleEvent, 'id'>) => void,
): void {
  const { env, flora, items, fires } = state;
  const seasonFactor =
    env.season === 'Spring' ? 1.25 : env.season === 'Summer' ? 1.1 : env.season === 'Autumn' ? 0.65 : 0.2;
  const moistureFactor = 0.55 + env.rainIntensity * 0.65;
  const lightFactor = 0.4 + env.solarIntensity * 0.8;

  for (const f of flora) {
    if (f.biomass < 1) {
      f.biomass = Math.min(1, f.biomass + f.growthRate * seasonFactor * moistureFactor * dt);
    }
    if (f.maxFruit > 0 && f.fruitCount < f.maxFruit && f.biomass > 0.65) {
      f.regrowTimer += dt * seasonFactor * moistureFactor * lightFactor;
      if (f.regrowTimer >= 22) {
        f.regrowTimer = 0;
        f.fruitCount++;
      }
    }
    // Natural shedding: trees occasionally drop dry sticks, tall grass sheds tinder
    if (items.length < 180 && rng.next() < dt * 0.0025 * (env.windSpeedMs * 0.35 + 0.5)) {
      if (f.kind === 'oak_tree' || f.kind === 'pine_tree') {
        const angle = rng.range(0, Math.PI * 2);
        const x = f.position.x + Math.cos(angle) * 2.1;
        const z = f.position.z + Math.sin(angle) * 2.1;
        const y = sampleGroundHeight(x, z, env.seed);
        if (y > WATER_LEVEL_Y + 0.1) {
          items.push({
            id: `item_${Math.floor(env.simSeconds * 100)}_${items.length}_${Math.floor(rng.next() * 999)}`,
            kind: 'dry_stick',
            position: { x, y: y + 0.2, z },
            velocity: { x: 0, y: 0, z: 0 },
            temperatureC: env.ambientTempC,
            condition: 1,
            carriedById: null,
            ageSeconds: 0,
          });
        }
      } else if (f.kind === 'tall_grass' && env.rainIntensity < 0.2) {
        const x = f.position.x + rng.range(-1, 1);
        const z = f.position.z + rng.range(-1, 1);
        const y = sampleGroundHeight(x, z, env.seed);
        if (y > WATER_LEVEL_Y + 0.1) {
          items.push({
            id: `item_${Math.floor(env.simSeconds * 100)}_${items.length}_${Math.floor(rng.next() * 999)}`,
            kind: 'dry_tinder',
            position: { x, y: y + 0.15, z },
            velocity: { x: 0, y: 0, z: 0 },
            temperatureC: env.ambientTempC,
            condition: 1,
            carriedById: null,
            ageSeconds: 0,
          });
        }
      }
    }
  }

  // Age items & cool temperatures toward ambient
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    it.ageSeconds += dt;
    it.temperatureC += (env.ambientTempC - it.temperatureC) * Math.min(1, dt * (0.12 + env.rainIntensity * 0.6));
    // Perishable raw food spoils after 3 days
    if ((it.kind === 'raw_meat' || it.kind === 'berry_cluster') && !it.carriedById && it.ageSeconds > DAY_DURATION_SECONDS * 2.5) {
      items.splice(i, 1);
    }
  }

  // Physical fire combustion & rain quenching
  for (let i = fires.length - 1; i >= 0; i--) {
    const fire = fires[i];
    const burnRate = 1 + env.rainIntensity * 3.8 + env.windSpeedMs * 0.08;
    fire.fuelSeconds -= dt * burnRate;
    fire.intensity = Math.max(0.08, Math.min(1, fire.fuelSeconds / fire.maxFuelSeconds));
    fire.temperatureC = 220 + fire.intensity * 480 - env.rainIntensity * 160;

    // Nearby dry sticks/logs can feed the fire if within 1.2m
    for (let j = items.length - 1; j >= 0; j--) {
      const it = items[j];
      if (it.carriedById) continue;
      if (it.kind === 'dry_stick' || it.kind === 'wood_log' || it.kind === 'dry_tinder') {
        const d = Math.hypot(it.position.x - fire.position.x, it.position.z - fire.position.z);
        if (d < 1.1) {
          fire.fuelSeconds = Math.min(fire.maxFuelSeconds, fire.fuelSeconds + (it.kind === 'wood_log' ? 95 : 42));
          items.splice(j, 1);
        }
      }
    }

    if (fire.fuelSeconds <= 0) {
      fires.splice(i, 1);
      emitEvent({
        simSeconds: env.simSeconds,
        day: env.day,
        type: 'ecology',
        subjectId: fire.id,
        description: env.rainIntensity > 0.35 ? 'Rain quenched an unattended hearth fire.' : 'A hearth fire burned down to cold ash.',
        position: fire.position,
      });
    }
  }

  // Rare natural lightning ignition during severe storms on dry pine/grass
  if (env.weather === 'Storm' && fires.length < 3 && rng.next() < dt * 0.004) {
    const candidate = flora.find((f) => f.kind === 'pine_tree' || f.kind === 'tall_grass');
    if (candidate) {
      const fire: HearthFire = {
        id: `fire_${Math.floor(env.simSeconds * 10)}_${fires.length}`,
        position: { ...candidate.position },
        fuelSeconds: 55,
        maxFuelSeconds: 180,
        intensity: 0.45,
        temperatureC: 360,
        createdAtSimSeconds: env.simSeconds,
        creatorId: null,
      };
      fires.push(fire);
      emitEvent({
        simSeconds: env.simSeconds,
        day: env.day,
        type: 'ecology',
        subjectId: fire.id,
        description: 'A storm lightning strike ignited dry brush in the forest.',
        position: fire.position,
      });
    }
  }
}

/**
 * Computes radiant warmth contribution from nearby hearth fires using inverse-square falloff.
 */
export function computeRadiantTempAt(pos: Vec3, env: EnvironmentState, fires: HearthFire[]): number {
  let temp = env.ambientTempC;
  for (const f of fires) {
    const d2 =
      (pos.x - f.position.x) * (pos.x - f.position.x) +
      (pos.z - f.position.z) * (pos.z - f.position.z) +
      0.8;
    if (d2 < 64) {
      temp += (f.intensity * 62) / d2;
    }
  }
  return temp;
}
