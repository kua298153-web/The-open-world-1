import { generateInitialAnimals, stepAnimals } from './animals';
import { generateInitialHumans, stepHumans } from './mind';
import { RapierPhysicsBridge } from './physics';
import { SeededRNG } from './prng';
import { ChronicleEvent, TelemetrySample, WorldState } from './types';
import {
  computeSeason,
  generateInitialFloraAndItems,
  sampleGroundHeight,
  stepFloraAndFires,
  updateEnvironment,
  WATER_LEVEL_Y,
  WORLD_RADIUS,
} from './world';

export class RealitySimulation {
  public state: WorldState;
  public physics: RapierPhysicsBridge;
  private rng: SeededRNG;
  private telemetryTimer = 0;
  private eventCounter = 0;
  private reproCheckTimer = 0;

  constructor(seed = 42071) {
    this.rng = new SeededRNG(seed);
    this.physics = new RapierPhysicsBridge();
    this.state = this.createInitialState(seed);
  }

  private createInitialState(seed: number): WorldState {
    const { flora, items } = generateInitialFloraAndItems(seed);
    const animals = generateInitialAnimals(seed);
    const humans = generateInitialHumans(seed, 7);

    const state: WorldState = {
      env: {
        seed,
        simSeconds: 0,
        day: 1,
        timeOfDay: 0.32, // Morning sunlight
        season: computeSeason(1),
        weather: 'Clear',
        rainIntensity: 0,
        windSpeedMs: 1.5,
        windAngleRad: 0.4,
        ambientTempC: 16.5,
        solarIntensity: 0.65,
        waterLevelY: WATER_LEVEL_Y,
      },
      humans,
      animals,
      flora,
      items,
      fires: [],
      chronicle: [
        {
          id: 'ev_init',
          simSeconds: 0,
          day: 1,
          type: 'ecology',
          subjectId: 'world',
          description: `Seed #${seed} initialized: ${humans.length} tabula-rasa humans placed into an unknown forest ecosystem.`,
          position: { x: 0, y: 0, z: 0 },
        },
      ],
      telemetryHistory: [],
      everDiscoveredKeys: [],
      lostKnowledgeKeys: [],
    };

    this.recordTelemetrySample(state);
    return state;
  }

  async initPhysics(): Promise<boolean> {
    return this.physics.init((x, z) => sampleGroundHeight(x, z, this.state.env.seed), WORLD_RADIUS);
  }

  reset(newSeed: number): void {
    this.physics.dispose();
    this.physics = new RapierPhysicsBridge();
    this.rng = new SeededRNG(newSeed);
    this.telemetryTimer = 0;
    this.eventCounter = 0;
    this.reproCheckTimer = 0;
    this.state = this.createInitialState(newSeed);
  }

  private emitEvent = (ev: Omit<ChronicleEvent, 'id'>): void => {
    this.state.chronicle.unshift({
      ...ev,
      id: `ev_${++this.eventCounter}`,
    });
    if (this.state.chronicle.length > 140) {
      this.state.chronicle.pop();
    }
  };

  private recordTelemetrySample(state: WorldState): void {
    const humansAlive = state.humans.filter((h) => h.alive).length;
    const herbivoresAlive = state.animals.filter((a) => a.alive && a.diet === 'herbivore').length;
    const predatorsAlive = state.animals.filter((a) => a.alive && a.diet === 'carnivore').length;
    const totalKnownAffordances = state.humans
      .filter((h) => h.alive)
      .reduce((acc, h) => acc + Object.keys(h.affordances).length, 0);
    const sharedSignalsCount = new Set(
      state.humans
        .filter((h) => h.alive)
        .flatMap((h) => h.protoSignals.filter((p) => p.associationStrength >= 0.35).map((p) => `${p.signalId}:${p.referent}`)),
    ).size;
    const floraAvg =
      state.flora.length > 0
        ? (state.flora.reduce((acc, f) => acc + f.biomass, 0) / state.flora.length) * 100
        : 0;

    const sample: TelemetrySample = {
      simSeconds: Math.round(state.env.simSeconds),
      day: state.env.day,
      humansAlive,
      herbivoresAlive,
      predatorsAlive,
      activeFires: state.fires.length,
      totalKnownAffordances,
      sharedSignalsCount,
      ambientTempC: state.env.ambientTempC,
      floraBiomassPct: Math.round(floraAvg),
    };
    state.telemetryHistory.push(sample);
    if (state.telemetryHistory.length > 90) {
      state.telemetryHistory.shift();
    }
  }

