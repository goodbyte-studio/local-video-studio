import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Clapperboard,
  Cpu,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  formatActiveAiLabel,
  loadLocalAiConfig,
  subscribeLocalAiConfig,
} from '../engine/localAiConfig';
import {
  generateScenesFromStoryboard,
  generateStoryboard,
  StoryboardSceneDraft,
} from '../engine/aiService';
import { createSceneId, ProjectScene } from '../engine/project';
import {
  STYLE_PRESETS,
  StylePresetId,
  TransitionType,
} from '../engine/stylePresets';

interface AiDirectorViewProps {
  activePresetId: StylePresetId;
  availableAssets: string[];
  onApproveProject: (params: {
    projectTitle: string;
    presetId: StylePresetId;
    scenes: ProjectScene[];
  }) => void;
  onOpenLocalAi?: () => void;
}

const EXAMPLE_TOPICS = [
  'Explain how Fourier Transforms decompose complex signals into pure sine waves',
  'How neural networks learn through forward propagation and gradient descent',
  'Visual explanation of how HTTPS and TLS encryption protect web traffic',
  'Geometric intuition behind Matrix Transformations and Eigenvectors',
];

const TRANSITIONS: TransitionType[] = ['fade', 'zoom', 'pan', 'wipe', 'blur'];

function normalizeTransition(val: string): TransitionType {
  const lower = val.toLowerCase().trim() as TransitionType;
  return TRANSITIONS.includes(lower) ? lower : 'fade';
}

