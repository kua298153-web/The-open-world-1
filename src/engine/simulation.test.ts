import test from 'node:test';
import assert from 'node:assert/strict';
import { RealitySimulation } from './simulation';
import { evaluateCollisionFracture, evaluateFrictionHeating } from './physics';
import { reinforceAffordance } from './mind';
import { emitVocalSignal } from './communication';
import { SeededRNG } from './prng';
import { sampleGroundHeight } from './world';

test('deterministic seeded world generation produces identical terrain and populations', () => {
  const simA = new RealitySimulation(99123);
  const simB = new RealitySimulation(99123);
  const simC = new RealitySimulation(55555);

  assert.equal(sampleGroundHeight(12, -8, 99123), sampleGroundHeight(12, -8, 99123));
  assert.notEqual(sampleGroundHeight(12, -8, 99123), sampleGroundHeight(12, -8, 55555));

  assert.equal(simA.state.humans.length, simB.state.humans.length);
  assert.deepEqual(
    simA.state.humans.map((h) => h.traits),
    simB.state.humans.map((h) => h.traits),
  );
  assert.notDeepEqual(
    simA.state.humans.map((h) => h.traits),
    simC.state.humans.map((h) => h.traits),
  );
});

test('humans begin tabula rasa with zero language, memories, or discovered affordances', () => {
  const sim = new RealitySimulation(42071);
  for (const h of sim.state.humans) {
    assert.equal(h.memories.length, 0);
    assert.equal(Object.keys(h.affordances).length, 0);
    assert.equal(h.protoSignals.length, 0);
    assert.equal(h.discoveriesMade, 0);
  }
  // Heterogeneous traits across individuals
  const curiosities = new Set(sim.state.humans.map((h) => h.traits.curiosity));
  assert.ok(curiosities.size > 1, 'Humans should have varied individual curiosity traits');
});

test('physical stone fracture and friction heating follow physical laws without scripts', () => {
  // High-velocity flint on granite cobble can fracture into a sharp flake
  const hit = evaluateCollisionFracture('flint_nodule', 'granite_cobble', 7.5, 0.1);
  assert.equal(hit.fractured, true);
  assert.equal(hit.producedKind, 'sharp_flake');

  // Weak tap fails to fracture
  const tap = evaluateCollisionFracture('flint_nodule', 'granite_cobble', 1.0, 0.1);
  assert.equal(tap.fractured, false);
  assert.equal(tap.producedKind, null);

  // Friction heating rises in dry conditions and is suppressed by rain
  const dryTemp = evaluateFrictionHeating(20, 16, 0, 50, 3.5, 1.0);
  const wetTemp = evaluateFrictionHeating(20, 16, 0.9, 50, 3.5, 1.0);
  assert.ok(dryTemp > 20, 'Dry friction must increase temperature');
  assert.ok(dryTemp > wetTemp, 'Rain must suppress frictional heat accumulation');
});

test('knowledge is private to individuals and vanishes if the sole knower dies', () => {
  const sim = new RealitySimulation(42071);
  const rng = new SeededRNG(7);
  const h0 = sim.state.humans[0];
  const h1 = sim.state.humans[1];

  // Separate h0 and h1 beyond observation radius
  h0.position = { x: -20, y: 1, z: -20 };
  h1.position = { x: 25, y: 1, z: 25 };

  const events: string[] = [];
  reinforceAffordance(h0, 'rub:dry_stick+dry_tinder', 'Friction Fire Ignition', 0.95, sim.state, rng, (ev) => {
    events.push(ev.description);
  });

  assert.ok(h0.affordances['rub:dry_stick+dry_tinder'], 'Actor retains private discovery');
  assert.equal(h1.affordances['rub:dry_stick+dry_tinder'], undefined, 'Distant peer must not automatically know discovery');

  // Kill h0 by starvation/exposure in simulation step
  h0.drives.health = 0.001;
  h0.drives.thirst = 0.99;
  sim.step(0.1);

  assert.equal(h0.alive, false);
  assert.ok(
    sim.state.lostKnowledgeKeys.includes('rub:dry_stick+dry_tinder'),
    'Unshared knowledge must be marked lost when sole knower dies',
  );
});

test('emergent vocal signals propagate only within hearing & observation radius', () => {
  const sim = new RealitySimulation(42071);
  const rng = new SeededRNG(13);
  const speaker = sim.state.humans[0];
  const nearPeer = sim.state.humans[1];
  const farPeer = sim.state.humans[2];

  speaker.position = { x: 0, y: 1, z: 0 };
  nearPeer.position = { x: 3, y: 1, z: 2 };
  farPeer.position = { x: 35, y: 1, z: -30 };

  emitVocalSignal(speaker, 'edible_food', sim.state, rng, () => {});
  assert.equal(speaker.protoSignals.length, 1);
  assert.equal(nearPeer.protoSignals.length, 1, 'Nearby peer within observation range forms signal association');
  assert.equal(farPeer.protoSignals.length, 0, 'Distant peer outside hearing range learns nothing');
});

test('environment and animal ecosystem advance independently of humans', () => {
  const sim = new RealitySimulation(42071);
  // Remove humans to verify ecosystem autonomy
  sim.state.humans.forEach((h) => {
    h.alive = false;
  });
  const bush = sim.state.flora.find((f) => f.kind === 'berry_bush')!;
  bush.biomass = 0.4;
  bush.fruitCount = 0;

  const deer0 = sim.state.animals.find((a) => a.species === 'deer')!;
  const startX = deer0.position.x;
  const startZ = deer0.position.z;

  for (let i = 0; i < 300; i++) {
    sim.step(0.1);
  }

  assert.ok(sim.state.env.simSeconds >= 29.9);
  assert.ok(bush.biomass > 0.4, 'Flora grows independently of humans');
  const movedDist = Math.hypot(deer0.position.x - startX, deer0.position.z - startZ);
  assert.ok(movedDist > 0.1, 'Wildlife moves and behaves autonomously without humans');
});
