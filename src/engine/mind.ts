import { emitVocalSignal, transferObservation } from './communication';
import {
  evaluateCollisionFracture,
  evaluateFrictionHeating,
  MATERIAL_SPECS,
} from './physics';
import { SeededRNG } from './prng';
import {
  ChronicleEvent,
  DiscoveryTargetKey,
  HumanAgent,
  LearnedAffordance,
  MaterialKind,
  Vec3,
  WorldItem,
  WorldState,
} from './types';
import { computeRadiantTempAt, sampleGroundHeight, WATER_LEVEL_Y, WORLD_RADIUS } from './world';

const SKIN_TONES = ['#8d5524', '#c68642', '#a86b3e', '#6f4222', '#d2996c', '#b47a4c'] as const;
const HAIR_TONES = ['#1c1917', '#292524', '#44403c', '#3b2416', '#18181b'] as const;

/**
 * Spawns an initial group of tabula-rasa humans:
 * - Zero vocabulary, zero memories, zero known affordances, zero cultural rules.
 * - Heterogeneous biological traits (curiosity, learning rate, perception, strength).
 */
export function generateInitialHumans(seed: number, count = 7): HumanAgent[] {
  const rng = new SeededRNG(seed + 505);
  const humans: HumanAgent[] = [];

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + rng.range(-0.35, 0.35);
    const radius = rng.range(5.0, 15.5);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = Math.max(WATER_LEVEL_Y + 0.25, sampleGroundHeight(x, z, seed));

    humans.push({
      id: `human_${i + 1}`,
      observerTag: `H-${String(i + 1).padStart(2, '0')}`,
      skinTone: SKIN_TONES[i % SKIN_TONES.length],
      hairTone: HAIR_TONES[i % HAIR_TONES.length],
      position: { x, y, z },
      velocity: { x: 0, y: 0, z: 0 },
      heading: rng.range(0, Math.PI * 2),
      ageSeconds: rng.range(160, 340),
      alive: true,
      causeOfDeath: null,
      traits: {
        curiosity: Number(rng.range(0.35, 0.96).toFixed(2)),
        learningRate: Number(rng.range(0.4, 0.95).toFixed(2)),
        perceptionRadius: Number(rng.range(12, 19).toFixed(1)),
        strength: Number(rng.range(0.55, 0.98).toFixed(2)),
        metabolism: Number(rng.range(0.85, 1.15).toFixed(2)),
        sociability: Number(rng.range(0.3, 0.92).toFixed(2)),
      },
      drives: {
        health: 1,
        hunger: rng.range(0.28, 0.54),
        thirst: rng.range(0.22, 0.46),
        fatigue: rng.range(0.05, 0.2),
        warmth: 0.54,
        pain: 0,
        fear: 0,
        curiosity: rng.range(0.32, 0.85),
      },
      bodyTempC: 37.0,
      carriedItemId: null,
      secondaryItemId: null,
      currentAction: 'wandering',
      actionTimer: 0,
      actionTargetPos: null,
      actionTargetId: null,
      lastVocalization: null,
      memories: [],
      affordances: {},
      protoSignals: [],
      perceivedEntityIds: [],
      discoveriesMade: 0,
      socialBonds: {},
      gaitPhase: rng.range(0, Math.PI * 2),
    });
  }

  return humans;
}

function recordMemory(
  h: HumanAgent,
  simSeconds: number,
  summary: string,
  category: 'nutrition' | 'toxicity' | 'physics' | 'thermal' | 'hazard' | 'social',
  valence: number,
) {
  h.memories.unshift({
    id: `mem_${Math.floor(simSeconds * 100)}_${h.memories.length}`,
    simSeconds,
    summary,
    category,
    valence,
    strength: 1.0,
    location: { ...h.position },
  });
  if (h.memories.length > 28) h.memories.pop();
}