  private checkHumanReproduction(): void {
    const alive = this.state.humans.filter((h) => h.alive);
    if (alive.length < 2 || alive.length >= 16) return;

    for (let i = 0; i < alive.length; i++) {
      const a = alive[i];
      if (a.ageSeconds < 240 || a.drives.hunger > 0.45 || a.drives.thirst > 0.45 || a.drives.health < 0.85) continue;
      for (let j = i + 1; j < alive.length; j++) {
        const b = alive[j];
        if (b.ageSeconds < 240 || b.drives.hunger > 0.45 || b.drives.thirst > 0.45 || b.drives.health < 0.85) continue;
        const bond = a.socialBonds[b.id] ?? 0;
        const dist = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
        if (dist < 4.5 && bond > 0.25 && this.rng.next() < 0.08) {
          const childIdx = this.state.humans.length + 1;
          const childId = `human_${childIdx}`;
          // Child is born tabula rasa with NO inherited cultural knowledge or language!
          this.state.humans.push({
            id: childId,
            observerTag: `H-${String(childIdx).padStart(2, '0')}`,
            skinTone: this.rng.next() < 0.5 ? a.skinTone : b.skinTone,
            hairTone: this.rng.next() < 0.5 ? a.hairTone : b.hairTone,
            position: { x: (a.position.x + b.position.x) * 0.5, y: a.position.y, z: (a.position.z + b.position.z) * 0.5 },
            velocity: { x: 0, y: 0, z: 0 },
            heading: this.rng.range(0, Math.PI * 2),
            ageSeconds: 0,
            alive: true,
            causeOfDeath: null,
            traits: {
              curiosity: Number(Math.min(1, Math.max(0.25, (a.traits.curiosity + b.traits.curiosity) * 0.5 + this.rng.range(-0.12, 0.12))).toFixed(2)),
              learningRate: Number(Math.min(1, Math.max(0.3, (a.traits.learningRate + b.traits.learningRate) * 0.5 + this.rng.range(-0.1, 0.1))).toFixed(2)),
              perceptionRadius: Number(((a.traits.perceptionRadius + b.traits.perceptionRadius) * 0.5).toFixed(1)),
              strength: Number(Math.min(1, Math.max(0.4, (a.traits.strength + b.traits.strength) * 0.5 + this.rng.range(-0.1, 0.1))).toFixed(2)),
              metabolism: Number(((a.traits.metabolism + b.traits.metabolism) * 0.5).toFixed(2)),
              sociability: Number(((a.traits.sociability + b.traits.sociability) * 0.5).toFixed(2)),
            },
            drives: {
              health: 1,
              hunger: 0.25,
              thirst: 0.2,
              fatigue: 0.1,
              warmth: 0.55,
              pain: 0,
              fear: 0,
              curiosity: 0.75,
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
            socialBonds: { [a.id]: 0.5, [b.id]: 0.5 },
            gaitPhase: 0,
          });
          this.emitEvent({
            simSeconds: this.state.env.simSeconds,
            day: this.state.env.day,
            type: 'birth',
            subjectId: childId,
            description: `New human ${`H-${String(childIdx).padStart(2, '0')}`} born near ${a.observerTag} & ${b.observerTag} with zero innate cultural knowledge.`,
            position: { ...a.position },
          });
          return;
        }
      }
    }
  }

  step(rawDt: number): void {
    const dt = Math.min(0.1, Math.max(0.001, rawDt));

    updateEnvironment(this.state.env, dt, this.rng);
    stepFloraAndFires(this.state, dt, this.rng, this.emitEvent);
    stepAnimals(this.state, dt, this.rng, this.emitEvent);
    stepHumans(this.state, dt, this.rng, this.emitEvent);

    this.physics.step(
      dt,
      this.state.items,
      (x, z) => sampleGroundHeight(x, z, this.state.env.seed),
      WORLD_RADIUS,
    );

    this.reproCheckTimer += dt;
    if (this.reproCheckTimer >= 20) {
      this.reproCheckTimer = 0;
      this.checkHumanReproduction();
    }

    this.telemetryTimer += dt;
    if (this.telemetryTimer >= 5) {
      this.telemetryTimer = 0;
      this.recordTelemetrySample(this.state);
    }
  }
}
