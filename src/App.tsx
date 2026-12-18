/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AgentInspector } from './components/AgentInspector';
import { ObserverDock } from './components/ObserverDock';
import { TopTelemetryBar } from './components/TopTelemetryBar';
import { RealitySimulation } from './engine/simulation';
import { WorldState } from './engine/types';
import { CameraPreset, SelectionTarget, WorldRenderer } from './renderer/WorldRenderer';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<RealitySimulation | null>(null);
  const rendererRef = useRef<WorldRenderer | null>(null);

  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [hudHidden, setHudHidden] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [selected, setSelected] = useState<SelectionTarget | null>(null);
  const [following, setFollowing] = useState(false);
  const [, setHudTick] = useState(0);
  const [webglError, setWebglError] = useState<string | null>(null);

  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const sim = new RealitySimulation(42071);
    simRef.current = sim;
    void sim.initPhysics();

    let worldRenderer: WorldRenderer;
    try {
      worldRenderer = new WorldRenderer(mount, (sel) => {
        setSelected(sel);
        setFollowing(false);
      });
      rendererRef.current = worldRenderer;
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Unable to initialize 3D WebGL context.');
      return;
    }

    const canvas = worldRenderer.getDomElement();
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL rendering context was lost. Reload to restore the 3D viewport.');
    };
    const onContextRestored = () => {
      setWebglError(null);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    let frameId = 0;
    let disposed = false;
    let lastWallMs = performance.now();
    let lastHudMs = 0;

    function afterDraw(cb: () => void) {
      const gl = worldRenderer.getDomElement().getContext('webgl2') as WebGL2RenderingContext | null;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const wallDt = Math.min(0.1, Math.max(0.004, (now - lastWallMs) / 1000));
      lastWallMs = now;

      if (!pausedRef.current) {
        const simBudget = wallDt * speedRef.current;
        const subSteps = Math.max(1, Math.ceil(simBudget / 0.05));
        const stepDt = simBudget / subSteps;
        for (let i = 0; i < subSteps; i++) {
          sim.step(stepDt);
        }
      }

      worldRenderer.syncAndRender(sim.state, wallDt);

      if (now - lastHudMs >= 200) {
        lastHudMs = now;
        setHudTick((t) => (t + 1) % 1000000);
      }

      if (worldRenderer.isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    // Initial render & start loop
    worldRenderer.syncAndRender(sim.state, 0.016);
    setHudTick(1);
    if (worldRenderer.isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === 'h' || e.key === 'H') {
        setHudHidden((h) => !h);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      worldRenderer.dispose();
      sim.physics.dispose();
    };
  }, []);

  const handleSelectEntity = useCallback((sel: SelectionTarget) => {
    setSelected(sel);
    setFollowing(true);
    if (window.innerWidth < 768) {
      setDockCollapsed(true);
    }
    rendererRef.current?.setSelected(sel);
    rendererRef.current?.setFollow(sel);
  }, []);

  const handleToggleFollow = useCallback(() => {
    if (!selected) return;
    setFollowing((prev) => {
      const next = !prev;
      rendererRef.current?.setFollow(next ? selected : null);
      return next;
    });
  }, [selected]);

  const handleCloseInspector = useCallback(() => {
    setSelected(null);
    setFollowing(false);
    rendererRef.current?.setSelected(null);
    rendererRef.current?.setFollow(null);
  }, []);

  const handleCameraPreset = useCallback((preset: CameraPreset) => {
    setFollowing(false);
    rendererRef.current?.setCameraPreset(preset);
  }, []);

  const handleResetSeed = useCallback((seed: number) => {
    const sim = simRef.current;
    if (!sim) return;
    setSelected(null);
    setFollowing(false);
    rendererRef.current?.setSelected(null);
    rendererRef.current?.setFollow(null);
    sim.reset(seed);
    void sim.initPhysics();
    setHudTick((t) => t + 1);
  }, []);

  const world: WorldState | null = simRef.current?.state ?? null;
  const humansAlive = world ? world.humans.filter((h) => h.alive).length : 0;

  return (
    <main
      className="relative h-screen w-screen overflow-hidden bg-[#0b0e17] select-none"
      data-paused={paused ? 'true' : 'false'}
      data-day={world?.env.day ?? 1}
      data-humans-alive={humansAlive}
      data-seed={world?.env.seed ?? 42071}
    >
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={canvasMountRef}
        data-testid="world-canvas-container"
        className="absolute inset-0 h-full w-full"
      />

      {webglError && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0b0e17] p-6 text-center">
          <div className="max-w-md rounded border border-slate-800 bg-slate-900 p-6">
            <h1 className="text-base font-semibold text-slate-100">3D Viewport Unavailable</h1>
            <p className="mt-2 text-sm text-slate-400">{webglError}</p>
          </div>
        </div>
      )}

      {world && (
        <>
          <TopTelemetryBar
            world={world}
            paused={paused}
            speed={speed}
            hudHidden={hudHidden}
            onTogglePause={() => setPaused((p) => !p)}
            onSetSpeed={(s) => setSpeed(s)}
            onToggleHud={() => setHudHidden((h) => !h)}
          />

          {!hudHidden && selected && (
            <AgentInspector
              world={world}
              selected={selected}
              following={following}
              dockExpanded={!dockCollapsed}
              onToggleFollow={handleToggleFollow}
              onClose={handleCloseInspector}
            />
          )}

          {!hudHidden && (
            <ObserverDock
              world={world}
              collapsed={dockCollapsed}
              hasInspector={selected !== null}
              onToggleCollapse={() => {
                setDockCollapsed((c) => {
                  const next = !c;
                  if (!next && window.innerWidth < 768) {
                    setSelected(null);
                    setFollowing(false);
                    rendererRef.current?.setSelected(null);
                    rendererRef.current?.setFollow(null);
                  }
                  return next;
                });
              }}
              selected={selected}
              onSelectEntity={handleSelectEntity}
              onCameraPreset={handleCameraPreset}
              onResetSeed={handleResetSeed}
            />
          )}
        </>
      )}
    </main>
  );
}