export function reinforceAffordance(
  h: HumanAgent,
  key: DiscoveryTargetKey,
  label: string,
  outcomeValence: number,
  state: WorldState,
  rng: SeededRNG,
  emitEvent: (ev: Omit<ChronicleEvent, 'id'>) => void,
): LearnedAffordance {
  const existing = h.affordances[key];
  const lr = 0.32 * h.traits.learningRate;
  let isNewDiscovery = false;

  if (!existing) {
    isNewDiscovery = true;
    h.affordances[key] = {
      key,
      label,
      valence: outcomeValence,
      confidence: Math.min(0.85, 0.28 + Math.abs(outcomeValence) * 0.25 * h.traits.learningRate),
      trials: 1,
      lastReinforcedSimSec: state.env.simSeconds,
      source: 'direct_experience',
    };
    h.discoveriesMade++;
    if (!state.everDiscoveredKeys.includes(key)) {
      state.everDiscoveredKeys.push(key);
    }
  } else {
    existing.valence = existing.valence * (1 - lr) + outcomeValence * lr;
    existing.confidence = Math.min(1, existing.confidence + 0.16 * h.traits.learningRate);
    existing.trials++;
    existing.lastReinforcedSimSec = state.env.simSeconds;
  }

  const aff = h.affordances[key];
  if (isNewDiscovery) {
    emitEvent({
      simSeconds: state.env.simSeconds,
      day: state.env.day,
      type: outcomeValence < -0.2 ? 'accident' : 'discovery',
      subjectId: h.id,
      description: `${h.observerTag} independently experienced ${label} (${outcomeValence >= 0 ? 'beneficial' : 'aversive'} outcome).`,
      position: { ...h.position },
    });
  }

  transferObservation(h, aff, state, rng, emitEvent);
  return aff;
}

function moveHumanToward(h: HumanAgent, target: Vec3, speed: number, dt: number, seed: number): number {
  const dx = target.x - h.position.x;
  const dz = target.z - h.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.2) {
    h.velocity.x = 0;
    h.velocity.z = 0;
    return 0;
  }
  const nx = dx / dist;
  const nz = dz / dist;
  h.heading = Math.atan2(nx, nz);
  const stepDist = Math.min(dist, speed * dt);
  const nextX = h.position.x + nx * stepDist;
  const nextZ = h.position.z + nz * stepDist;
  const r = Math.hypot(nextX, nextZ);
  if (r < WORLD_RADIUS - 3) {
    h.position.x = nextX;
    h.position.z = nextZ;
  }
  h.velocity.x = nx * speed;
  h.velocity.z = nz * speed;
  h.position.y = Math.max(WATER_LEVEL_Y + 0.08, sampleGroundHeight(h.position.x, h.position.z, seed));
  h.gaitPhase += dt * speed * 3.1;
  return dist;
}

function syncCarriedItemPosition(h: HumanAgent, items: WorldItem[]) {
  if (!h.carriedItemId) return;
  const item = items.find((i) => i.id === h.carriedItemId);
  if (!item) {
    h.carriedItemId = null;
    return;
  }
  item.position.x = h.position.x + Math.sin(h.heading) * 0.34;
  item.position.y = h.position.y + 0.95;
  item.position.z = h.position.z + Math.cos(h.heading) * 0.34;
}

/**
 * Checks whether any knowledge held by a deceased human is no longer held by any survivor.
 */
function auditKnowledgeLoss(deceased: HumanAgent, state: WorldState, emitEvent: (ev: Omit<ChronicleEvent, 'id'>) => void) {
  for (const key of Object.keys(deceased.affordances)) {
    const aff = deceased.affordances[key];
    if (aff.confidence < 0.3) continue;
    const someoneElseKnows = state.humans.some(
      (other) => other.alive && other.id !== deceased.id && other.affordances[key] && other.affordances[key].confidence >= 0.25,
    );
    if (!someoneElseKnows && !state.lostKnowledgeKeys.includes(key)) {
      state.lostKnowledgeKeys.push(key);
      emitEvent({
        simSeconds: state.env.simSeconds,
        day: state.env.day,
        type: 'knowledge_lost',
        subjectId: deceased.id,
        description: `Knowledge lost: "${aff.label}" vanished from the population when ${deceased.observerTag} died without passing it on.`,
        position: { ...deceased.position },
      });
    }
  }
}

