import { Eye, EyeOff, Pause, Play } from 'lucide-react';
import { WorldState } from '../engine/types';

interface TopTelemetryBarProps {
  world: WorldState;
  paused: boolean;
  speed: number;
  hudHidden: boolean;
  onTogglePause: () => void;
  onSetSpeed: (s: number) => void;
  onToggleHud: () => void;
}

function formatClock(timeOfDay: number): string {
  const totalMinutes = Math.floor(timeOfDay * 24 * 60);
  const hh = Math.floor(totalMinutes / 60) % 24;
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function TopTelemetryBar({
  world,
  paused,
  speed,
  hudHidden,
  onTogglePause,
  onSetSpeed,
  onToggleHud,
}: TopTelemetryBarProps) {
  const aliveHumans = world.humans.filter((h) => h.alive);
  const youthAlive = aliveHumans.filter(
    (h) =>
      h.lifeStage === 'newborn' ||
      h.lifeStage === 'infant' ||
      h.lifeStage === 'child' ||
      h.lifeStage === 'juvenile',
  ).length;
  const animalsAlive = world.animals.filter((a) => a.alive).length;
  const { env } = world;

  return (
    <header className="pointer-events-auto fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-3 border-b border-slate-800 bg-[#0b0e17]/95 px-3 sm:px-4 py-2 text-slate-100">
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-sm font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
          Reality Engine
        </span>
        <div className="hidden md:flex items-center gap-2 text-xs font-mono text-slate-400 whitespace-nowrap">
          <span className="text-slate-200">
            Y{env.year} · D{env.day}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatClock(env.timeOfDay)}</span>
          <span aria-hidden="true">·</span>
          <span>{env.season}</span>
          <span aria-hidden="true">·</span>
          <span>{env.weather}</span>
          <span aria-hidden="true">·</span>
          <span className="text-amber-400">{env.ambientTempC.toFixed(1)} °C</span>
          <span aria-hidden="true">·</span>
          <span className="text-cyan-300">
            River {env.waterLevelY.toFixed(2)}m{env.waterFrozen ? ' Ice' : ''}
          </span>
        </div>
      </div>

      <div className="hidden xl:flex items-center gap-3 text-xs font-mono text-slate-400 whitespace-nowrap">
        <span>
          Humans <strong className="text-slate-100">{aliveHumans.length}</strong>
          {youthAlive > 0 ? <span className="text-cyan-300"> ({youthAlive}y)</span> : null}
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Wildlife <strong className="text-slate-100">{animalsAlive}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Carcasses <strong className="text-slate-200">{world.carcasses.length}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Fires <strong className="text-amber-400">{world.fires.length}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Disc <strong className="text-cyan-400">{world.everDiscoveredKeys.length}</strong>
          {world.lostKnowledgeKeys.length > 0 ? (
            <span className="text-rose-400"> / -{world.lostKnowledgeKeys.length}</span>
          ) : null}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onTogglePause}
          aria-label={paused ? 'Resume simulation' : 'Pause simulation'}
          className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-slate-900 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-100 hover:border-slate-500 hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          {paused ? <Play className="h-3.5 w-3.5 text-cyan-400" /> : <Pause className="h-3.5 w-3.5 text-amber-400" />}
          <span>{paused ? 'Resume' : 'Pause'}</span>
        </button>

        <div
          className="hidden sm:flex items-center rounded border border-slate-800 bg-slate-950 p-0.5"
          role="group"
          aria-label="Simulation speed"
        >
          {[0.5, 1, 2, 4, 8, 16].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onSetSpeed(s)}
              aria-label={`Set speed ${s}x`}
              className={`px-1.5 lg:px-2 py-1 text-xs font-mono rounded-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                speed === s ? 'bg-slate-800 text-amber-400 font-semibold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {s}x
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleHud}
          aria-label={hudHidden ? 'Show observer panels' : 'Hide observer panels'}
          className="inline-flex items-center gap-1.5 rounded border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          {hudHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{hudHidden ? 'Show HUD' : 'Hide HUD'}</span>
        </button>
      </div>
    </header>
  );
}
