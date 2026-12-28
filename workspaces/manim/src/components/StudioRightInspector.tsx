import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Boxes,
  ChevronDown,
  ChevronUp,
  Code2,
  Loader2,
  Palette,
  Play,
  Plus,
  Sliders,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { BrandKitConfig } from '../engine/project';
import { GlobalStyleConfig, StylePresetId } from '../engine/stylePresets';
import { GlobalStylePanel } from './GlobalStylePanel';
import { ObjectInspectorPanel } from './ObjectInspectorPanel';
import { QualityEnginePanel } from './QualityEnginePanel';
import { VisualBlockBuilder } from './VisualBlockBuilder';

type InspectorTab = 'blocks' | 'edit' | 'code' | 'style' | 'quality';

interface StudioRightInspectorProps {
  sceneTitle: string;
  code: string;
  onChangeCode: (code: string) => void;
  onRunScript: () => void;
  errors: string[];
  duration: number;
  segmentCount: number;
  globalStyle: GlobalStyleConfig;
  onChangeStyle: (next: GlobalStyleConfig) => void;
  onSelectStylePreset: (id: StylePresetId) => void;
  onPreviewCode: (code: string | null) => void;
  onApplyMakeoverCode: (code: string) => void;
  onLiveEditCode?: (code: string) => void;
  custom3DModels?: string[];
  onUpload3DModel?: (file: File) => void;
  selectedObjectId?: string | null;
  onSelectObject?: (id: string | null) => void;
  onCreateDialogueScene?: (title: string, code: string, narration: string) => void;
  brandKit?: BrandKitConfig;
  onChangeBrandKit?: (next: BrandKitConfig) => void;
  onInsertIntroScene?: () => void;
  onInsertOutroScene?: () => void;
  onAiFixErrors?: () => void;
  fixingErrors?: boolean;
  onOpenLocalAi?: () => void;
}

const SNIPPETS = [
  {
    label: 'StickFigure',
    code: `        fig = StickFigure(action="wave", expression="happy", speech="Watch this!", label="HOST", color=BLUE)\n        self.play(PopIn(fig), run_time=0.95)\n`,
  },
  {
    label: 'Character',
    code: `        host = CharacterAvatar(action="present", expression="talking", accessory="headset", speech="Let's dive in!", label="ALEX", color=TEAL)\n        self.play(SlideIn(host, direction=LEFT), run_time=0.95)\n`,
  },
  {
    label: 'Model3D',
    code: `        bot = Model3D("robot", label="AI CORE 3D", color=BLUE, size=3.4, orbit_speed=0.75)\n        self.play(ZoomIn(bot), run_time=1.0)\n`,
  },
  {
    label: 'LowerThird',
    code: `        lt = LowerThird("Alex Chen", "Principal Motion Architect", color=TEAL)\n        self.play(SlideIn(lt, direction=LEFT), run_time=0.8)\n`,
  },
  {
    label: 'KineticTitle',
    code: `        hero = KineticTitle("KEY INSIGHT", subtitle="Broadcast motion subtitle", color=BLUE)\n        self.play(PopIn(hero), run_time=0.95)\n`,
  },
  {
    label: 'StatCard',
    code: `        kpi = StatCard("98.4%", "RETENTION", color=TEAL)\n        self.play(PopIn(kpi), run_time=0.85)\n`,
  },
  {
    label: 'BarChart',
    code: `        chart = BarChart([30, 58, 82, 96], labels=["Q1", "Q2", "Q3", "Q4"], color=BLUE)\n        self.play(Create(chart), run_time=1.1)\n`,
  },
  {
    label: 'Device',
    code: `        dev = DeviceMockup("laptop", label="PLAYER", color=BLUE)\n        self.play(SlideIn(dev, direction=LEFT), run_time=0.9)\n`,
  },
  {
    label: 'DataFlow',
    code: `        flow = DataFlow(LEFT * 3, RIGHT * 3, label="STREAM", color=YELLOW)\n        self.play(Create(flow), run_time=1.0)\n`,
  },
  {
    label: 'Ring',
    code: `        ring = ProgressRing(0.92, label="SCORE", color=GREEN)\n        self.play(Create(ring), run_time=1.0)\n`,
  },
  {
    label: 'WorldMap',
    code: `        world = WorldMap(routes=[("SFO", "NYC"), ("NYC", "LON"), ("LON", "TYO")], label="GLOBAL EDGE", color=BLUE)\n        self.play(PopIn(world), run_time=1.1)\n`,
  },
  {
    label: 'Timeline',
    code: `        roadmap = MilestoneTimeline(["2023 Seed", "2024 Launch", "2025 Scale", "2026 Global"], color=TEAL)\n        self.play(Create(roadmap), run_time=1.2)\n`,
  },
  {
    label: 'Compare',
    code: `        cmp = CompareCard("4 Hours", "Manual edits", "2 Minutes", "1-Click Studio", color=GREEN)\n        self.play(PopIn(cmp), run_time=0.95)\n`,
  },
  {
    label: 'ChatBubble',
    code: `        msg = ChatBubble("Rendered at 60fps with audio!", sender="Maya", align="left", color=BLUE)\n        self.play(SlideIn(msg, direction=UP), run_time=0.85)\n`,
  },
  {
    label: 'CamFocus',
    code: `        self.play(CameraFocus(ORIGIN, zoom=1.35), run_time=0.85)\n`,
  },
  {
    label: 'CamShake',
    code: `        self.play(CameraShake(0.22), run_time=0.65)\n`,
  },
  {
    label: 'Confetti',
    code: `        self.play(Confetti(ORIGIN), Ripple(ORIGIN, color=GOLD), run_time=1.1)\n`,
  },
  {
    label: 'Wait',
    code: `        self.wait(1.2)\n`,
  },
];

