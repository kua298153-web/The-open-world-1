import { SeededRNG } from './prng';
import { AnimalAgent, AnimalSpecies, ChronicleEvent, Vec3, WorldState } from './types';
import { findNearestWaterPoint, sampleGroundHeight, WATER_LEVEL_Y, WORLD_RADIUS } from './world';

export function generateInitialAnimals(seed: number): AnimalAgent[] {
  const rng = new SeededRNG(seed + 303);
  const animals: AnimalAgent[] = [];
  let idx = 0;

  const spawnAnimal = (species: AnimalSpecies, minR: number, maxR: number) => {
    for (let attempt = 0; attempt < 25; attempt++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(minR, maxR);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = sampleGroundHeight(x, z, seed);
      if (y > WATER_LEVEL_Y + 0.25 && y < 6.0) {
        animals.push({
          id: `${species}_${idx++}`,
          species,
          diet: species === 'wolf' ? 'carnivore' : species === 'bird' ? 'insectivore' : 'herbivore',
          position: { x, y, z },
          velocity: { x: 0, y: 0, z: 0 },
          heading: rng.range(0, Math.PI * 2),
          health: 1,
          hunger: rng.range(0.1, 0.35),
          thirst: rng.range(0.1, 0.3),
          energy: rng.range(0.7, 1.0),
          fear: 0,
          ageSeconds: rng.range(20, 140),
          reproCooldown: rng.range(45, 110),
          behavior: species === 'bird' ? 'perching' : 'grazing',
          targetPos: null,
          targetEntityId: null,
          alive: true,
        });
        return;
      }
    }
  };

  for (let i = 0; i < 8; i++) spawnAnimal('deer', 10, 44);
  for (let i = 0; i < 9; i++) spawnAnimal('rabbit', 6, 40);
  for (let i = 0; i < 4; i++) spawnAnimal('wolf', 22, 48);
  for (let i = 0; i < 8; i++) spawnAnimal('bird', 8, 45);

  return animals;
}

function moveToward(agent: { position: Vec3; velocity: Vec3; heading: number }, target: Vec3, speed: number, dt: number, seed: number) {
  const dx = target.x - agent.position.x;
  const dz = target.z - agent.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.15) {
    agent.velocity.x = 0;
    agent.velocity.z = 0;
    return 0;
  }
  const nx = dx / dist;
  const nz = dz / dist;
  agent.heading = Math.atan2(nx, nz);
  const stepDist = Math.min(dist, speed * dt);
  const nextX = agent.position.x + nx * stepDist;
  const nextZ = agent.position.z + nz * stepDist;
  const clampedR = Math.hypot(nextX, nextZ);
  if (clampedR < WORLD_RADIUS - 3) {
    agent.position.x = nextX;
    agent.position.z = nextZ;
  }
  agent.velocity.x = nx * speed;
  agent.velocity.z = nz * speed;
  agent.position.y = Math.max(WATER_LEVEL_Y + 0.05, sampleGroundHeight(agent.position.x, agent.position.z, seed));
  return dist;
}

/**
 * Autonomous animal ecosystem AI:
 * - Herbivores graze on flora biomass/berries, drink water, flee wolves and humans, and reproduce.
 * - Wolves stalk/hunt deer & rabbits (and isolated humans if starving), drink water, and patrol.
 * - Birds forage and fly upward when startled.
 */
