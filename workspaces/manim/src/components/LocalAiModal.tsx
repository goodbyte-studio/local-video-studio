import React, { useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Download,
  FileText,
  RefreshCw,
  Volume2,
  X,
} from 'lucide-react';
import {
  AiProviderMode,
  ConnectionRoute,
  loadLocalAiConfig,
  LOCAL_AI_PRESETS,
  LOCAL_TTS_PRESETS,
  LocalAiConfig,
  LocalAudioMode,
  LocalServerPreset,
  saveLocalAiConfig,
} from '../engine/localAiConfig';
import { COMPACT_AI_ENGINE_SPEC, FULL_CAPABILITIES_MARKDOWN } from '../engine/capabilitiesSpec';
import { discoverLocalModels, testLocalTtsConnection } from '../engine/aiService';

interface LocalAiModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LocalAiModal: React.FC<LocalAiModalProps> = ({ isOpen, onClose }) => {
  const [draft, setDraft] = useState<LocalAiConfig>(() => loadLocalAiConfig());
  const [detectedModels, setDetectedModels] = useState<string[]>([]);
  const [isTestingLlm, setIsTestingLlm] = useState(false);
  const [llmStatus, setLlmStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [isTestingTts, setIsTestingTts] = useState(false);
  const [ttsStatus, setTtsStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState<'compact' | 'full' | null>(null);

  if (!isOpen) return null;

  const handleSelectPreset = (preset: LocalServerPreset) => {
    const info = LOCAL_AI_PRESETS[preset];
    setDraft((prev) => ({
      ...prev,
      preset,
      baseUrl: info.defaultUrl,
      model:
        prev.preset === preset && prev.model
          ? prev.model
          : info.defaultModel,
    }));
    setLlmStatus(null);
  };

  const handleTestLlm = async () => {
    setIsTestingLlm(true);
    setLlmStatus(null);
    try {
      const res = await discoverLocalModels(draft);
      setDetectedModels(res.models);
      if (res.models.length > 0 && !res.models.includes(draft.model)) {
        setDraft((prev) => ({ ...prev, model: res.models[0] }));
      }
      setLlmStatus({ ok: true, text: res.message });
    } catch (err) {
      setLlmStatus({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to connect to local AI server.',
      });
    } finally {
      setIsTestingLlm(false);
    }
  };

  const handleTestTts = async () => {
    setIsTestingTts(true);
    setTtsStatus(null);
    try {
      const res = await testLocalTtsConnection(draft);
      const audio = new Audio(`data:${res.mimeType};base64,${res.base64Audio}`);
      await audio.play();
      setTtsStatus({ ok: true, text: `Playing test audio via ${res.engineUsed || 'Local TTS'}.` });
    } catch (err) {
      setTtsStatus({
        ok: false,
        text: err instanceof Error ? err.message : 'Local TTS server did not respond.',
      });
    } finally {
      setIsTestingTts(false);
    }
  };

  const handleCopySpec = async (mode: 'compact' | 'full') => {
    try {
      const text = mode === 'compact' ? COMPACT_AI_ENGINE_SPEC : FULL_CAPABILITIES_MARKDOWN;
      await navigator.clipboard.writeText(text);
      setCopiedPrompt(mode);
      window.setTimeout(() => setCopiedPrompt(null), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleSave = () => {
    saveLocalAiConfig(draft);
    onClose();
  };

  const activePresetInfo = LOCAL_AI_PRESETS[draft.preset];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-[#0D1322] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300">
              <Cpu className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Local AI & Audio Engine Setup</h2>
              <p className="text-xs text-slate-400">
                Connect Ollama, LM Studio, llama.cpp, or local TTS running on your PC
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close Local AI Settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="studio-scroll flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Active Provider Strategy */}
          <section className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
              AI Routing Mode
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'auto',
                    title: 'Auto (Local First)',
                    desc: 'Uses local PC server first, falls back cleanly to Cloud Gemini.',
                  },
                  {
                    id: 'local',
                    title: 'Local AI Only',
                    desc: '100% private & offline using Ollama / LM Studio on your PC.',
                  },
                  {
                    id: 'gemini',
                    title: 'Cloud Gemini',
                    desc: 'Always routes storyboard, scripts, and audits via Gemini.',
                  },
                ] as { id: AiProviderMode; title: string; desc: string }[]
              ).map((opt) => {
                const selected = draft.providerMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, providerMode: opt.id }))}
                    className={`rounded-lg border p-2.5 text-left transition-colors ${
                      selected
                        ? 'border-cyan-500 bg-cyan-500/10 text-white'
                        : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.title}</div>
                    <div className="mt-1 text-[11px] leading-snug text-slate-400">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Local LLM Server */}
          <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/45 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                Local LLM Server (Code, Storyboard, Narration & Makeover)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(LOCAL_AI_PRESETS) as LocalServerPreset[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectPreset(key)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      draft.preset === key
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {LOCAL_AI_PRESETS[key].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Server URL</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={draft.baseUrl}
                    onChange={(e) => setDraft((p) => ({ ...p, baseUrl: e.target.value }))}
                    placeholder="http://127.0.0.1:11434"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleTestLlm}
                    disabled={isTestingLlm}
                    className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-slate-700 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isTestingLlm ? 'animate-spin' : ''}`} />
                    {isTestingLlm ? 'Probing...' : 'Test & Load'}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Model Name {detectedModels.length > 0 ? `(${detectedModels.length} detected)` : ''}
                </label>
                {detectedModels.length > 0 ? (
                  <div className="flex gap-1.5">
                    <select
                      value={detectedModels.includes(draft.model) ? draft.model : ''}
                      onChange={(e) => {
                        if (e.target.value) setDraft((p) => ({ ...p, model: e.target.value }));
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                    >
                      <option value="" disabled>
                        Select loaded model...
                      </option>
                      {detectedModels.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={draft.model}
                      onChange={(e) => setDraft((p) => ({ ...p, model: e.target.value }))}
                      className="w-36 shrink-0 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                      title="Or enter custom model tag"
                    />
                  </div>
                ) : (
                  <input
                    type="text"
                    value={draft.model}
                    onChange={(e) => setDraft((p) => ({ ...p, model: e.target.value }))}
                    placeholder="e.g. qwen2.5-coder:7b or deepseek-r1:8b"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Connection Route</label>
                <select
                  value={draft.connectionRoute}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, connectionRoute: e.target.value as ConnectionRoute }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                >
                  <option value="auto">Auto (Direct Browser, fallback PC Proxy)</option>
                  <option value="direct">Direct Browser (your local service, exact-origin CORS)</option>
                  <option value="proxy">Local Server Proxy (best when running locally)</option>
                </select>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs font-medium text-slate-300">
                  <span>Temperature (lower = cleaner code)</span>
                  <span className="font-mono text-cyan-300">{draft.temperature.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.2}
                  step={0.05}
                  value={draft.temperature}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, temperature: parseFloat(e.target.value) }))
                  }
                  className="w-full accent-cyan-400"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={draft.attachCapabilitiesContext}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, attachCapabilitiesContext: e.target.checked }))
                  }
                  className="rounded border-slate-600 bg-slate-950 text-cyan-500"
                />
                Automatically include Manim Studio syntax & mobject spec in prompts
              </label>
              <span className="text-[11px] text-slate-400">{activePresetInfo.corsHint}</span>
            </div>

            {llmStatus && (
              <div
                className={`rounded-lg border px-3 py-2 text-xs ${
                  llmStatus.ok
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                    : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                }`}
              >
                {llmStatus.text}
              </div>
            )}
          </section>

          {/* Local Audio / TTS Server */}
          <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/45 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
                <Volume2 className="h-3.5 w-3.5" />
                Local Audio & Voiceover Engine
              </span>
              <div className="flex flex-wrap gap-1.5">
                {LOCAL_TTS_PRESETS.map((tp) => (
                  <button
                    key={tp.id}
                    type="button"
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        ttsBaseUrl: tp.url,
                        ttsModel: tp.model,
                        ttsVoice: tp.voice,
                      }))
                    }
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      draft.ttsBaseUrl === tp.url
                        ? 'bg-violet-500 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {tp.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Audio Mode</label>
                <select
                  value={draft.audioMode}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, audioMode: e.target.value as LocalAudioMode }))
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-violet-500 focus:outline-none"
                >
                  <option value="auto">Auto (Local TTS -&gt; Gemini)</option>
                  <option value="local-tts">Local TTS Server Only</option>
                  <option value="gemini">Cloud Gemini TTS</option>
                  <option value="browser-free">Browser Free Only</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">TTS Server URL</label>
                <input
                  type="text"
                  value={draft.ttsBaseUrl}
                  onChange={(e) => setDraft((p) => ({ ...p, ttsBaseUrl: e.target.value }))}
                  placeholder="http://127.0.0.1:8880"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Model</label>
                <input
                  type="text"
                  value={draft.ttsModel}
                  onChange={(e) => setDraft((p) => ({ ...p, ttsModel: e.target.value }))}
                  placeholder="kokoro"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Voice</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={draft.ttsVoice}
                    onChange={(e) => setDraft((p) => ({ ...p, ttsVoice: e.target.value }))}
                    placeholder="af_bella"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-violet-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleTestTts}
                    disabled={isTestingTts}
                    className="shrink-0 whitespace-nowrap rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-violet-300 hover:bg-slate-700 disabled:opacity-60"
                  >
                    {isTestingTts ? 'Testing...' : 'Test'}
                  </button>
                </div>
              </div>
            </div>

            {ttsStatus && (
              <div
                className={`rounded-lg border px-3 py-2 text-xs ${
                  ttsStatus.ok
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                    : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                }`}
              >
                {ttsStatus.text}
              </div>
            )}
          </section>

          {/* AI Capabilities Context File */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/45 p-4">
            <div className="min-w-[240px] flex-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                <FileText className="h-3.5 w-3.5 text-emerald-400" />
                MANIM_STUDIO_CAPABILITIES.md
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Complete reference of every supported Mobject, 3D model, character action, animation,
                and compiler rule for LM Studio / Ollama / Open WebUI system prompts.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopySpec('compact')}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                {copiedPrompt === 'compact' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedPrompt === 'compact' ? 'Copied Prompt' : 'Copy System Prompt'}
              </button>
              <a
                href="/MANIM_STUDIO_CAPABILITIES.md"
                download="MANIM_STUDIO_CAPABILITIES.md"
                className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <Download className="h-3.5 w-3.5" />
                Download .md Spec
              </a>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-slate-800 bg-slate-950/60 px-5 py-3">
          <span className="text-xs text-slate-400">
            Free built-in Procedural Music, SFX Foley & Browser Narrator always work offline with zero setup.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Save AI Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