export const StudioRightInspector: React.FC<StudioRightInspectorProps> = ({
  sceneTitle,
  code,
  onChangeCode,
  onRunScript,
  errors,
  duration,
  segmentCount,
  globalStyle,
  onChangeStyle,
  onSelectStylePreset,
  onPreviewCode,
  onApplyMakeoverCode,
  onLiveEditCode,
  custom3DModels = [],
  onUpload3DModel,
  selectedObjectId = null,
  onSelectObject,
  onCreateDialogueScene,
  brandKit,
  onChangeBrandKit,
  onInsertIntroScene,
  onInsertOutroScene,
  onAiFixErrors,
  fixingErrors = false,
  onOpenLocalAi,
}) => {
  const [tab, setTab] = useState<InspectorTab>('blocks');
  const [showRef, setShowRef] = useState(false);

  // Switch automatically to Edit tab when user clicks an object on canvas
  useEffect(() => {
    if (selectedObjectId) {
      setTab('edit');
    }
  }, [selectedObjectId]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const lineNumbers = useMemo(
    () => Array.from({ length: Math.max(1, code.split('\n').length) }, (_, i) => i + 1),
    [code]
  );

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChangeCode(code.endsWith('\n') ? `${code}${snippet}` : `${code}\n${snippet}`);
      return;
    }
    const start = el.selectionStart ?? code.length;
    const end = el.selectionEnd ?? code.length;
    const prefix = code.slice(0, start);
    const suffix = code.slice(end);
    const needsNewline = prefix.length > 0 && !prefix.endsWith('\n');
    const insertion = `${needsNewline ? '\n' : ''}${snippet}`;
    onChangeCode(`${prefix}${insertion}${suffix}`);

    window.requestAnimationFrame(() => {
      if (textareaRef.current) {
        const pos = start + insertion.length;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(pos, pos);
      }
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      onRunScript();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      onChangeCode(`${code.slice(0, start)}    ${code.slice(end)}`);
      window.requestAnimationFrame(() => el.setSelectionRange(start + 4, start + 4));
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-[#101521]">
      {/* Inspector Tab Header — crisp unclipped desktop fit */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800/90 px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-0.5 rounded-lg bg-slate-950 p-0.5">
          {(
            [
              { id: 'blocks', label: 'Blocks', icon: Boxes },
              { id: 'edit', label: 'Edit', icon: Sliders },
              { id: 'code', label: 'Code', icon: Code2 },
              { id: 'style', label: 'Style', icon: Palette },
              { id: 'quality', label: 'Quality', icon: Sparkles },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className={`h-3 w-3 ${active ? 'text-[#58C4DD]' : ''}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onRunScript}
          title="Compile & Render active scene (Ctrl+Enter)"
          className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#58C4DD] px-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-[#9CDCEB] whitespace-nowrap shrink-0"
        >
          <Play className="h-3 w-3" />
          <span>Render</span>
        </button>
      </div>

      {/* TAB: VISUAL MOTION BLOCK BUILDER */}
      {tab === 'blocks' && (
        <div className="studio-scroll flex-1 min-h-0 overflow-y-auto">
          <VisualBlockBuilder
            code={code}
            onApplyCode={onApplyMakeoverCode}
            custom3DModels={custom3DModels}
            onUpload3DModel={onUpload3DModel}
          />
        </div>
      )}

      {/* TAB: CLICK-TO-EDIT OBJECT INSPECTOR & 2-CHARACTER DIALOGUE BUILDER */}
      {tab === 'edit' && (
        <div className="studio-scroll flex-1 min-h-0 overflow-y-auto">
          <ObjectInspectorPanel
            code={code}
            selectedObjectId={selectedObjectId}
            onSelectObject={(id) => onSelectObject?.(id)}
            onChangeCode={onLiveEditCode ?? onChangeCode}
            custom3DModels={custom3DModels}
            onCreateDialogueScene={(title, genCode, narration) => {
              if (onCreateDialogueScene) {
                onCreateDialogueScene(title, genCode, narration);
              } else {
                onApplyMakeoverCode(genCode);
              }
            }}
          />
        </div>
      )}

      {/* TAB: CODE */}
      {tab === 'code' && (
        <div className="flex flex-1 min-h-0 flex-col gap-2 overflow-hidden p-3">
          {/* Quick Snippet Strip */}
          <div className="studio-scroll flex shrink-0 items-center gap-1 overflow-x-auto pb-1">
            {SNIPPETS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => insertSnippet(s.code)}
                className="inline-flex items-center gap-0.5 rounded-md border border-slate-800 bg-[#080C15] px-2 py-1 font-mono text-[10px] text-slate-300 transition-colors hover:border-[#58C4DD]/50 hover:text-[#9CDCEB] whitespace-nowrap shrink-0"
              >
                <Plus className="h-2.5 w-2.5 text-[#58C4DD]" />
                <span>{s.label}</span>
              </button>
            ))}
          </div>

          {/* Line-Numbered Editor */}
          <div className="relative flex min-h-[180px] flex-1 overflow-hidden rounded-lg border border-slate-800 bg-[#070A12] focus-within:border-[#58C4DD]">
            <div
              ref={gutterRef}
              aria-hidden="true"
              className="w-9 shrink-0 select-none overflow-hidden border-r border-slate-800/80 bg-[#090D16] py-2.5 pr-2 text-right font-mono text-[11px] leading-[1.6] tabular-nums text-slate-600"
            >
              {lineNumbers.map((n) => (
                <div key={n}>{n}</div>
              ))}
            </div>
            <textarea
              ref={textareaRef}
              value={code}
              onChange={(e) => onChangeCode(e.target.value)}
              onKeyDown={handleKeyDown}
              onScroll={() => {
                if (textareaRef.current && gutterRef.current) {
                  gutterRef.current.scrollTop = textareaRef.current.scrollTop;
                }
              }}
              spellCheck={false}
              wrap="off"
              aria-label="Scene Manim script editor"
              className="code-editor studio-scroll h-full flex-1 resize-none overflow-auto bg-transparent px-2.5 py-2.5 text-[11.5px] leading-[1.6] text-slate-100 focus:outline-none"
            />
          </div>

          {errors.length > 0 && (
            <div
              role="alert"
              className="studio-scroll flex max-h-28 shrink-0 flex-col gap-1 overflow-y-auto rounded-lg border border-red-500/40 bg-red-950/30 p-2.5 text-xs text-red-200"
            >
              <div className="flex items-center justify-between gap-2 font-medium text-red-300">
                <div className="flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>Diagnostics ({errors.length})</span>
                </div>
                {onAiFixErrors && (
                  <button
                    type="button"
                    disabled={fixingErrors}
                    onClick={onAiFixErrors}
                    className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-rose-100 hover:bg-rose-500/35 disabled:opacity-50"
                  >
                    {fixingErrors ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>Fixing…</span>
                      </>
                    ) : (
                      <>
                        <Wand2 className="h-3 w-3" />
                        <span>AI Fix</span>
                      </>
                    )}
                  </button>
                )}
              </div>
              {errors.map((err, i) => (
                <div key={i} className="font-mono text-[10.5px] text-red-200/90">
                  {err}
                </div>
              ))}
            </div>
          )}

          {/* Compact Footer Reference */}
          <div className="shrink-0 border-t border-slate-800/80 pt-2">
            <button
              type="button"
              onClick={() => setShowRef((v) => !v)}
              className="flex w-full items-center justify-between text-[11px] text-slate-400 hover:text-slate-200"
            >
              <span>
                Ctrl+Enter render · <span className="font-mono tabular-nums">{segmentCount}</span> cues ·{' '}
                <span className="font-mono tabular-nums">{duration.toFixed(1)}s</span>
              </span>
              {showRef ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>

            {showRef && (
              <div className="studio-scroll mt-2 max-h-36 overflow-y-auto rounded-lg border border-slate-800 bg-[#070A12] p-2.5 font-mono text-[10.5px] leading-relaxed text-slate-400">
                <div>
                  <span className="text-slate-200">Characters &amp; 3D:</span> StickFigure,
                  CharacterAvatar, Model3D (&quot;robot&quot;, &quot;globe&quot;, &quot;laptop&quot;, &quot;smartphone&quot;,
                  &quot;server&quot;, &quot;rocket&quot;, &quot;dna&quot;, &quot;chart3d&quot;, or .glb), LowerThird
                </div>
                <div className="mt-1">
                  <span className="text-slate-200">Motion UI:</span> KineticTitle, StatCard,
                  BarChart, ProgressRing, DeviceMockup, ServerCluster, DataFlow, WaveformVisualizer,
                  CalloutCard, Code, ImageMobject
                </div>
                <div className="mt-1">
                  <span className="text-slate-200">Physics &amp; FX:</span> PopIn, BounceIn, SlideIn,
                  ZoomIn, FlipIn, Pulse, Float, ParticleBurst, Confetti, Ripple, MoveAlongPath,
                  Transform, Write, Create, Indicate, Circumscribe
                </div>
                <div className="mt-1">
                  <span className="text-slate-200">Story &amp; Camera:</span> WorldMap,
                  MilestoneTimeline, CompareCard, ChatBubble, CameraFocus, CameraPan, CameraZoom,
                  CameraShake, CameraReset
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: STYLE & FX */}
      {tab === 'style' && (
        <div className="studio-scroll flex-1 min-h-0 overflow-y-auto">
          <GlobalStylePanel
            style={globalStyle}
            onChangeStyle={onChangeStyle}
            onSelectPreset={onSelectStylePreset}
            brandKit={brandKit}
            onChangeBrandKit={onChangeBrandKit}
            onInsertIntroScene={onInsertIntroScene}
            onInsertOutroScene={onInsertOutroScene}
          />
        </div>
      )}

      {/* TAB: CINEMATIC QUALITY ENGINE */}
      {tab === 'quality' && (
        <div className="studio-scroll flex-1 min-h-0 overflow-y-auto">
          <QualityEnginePanel
            sceneTitle={sceneTitle}
            code={code}
            duration={duration}
            stylePresetName={globalStyle.presetName}
            onPreviewCode={onPreviewCode}
            onApplyMakeover={onApplyMakeoverCode}
            onOpenLocalAi={onOpenLocalAi}
          />
        </div>
      )}
    </div>
  );
};
