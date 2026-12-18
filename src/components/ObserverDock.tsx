import { useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Download, RotateCcw, Save, Upload } from 'lucide-react';
import { TelemetrySample, WorldState } from '../engine/types';
import { CameraPreset, QualityConfig, QualityPreset, SelectionTarget } from '../renderer/WorldRenderer';

export type DockTab = 'overview' | 'humans' | 'ecosystem' | 'chronicle' | 'architecture';

interface ObserverDockProps {
  world: WorldState;
  collapsed: boolean;
  hasInspector: boolean;
  hasSavedSnapshot: boolean;
  persistenceNotice: string | null;
  quality: QualityConfig;
  onToggleCollapse: () => void;
  selected: SelectionTarget | null;
  onSelectEntity: (sel: SelectionTarget) => void;
  onCameraPreset: (preset: CameraPreset) => void;
  onResetSeed: (seed: number) => void;
  onSaveSnapshot: () => void;
  onRestoreSaved: () => void;
  onExportJson: () => void;
  onImportJson: (json: string) => void;
  onChangeQuality: (next: QualityConfig) => void;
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
    14,
    ...history.map((s) => Math.max(s.humansAlive, s.herbivoresAlive, s.predatorsAlive, s.totalKnownAffordances)),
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
      <div className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[11px] font-mono text-slate-400">
        <span>Longitudinal Dynamics</span>
        <div className="flex items-center gap-2.5">
          <span className="text-cyan-400">— Humans</span>
          <span className="text-emerald-400">— Herbivores</span>
          <span className="text-rose-400">— Predators</span>
          <span className="text-amber-400">-- Disc</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-24 w-full">
        <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke="#1e293b" strokeWidth="1" />
        <line x1={pad} y1={pad} x2={pad} y2={h - pad} stroke="#1e293b" strokeWidth="1" />
        <polyline fill="none" stroke="#34d399" strokeWidth="1.5" points={toPoints((s) => s.herbivoresAlive)} />
        <polyline fill="none" stroke="#fb7185" strokeWidth="1.5" points={toPoints((s) => s.predatorsAlive)} />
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
  hasSavedSnapshot,
  persistenceNotice,
  quality,
  onToggleCollapse,
  selected,
  onSelectEntity,
  onCameraPreset,
  onResetSeed,
  onSaveSnapshot,
  onRestoreSaved,
  onExportJson,
  onImportJson,
  onChangeQuality,
}: ObserverDockProps) {
  const [tab, setTab] = useState<DockTab>('overview');
  const [seedInput, setSeedInput] = useState<string>(String(world.env.seed));
  const [chronicleFilter, setChronicleFilter] = useState<'all' | 'discovery' | 'communication' | 'ecology' | 'mortality'>('all');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Mean hydrology telemetry
  const soilArr = world.hydrology.soilMoisture;
  let soilSum = 0;
  for (let i = 0; i < soilArr.length; i++) soilSum += soilArr[i];
  const meanSoilPct = soilArr.length > 0 ? Math.round((soilSum / soilArr.length) * 100) : 0;

  // Mortality summary by cause
  const deathCounts: Record<string, number> = {};
  for (const m of world.mortalityLedger) {
    deathCounts[m.cause] = (deathCounts[m.cause] ?? 0) + 1;
  }

  return (
    <section
      aria-label="Observer Console"
      className={`pointer-events-auto fixed bottom-3 z-20 transition-transform duration-150 ${
        hasInspector
          ? 'left-1/2 w-[95vw] -translate-x-1/2 md:left-4 md:translate-x-0 md:w-[min(820px,calc(100vw-420px))]'
          : 'left-1/2 w-[min(940px,95vw)] -translate-x-1/2'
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
                    tab === id ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>

            <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-slate-400">
              <span>Seed #{world.env.seed}</span>
              <span aria-hidden="true">·</span>
              <span>Schema v{world.schemaVersion}</span>
              <span aria-hidden="true">·</span>
              <span>Lost: {world.lostKnowledgeKeys.length}</span>
            </div>
          </div>

          <div className="mt-3 max-h-60 overflow-y-auto pr-1">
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

                  <div className="text-xs font-semibold text-slate-300 pt-1">Hydrology & Atmosphere</div>
                  <div className="grid grid-cols-3 gap-2 text-[11px] font-mono text-slate-400">
                    <div>Rain <span className="text-slate-200">{world.env.precipitationMmHr.toFixed(1)} mm/h</span></div>
                    <div>Soil <span className="text-cyan-300">{meanSoilPct}% moist</span></div>
                    <div>Runoff <span className="text-slate-200">{world.hydrology.lastRunoffTotalMm.toFixed(1)} mm</span></div>
                    <div>River <span className="text-cyan-300">{world.env.riverFlowMs.toFixed(2)} m/s</span></div>
                    <div>Wind <span className="text-slate-200">{world.env.windSpeedMs.toFixed(1)} m/s</span></div>
                    <div>Evap <span className="text-slate-200">{world.hydrology.lastEvapTotalMm.toFixed(1)} mm</span></div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-slate-300">Persistence, Seed & Render Quality</div>
                  <form onSubmit={handleApplySeed} className="flex flex-wrap items-center gap-1.5">
                    <label htmlFor="world-seed-input" className="sr-only">
                      World seed number
                    </label>
                    <input
                      id="world-seed-input"
                      type="number"
                      min={1}
                      value={seedInput}
                      onChange={(e) => setSeedInput(e.target.value)}
                      className="w-24 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-mono text-slate-100 focus:border-cyan-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-100 hover:border-slate-500 whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Load Seed</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextSeed = Math.floor(10000 + Math.random() * 89999);
                        setSeedInput(String(nextSeed));
                        onResetSeed(nextSeed);
                      }}
                      className="rounded border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-300 hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      Random
                    </button>
                  </form>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onSaveSnapshot}
                      className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-cyan-300 hover:border-cyan-500/60 whitespace-nowrap cursor-pointer"
                    >
                      <Save className="h-3 w-3" />
                      <span>Save</span>
                    </button>
                    <button
                      type="button"
                      disabled={!hasSavedSnapshot}
                      onClick={onRestoreSaved}
                      className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:border-slate-500 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                    >
                      Restore Saved
                    </button>
                    <button
                      type="button"
                      onClick={onExportJson}
                      className="inline-flex items-center gap-1 rounded border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-300 hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      <Download className="h-3 w-3" />
                      <span>Export JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-300 hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      <Upload className="h-3 w-3" />
                      <span>Import JSON</span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-300 pt-0.5">
                    <div className="flex items-center rounded border border-slate-800 bg-slate-950 p-0.5">
                      {(['low', 'medium', 'high'] as QualityPreset[]).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => onChangeQuality({ ...quality, preset: p })}
                          className={`px-2 py-0.5 rounded-sm capitalize cursor-pointer ${
                            quality.preset === p ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                    <label className="flex items-center gap-1.5">
                      <span className="text-slate-400">Draw {quality.drawDistance}m</span>
                      <input
                        type="range"
                        min={45}
                        max={135}
                        step={5}
                        value={quality.drawDistance}
                        onChange={(e) => onChangeQuality({ ...quality, drawDistance: Number(e.target.value) })}
                        className="w-16 accent-cyan-400"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={quality.showCarcasses}
                        onChange={(e) => onChangeQuality({ ...quality, showCarcasses: e.target.checked })}
                        className="accent-cyan-400"
                      />
                      <span className="text-slate-300">Carcasses</span>
                    </label>
                  </div>

                  {persistenceNotice && (
                    <p className="text-[11px] font-mono text-cyan-300">{persistenceNotice}</p>
                  )}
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
                        <span className="font-semibold text-slate-100">
                          {h.observerTag} · <span className="font-normal text-slate-400">G{h.generation} {h.lifeStage.replace(/_/g, ' ')}</span>
                        </span>
                        <span className={`font-mono ${h.alive ? 'text-cyan-400' : 'text-rose-400'}`}>
                          {h.alive ? `${Math.round(h.drives.health * 100)}% HP` : 'Deceased'}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] font-mono text-slate-400">
                        {h.bioAgeYears.toFixed(1)}y · {h.alive ? h.currentAction.replace(/_/g, ' ') : h.causeOfDeath} ·{' '}
                        {affCount} disc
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
                        {world.animals.filter((a) => a.alive && a.species === 'deer').length} /{' '}
                        {world.animals.filter((a) => a.alive && a.species === 'rabbit').length}
                      </span>
                    </div>
                    <div className="rounded border border-slate-800 bg-slate-900/60 px-2.5 py-2">
                      <span className="text-slate-400 block">Wolves / Birds</span>
                      <span className="text-sm font-semibold text-amber-400">
                        {world.animals.filter((a) => a.alive && a.species === 'wolf').length} /{' '}
                        {world.animals.filter((a) => a.alive && a.species === 'bird').length}
                      </span>
                    </div>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    Genealogy: {world.genealogy.length} humans · Recorded deaths:{' '}
                    {Object.entries(deathCounts)
                      .map(([k, v]) => `${k}:${v}`)
                      .join(' ') || 'none yet'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {world.animals.filter((a) => a.alive).slice(0, 12).map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => onSelectEntity({ type: 'animal', id: a.id })}
                        className="rounded border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] font-mono text-slate-300 hover:border-amber-500/60 cursor-pointer"
                      >
                        {a.species} ({a.lifeStage})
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
                  <p>
                    <strong className="text-slate-100">1. Single Authoritative Kernel:</strong> Fixed-step SI physics &
                    biology (<span className="font-mono text-cyan-400">240s/day</span>,{' '}
                    <span className="font-mono text-cyan-400">1.25 bio-yr/day</span>) decoupled from read-only Three.js
                    rendering.
                  </p>
                  <p>
                    <strong className="text-slate-100">2. Hydrology & Weather:</strong> 24×24 grid links rain to canopy
                    interception, infiltration, puddles, terrain runoff, river flow/level & fuel wetting.
                  </p>
                  <p>
                    <strong className="text-slate-100">3. Tabula Rasa & Bounded Minds:</strong> LOS-occluded vision,
                    hearing, wind-scent, 8 life stages, finite lifespans, zero inherited skills, and heritable DNA
                    recombination.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <p>
                    <strong className="text-slate-100">4. Ecology & Trophic Web:</strong> Wolves stalk, chase, bite, kill
                    prey or vulnerable humans into decomposing <span className="font-mono text-cyan-400">CarcassEntity</span>{' '}
                    remains that return nutrients.
                  </p>
                  <p>
                    <strong className="text-slate-100">5. Clean Licensing:</strong> MIT/Apache-2.0 stack only (Three.js,
                    Rapier, React). Zero GPL/no-license code reuse; full JSON v2 save/load snapshot persistence.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
