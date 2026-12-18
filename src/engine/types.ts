export type Season = 'Spring' | 'Summer' | 'Autumn' | 'Winter';

export type WeatherType = 'Clear' | 'Overcast' | 'Rain' | 'Storm';

export type MaterialKind =
  | 'flint_nodule'
  | 'granite_cobble'
  | 'sandstone'
  | 'sharp_flake'
  | 'dry_stick'
  | 'dry_tinder'
  | 'wood_log'
  | 'berry_cluster'
  | 'edible_root'
  | 'toxic_mushroom'
  | 'bone_shard'
  | 'raw_meat';

export interface MaterialPhysicsSpec {
  kind: MaterialKind;
  label: string;
  massKg: number;
  hardness: number; // 0..1
  brittleness: number; // 0..1 (fracture likelihood under high impulse)
  flammability: number; // 0..1
  ignitionTempC: number;
  nutrition: number; // 0..1
  hydration: number; // 0..1
  toxicity: number; // 0..1
  cuttingEfficiency: number; // 0..1
  radius: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface WorldItem {
  id: string;
  kind: MaterialKind;
  position: Vec3;
  velocity: Vec3;
  temperatureC: number;
  condition: number; // 0..1
  carriedById: string | null;
  ageSeconds: number;
}

export type FloraKind = 'oak_tree' | 'pine_tree' | 'berry_bush' | 'nightshade_patch' | 'root_clump' | 'tall_grass';

export interface FloraEntity {
  id: string;
  kind: FloraKind;
  position: Vec3;
  scale: number;
  biomass: number; // 0..1
  fruitCount: number;
  maxFruit: number;
  growthRate: number;
  regrowTimer: number;
}

export interface HearthFire {
  id: string;
  position: Vec3;
  fuelSeconds: number;
  maxFuelSeconds: number;
  intensity: number; // 0..1
  temperatureC: number;
  createdAtSimSeconds: number;
  creatorId: string | null;
}

export type AnimalSpecies = 'deer' | 'rabbit' | 'wolf' | 'bird';

export type AnimalDiet = 'herbivore' | 'carnivore' | 'insectivore';

export type AnimalBehavior =
  | 'grazing'
  | 'drinking'
  | 'roaming'
  | 'fleeing'
  | 'stalking'
  | 'hunting'
  | 'resting'
  | 'perching';

export interface AnimalAgent {
  id: string;
  species: AnimalSpecies;
  diet: AnimalDiet;
  position: Vec3;
  velocity: Vec3;
  heading: number;
  health: number; // 0..1
  hunger: number; // 0..1 (1 = starving)
  thirst: number; // 0..1 (1 = dehydrated)
  energy: number; // 0..1
  fear: number; // 0..1
  ageSeconds: number;
  reproCooldown: number;
  behavior: AnimalBehavior;
  targetPos: Vec3 | null;
  targetEntityId: string | null;
  alive: boolean;
}

export type HumanActionType =
  | 'wandering'
  | 'foraging'
  | 'approaching'
  | 'drinking'
  | 'eating'
  | 'picking_up'
  | 'striking_stones'
  | 'rubbing_sticks'
  | 'warming_at_fire'
  | 'resting'
  | 'fleeing'
  | 'observing_peer'
  | 'vocalizing';

export interface BiologicalTraits {
  curiosity: number; // 0.2..1.0
  learningRate: number; // 0.3..1.0
  perceptionRadius: number; // 10..20 meters
  strength: number; // 0.4..1.0
  metabolism: number; // 0.8..1.2
  sociability: number; // 0.2..1.0
}

export interface BiologicalDrives {
  health: number; // 0..1
  hunger: number; // 0..1 (0 = full, 1 = starving)
  thirst: number; // 0..1 (0 = hydrated, 1 = dehydrated)
  fatigue: number; // 0..1 (0 = rested, 1 = exhausted)
  warmth: number; // 0..1 (0.5 = comfortable, <0.25 = hypothermic, >0.85 = overheated)
  pain: number; // 0..1
  fear: number; // 0..1
  curiosity: number; // 0..1
}

export type DiscoveryTargetKey =
  | `eat:${MaterialKind}`
  | `drink:water`
  | `strike:${MaterialKind}+${MaterialKind}`
  | `rub:dry_stick+dry_tinder`
  | `use_sharp:sharp_flake`
  | `approach:hearth_fire`
  | `avoid:wolf`;

export interface LearnedAffordance {
  key: DiscoveryTargetKey;
  label: string;
  valence: number; // -1 (harmful) to +1 (beneficial)
  confidence: number; // 0..1
  trials: number;
  lastReinforcedSimSec: number;
  source: 'direct_experience' | 'observation' | 'imitation';
}

export interface EpisodicMemory {
  id: string;
  simSeconds: number;
  summary: string;
  category: 'nutrition' | 'toxicity' | 'physics' | 'thermal' | 'hazard' | 'social';
  valence: number; // -1..+1
  strength: number; // 0..1 (decays if not reinforced)
  location: Vec3;
}

export type ReferentCategory =
  | 'edible_food'
  | 'toxic_hazard'
  | 'water_source'
  | 'sharp_tool'
  | 'warmth_fire'
  | 'predator_danger';

export interface ProtoSignalEntry {
  signalId: number; // 0..15 acoustic pattern
  phoneticHint: string; // observer-only phonetic transcription (e.g. "kuh", "maa")
  referent: ReferentCategory;
  associationStrength: number; // 0..1
  exposures: number;
}

export interface HumanAgent {
  id: string;
  observerTag: string; // observer tracking label H-01..H-N (humans have no names)
  skinTone: string;
  hairTone: string;
  position: Vec3;
  velocity: Vec3;
  heading: number;
  ageSeconds: number;
  alive: boolean;
  causeOfDeath: string | null;
  traits: BiologicalTraits;
  drives: BiologicalDrives;
  bodyTempC: number;
  carriedItemId: string | null;
  secondaryItemId: string | null;
  currentAction: HumanActionType;
  actionTimer: number;
  actionTargetPos: Vec3 | null;
  actionTargetId: string | null;
  lastVocalization: {
    signalId: number;
    phoneticHint: string;
    referent: ReferentCategory;
    simSeconds: number;
  } | null;
  memories: EpisodicMemory[];
  affordances: Record<string, LearnedAffordance>;
  protoSignals: ProtoSignalEntry[];
  perceivedEntityIds: string[];
  discoveriesMade: number;
  socialBonds: Record<string, number>; // peerId -> familiarity 0..1
  gaitPhase: number;
}

export interface ChronicleEvent {
  id: string;
  simSeconds: number;
  day: number;
  type: 'discovery' | 'accident' | 'communication' | 'ecology' | 'mortality' | 'knowledge_lost' | 'birth';
  subjectId: string;
  description: string;
  position: Vec3;
}

export interface TelemetrySample {
  simSeconds: number;
  day: number;
  humansAlive: number;
  herbivoresAlive: number;
  predatorsAlive: number;
  activeFires: number;
  totalKnownAffordances: number;
  sharedSignalsCount: number;
  ambientTempC: number;
  floraBiomassPct: number;
}

export interface EnvironmentState {
  seed: number;
  simSeconds: number;
  day: number;
  timeOfDay: number; // 0..1 (0.25 = sunrise, 0.5 = noon, 0.75 = sunset)
  season: Season;
  weather: WeatherType;
  rainIntensity: number; // 0..1
  windSpeedMs: number;
  windAngleRad: number;
  ambientTempC: number;
  solarIntensity: number; // 0..1
  waterLevelY: number;
}

export interface WorldState {
  env: EnvironmentState;
  humans: HumanAgent[];
  animals: AnimalAgent[];
  flora: FloraEntity[];
  items: WorldItem[];
  fires: HearthFire[];
  chronicle: ChronicleEvent[];
  telemetryHistory: TelemetrySample[];
  everDiscoveredKeys: string[];
  lostKnowledgeKeys: string[];
}
