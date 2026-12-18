import { useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { TelemetrySample, WorldState } from '../engine/types';
import { CameraPreset, SelectionTarget } from '../renderer/WorldRenderer';

export type DockTab = 'overview' | 'humans' | 'ecosystem' | 'chronicle' | 'architecture';

interface ObserverDockProps {
  world: WorldState;
  collapsed: boolean;
  hasInspector: boolean;
  onToggleCollapse: () => void;
  selected: SelectionTarget | null;
  onSelectEntity: (sel: SelectionTarget) => void;
  onCameraPreset: (preset: CameraPreset) => void;
  onResetSeed: (seed: number) => void;
}

function EcosystemChart({ history }: { history: TelemetrySample[] }) {
  if (history.length < 2) {
    return (
      <div className="flex h-28 items-center justify-center rounded border border-slate-800 bg-slate-950/80 text-xs text-slate-500 font-mono">
        Collecting longitudinal population telemetry...
      </div>
    );
  }

  const w = 420;
  const h = 110;
  const pad = 12;
  const maxPop = Math.max(
    12,
    ...history.map((s) => Math.max(s.humansAlive, s.herbivoresAlive, s.totalKnownAffordances)),
  );

  const toPoints = (getter: (s: TelemetrySample) => number) =>
    history
      .map((s, i) => {
        const x = pad + (i / (history.length - 1)) * (w - pad * 2);
        const y = h - pad - (getter(s) / maxPop) * (h - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  return (
    <div className="rounded border border-slate-800 bg-slate-950/80 p-2">
      <div className="mb-1 flex items-center justify-between text-[11px] font-mono text-slate-400">
        <span>Longitudinal Dynamics</span>
        <div className="flex items-center gap-3">
          <span className="text-cyan-400">— Humans</span>
          <span className="text-emerald-400">— Herbivores</span>
          <span className="text-amber-400">-- Affordances</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-24 w-full">
        <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke="#1e293b" strokeWidth="1" />
        <line x1={pad} y1={pad} x2={pad} y2={h - pad} stroke="#1e293b" strokeWidth="1" />
        <polyline fill="none" stroke="#34d399" strokeWidth="1.5" points={toPoints((s) => s.herbivoresAlive)} />
        <polyline fill="none" stroke="#06b6d4" strokeWidth="2" points={toPoints((s) => s.humansAlive)} />
        <polyline
          fill="none"
          stroke="#f59e0b"
          strokeWidth="1.5"
          strokeDasharray="4 3"
          points={toPoints((s) => s.totalKnownAffordances)}
        />
      </svg>
    </div>
  );
}

export function ObserverDock({
  world,
  collapsed,
  hasInspector,
  onToggleCollapse,
  selected,
  onSelectEntity,
  onCameraPreset,
  onResetSeed,
}: ObserverDockProps) {
  const [tab, setTab] = useState<DockTab>('overview');
  const [seedInput, setSeedInput] = useState<string>(String(world.env.seed));
  const [chronicleFilter, setChronicleFilter] = useState<'all' | 'discovery' | 'communication' | 'ecology' | 'mortality'>('all');

  const filteredEvents = world.chronicle.filter((ev) => {
    if (chronicleFilter === 'all') return true;
    if (chronicleFilter === 'discovery') return ev.type === 'discovery' || ev.type === 'accident';
    if (chronicleFilter === 'mortality') return ev.type === 'mortality' || ev.type === 'knowledge_lost' || ev.type === 'birth';
    return ev.type === chronicleFilter;
  });

  const handleApplySeed = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(seedInput.trim(), 10);
    if (!Number.isNaN(parsed) && parsed > 0) {
      onResetSeed(parsed);
    }
  };

  return (
    <section
      aria-label="Observer Console"
      className={`pointer-events-auto fixed bottom-3 z-20 transition-transform duration-150 ${
        hasInspector
          ? 'left-1/2 w-[95vw] -translate-x-1/2 md:left-4 md:translate-x-0 md:w-[min(820px,calc(100vw-408px))]'
          : 'left-1/2 w-[min(920px,95vw)] -translate-x-1/2'
      }`}
    >
      <div className="flex justify-center">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          className="inline-flex items-center gap-1.5 rounded-t border border-b-0 border-slate-800 bg-[#0b0e17]/95 px-3 py-1 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
        >
          {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          <span>{collapsed ? 'Show Observer Dock' : 'Hide Controls'}</span>
        </button>
      </div>

      {!collapsed && (
        <div className="rounded border border-slate-800 bg-[#0b0e17]/95 p-3 text-slate-100 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
            <nav className="flex items-center gap-1 overflow-x-auto max-w-full pb-0.5" aria-label="Observer sections">
              {(
                [
                  ['overview', 'Overview'],
                  ['humans', 'Humans'],
                  ['ecosystem', 'Ecosystem'],
                  ['chronicle', 'Chronicle'],
                  ['architecture', 'Architecture Audit'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    tab === id
                      ? 'bg-slate-800 text-cyan-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>

            <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-slate-400">
              <span>Seed #{world.env.seed}</span>
              <span aria-hidden="true">·</span>
              <span>Lost Knowledge: {world.lostKnowledgeKeys.length}</span>
            </div>
          </div>

          <div className="mt-3 max-h-56 overflow-y-auto pr-1">
            {tab === 'overview' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-slate-300">Camera Vantage Points</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['overview', 'Valley Overview'],
                        ['clearing', 'Forest Clearing'],
                        ['river', 'River & Pond'],
                        ['ridge', 'Northern Cave Ridge'],
                      ] as const
                    ).map(([preset, label]) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onCameraPreset(preset)}
                        className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 hover:border-cyan-500/60 hover:text-white whitespace-nowrap cursor-pointer"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Pure non-intervention mode: humans begin with zero language, tools, fire, or cultural rules. Click any human or animal in the 3D scene to inspect their private sensory memory and emergent discoveries.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-slate-300">Reproducible World Seed</div>
                  <form onSubmit={handleApplySeed} className="flex items-center gap-2">
                    <label htmlFor="world-seed-input" className="sr-only">
                      World seed number
                    </label>
                    <input
                      id="world-seed-input"
                      type="number"
                      min={1}
                      value={seedInput}
                      onChange={(e) => setSeedInput(e.target.value)}
                      className="w-32 rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:border-cyan-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-100 hover:border-slate-500 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Load Seed</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextSeed = Math.floor(10000 + Math.random() * 89999);
                        setSeedInput(String(nextSeed));
                        onResetSeed(nextSeed);
                      }}
                      className="rounded border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      Randomize
                    </button>
                  </form>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-xs font-mono text-slate-400">
                    <div>
                      Rain <span className="text-slate-200">{Math.round(world.env.rainIntensity * 100)}%</span>
                    </div>
                    <div>
                      Wind <span className="text-slate-200">{world.env.windSpeedMs.toFixed(1)} m/s</span>
                    </div>
                    <div>
                      Solar <span className="text-slate-200">{Math.round(world.env.solarIntensity * 100)}%</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === 'humans' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {world.humans.map((h) => {
                  const isSel = selected?.type === 'human' && selected.id === h.id;
                  const affCount = Object.keys(h.affordances).length;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => onSelectEntity({ type: 'human', id: h.id })}
                      className={`flex flex-col items-start rounded border p-2.5 text-left transition-colors cursor-pointer ${
                        isSel
                          ? 'border-cyan-500 bg-cyan-500/10'
                          : 'border-slate-800 bg-slate-900/60 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between text-xs">
                        <span className="font-semibold text-slate-100">{h.observerTag}</span>
                        <span className={`font-mono ${h.alive ? 'text-cyan-400' : 'text-rose-400'}`}>
                          {h.alive ? `${Math.round(h.drives.health * 100)}% HP` : 'Deceased'}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] font-mono text-slate-400">
                        {h.alive ? h.currentAction.replace(/_/g, ' ') : h.causeOfDeath} · {affCount} disc · {h.protoSignals.length} sig
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {tab === 'ecosystem' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <EcosystemChart history={world.telemetryHistory} />
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                    <div className="rounded border border-slate-800 bg-slate-900/60 px-2.5 py-2">
                      <span className="text-slate-400 block">Deer / Rabbits</span>
                      <span className="text-sm font-semibold text-emerald-400">
                        {world.animals.filter((a) => a.species === 'deer').length} / {world.animals.filter((a) => a.species === 'rabbit').length}
                      </span>
                    </div>
                    <div className="rounded border border-slate-800 bg-slate-900/60 px-2.5 py-2">
                      <span className="text-slate-400 block">Wolves / Birds</span>
                      <span className="text-sm font-semibold text-amber-400">
                        {world.animals.filter((a) => a.species === 'wolf').length} / {world.animals.filter((a) => a.species === 'bird').length}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {world.animals.slice(0, 12).map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => onSelectEntity({ type: 'animal', id: a.id })}
                        className="rounded border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] font-mono text-slate-300 hover:border-amber-500/60 cursor-pointer"
                      >
                        {a.species} ({a.behavior})
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'chronicle' && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', 'All Events'],
                      ['discovery', 'Discoveries & Accidents'],
                      ['communication', 'Signals & Imitation'],
                      ['ecology', 'Ecology & Fires'],
                      ['mortality', 'Births, Deaths & Loss'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setChronicleFilter(id)}
                      className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                        chronicleFilter === id ? 'bg-slate-800 text-amber-300' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <ul className="space-y-1">
                  {filteredEvents.slice(0, 30).map((ev) => (
                    <li key={ev.id} className="flex items-baseline gap-2 text-xs text-slate-300">
                      <span className="font-mono text-[11px] text-slate-500 shrink-0">D{ev.day}</span>
                      <span className="text-slate-200">{ev.description}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {tab === 'architecture' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-300 leading-relaxed">
                <div className="space-y-1.5">
                  <p><strong className="text-slate-100">1. Existing Template & Engine Decoupling:</strong> Vite 8, React 19, Tailwind v4, and TypeScript 7 shell reused; all simulation logic resides in pure headless modules (<span className="font-mono text-cyan-400">src/engine/</span>) separate from Three.js.</p>
                  <p><strong className="text-slate-100">2. Repository & Physics Selection:</strong> Rapier 3D (<span className="font-mono text-cyan-400">@dimforge/rapier3d-compat</span>) runs real rigid-body dynamics; CYMONIA-style private memory graphs and Ecosystem-Simulator trophic loops are adapted cleanly under MIT-compatible TypeScript without wholesale repo merges or non-commercial ACL code.</p>
                  <p><strong className="text-slate-100">3. Tabula Rasa Human Mind:</strong> Agents hold zero LLMs, zero tech trees, and zero shared memory. Decisions arise from biological drives + sensory horizon + episodic trial-and-error reinforcement.</p>
                </div>
                <div className="space-y-1.5">
                  <p><strong className="text-slate-100">4. Physical Discovery & Knowledge Loss:</strong> Stone knapping depends on real impact energy vs. brittleness/hardness; friction ignition depends on normal force, speed, and rain cooling. Knowledge dies with the last knower.</p>
                  <p><strong className="text-slate-100">5. Browser & Android Efficiency:</strong> Instanced/shared geometries, zero-GC render loop, WebAssembly Rapier stepping, and adaptive pixel-ratio / software-WebGL pacing ensure smooth execution across desktop and mobile Android browsers.</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
