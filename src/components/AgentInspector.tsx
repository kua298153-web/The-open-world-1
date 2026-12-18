import { Crosshair, X } from 'lucide-react';
import { MATERIAL_SPECS } from '../engine/physics';
import { AnimalAgent, HumanAgent, WorldState } from '../engine/types';
import { SelectionTarget } from '../renderer/WorldRenderer';

interface AgentInspectorProps {
  world: WorldState;
  selected: SelectionTarget;
  following: boolean;
  dockExpanded?: boolean;
  onToggleFollow: () => void;
  onClose: () => void;
}

function DriveBar({
  label,
  value,
  warnHigh = false,
  warnLow = false,
}: {
  label: string;
  value: number;
  warnHigh?: boolean;
  warnLow?: boolean;
}) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  const danger = (warnHigh && pct >= 70) || (warnLow && pct <= 30);
  const barColor = danger ? 'bg-rose-500' : pct >= 55 && warnHigh ? 'bg-amber-500' : 'bg-cyan-500';
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <span className={`font-mono ${danger ? 'text-rose-400' : 'text-slate-200'}`}>{pct}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-800">
        <div className={`h-full ${barColor} transition-all duration-150`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function AgentInspector({
  world,
  selected,
  following,
  dockExpanded = false,
  onToggleFollow,
  onClose,
}: AgentInspectorProps) {
  const human: HumanAgent | undefined =
    selected.type === 'human' ? world.humans.find((h) => h.id === selected.id) : undefined;
  const animal: AnimalAgent | undefined =
    selected.type === 'animal' ? world.animals.find((a) => a.id === selected.id) : undefined;

  if (!human && !animal) return null;

  if (animal) {
    return (
      <aside
        aria-label="Animal Inspector"
        className={`${dockExpanded ? 'hidden md:block ' : ''}pointer-events-auto fixed top-14 right-3 z-20 w-[min(340px,94vw)] max-h-[calc(100vh-116px)] md:max-h-[calc(100vh-74px)] overflow-y-auto rounded border border-slate-800 bg-[#0b0e17]/95 p-4 text-slate-100 shadow-lg`}
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h2 className="text-sm font-semibold capitalize text-slate-100">
              {animal.species} · <span className="font-mono text-xs text-slate-400">{animal.id}</span>
            </h2>
            <p className="text-xs text-slate-400 capitalize">
              {animal.sex} · {animal.lifeStage} · {animal.behavior.replace(/_/g, ' ')}
              {animal.huntStage !== 'none' ? ` (${animal.huntStage})` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {animal.alive && (
              <button
                type="button"
                onClick={onToggleFollow}
                aria-label={following ? 'Stop following animal' : 'Follow animal'}
                className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  following
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                }`}
              >
                <Crosshair className="h-3.5 w-3.5" />
                <span>{following ? 'Following' : 'Follow'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspector"
              className="rounded border border-slate-800 p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-3 space-y-2.5">
          <div className="flex flex-wrap gap-2 text-[11px] font-mono text-slate-400">
            <span>Scale {(animal.bodyScale * 100).toFixed(0)}%</span>
            <span>·</span>
            <span>{animal.alive ? `Age ${Math.round(animal.ageSeconds)}s` : `Dead (${animal.causeOfDeath})`}</span>
            {animal.pregnant && <span className="text-emerald-400">· Pregnant</span>}
            {animal.bleedingRate > 0 && <span className="text-rose-400">· Bleeding</span>}
          </div>
          <DriveBar label="Health" value={animal.health} warnLow />
          <DriveBar label="Hunger" value={animal.hunger} warnHigh />
          <DriveBar label="Thirst" value={animal.thirst} warnHigh />
          <DriveBar label="Energy" value={animal.energy} warnLow />
          <DriveBar label="Fear" value={animal.fear} warnHigh />
          {animal.injuryLevel > 0.02 && <DriveBar label="Injury" value={animal.injuryLevel} warnHigh />}
        </div>
      </aside>
    );
  }

  if (!human) return null;

  const carried = human.carriedItemId ? world.items.find((i) => i.id === human.carriedItemId) : null;
  const affordances = Object.values(human.affordances).sort((a, b) => b.confidence - a.confidence);
  const signals = [...human.protoSignals].sort((a, b) => b.associationStrength - a.associationStrength);

  return (
    <aside
      aria-label="Human Mind Inspector"
      className={`${dockExpanded ? 'hidden md:block ' : ''}pointer-events-auto fixed top-14 right-3 z-20 w-[min(385px,94vw)] max-h-[calc(100vh-116px)] md:max-h-[calc(100vh-74px)] overflow-y-auto rounded border border-slate-800 bg-[#0b0e17]/95 p-4 text-slate-100 shadow-lg`}
    >
      <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Subject {human.observerTag}{' '}
            <span className="font-mono text-xs font-normal text-slate-400">
              · {human.sex} · Gen {human.generation}
            </span>
          </h2>
          <p className="text-xs text-slate-400 font-mono mt-0.5 capitalize">
            {human.lifeStage.replace(/_/g, ' ')} ({human.bioAgeYears.toFixed(1)}y / {human.maxLifespanYears}y)
          </p>
          <p className="text-xs text-slate-400 font-mono mt-0.5">
            {human.alive ? human.currentAction.replace(/_/g, ' ') : `Deceased (${human.causeOfDeath})`} ·{' '}
            {human.bodyTempC.toFixed(1)} °C · {human.inShelter ? 'Sheltered' : 'Exposed'}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {human.alive && (
            <button
              type="button"
              onClick={onToggleFollow}
              aria-label={following ? 'Stop following human' : 'Follow human'}
              className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                following
                  ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-300'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>{following ? 'Following' : 'Follow'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="rounded border border-slate-800 p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Lineage & Dependency */}
      <section className="mt-2.5 border-b border-slate-800 pb-2.5 text-[11px] font-mono text-slate-400 space-y-1">
        <div>
          Parents: <span className="text-slate-200">{human.parentIds ? human.parentIds.join(' & ') : 'Founders'}</span> ·
          Offspring: <span className="text-slate-200">{human.offspringIds.length}</span>
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <span>Body {(human.bodyScale * 100).toFixed(0)}%</span>
          {human.caregiverId && <span className="text-cyan-300">Caregiver: {human.caregiverId}</span>}
          {human.pregnant && (
            <span className="text-emerald-400">Pregnant ({Math.round(human.gestationProgress * 100)}%)</span>
          )}
          {human.fearResponse !== 'none' && (
            <span className="text-rose-400">Fear: {human.fearResponse.replace(/_/g, ' ')}</span>
          )}
        </div>
      </section>

      {/* Biological Drives */}
      <section className="mt-3 space-y-2 border-b border-slate-800 pb-3">
        <h3 className="text-xs font-semibold text-slate-300">Biological Drives</h3>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <DriveBar label="Health" value={human.drives.health} warnLow />
          <DriveBar label="Warmth" value={human.drives.warmth} warnLow />
          <DriveBar label="Hunger" value={human.drives.hunger} warnHigh />
          <DriveBar label="Thirst" value={human.drives.thirst} warnHigh />
          <DriveBar label="Sleep" value={human.drives.sleepPressure} warnHigh />
          <DriveBar label="Fatigue" value={human.drives.fatigue} warnHigh />
          <DriveBar label="Fear" value={human.drives.fear} warnHigh />
          <DriveBar label="Pain" value={human.drives.pain} warnHigh />
          <DriveBar label="Stress" value={human.drives.stress} warnHigh />
          <DriveBar label="Grief" value={human.drives.grief} warnHigh />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-slate-400 font-mono">
          <span>Carry: {carried ? MATERIAL_SPECS[carried.kind].label : 'Empty hands'}</span>
          <span>·</span>
          <span>Sensed: {human.perceivedEntityIds.length}</span>
          <span>·</span>
          <span>Wetness {Math.round(human.condition.wetness * 100)}%</span>
          {human.condition.infectionSeverity > 0.02 && (
            <span className="text-rose-400">· Infection {Math.round(human.condition.infectionSeverity * 100)}%</span>
          )}
        </div>
        {human.condition.injuries.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {human.condition.injuries.map((inj) => (
              <span
                key={inj.id}
                className={`rounded border px-1.5 py-0.5 text-[10px] font-mono ${
                  inj.infected
                    ? 'border-rose-500/50 bg-rose-500/15 text-rose-300'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                }`}
              >
                {inj.kind.replace(/_/g, ' ')} {inj.infected ? '(infected)' : ''}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Heritable Biological Genome (distinct from learned culture) */}
      <section className="mt-3 border-b border-slate-800 pb-3">
        <div className="flex items-center justify-between mb-1.5">
          <h3 className="text-xs font-semibold text-slate-300">Heritable Genome</h3>
          <span className="text-[10px] font-mono text-slate-500">DNA only (no culture)</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono text-slate-400">
          <div>Curiosity <span className="text-slate-200">{Math.round(human.genes.curiosity * 100)}%</span></div>
          <div>Plasticity <span className="text-slate-200">{Math.round(human.genes.learningPlasticity * 100)}%</span></div>
          <div>Strength <span className="text-slate-200">{Math.round(human.genes.strength * 100)}%</span></div>
          <div>Cold Tol <span className="text-slate-200">{Math.round(human.genes.coldTolerance * 100)}%</span></div>
          <div>Immune <span className="text-slate-200">{Math.round(human.genes.immuneResilience * 100)}%</span></div>
          <div>Acuity <span className="text-slate-200">{human.genes.sensoryAcuity.toFixed(2)}x</span></div>
        </div>
      </section>

      {/* Private Discovered Affordances */}
      <section className="mt-3 border-b border-slate-800 pb-3">
        <div className="flex items-center justify-between mb-1.5">
          <h3 className="text-xs font-semibold text-slate-300">Private Discoveries</h3>
          <span className="text-xs font-mono text-slate-400">{affordances.length} retained</span>
        </div>
        {affordances.length === 0 ? (
          <p className="text-xs text-slate-500">No experiential discoveries retained yet.</p>
        ) : (
          <ul className="space-y-1.5">
            {affordances.map((aff) => (
              <li key={aff.key} className="rounded border border-slate-800/80 bg-slate-900/60 px-2.5 py-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-200 truncate">{aff.label}</span>
                  <span className={`font-mono shrink-0 ${aff.valence >= 0 ? 'text-cyan-400' : 'text-rose-400'}`}>
                    {Math.round(aff.confidence * 100)}% conf
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] font-mono text-slate-400">
                  {aff.provenance.replace(/_/g, ' ')} · origin {aff.originAgentId} · {aff.trials} trial
                  {aff.trials === 1 ? '' : 's'}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Emergent Proto-Signals */}
      <section className="mt-3 border-b border-slate-800 pb-3">
        <div className="flex items-center justify-between mb-1.5">
          <h3 className="text-xs font-semibold text-slate-300">Emergent Acoustic Signals</h3>
          <span className="text-xs font-mono text-slate-400">{signals.length} mapped</span>
        </div>
        {signals.length === 0 ? (
          <p className="text-xs text-slate-500">No vocal associations formed yet.</p>
        ) : (
          <div className="space-y-1">
            {signals.slice(0, 6).map((sig, idx) => (
              <div key={`${sig.signalId}_${sig.referent}_${idx}`} className="flex items-center justify-between text-xs font-mono">
                <span className="text-amber-300">
                  "{sig.phoneticHint}" → {sig.referent.replace(/_/g, ' ')}
                </span>
                <span className="text-slate-400">{Math.round(sig.associationStrength * 100)}%</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Private Episodic Memories */}
      <section className="mt-3">
        <h3 className="text-xs font-semibold text-slate-300 mb-1.5">Recent Episodic Memories</h3>
        {human.memories.length === 0 ? (
          <p className="text-xs text-slate-500">Blank memory slate.</p>
        ) : (
          <ul className="space-y-1.5">
            {human.memories.slice(0, 6).map((mem) => (
              <li key={mem.id} className="text-xs text-slate-300 leading-snug">
                <span className={`font-mono mr-1.5 ${mem.valence >= 0 ? 'text-cyan-400' : 'text-rose-400'}`}>
                  {mem.valence >= 0 ? '+' : '-'}
                </span>
                {mem.summary}
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}
