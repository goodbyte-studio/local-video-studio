import React, { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, PlusCircle, RotateCcw } from 'lucide-react';
import {
  MATH_LAB_MODULES,
  MathLabModuleId,
  MathLabParams,
  renderMathLabFrame,
} from '../engine/mathLab';
import { GlobalStyleConfig } from '../engine/stylePresets';

interface MathLabViewProps {
  globalStyle: GlobalStyleConfig;
  onSendSceneToStudio: (title: string, code: string, narration: string) => void;
}

export const MathLabView: React.FC<MathLabViewProps> = ({
  globalStyle,
  onSendSceneToStudio,
}) => {
  const [activeId, setActiveId] = useState<MathLabModuleId>('surface3d');
  const [playing, setPlaying] = useState(true);
  const [paramsByMod, setParamsByMod] = useState<Record<MathLabModuleId, MathLabParams>>(() => {
    const init = {} as Record<MathLabModuleId, MathLabParams>;
    for (const m of MATH_LAB_MODULES) {
      init[m.id] = { p1: m.p1.default, p2: m.p2.default, p3: m.p3.default, mode: 0 };
    }
    return init;
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeRef = useRef(0);
  const playingRef = useRef(playing);
  const activeIdRef = useRef(activeId);
  const paramsRef = useRef(paramsByMod);
  const styleRef = useRef(globalStyle);

  playingRef.current = playing;
  activeIdRef.current = activeId;
  paramsRef.current = paramsByMod;
  styleRef.current = globalStyle;

  const activeMod = MATH_LAB_MODULES.find((m) => m.id === activeId) ?? MATH_LAB_MODULES[0];
  const currentParams = paramsByMod[activeId];

  useEffect(() => {
    let rafId = 0;
    let lastTs: number | null = null;

    const tick = (ts: number) => {
      if (lastTs === null) lastTs = ts;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      if (playingRef.current) {
        timeRef.current += dt;
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderMathLabFrame(
            ctx,
            canvas.width,
            canvas.height,
            activeIdRef.current,
            paramsRef.current[activeIdRef.current],
            timeRef.current,
            styleRef.current
          );
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const updateParam = (patch: Partial<MathLabParams>) => {
    setParamsByMod((prev) => ({
      ...prev,
      [activeId]: { ...prev[activeId], ...patch },
    }));
  };

  const handleResetParams = () => {
    timeRef.current = 0;
    updateParam({
      p1: activeMod.p1.default,
      p2: activeMod.p2.default,
      p3: activeMod.p3.default,
      mode: 0,
    });
  };

  const handleSnapshotPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.download = `mathlab-${activeMod.id}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  };

  const handleSendToStudio = () => {
    const script = activeMod.toManimScript(currentParams);
    onSendSceneToStudio(activeMod.name, script, activeMod.summary);
  };

  return (
    <div className="mx-auto grid max-w-[1520px] grid-cols-1 gap-6 px-6 py-5 lg:grid-cols-12">
      {/* Left Interactive Canvas */}
      <section className="flex flex-col gap-4 lg:col-span-8">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-white">
              {activeMod.name}
            </h1>
            <div className="mt-0.5 font-mono text-xs text-[#9CDCEB]">{activeMod.formula}</div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{playing ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              onClick={handleSnapshotPng}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Snapshot PNG</span>
            </button>
            <button
              type="button"
              onClick={handleSendToStudio}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#58C4DD] px-3.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-[#9CDCEB]"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Add to Studio Timeline</span>
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#05070D] p-2">
          <canvas
            ref={canvasRef}
            width={1280}
            height={720}
            className="block aspect-video w-full rounded-lg border border-slate-900 bg-black"
          />
        </div>

        <p className="text-sm leading-relaxed text-slate-400">{activeMod.summary}</p>
      </section>

      {/* Right Lab Selector & Live Parameter Controls */}
      <aside className="flex flex-col gap-5 lg:col-span-4">
        <div className="rounded-xl border border-slate-800/90 bg-[#101521] p-4">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-slate-100">Mathematical Lab Modules</h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {MATH_LAB_MODULES.length} engines
            </span>
          </div>
          <div className="flex flex-col gap-1">
            {MATH_LAB_MODULES.map((m) => {
              const selected = m.id === activeId;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setActiveId(m.id);
                    timeRef.current = 0;
                  }}
                  className={`flex flex-col rounded-lg px-3 py-2 text-left transition-colors ${
                    selected
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-300 hover:bg-slate-800/50 hover:text-white'
                  }`}
                >
                  <span className="text-xs font-medium">{m.name}</span>
                  <span className="truncate font-mono text-[11px] text-slate-400">{m.formula}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Sliders */}
        <div className="flex flex-col gap-4 rounded-xl border border-slate-800/90 bg-[#101521] p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">Live Parameters</h2>
            <button
              type="button"
              onClick={handleResetParams}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          </div>

          {activeMod.modes && (
            <div className="flex flex-wrap gap-1.5">
              {activeMod.modes.map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => updateParam({ mode: idx })}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    currentParams.mode === idx
                      ? 'border-[#58C4DD] bg-[#58C4DD]/15 text-white'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {(
            [
              { key: 'p1' as const, spec: activeMod.p1, val: currentParams.p1 },
              { key: 'p2' as const, spec: activeMod.p2, val: currentParams.p2 },
              { key: 'p3' as const, spec: activeMod.p3, val: currentParams.p3 },
            ]
          ).map(({ key, spec, val }) => (
            <div key={key} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-300">{spec.label}</span>
                <span className="font-mono tabular-nums text-[#58C4DD]">
                  {spec.step >= 1 ? val.toFixed(0) : val.toFixed(2)}
                  {spec.unit ?? ''}
                </span>
              </div>
              <input
                type="range"
                min={spec.min}
                max={spec.max}
                step={spec.step}
                value={val}
                onChange={(e) => updateParam({ [key]: parseFloat(e.target.value) })}
                className="manim-slider w-full"
              />
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
};