export function stepAnimals(
  state: WorldState,
  dt: number,
  rng: SeededRNG,
  emitEvent: (ev: Omit<ChronicleEvent, 'id'>) => void,
): void {
  const { animals, flora, humans, items, env } = state;

  for (let i = animals.length - 1; i >= 0; i--) {
    const a = animals[i];
    if (!a.alive) continue;

    a.ageSeconds += dt;
    a.reproCooldown = Math.max(0, a.reproCooldown - dt);
    a.hunger = Math.min(1, a.hunger + dt * (a.species === 'rabbit' ? 0.0085 : a.species === 'wolf' ? 0.0055 : 0.006));
    a.thirst = Math.min(1, a.thirst + dt * 0.0055);
    a.fear = Math.max(0, a.fear - dt * 0.16);

    if (a.hunger >= 0.98 || a.thirst >= 0.98) {
      a.health -= dt * 0.045;
    } else if (a.hunger < 0.5 && a.thirst < 0.5) {
      a.health = Math.min(1, a.health + dt * 0.015);
    }

    if (a.health <= 0) {
      a.alive = false;
      // Drop carcass meat & bone shard into the physical world
      items.push({
        id: `item_meat_${Math.floor(env.simSeconds * 10)}_${i}`,
        kind: 'raw_meat',
        position: { x: a.position.x, y: a.position.y + 0.2, z: a.position.z },
        velocity: { x: 0, y: 0, z: 0 },
        temperatureC: 34,
        condition: 1,
        carriedById: null,
        ageSeconds: 0,
      });
      if (a.species !== 'bird' && a.species !== 'rabbit') {
        items.push({
          id: `item_bone_${Math.floor(env.simSeconds * 10)}_${i}`,
          kind: 'bone_shard',
          position: { x: a.position.x + 0.4, y: a.position.y + 0.18, z: a.position.z - 0.3 },
          velocity: { x: 0, y: 0, z: 0 },
          temperatureC: env.ambientTempC,
          condition: 1,
          carriedById: null,
          ageSeconds: 0,
        });
      }
      emitEvent({
        simSeconds: env.simSeconds,
        day: env.day,
        type: 'ecology',
        subjectId: a.id,
        description: `A wild ${a.species} succumbed to ${a.hunger > 0.9 ? 'starvation' : 'predation/exhaustion'}.`,
        position: { ...a.position },
      });
      animals.splice(i, 1);
      continue;
    }

    // Birds: simple fluttering/perching ecosystem layer
    if (a.species === 'bird') {
      const threat = humans.find((h) => h.alive && Math.hypot(h.position.x - a.position.x, h.position.z - a.position.z) < 7);
      if (threat) {
        a.fear = 0.8;
        a.behavior = 'fleeing';
        const awayX = a.position.x + (a.position.x - threat.position.x) * 2.5;
        const awayZ = a.position.z + (a.position.z - threat.position.z) * 2.5;
        moveToward(a, { x: awayX, y: a.position.y + 4, z: awayZ }, 6.5, dt, env.seed);
        a.position.y = sampleGroundHeight(a.position.x, a.position.z, env.seed) + 3.5;
      } else {
        a.behavior = 'perching';
        if (!a.targetPos || rng.next() < dt * 0.18) {
          a.targetPos = {
            x: Math.max(-48, Math.min(48, a.position.x + rng.range(-12, 12))),
            y: 3.5,
            z: Math.max(-48, Math.min(48, a.position.z + rng.range(-12, 12))),
          };
        }
        moveToward(a, a.targetPos, 3.2, dt, env.seed);
        a.position.y = sampleGroundHeight(a.position.x, a.position.z, env.seed) + 2.6 + Math.sin(env.simSeconds * 3 + i) * 0.4;
      }
      continue;
    }

    // Herbivores (deer & rabbit)
    if (a.diet === 'herbivore') {
      // Check for predators or approaching humans
      let nearestThreat: Vec3 | null = null;
      let threatDist = 14;
      for (const other of animals) {
        if (other.alive && other.species === 'wolf') {
          const d = Math.hypot(other.position.x - a.position.x, other.position.z - a.position.z);
          if (d < threatDist) {
            threatDist = d;
            nearestThreat = other.position;
          }
        }
      }
      if (!nearestThreat) {
        for (const h of humans) {
          if (!h.alive) continue;
          const d = Math.hypot(h.position.x - a.position.x, h.position.z - a.position.z);
          if (d < 8.5) {
            threatDist = d;
            nearestThreat = h.position;
          }
        }
      }

      if (nearestThreat) {
        a.behavior = 'fleeing';
        a.fear = Math.min(1, a.fear + 0.5);
        const dx = a.position.x - nearestThreat.x;
        const dz = a.position.z - nearestThreat.z;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        const fleeTarget = {
          x: a.position.x + (dx / len) * 14,
          y: a.position.y,
          z: a.position.z + (dz / len) * 14,
        };
        const speed = a.species === 'deer' ? 5.6 : 4.8;
        moveToward(a, fleeTarget, speed, dt, env.seed);
        a.energy = Math.max(0.1, a.energy - dt * 0.08);
        continue;
      }

      a.energy = Math.min(1, a.energy + dt * 0.04);

      if (a.thirst > 0.55) {
        a.behavior = 'drinking';
        const wp = findNearestWaterPoint(a.position, env.seed);
        const d = moveToward(a, wp, 3.0, dt, env.seed);
        if (d < 1.6) {
          a.thirst = Math.max(0, a.thirst - dt * 0.45);
        }
      } else if (a.hunger > 0.42) {
        a.behavior = 'grazing';
        let bestFlora = null;
        let bestD = 30;
        for (const f of flora) {
          if ((f.kind === 'berry_bush' || f.kind === 'tall_grass' || f.kind === 'root_clump') && f.biomass > 0.35) {
            const d = Math.hypot(f.position.x - a.position.x, f.position.z - a.position.z);
            if (d < bestD) {
              bestD = d;
              bestFlora = f;
            }
          }
        }
        if (bestFlora) {
          const d = moveToward(a, bestFlora.position, a.species === 'deer' ? 2.4 : 2.1, dt, env.seed);
          if (d < 1.4) {
            bestFlora.biomass = Math.max(0.15, bestFlora.biomass - dt * 0.12);
            if (bestFlora.fruitCount > 0 && rng.next() < dt * 0.25) {
              bestFlora.fruitCount--;
            }
            a.hunger = Math.max(0, a.hunger - dt * 0.24);
          }
        } else {
          if (!a.targetPos || rng.next() < dt * 0.25) {
            a.targetPos = {
              x: Math.max(-46, Math.min(46, a.position.x + rng.range(-12, 12))),
              y: a.position.y,
              z: Math.max(-46, Math.min(46, a.position.z + rng.range(-12, 12))),
            };
          }
          moveToward(a, a.targetPos, 1.8, dt, env.seed);
        }
      } else {
        a.behavior = 'roaming';
        if (!a.targetPos || rng.next() < dt * 0.2) {
          a.targetPos = {
            x: Math.max(-46, Math.min(46, a.position.x + rng.range(-10, 10))),
            y: a.position.y,
            z: Math.max(-46, Math.min(46, a.position.z + rng.range(-10, 10))),
          };
        }
        moveToward(a, a.targetPos, 1.5, dt, env.seed);

        // Herbivore reproduction if healthy, fed, and population under carrying capacity
        const sameSpeciesCount = animals.filter((o) => o.species === a.species && o.alive).length;
        const maxPop = a.species === 'rabbit' ? 14 : 11;
        if (sameSpeciesCount < maxPop && a.reproCooldown <= 0 && a.hunger < 0.35 && a.thirst < 0.4 && a.health > 0.8) {
          const mate = animals.find(
            (o) => o.id !== a.id && o.species === a.species && o.alive && Math.hypot(o.position.x - a.position.x, o.position.z - a.position.z) < 6,
          );
          if (mate) {
            a.reproCooldown = 95;
            mate.reproCooldown = 95;
            animals.push({
              id: `${a.species}_${Math.floor(env.simSeconds * 10)}_${animals.length}`,
              species: a.species,
              diet: 'herbivore',
              position: { x: a.position.x + 0.6, y: a.position.y, z: a.position.z + 0.6 },
              velocity: { x: 0, y: 0, z: 0 },
              heading: rng.range(0, Math.PI * 2),
              health: 1,
              hunger: 0.25,
              thirst: 0.2,
              energy: 0.9,
              fear: 0,
              ageSeconds: 0,
              reproCooldown: 110,
              behavior: 'grazing',
              targetPos: null,
              targetEntityId: null,
              alive: true,
            });
          }
        }
      }
      continue;
    }

    // Predators (wolves)
    if (a.diet === 'carnivore') {
      if (a.thirst > 0.6) {
        a.behavior = 'drinking';
        const wp = findNearestWaterPoint(a.position, env.seed);
        const d = moveToward(a, wp, 3.2, dt, env.seed);
        if (d < 1.6) {
          a.thirst = Math.max(0, a.thirst - dt * 0.45);
        }
        continue;
      }

      if (a.hunger > 0.38) {
        // Hunt nearest herbivore; only target lone human if very hungry and human is unlit/away from fire
        let prey: AnimalAgent | null = null;
        let preyDist = 28;
        for (const other of animals) {
          if (other.alive && (other.species === 'rabbit' || other.species === 'deer')) {
            const d = Math.hypot(other.position.x - a.position.x, other.position.z - a.position.z);
            if (d < preyDist) {
              preyDist = d;
              prey = other;
            }
          }
        }

        if (prey) {
          a.behavior = preyDist < 8 ? 'hunting' : 'stalking';
          const d = moveToward(a, prey.position, preyDist < 8 ? 5.9 : 3.6, dt, env.seed);
          if (d < 1.15) {
            prey.health -= dt * 0.85;
            if (prey.health <= 0.1) {
              a.hunger = Math.max(0, a.hunger - 0.65);
            }
          }
          continue;
        }

        // Check isolated human if wolf is quite hungry (avoiding firelight!)
        if (a.hunger > 0.68) {
          const targetHuman = humans.find((h) => {
            if (!h.alive) return false;
            const d = Math.hypot(h.position.x - a.position.x, h.position.z - a.position.z);
            const nearFire = state.fires.some((f) => Math.hypot(f.position.x - h.position.x, f.position.z - h.position.z) < 6.5);
            return d < 18 && !nearFire;
          });
          if (targetHuman) {
            a.behavior = 'hunting';
            const d = moveToward(a, targetHuman.position, 4.7, dt, env.seed);
            if (d < 1.25) {
              targetHuman.drives.health = Math.max(0, targetHuman.drives.health - dt * 0.18);
              targetHuman.drives.pain = Math.min(1, targetHuman.drives.pain + 0.35);
              targetHuman.drives.fear = Math.min(1, targetHuman.drives.fear + 0.6);
            }
            continue;
          }
        }
      }

      a.behavior = 'roaming';
      if (!a.targetPos || rng.next() < dt * 0.18) {
        a.targetPos = {
          x: Math.max(-50, Math.min(50, a.position.x + rng.range(-16, 16))),
          y: a.position.y,
          z: Math.max(-50, Math.min(50, a.position.z + rng.range(-16, 16))),
        };
      }
      moveToward(a, a.targetPos, 2.2, dt, env.seed);
    }
  }
}
