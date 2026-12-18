import { SeededRNG } from './prng';
import {
  ChronicleEvent,
  HumanAgent,
  LearnedAffordance,
  ProtoSignalEntry,
  ReferentCategory,
  WorldState,
} from './types';

// Observer phonetic transcriptions of raw acoustic primitives (agents only know integer signalId 0..11)
export const ACOUSTIC_PHONETICS = [
  'kuh',
  'maa',
  'tii',
  'orr',
  'hak',
  'vuu',
  'nna',
  'zho',
  'paa',
  'rii',
  'ghu',
  'saa',
] as const;

export const HEARING_RADIUS = 13.5;
export const OBSERVATION_RADIUS = 11.0;

/**
 * Emits an unscripted vocal signal when an individual experiences a strong stimulus
 * (food discovery, pain/toxin, predator threat, sharp stone fracture, or fire warmth).
 * Nearby humans within hearing range form associative links and can imperfectly imitate
 * observed successful behaviors.
 */
export function emitVocalSignal(
  speaker: HumanAgent,
  referent: ReferentCategory,
  state: WorldState,
  rng: SeededRNG,
  emitEvent: (ev: Omit<ChronicleEvent, 'id'>) => void,
): void {
  // Check if speaker already associates a sound with this referent
  const existing = speaker.protoSignals
    .filter((s) => s.referent === referent)
    .sort((a, b) => b.associationStrength - a.associationStrength)[0];

  let signalId: number;
  if (existing && existing.associationStrength > 0.2) {
    signalId = existing.signalId;
    existing.associationStrength = Math.min(1, existing.associationStrength + 0.08);
    existing.exposures++;
  } else {
    signalId = rng.int(0, ACOUSTIC_PHONETICS.length - 1);
    speaker.protoSignals.push({
      signalId,
      phoneticHint: ACOUSTIC_PHONETICS[signalId],
      referent,
      associationStrength: 0.28,
      exposures: 1,
    });
  }

  const phoneticHint = ACOUSTIC_PHONETICS[signalId];
  speaker.lastVocalization = {
    signalId,
    phoneticHint,
    referent,
    simSeconds: state.env.simSeconds,
  };

  // Propagate to nearby listeners within acoustic range ONLY
  let sharedCount = 0;
  for (const listener of state.humans) {
    if (!listener.alive || listener.id === speaker.id) continue;
    const dist = Math.hypot(listener.position.x - speaker.position.x, listener.position.z - speaker.position.z);
    if (dist > HEARING_RADIUS) continue;

    // Strengthen social bond
    listener.socialBonds[speaker.id] = Math.min(1, (listener.socialBonds[speaker.id] ?? 0) + 0.06);
    speaker.socialBonds[listener.id] = Math.min(1, (speaker.socialBonds[listener.id] ?? 0) + 0.06);

    // If listener can also see the referent context (within observation radius), associate signalId -> referent
    if (dist <= OBSERVATION_RADIUS) {
      const match = listener.protoSignals.find((s) => s.signalId === signalId && s.referent === referent);
      const gain = 0.14 * listener.traits.learningRate;
      if (match) {
        match.associationStrength = Math.min(1, match.associationStrength + gain);
        match.exposures++;
        if (match.exposures === 3) {
          sharedCount++;
        }
      } else {
        listener.protoSignals.push({
          signalId,
          phoneticHint,
          referent,
          associationStrength: gain,
          exposures: 1,
        });
      }

      // Immediate behavioral response to alarm signal if listener has learned predator association
      const alarmAssoc = listener.protoSignals.find(
        (s) => s.signalId === signalId && s.referent === 'predator_danger' && s.associationStrength >= 0.4,
      );
      if (alarmAssoc) {
        listener.drives.fear = Math.min(1, listener.drives.fear + 0.35);
      }
    }
  }

  if (sharedCount > 0) {
    emitEvent({
      simSeconds: state.env.simSeconds,
      day: state.env.day,
      type: 'communication',
      subjectId: speaker.id,
      description: `${speaker.observerTag} and nearby peers reinforced proto-signal "${phoneticHint}" for ${referent.replace('_', ' ')}.`,
      position: { ...speaker.position },
    });
  }
}

/**
 * Observational / imitation knowledge transfer:
 * When an observer watches a peer perform a reinforced action nearby, they acquire
 * an uncertain, noisy hypothesis (never automatic mastery).
 */
export function transferObservation(
  actor: HumanAgent,
  affordance: LearnedAffordance,
  state: WorldState,
  rng: SeededRNG,
  emitEvent: (ev: Omit<ChronicleEvent, 'id'>) => void,
): void {
  if (affordance.confidence < 0.35) return;

  for (const observer of state.humans) {
    if (!observer.alive || observer.id === actor.id) continue;
    const dist = Math.hypot(observer.position.x - actor.position.x, observer.position.z - actor.position.z);
    if (dist > OBSERVATION_RADIUS) continue;

    // Imitation probability scales with observer's learning rate & sociability
    const pObserve = 0.35 + observer.traits.learningRate * 0.4;
    if (rng.next() > pObserve) continue;

    const existing = observer.affordances[affordance.key];
    const imitationFidelity = 0.38 + observer.traits.learningRate * 0.25;
    if (!existing) {
      observer.affordances[affordance.key] = {
        key: affordance.key,
        label: affordance.label,
        valence: affordance.valence * imitationFidelity,
        confidence: Math.min(0.45, affordance.confidence * imitationFidelity),
        trials: 1,
        lastReinforcedSimSec: state.env.simSeconds,
        source: 'observation',
      };
      observer.memories.unshift({
        id: `mem_obs_${Math.floor(state.env.simSeconds * 100)}_${observer.memories.length}`,
        simSeconds: state.env.simSeconds,
        summary: `Observed another human interacting with ${affordance.label}.`,
        category: 'social',
        valence: affordance.valence * 0.6,
        strength: 0.65,
        location: { ...actor.position },
      });
      if (observer.memories.length > 24) observer.memories.pop();

      emitEvent({
        simSeconds: state.env.simSeconds,
        day: state.env.day,
        type: 'communication',
        subjectId: observer.id,
        description: `${observer.observerTag} observed ${actor.observerTag} (${affordance.label}) and formed an imitation trace.`,
        position: { ...observer.position },
      });
    } else {
      existing.confidence = Math.min(0.95, existing.confidence + 0.08 * observer.traits.learningRate);
      existing.lastReinforcedSimSec = state.env.simSeconds;
    }
  }
}