export const AiDirectorView: React.FC<AiDirectorViewProps> = ({
  activePresetId,
  availableAssets,
  onApproveProject,
  onOpenLocalAi,
}) => {
  const [aiCfg, setAiCfg] = useState(() => loadLocalAiConfig());
  React.useEffect(() => subscribeLocalAiConfig(setAiCfg), []);

  const [topic, setTopic] = useState(EXAMPLE_TOPICS[0]);
  const [audience, setAudience] = useState('Curious learners, students, and engineers');
  const [durationSec, setDurationSec] = useState(40);
  const [presetId, setPresetId] = useState<StylePresetId>(activePresetId);

  const [projectTitle, setProjectTitle] = useState('');
  const [narrativeArc, setNarrativeArc] = useState('');
  const [storyboard, setStoryboard] = useState<StoryboardSceneDraft[]>([]);

  const [loadingBoard, setLoadingBoard] = useState(false);
  const [buildingScenes, setBuildingScenes] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedPreset = STYLE_PRESETS.find((p) => p.id === presetId) ?? STYLE_PRESETS[0];

  const handleGenerateStoryboard = async () => {
    if (!topic.trim()) return;
    setError(null);
    setLoadingBoard(true);
    try {
      const result = await generateStoryboard({
        topic: topic.trim(),
        audience: audience.trim(),
        durationSec,
        stylePreset: selectedPreset.name,
      });
      setProjectTitle(result.projectTitle || 'Untitled Explainer');
      setNarrativeArc(result.narrativeArc || '');
      setStoryboard(
        (result.scenes ?? []).map((s, idx) => ({
          id: `sb_${Date.now()}_${idx}`,
          title: s.title || `Scene ${idx + 1}`,
          visualMetaphor: s.visualMetaphor || '',
          narration: s.narration || '',
          durationSec: Math.max(4, Math.min(20, Number(s.durationSec) || 8)),
          transition: normalizeTransition(s.transition || 'fade'),
          keyElements: Array.isArray(s.keyElements) ? s.keyElements : [],
        }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create storyboard.');
    } finally {
      setLoadingBoard(false);
    }
  };

  const updateDraft = (id: string, patch: Partial<StoryboardSceneDraft>) => {
    setStoryboard((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const moveDraft = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= storyboard.length) return;
    setStoryboard((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const removeDraft = (id: string) => {
    setStoryboard((prev) => prev.filter((s) => s.id !== id));
  };

  const addDraftScene = () => {
    setStoryboard((prev) => [
      ...prev,
      {
        id: `sb_${Date.now()}`,
        title: `Scene ${prev.length + 1}`,
        visualMetaphor: 'Show a concise visual summary with a glowing key takeaway and diagram.',
        narration: 'Putting all these pieces together reveals the core elegance of this concept.',
        durationSec: 8,
        transition: 'fade',
        keyElements: ['Text', 'RoundedRectangle', 'Arrow'],
      },
    ]);
  };

  const handleBuildVideo = async () => {
    if (storyboard.length === 0) return;
    setError(null);
    setBuildingScenes(true);
    try {
      const result = await generateScenesFromStoryboard({
        projectTitle: projectTitle || 'AI Explainer Video',
        stylePreset: selectedPreset.name,
        availableAssets,
        scenes: storyboard,
      });

      const compiledScenes: ProjectScene[] = (result.scenes ?? []).map((s, idx) => ({
        id: createSceneId(),
        title: `${idx + 1}. ${s.title || storyboard[idx]?.title || `Scene ${idx + 1}`}`,
        code: s.code,
        narration: s.narration || storyboard[idx]?.narration || '',
        transition: normalizeTransition(s.transition || storyboard[idx]?.transition || 'fade'),
        voiceName: 'Kore',
      }));

      if (compiledScenes.length === 0) {
        throw new Error('No scenes were returned by the AI generator.');
      }

      onApproveProject({
        projectTitle: projectTitle || 'AI Explainer Video',
        presetId,
        scenes: compiledScenes,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate Manim scenes.');
    } finally {
      setBuildingScenes(false);
    }
  };

  const totalBoardSec = storyboard.reduce((sum, s) => sum + s.durationSec, 0);

  return (
    <div className="mx-auto flex max-w-[1380px] flex-col gap-6 px-6 py-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/90 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            AI Video Director
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Describe what you want to teach. Review and shape the storyboard first, then compile
            every scene with synchronized narration into Studio.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
          {onOpenLocalAi && (
            <button
              type="button"
              onClick={onOpenLocalAi}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 font-medium text-cyan-300 hover:border-cyan-500/60 hover:text-white"
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>{formatActiveAiLabel(aiCfg)}</span>
            </button>
          )}
          <span>Step 1: Creative Brief</span>
          <ArrowRight className="h-3.5 w-3.5 text-slate-600" />
          <span className={storyboard.length > 0 ? 'font-medium text-[#58C4DD]' : ''}>
            Step 2: Approve Storyboard
          </span>
          <ArrowRight className="h-3.5 w-3.5 text-slate-600" />
          <span>Step 3: Produce in Studio</span>
        </div>
      </div>

      {/* Creative Brief Panel */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="flex flex-col gap-4 rounded-xl border border-slate-800/90 bg-[#101521] p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">1. Creative Brief</h2>
            <span className="font-mono text-xs tabular-nums text-slate-400">
              ~{durationSec}s target
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="director-topic" className="text-xs font-medium text-slate-300">
              What do you want to explain?
            </label>
            <textarea
              id="director-topic"
              rows={3}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Create a 45-second cinematic explanation of Fourier transforms..."
              className="w-full rounded-lg border border-slate-800 bg-[#070A12] p-3 text-sm leading-relaxed text-slate-100 placeholder:text-slate-600 focus:border-[#58C4DD] focus:outline-none"
            />
          </div>

          {/* Starter Prompts */}
          <div className="flex flex-wrap gap-1.5">
            {EXAMPLE_TOPICS.map((ex, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setTopic(ex)}
                className="rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1 text-left text-[11px] text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-100"
              >
                {ex.slice(0, 44)}…
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="director-audience" className="text-xs font-medium text-slate-300">
                Target Audience
              </label>
              <input
                id="director-audience"
                type="text"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="h-9 rounded-lg border border-slate-800 bg-[#070A12] px-3 text-xs text-slate-100 focus:border-[#58C4DD] focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-300">Target Duration</span>
                <span className="font-mono tabular-nums text-[#58C4DD]">{durationSec}s</span>
              </div>
              <input
                type="range"
                min={20}
                max={90}
                step={5}
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                className="manim-slider mt-2 w-full"
              />
            </div>
          </div>

          {/* Visual Identity Selector */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-slate-300">Cinematic Style Preset</span>
            <div className="grid grid-cols-1 gap-1.5">
              {STYLE_PRESETS.map((preset) => {
                const active = preset.id === presetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setPresetId(preset.id)}
                    className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-[#58C4DD] bg-[#58C4DD]/10 text-white'
                        : 'border-slate-800/90 bg-[#090D16] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium">{preset.name}</div>
                      <div className="truncate text-[11px] text-slate-400">{preset.tagline}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {preset.swatches.map((hex, i) => (
                        <span
                          key={i}
                          className="h-3.5 w-3.5 rounded-sm border border-white/20"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={loadingBoard || buildingScenes || !topic.trim()}
            onClick={handleGenerateStoryboard}
            className="mt-1 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#7C6BFF] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#9182FF] disabled:opacity-50"
          >
            {loadingBoard ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Directing Storyboard…</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Generate Editable Storyboard</span>
              </>
            )}
          </button>
        </section>

        {/* Storyboard Review & Editing Panel */}
        <section className="flex flex-col gap-4 rounded-xl border border-slate-800/90 bg-[#101521] p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">2. Storyboard Review</h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {storyboard.length > 0
                  ? `${storyboard.length} scenes · ${totalBoardSec.toFixed(0)}s total — edit narration, visuals, and transitions before generating code`
                  : 'Your generated scene-by-scene storyboard will appear here for approval.'}
              </p>
            </div>
            {storyboard.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={addDraftScene}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Scene</span>
                </button>
                <button
                  type="button"
                  disabled={buildingScenes}
                  onClick={handleBuildVideo}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#58C4DD] px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-[#9CDCEB] disabled:opacity-50"
                >
                  {buildingScenes ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Compiling Scenes…</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="h-3.5 w-3.5" />
                      <span>Approve &amp; Build in Studio</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {storyboard.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-800 bg-[#080C15] px-6 py-16 text-center">
              <Clapperboard className="h-8 w-8 text-slate-600" />
              <div className="text-sm font-medium text-slate-300">No storyboard drafted yet</div>
              <p className="max-w-md text-xs leading-relaxed text-slate-500">
                Enter a concept on the left and click <strong className="text-slate-300">Generate Editable Storyboard</strong>. You can refine every scene&apos;s narration, visual metaphor, and transitions before Manim Studio writes a single line of scene code.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {/* Editable Project Title & Narrative Arc */}
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-800 bg-[#080C15] p-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-slate-400">Project Title</label>
                  <input
                    type="text"
                    value={projectTitle}
                    onChange={(e) => setProjectTitle(e.target.value)}
                    className="h-8 rounded-md border border-slate-800 bg-[#101521] px-2.5 text-xs font-medium text-white focus:border-[#58C4DD] focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-medium text-slate-400">Narrative Arc</label>
                  <div className="text-xs leading-relaxed text-slate-300">{narrativeArc}</div>
                </div>
              </div>

              {/* Editable Scene Cards */}
              <div className="flex max-h-[540px] flex-col gap-3 overflow-y-auto pr-1">
                {storyboard.map((scene, idx) => (
                  <div
                    key={scene.id}
                    className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0A0F1A] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#58C4DD]">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <input
                          type="text"
                          value={scene.title}
                          onChange={(e) => updateDraft(scene.id, { title: e.target.value })}
                          className="h-7 min-w-0 flex-1 rounded-md border border-slate-800 bg-[#101521] px-2 text-xs font-semibold text-white focus:border-[#58C4DD] focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label={`Transition for ${scene.title}`}
                          value={scene.transition}
                          onChange={(e) =>
                            updateDraft(scene.id, {
                              transition: e.target.value as TransitionType,
                            })
                          }
                          className="h-7 rounded-md border border-slate-800 bg-[#101521] px-2 font-mono text-[11px] text-slate-300 focus:border-[#58C4DD] focus:outline-none"
                        >
                          {TRANSITIONS.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={4}
                          max={20}
                          value={scene.durationSec}
                          onChange={(e) =>
                            updateDraft(scene.id, {
                              durationSec: Math.max(4, Math.min(20, Number(e.target.value) || 8)),
                            })
                          }
                          aria-label={`Duration in seconds for ${scene.title}`}
                          className="h-7 w-14 rounded-md border border-slate-800 bg-[#101521] px-2 font-mono text-[11px] tabular-nums text-slate-200 focus:border-[#58C4DD] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => moveDraft(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Move scene up"
                          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveDraft(idx, 1)}
                          disabled={idx === storyboard.length - 1}
                          aria-label="Move scene down"
                          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeDraft(scene.id)}
                          disabled={storyboard.length <= 1}
                          aria-label="Delete scene"
                          className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-red-400 disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-slate-400">
                          Visual Plan &amp; Motion
                        </span>
                        <textarea
                          rows={2}
                          value={scene.visualMetaphor}
                          onChange={(e) => updateDraft(scene.id, { visualMetaphor: e.target.value })}
                          className="w-full rounded-md border border-slate-800 bg-[#101521] p-2 text-xs leading-relaxed text-slate-200 focus:border-[#58C4DD] focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-slate-400">
                          Voiceover Narration
                        </span>
                        <textarea
                          rows={2}
                          value={scene.narration}
                          onChange={(e) => updateDraft(scene.id, { narration: e.target.value })}
                          className="w-full rounded-md border border-slate-800 bg-[#101521] p-2 text-xs leading-relaxed text-slate-200 focus:border-[#58C4DD] focus:outline-none"
                        />
                      </div>
                    </div>

                    {scene.keyElements.length > 0 && (
                      <div className="text-[11px] text-slate-500">
                        Visual cues:{' '}
                        <span className="font-mono text-slate-400">
                          {scene.keyElements.join(' · ')}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