export function stepHumans(
  state: WorldState,
  dt: number,
  rng: SeededRNG,
  emitEvent: (ev: Omit<ChronicleEvent, 'id'>) => void,
): void {
  const { humans, animals, flora, items, fires, env } = state;

  for (const h of humans) {
    if (!h.alive) continue;

    h.ageSeconds += dt;
    // Biological drive progression
    h.drives.hunger = Math.min(1, h.drives.hunger + dt * 0.0048 * h.traits.metabolism);
    h.drives.thirst = Math.min(1, h.drives.thirst + dt * 0.0062 * h.traits.metabolism);
    h.drives.fatigue = Math.min(
      1,
      h.drives.fatigue + dt * (h.currentAction === 'resting' ? -0.045 : 0.0032),
    );
    h.drives.fatigue = Math.max(0, h.drives.fatigue);
    h.drives.pain = Math.max(0, h.drives.pain - dt * 0.025);
    h.drives.fear = Math.max(0, h.drives.fear - dt * 0.08);
    h.drives.curiosity = Math.min(1, h.drives.curiosity + dt * 0.008 * h.traits.curiosity);

    // Thermal exposure physics
    const localTempC = computeRadiantTempAt(h.position, env, fires);
    const wetPenalty = env.rainIntensity * 7.5;
    const effectiveTempC = localTempC - wetPenalty;
    const comfortTempC = 22;
    const tempDelta = (effectiveTempC - comfortTempC) * 0.015;
    h.bodyTempC = Math.max(31, Math.min(40, h.bodyTempC + (tempDelta + (37 - h.bodyTempC) * 0.04) * dt));
    h.drives.warmth = Math.max(0, Math.min(1, (effectiveTempC + 5) / 48));

    if (h.drives.hunger > 0.94 || h.drives.thirst > 0.94 || h.bodyTempC < 33.2) {
      h.drives.health -= dt * 0.028;
    } else if (h.drives.hunger < 0.65 && h.drives.thirst < 0.65 && h.bodyTempC >= 35.0) {
      h.drives.health = Math.min(1, h.drives.health + dt * 0.009);
    }

    if (h.drives.health <= 0) {
      h.alive = false;
      h.causeOfDeath =
        h.drives.thirst > 0.9 ? 'dehydration' : h.bodyTempC < 33.5 ? 'hypothermia' : h.drives.hunger > 0.9 ? 'starvation' : 'injury';
      if (h.carriedItemId) {
        const dropped = items.find((i) => i.id === h.carriedItemId);
        if (dropped) dropped.carriedById = null;
        h.carriedItemId = null;
      }
      emitEvent({
        simSeconds: env.simSeconds,
        day: env.day,
        type: 'mortality',
        subjectId: h.id,
        description: `${h.observerTag} died of ${h.causeOfDeath}.`,
        position: { ...h.position },
      });
      auditKnowledgeLoss(h, state, emitEvent);
      continue;
    }

    // Memory decay & forgetting of unused low-confidence affordances
    for (let m = h.memories.length - 1; m >= 0; m--) {
      h.memories[m].strength -= dt * 0.0018;
      if (h.memories[m].strength <= 0.05) h.memories.splice(m, 1);
    }
    for (const key of Object.keys(h.affordances)) {
      const aff = h.affordances[key];
      const idleSec = env.simSeconds - aff.lastReinforcedSimSec;
      if (idleSec > 160 && aff.confidence < 0.72) {
        aff.confidence -= dt * 0.0025;
        if (aff.confidence <= 0.05) {
          delete h.affordances[key];
        }
      }
    }

    // Limited Sensory Perception (NO global map!)
    const senseR = h.traits.perceptionRadius * (0.55 + env.solarIntensity * 0.45);
    const nearbyWolf = animals.find(
      (a) => a.alive && a.species === 'wolf' && Math.hypot(a.position.x - h.position.x, a.position.z - h.position.z) < senseR * 0.85,
    );
    const nearbyItems = items.filter(
      (it) => !it.carriedById && Math.hypot(it.position.x - h.position.x, it.position.z - h.position.z) < senseR,
    );
    const nearbyFlora = flora.filter(
      (f) => Math.hypot(f.position.x - h.position.x, f.position.z - h.position.z) < senseR,
    );
    const nearbyFire = fires.find(
      (f) => Math.hypot(f.position.x - h.position.x, f.position.z - h.position.z) < senseR * 1.35,
    );

    h.perceivedEntityIds = [
      ...nearbyItems.slice(0, 6).map((i) => i.id),
      ...nearbyFlora.slice(0, 4).map((f) => f.id),
      ...(nearbyWolf ? [nearbyWolf.id] : []),
      ...(nearbyFire ? [nearbyFire.id] : []),
    ];

    // 1. Immediate threat response (biological fear reflex)
    if (nearbyWolf) {
      h.currentAction = 'fleeing';
      h.drives.fear = Math.min(1, h.drives.fear + 0.4);
      if (rng.next() < dt * 0.8) {
        emitVocalSignal(h, 'predator_danger', state, rng, emitEvent);
      }
      const dx = h.position.x - nearbyWolf.position.x;
      const dz = h.position.z - nearbyWolf.position.z;
      const len = Math.max(0.1, Math.hypot(dx, dz));
      moveHumanToward(
        h,
        { x: h.position.x + (dx / len) * 12, y: h.position.y, z: h.position.z + (dz / len) * 12 },
        4.2,
        dt,
        env.seed,
      );
      syncCarriedItemPosition(h, items);
      continue;
    }

    // 2. Fatigue rest
    if (h.drives.fatigue > 0.82 || (h.currentAction === 'resting' && h.drives.fatigue > 0.25)) {
      h.currentAction = 'resting';
      h.velocity.x = 0;
      h.velocity.z = 0;
      syncCarriedItemPosition(h, items);
      continue;
    }

    // 3. Thermal warmth seeking when cold (only if fire is perceived!)
    if (h.drives.warmth < 0.36 && nearbyFire) {
      h.currentAction = 'warming_at_fire';
      const d = moveHumanToward(h, nearbyFire.position, 2.5, dt, env.seed);
      if (d < 2.1) {
        h.velocity.x = 0;
        h.velocity.z = 0;
        const aff = reinforceAffordance(h, 'approach:hearth_fire', 'Radiant Hearth Warmth', 0.78, state, rng, emitEvent);
        if (aff.trials === 1) {
          recordMemory(h, env.simSeconds, 'Felt comforting warmth near glowing embers.', 'thermal', 0.8);
          emitVocalSignal(h, 'warmth_fire', state, rng, emitEvent);
        }
      }
      syncCarriedItemPosition(h, items);
      continue;
    }

    // 4. Thirst drive: perceive water nearby or explore downhill toward moisture
    if (h.drives.thirst > 0.52) {
      h.currentAction = 'drinking';
      // Sample nearby terrain within sensory range for water!
      let waterTarget: Vec3 | null = null;
      let bestDist = Infinity;
      for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 4) {
        for (let dist = 2; dist <= senseR; dist += 3) {
          const tx = h.position.x + Math.cos(angle) * dist;
          const tz = h.position.z + Math.sin(angle) * dist;
          if (sampleGroundHeight(tx, tz, env.seed) < WATER_LEVEL_Y + 0.06) {
            if (dist < bestDist) {
              bestDist = dist;
              waterTarget = { x: tx, y: WATER_LEVEL_Y, z: tz };
            }
          }
        }
      }

      if (waterTarget) {
        const d = moveHumanToward(h, waterTarget, 2.7, dt, env.seed);
        if (d < 1.8) {
          h.drives.thirst = Math.max(0, h.drives.thirst - dt * 0.42);
          const aff = reinforceAffordance(h, 'drink:water', 'Stream Water Hydration', 0.85, state, rng, emitEvent);
          if (aff.trials === 1) {
            recordMemory(h, env.simSeconds, 'Cool clear water relieved thirst.', 'nutrition', 0.85);
            emitVocalSignal(h, 'water_source', state, rng, emitEvent);
          }
        }
        syncCarriedItemPosition(h, items);
        continue;
      }
    }

    // 5. Hunger drive: forage perceived fruits/items using learned valence (or cautious trial if unknown!)
    if (h.drives.hunger > 0.46) {
      // Check carried edible item first
      const carried = h.carriedItemId ? items.find((i) => i.id === h.carriedItemId) : null;
      if (carried && (carried.kind === 'berry_cluster' || carried.kind === 'edible_root' || carried.kind === 'raw_meat' || carried.kind === 'toxic_mushroom')) {
        const eatKey: DiscoveryTargetKey = `eat:${carried.kind}`;
        const known = h.affordances[eatKey];
        // Avoid things learned to be toxic unless starving desperately
        if (!known || known.valence > -0.25 || h.drives.hunger > 0.88) {
          h.currentAction = 'eating';
          const spec = MATERIAL_SPECS[carried.kind];
          const netValence = spec.nutrition - spec.toxicity * 1.4;
          h.drives.hunger = Math.max(0, h.drives.hunger - spec.nutrition);
          h.drives.thirst = Math.max(0, h.drives.thirst - spec.hydration);
          if (spec.toxicity > 0.2) {
            h.drives.pain = Math.min(1, h.drives.pain + spec.toxicity * 0.7);
            h.drives.health = Math.max(0.05, h.drives.health - spec.toxicity * 0.22);
            recordMemory(h, env.simSeconds, `Ingesting ${spec.label} caused nausea and pain.`, 'toxicity', -0.85);
            emitVocalSignal(h, 'toxic_hazard', state, rng, emitEvent);
          } else {
            recordMemory(h, env.simSeconds, `Eating ${spec.label} eased hunger.`, 'nutrition', 0.75);
            emitVocalSignal(h, 'edible_food', state, rng, emitEvent);
          }
          reinforceAffordance(h, eatKey, `Consume ${spec.label}`, netValence, state, rng, emitEvent);
          const idx = items.indexOf(carried);
          if (idx >= 0) items.splice(idx, 1);
          h.carriedItemId = null;
          continue;
        }
      }

      // Otherwise look for nearby berry bush, root clump, or ground food item
      const bush = nearbyFlora.find(
        (f) => (f.kind === 'berry_bush' || f.kind === 'root_clump' || f.kind === 'nightshade_patch') && f.fruitCount > 0 &&
          (!h.affordances[`eat:${f.kind === 'nightshade_patch' ? 'toxic_mushroom' : f.kind === 'root_clump' ? 'edible_root' : 'berry_cluster'}`] ||
            h.affordances[`eat:${f.kind === 'nightshade_patch' ? 'toxic_mushroom' : f.kind === 'root_clump' ? 'edible_root' : 'berry_cluster'}`].valence > -0.2),
      );
      if (bush) {
        h.currentAction = 'foraging';
        const d = moveHumanToward(h, bush.position, 2.6, dt, env.seed);
        if (d < 1.5) {
          bush.fruitCount--;
          const producedKind: MaterialKind =
            bush.kind === 'nightshade_patch' ? 'toxic_mushroom' : bush.kind === 'root_clump' ? 'edible_root' : 'berry_cluster';
          const spec = MATERIAL_SPECS[producedKind];
          const netValence = spec.nutrition - spec.toxicity * 1.4;
          h.drives.hunger = Math.max(0, h.drives.hunger - spec.nutrition);
          h.drives.thirst = Math.max(0, h.drives.thirst - spec.hydration);
          if (spec.toxicity > 0.2) {
            h.drives.pain = Math.min(1, h.drives.pain + spec.toxicity * 0.7);
            h.drives.health = Math.max(0.05, h.drives.health - spec.toxicity * 0.22);
            recordMemory(h, env.simSeconds, `Tasting ${spec.label} triggered bitter sickness.`, 'toxicity', -0.85);
            emitVocalSignal(h, 'toxic_hazard', state, rng, emitEvent);
          } else {
            recordMemory(h, env.simSeconds, `Foraged ${spec.label} restored energy.`, 'nutrition', 0.75);
            emitVocalSignal(h, 'edible_food', state, rng, emitEvent);
          }
          reinforceAffordance(h, `eat:${producedKind}`, `Consume ${spec.label}`, netValence, state, rng, emitEvent);
        }
        syncCarriedItemPosition(h, items);
        continue;
      }

      const groundFood = nearbyItems.find(
        (it) => it.kind === 'berry_cluster' || it.kind === 'edible_root' || it.kind === 'raw_meat',
      );
      if (groundFood) {
        h.currentAction = 'foraging';
        const d = moveHumanToward(h, groundFood.position, 2.6, dt, env.seed);
        if (d < 1.35) {
          if (h.carriedItemId) {
            const old = items.find((i) => i.id === h.carriedItemId);
            if (old) old.carriedById = null;
          }
          groundFood.carriedById = h.id;
          h.carriedItemId = groundFood.id;
        }
        syncCarriedItemPosition(h, items);
        continue;
      }
    }

    // 6. Curiosity & Physical Experimentation Loop (stone striking, friction rubbing, carrying)
    if (h.drives.curiosity > 0.35 || h.carriedItemId) {
      const carried = h.carriedItemId ? items.find((i) => i.id === h.carriedItemId) : null;

      // If carrying nothing, pick up a curious nearby physical material
      if (!carried && nearbyItems.length > 0) {
        const candidate = nearbyItems.find(
          (it) =>
            it.kind === 'flint_nodule' ||
            it.kind === 'granite_cobble' ||
            it.kind === 'dry_stick' ||
            it.kind === 'dry_tinder' ||
            it.kind === 'sharp_flake',
        );
        if (candidate) {
          h.currentAction = 'picking_up';
          const d = moveHumanToward(h, candidate.position, 2.3, dt, env.seed);
          if (d < 1.2) {
            candidate.carriedById = h.id;
            h.carriedItemId = candidate.id;
            h.drives.curiosity = Math.max(0.1, h.drives.curiosity - 0.12);
          }
          syncCarriedItemPosition(h, items);
          continue;
        }
      }

      // Experiment A: Strike carried stone against another nearby stone (physical fracture!)
      if (carried && (carried.kind === 'flint_nodule' || carried.kind === 'granite_cobble' || carried.kind === 'sandstone')) {
        const anvil = nearbyItems.find(
          (it) =>
            it.id !== carried.id &&
            (it.kind === 'granite_cobble' || it.kind === 'flint_nodule' || it.kind === 'sandstone'),
        );
        if (anvil) {
          h.currentAction = 'striking_stones';
          const d = moveHumanToward(h, anvil.position, 2.2, dt, env.seed);
          if (d < 1.35) {
            h.actionTimer += dt;
            if (h.actionTimer >= 1.4) {
              h.actionTimer = 0;
              const strikeSpeed = 4.2 + h.traits.strength * 4.0 + rng.range(0, 1.5);
              const res = evaluateCollisionFracture(carried.kind, anvil.kind, strikeSpeed, rng.next());
              const key: DiscoveryTargetKey = `strike:${carried.kind}+${anvil.kind}`;
              if (res.fractured && res.producedKind === 'sharp_flake') {
                // Physical fracture creates a real sharp flake in the world!
                const flake: WorldItem = {
                  id: `item_flake_${Math.floor(env.simSeconds * 10)}_${items.length}`,
                  kind: 'sharp_flake',
                  position: {
                    x: anvil.position.x + rng.range(-0.35, 0.35),
                    y: anvil.position.y + 0.18,
                    z: anvil.position.z + rng.range(-0.35, 0.35),
                  },
                  velocity: { x: rng.range(-0.8, 0.8), y: 1.4, z: rng.range(-0.8, 0.8) },
                  temperatureC: env.ambientTempC,
                  condition: 1,
                  carriedById: null,
                  ageSeconds: 0,
                };
                items.push(flake);
                // Swap carried stone for the newly created sharp flake!
                carried.carriedById = null;
                flake.carriedById = h.id;
                h.carriedItemId = flake.id;
                h.drives.curiosity = Math.max(0.05, h.drives.curiosity - 0.35);
                recordMemory(h, env.simSeconds, `Struck ${MATERIAL_SPECS[carried.kind].label} on ${MATERIAL_SPECS[anvil.kind].label}; fractured a razor-edged flake.`, 'physics', 0.9);
                reinforceAffordance(h, key, 'Stone Percussion Fracture', 0.88, state, rng, emitEvent);
                reinforceAffordance(h, 'use_sharp:sharp_flake', 'Sharp Edge Cutting Tool', 0.82, state, rng, emitEvent);
                emitVocalSignal(h, 'sharp_tool', state, rng, emitEvent);
              } else {
                // Failed strike — small curiosity penalty / aversive pinch if bruised
                reinforceAffordance(h, key, `Strike ${MATERIAL_SPECS[carried.kind].label}`, -0.08, state, rng, emitEvent);
                carried.carriedById = null;
                h.carriedItemId = null;
              }
            }
          }
          syncCarriedItemPosition(h, items);
          continue;
        }
      }

      // Experiment B: Rub carried dry stick on nearby dry tinder (physical friction heating -> ignition!)
      if (carried && carried.kind === 'dry_stick') {
        const tinder = nearbyItems.find((it) => it.kind === 'dry_tinder');
        if (tinder) {
          h.currentAction = 'rubbing_sticks';
          const d = moveHumanToward(h, tinder.position, 2.2, dt, env.seed);
          if (d < 1.35) {
            tinder.temperatureC = evaluateFrictionHeating(
              tinder.temperatureC,
              env.ambientTempC,
              env.rainIntensity,
              25 + h.traits.strength * 35,
              2.6 + h.traits.strength * 1.4,
              dt,
            );
            h.drives.fatigue = Math.min(1, h.drives.fatigue + dt * 0.025);
            if (tinder.temperatureC >= MATERIAL_SPECS.dry_tinder.ignitionTempC) {
              // Real ignition achieved! Spawn hearth fire
              const fireId = `fire_${Math.floor(env.simSeconds * 10)}_${fires.length}`;
              fires.push({
                id: fireId,
                position: { x: tinder.position.x, y: sampleGroundHeight(tinder.position.x, tinder.position.z, env.seed), z: tinder.position.z },
                fuelSeconds: 115,
                maxFuelSeconds: 220,
                intensity: 0.72,
                temperatureC: 460,
                createdAtSimSeconds: env.simSeconds,
                creatorId: h.id,
              });
              const tidx = items.indexOf(tinder);
              if (tidx >= 0) items.splice(tidx, 1);
              recordMemory(h, env.simSeconds, 'Sustained wood-on-tinder friction produced sparks and bright heat.', 'thermal', 0.95);
              reinforceAffordance(h, 'rub:dry_stick+dry_tinder', 'Friction Fire Ignition', 0.95, state, rng, emitEvent);
              emitVocalSignal(h, 'warmth_fire', state, rng, emitEvent);
            } else if (rng.next() < dt * 0.25 && tinder.temperatureC > 70) {
              // Felt warmth from friction even before full ignition
              reinforceAffordance(h, 'rub:dry_stick+dry_tinder', 'Friction Heat Generation', 0.35, state, rng, emitEvent);
            }
          }
          syncCarriedItemPosition(h, items);
          continue;
        }
      }
    }

    // 7. Default exploratory wandering (staying slightly social if sociable, otherwise roaming)
    h.currentAction = 'wandering';
    if (!h.actionTargetPos || Math.hypot(h.actionTargetPos.x - h.position.x, h.actionTargetPos.z - h.position.z) < 1.8 || rng.next() < dt * 0.14) {
      let wx = h.position.x + rng.range(-16, 16);
      let wz = h.position.z + rng.range(-16, 16);

      // Gentle social clustering bias (biological attachment, NOT scripted rules)
      if (rng.next() < h.traits.sociability * 0.45) {
        const peer = humans.find((o) => o.alive && o.id !== h.id);
        if (peer) {
          wx = peer.position.x + rng.range(-6, 6);
          wz = peer.position.z + rng.range(-6, 6);
        }
      }

      const wy = sampleGroundHeight(wx, wz, env.seed);
      if (wy > WATER_LEVEL_Y + 0.15) {
        h.actionTargetPos = { x: Math.max(-52, Math.min(52, wx)), y: wy, z: Math.max(-52, Math.min(52, wz)) };
      }
    }
    if (h.actionTargetPos) {
      moveHumanToward(h, h.actionTargetPos, 1.9, dt, env.seed);
    }
    syncCarriedItemPosition(h, items);
  }
}
