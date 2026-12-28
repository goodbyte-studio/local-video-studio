import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Cpu,
  Download,
  Loader2,
  Mic,
  Music,
  Play,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  Wand2,
} from 'lucide-react';
import { generateSceneNarrations, synthesizeVoiceover } from '../engine/aiService';
import { DecodedAudioClip } from '../engine/audioEngine';
import {
  formatActiveAiLabel,
  loadLocalAiConfig,
  subscribeLocalAiConfig,
} from '../engine/localAiConfig';
import {
  blobToDataUrl,
  FREE_MUSIC_MOODS,
  FreeMusicMoodId,
  GeneratedMusicResult,
  generateFreeMusicTrack,
  getFreeBrowserVoices,
  MUSIC_KEYS,
  MusicKeyRoot,
  playOneShotSfx,
  SFX_PRESETS,
  speakFreeBrowserNarration,
  stopFreeBrowserNarration,
} from '../engine/freeAudioGenerator';
import { ProjectAudioConfig, ProjectScene } from '../engine/project';

interface SoundLabViewProps {
  scenes: ProjectScene[];
  activeSceneId: string;
  sceneDurations?: Record<string, number>;
  stylePresetName?: string;
  onSelectScene: (id: string) => void;
  onUpdateScene: (id: string, patch: Partial<ProjectScene>) => void;
  audio: ProjectAudioConfig;
  onUpdateAudio: (patch: Partial<ProjectAudioConfig>) => void;
  voiceClipsMap: Record<string, DecodedAudioClip>;
  musicClip: DecodedAudioClip | null;
  onJumpToStudio: () => void;
  onOpenLocalAi?: () => void;
}

export const SoundLabView: React.FC<SoundLabViewProps> = ({
  scenes,
  activeSceneId,
  sceneDurations = {},
  stylePresetName = 'Cinematic Science',
  onSelectScene,
  onUpdateScene,
  audio,
  onUpdateAudio,
  voiceClipsMap,
  musicClip,
  onJumpToStudio,
  onOpenLocalAi,
}) => {
  const [aiCfg, setAiCfg] = useState(() => loadLocalAiConfig());
  useEffect(() => subscribeLocalAiConfig(setAiCfg), []);
  const [writingScript, setWritingScript] = useState<'scene' | 'all' | null>(null);
  // Soundtrack Composer state
  const [mood, setMood] = useState<FreeMusicMoodId>('cinematic-science');
  const [bpm, setBpm] = useState(96);
  const [keyRoot, setKeyRoot] = useState<MusicKeyRoot>('D');
  const [energy, setEnergy] = useState(0.68);
  const [durationSec, setDurationSec] = useState(20);
  const [seed, setSeed] = useState(2026);
  const [composing, setComposing] = useState(false);
  const [generated, setGenerated] = useState<GeneratedMusicResult | null>(null);
  const [playingTrack, setPlayingTrack] = useState(false);
  const [appliedNotice, setAppliedNotice] = useState(false);

  // Mic Voiceover Recorder state
  const [recordingMic, setRecordingMic] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micSeconds, setMicSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  // Free Browser Speech Narrator state
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState('');
  const [speechRate, setSpeechRate] = useState(1.0);
  const [aiVoLoading, setAiVoLoading] = useState(false);
  const [aiVoError, setAiVoError] = useState<string | null>(null);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micTimerRef = useRef<number | null>(null);
  const vuRafRef = useRef<number>(0);

  const activeScene = scenes.find((s) => s.id === activeSceneId) ?? scenes[0];

  useEffect(() => {
    const loadVoices = () => {
      const list = getFreeBrowserVoices();
      setBrowserVoices(list);
      if (list.length > 0 && !selectedVoiceUri) {
        setSelectedVoiceUri(list[0].voiceURI);
      }
    };
    loadVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
    return () => {
      stopFreeBrowserNarration();
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      if (micTimerRef.current) window.clearInterval(micTimerRef.current);
      if (vuRafRef.current) cancelAnimationFrame(vuRafRef.current);
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [selectedVoiceUri]);

  const handleSelectMood = (nextMood: FreeMusicMoodId) => {
    setMood(nextMood);
    const preset = FREE_MUSIC_MOODS.find((m) => m.id === nextMood);
    if (preset) {
      setBpm(preset.defaultBpm);
      setKeyRoot(preset.defaultKey);
      setEnergy(preset.defaultEnergy);
    }
  };

  const handleCompose = async (customSeed?: number, autoApply = false) => {
    setComposing(true);
    setAppliedNotice(false);
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      setPlayingTrack(false);
    }
    try {
      const useSeed = customSeed ?? seed;
      const res = await generateFreeMusicTrack({
        mood,
        bpm,
        keyRoot,
        energy,
        durationSec,
        seed: useSeed,
      });
      setGenerated(res);
      if (autoApply) {
        onUpdateAudio({
          musicName: res.name,
          musicDataUrl: res.dataUrl,
          muted: false,
        });
        setAppliedNotice(true);
      }
    } finally {
      setComposing(false);
    }
  };

  const handleTogglePlayGenerated = () => {
    const srcUrl = generated?.dataUrl ?? audio.musicDataUrl;
    if (!srcUrl) return;
    if (playingTrack && previewAudioRef.current) {
      previewAudioRef.current.pause();
      setPlayingTrack(false);
      return;
    }
    const el = new Audio(srcUrl);
    el.volume = Math.max(0.25, audio.musicVolume);
    el.onended = () => setPlayingTrack(false);
    previewAudioRef.current = el;
    el.play()
      .then(() => setPlayingTrack(true))
      .catch(() => setPlayingTrack(false));
  };

  const handleApplyToProject = () => {
    if (!generated) return;
    onUpdateAudio({
      musicName: generated.name,
      musicDataUrl: generated.dataUrl,
      muted: false,
    });
    setAppliedNotice(true);
  };

  const handleStartMicRecording = async () => {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError('Microphone recording is not available in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      // Live VU meter using Web Audio AnalyserNode
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const analyserCtx = new AudioCtx();
      const source = analyserCtx.createMediaStreamSource(stream);
      const analyser = analyserCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const dataArr = new Uint8Array(analyser.frequencyBinCount);

      const updateVu = () => {
        analyser.getByteTimeDomainData(dataArr);
        let maxDev = 0;
        for (let i = 0; i < dataArr.length; i++) {
          const d = Math.abs(dataArr[i] - 128) / 128;
          if (d > maxDev) maxDev = d;
        }
        setMicLevel(Math.min(1, maxDev * 2.6));
        vuRafRef.current = requestAnimationFrame(updateVu);
      };
      vuRafRef.current = requestAnimationFrame(updateVu);

      const chunks: BlobPart[] = [];
      const rec = new MediaRecorder(stream);
      mediaRecorderRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = async () => {
        cancelAnimationFrame(vuRafRef.current);
        setMicLevel(0);
        stream.getTracks().forEach((t) => t.stop());
        analyserCtx.close().catch(() => {});
        if (micTimerRef.current) window.clearInterval(micTimerRef.current);
        setRecordingMic(false);

        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        if (blob.size > 200 && activeScene) {
          const dataUrl = await blobToDataUrl(blob);
          onUpdateScene(activeScene.id, {
            voiceoverDataUrl: dataUrl,
            voiceName: 'Mic Recording',
          });
        }
      };

      setMicSeconds(0);
      micTimerRef.current = window.setInterval(() => setMicSeconds((s) => s + 1), 1000);
      rec.start();
      setRecordingMic(true);
    } catch {
      setMicError('Microphone permission was denied or no microphone was found.');
    }
  };

  const handleStopMicRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleGenerateAiVoiceover = async () => {
    if (!activeScene?.narration.trim()) return;
    setAiVoError(null);
    setAiVoLoading(true);
    try {
      const res = await synthesizeVoiceover({
        text: activeScene.narration.trim(),
        voiceName: activeScene.voiceName && activeScene.voiceName !== 'Mic Recording' ? activeScene.voiceName : 'Kore',
        style: 'Clear, engaging studio presenter',
      });
      onUpdateScene(activeScene.id, {
        voiceoverDataUrl: `data:${res.mimeType};base64,${res.base64Audio}`,
        voiceName: res.voiceName,
      });
    } catch (err) {
      setAiVoError(err instanceof Error ? err.message : 'AI voiceover unavailable — use Free Mic or Browser Narrator.');
    } finally {
      setAiVoLoading(false);
    }
  };

  const handleAiWriteNarrations = async (mode: 'scene' | 'all') => {
    const targetScenes = mode === 'all' ? scenes : activeScene ? [activeScene] : [];
    if (targetScenes.length === 0) return;
    setAiVoError(null);
    setWritingScript(mode);
    try {
      const res = await generateSceneNarrations({
        stylePreset: stylePresetName,
        scenes: targetScenes.map((sc) => ({
          id: sc.id,
          title: sc.title,
          durationSec: Math.max(4, sceneDurations[sc.id] ?? 7),
          code: sc.code,
        })),
      });
      for (const item of res.narrations) {
        if (item.id && item.narration) {
          onUpdateScene(item.id, { narration: item.narration });
        }
      }
    } catch (err) {
      setAiVoError(err instanceof Error ? err.message : 'Failed to write narration script.');
    } finally {
      setWritingScript(null);
    }
  };

  const activePeaks = generated?.clip.peaks ?? musicClip?.peaks ?? null;
  const activeTrackName = generated?.name ?? audio.musicName ?? null;
  const activeTrackUrl = generated?.dataUrl ?? audio.musicDataUrl ?? null;

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 py-6 sm:px-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/90 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Free Sound Lab
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Compose royalty-free soundtracks, auto-sync motion foley SFX, and record scene voiceovers right in your browser — 100% free, zero API keys required.
          </p>
        </div>
        <button
          type="button"
          onClick={onJumpToStudio}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 text-xs font-medium text-slate-100 transition-colors hover:border-[#58C4DD] hover:text-white whitespace-nowrap shrink-0"
        >
          <span>Back to Studio Timeline →</span>
        </button>
      </div>

      {/* Main 12-Col Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT 7 COLS: FREE PROCEDURAL SOUNDTRACK COMPOSER */}
        <section className="flex flex-col gap-5 rounded-xl border border-slate-800/90 bg-[#101521] p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Music className="h-4 w-4 text-[#58C4DD]" />
              <h2 className="text-sm font-semibold text-white">
                Procedural Soundtrack Composer
              </h2>
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              Stereo 16-bit WAV · Local Web Audio Synth
            </span>
          </div>

          {/* 6 Mood Cards */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
            {FREE_MUSIC_MOODS.map((m) => {
              const selected = mood === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSelectMood(m.id)}
                  className={`flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors ${
                    selected
                      ? 'border-[#58C4DD] bg-[#58C4DD]/12 text-white'
                      : 'border-slate-800 bg-[#0A0F1A] text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{m.name}</span>
                    <span
                      className="h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: m.accentHex }}
                    />
                  </div>
                  <span className="text-[11px] leading-snug text-slate-400">{m.tagline}</span>
                </button>
              );
            })}
          </div>

          {/* Composer Sliders & Key */}
          <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-800/80 bg-[#0A0F1A] p-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">Tempo</span>
                <span className="font-mono tabular-nums text-[#58C4DD]">{bpm} BPM</span>
              </div>
              <input
                type="range"
                min={66}
                max={140}
                step={2}
                value={bpm}
                onChange={(e) => setBpm(parseInt(e.target.value, 10))}
                className="manim-slider w-full"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">Energy &amp; Groove</span>
                <span className="font-mono tabular-nums text-[#58C4DD]">
                  {Math.round(energy * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={energy}
                onChange={(e) => setEnergy(parseFloat(e.target.value))}
                className="manim-slider w-full"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">Loop Length</span>
                <span className="font-mono tabular-nums text-[#58C4DD]">{durationSec}s</span>
              </div>
              <input
                type="range"
                min={12}
                max={36}
                step={4}
                value={durationSec}
                onChange={(e) => setDurationSec(parseInt(e.target.value, 10))}
                className="manim-slider w-full"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-slate-300">Musical Key</span>
              <div className="grid grid-cols-7 gap-1">
                {MUSIC_KEYS.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => setKeyRoot(k.id)}
                    className={`rounded py-1 font-mono text-[11px] font-medium transition-colors ${
                      keyRoot === k.id
                        ? 'bg-[#58C4DD] text-slate-950'
                        : 'bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Compose Action Row */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={composing}
              onClick={() => handleCompose(seed, true)}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#58C4DD] px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-[#9CDCEB] disabled:opacity-50 whitespace-nowrap"
            >
              {composing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Rendering WAV…</span>
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" />
                  <span>Compose &amp; Apply to Movie</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={composing}
              onClick={() => {
                const nextSeed = Math.floor(Math.random() * 99999);
                setSeed(nextSeed);
                handleCompose(nextSeed, false);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>New Melody Variation</span>
            </button>

            {appliedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#83C167]">
                <Check className="h-3.5 w-3.5" />
                Added to timeline &amp; export
              </span>
            )}
          </div>

          {/* Waveform Deck */}
          <div className="flex flex-col gap-3 rounded-lg border border-slate-800 bg-[#070A12] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-mono text-xs text-slate-200">
                  {activeTrackName ?? 'No soundtrack generated yet — click Compose above'}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Auto-loops seamlessly and ducks under voiceover during preview &amp; WebM export
                </div>
              </div>

              {activeTrackUrl && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleTogglePlayGenerated}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md bg-slate-800 px-3 text-xs font-medium text-white hover:bg-slate-700"
                  >
                    {playingTrack ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    <span>{playingTrack ? 'Stop' : 'Audition'}</span>
                  </button>

                  {generated && generated.dataUrl !== audio.musicDataUrl && (
                    <button
                      type="button"
                      onClick={handleApplyToProject}
                      className="inline-flex h-8 items-center gap-1 rounded-md bg-[#7C6BFF] px-3 text-xs font-medium text-white hover:bg-[#9182FF]"
                    >
                      <span>Use Track</span>
                    </button>
                  )}

                  <a
                    href={activeTrackUrl}
                    download={activeTrackName || 'soundtrack.wav'}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-700 px-2.5 text-xs text-slate-300 hover:text-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>WAV</span>
                  </a>
                </div>
              )}
            </div>

            {/* Real Waveform Bars */}
            <div className="flex h-16 items-end gap-0.5 overflow-hidden rounded-md bg-[#0A0F1A] px-2 py-2">
              {activePeaks
                ? activePeaks.map((pk, i) => (
                    <div
                      key={i}
                      style={{ height: `${Math.max(12, Math.round(pk * 100))}%` }}
                      className={`flex-1 rounded-sm transition-colors ${
                        playingTrack ? 'bg-[#58C4DD]' : 'bg-[#58C4DD]/60'
                      }`}
                    />
                  ))
                : Array.from({ length: 48 }).map((_, i) => (
                    <div
                      key={i}
                      style={{ height: `${18 + Math.round(Math.abs(Math.sin(i * 0.35)) * 28)}%` }}
                      className="flex-1 rounded-sm bg-slate-800/70"
                    />
                  ))}
            </div>
          </div>

          {/* Motion Foley & Auto-SFX Section */}
          <div className="flex flex-col gap-3 border-t border-slate-800/80 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-white">
                  Auto-Synced Motion Foley &amp; SFX Engine
                </h3>
                <p className="text-[11px] text-slate-400">
                  Automatically fires crisp pops, whooshes, chimes &amp; sparkles on animation cues and transitions.
                </p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-200">
                <input
                  type="checkbox"
                  checked={audio.sfxEnabled}
                  onChange={(e) => onUpdateAudio({ sfxEnabled: e.target.checked })}
                  className="h-4 w-4 rounded accent-[#58C4DD]"
                />
                <span>Auto-SFX On</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {SFX_PRESETS.map((sfx) => (
                <button
                  key={sfx.id}
                  type="button"
                  onClick={() => playOneShotSfx(sfx.id, Math.max(0.4, audio.sfxVolume))}
                  className="flex flex-col gap-0.5 rounded-lg border border-slate-800 bg-[#0A0F1A] px-3 py-2 text-left transition-colors hover:border-[#58C4DD]/60 hover:bg-slate-900"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-100">{sfx.label}</span>
                    <Volume2 className="h-3 w-3" style={{ color: sfx.accentHex }} />
                  </div>
                  <span className="text-[10px] text-slate-500">{sfx.description}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4 pt-1">
              <span className="text-[11px] text-slate-400 whitespace-nowrap">SFX Volume</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audio.sfxVolume}
                onChange={(e) => onUpdateAudio({ sfxVolume: parseFloat(e.target.value) })}
                className="manim-slider flex-1"
              />
              <span className="w-10 text-right font-mono text-[11px] tabular-nums text-[#58C4DD]">
                {Math.round(audio.sfxVolume * 100)}%
              </span>
            </div>
          </div>
        </section>

        {/* RIGHT 5 COLS: FREE VOICEOVER STUDIO (MIC RECORDER + FREE SPEECH + OPTIONAL AI TTS) */}
        <section className="flex flex-col gap-4 rounded-xl border border-slate-800/90 bg-[#101521] p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Mic className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-white">Voiceover &amp; Narration Studio</h2>
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              {scenes.filter((s) => Boolean(s.voiceoverDataUrl)).length}/{scenes.length} recorded
            </span>
          </div>

          {/* Scene Picker Strip */}
          <div className="flex flex-wrap gap-1.5">
            {scenes.map((sc) => {
              const selected = sc.id === activeScene?.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onSelectScene(sc.id)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-[#58C4DD] bg-[#58C4DD]/15 text-white'
                      : 'border-slate-800 bg-[#0A0F1A] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {sc.title}
                  {sc.voiceoverDataUrl ? ' · VO' : ''}
                </button>
              );
            })}
          </div>

          {activeScene && (
            <>
              {/* Narration Script */}
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-slate-300">
                    Spoken Script &amp; Live Captions ({activeScene.title})
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={writingScript !== null}
                      onClick={() => handleAiWriteNarrations('scene')}
                      className="inline-flex items-center gap-1 rounded-md border border-[#7C6BFF]/40 bg-[#7C6BFF]/15 px-2 py-1 text-[10.5px] font-medium text-[#C4B5FD] hover:bg-[#7C6BFF]/30 disabled:opacity-50"
                    >
                      {writingScript === 'scene' ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3" />
                      )}
                      <span>AI Write Scene</span>
                    </button>
                    {scenes.length > 1 && (
                      <button
                        type="button"
                        disabled={writingScript !== null}
                        onClick={() => handleAiWriteNarrations('all')}
                        className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-2 py-1 text-[10.5px] font-medium text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-50"
                      >
                        {writingScript === 'all' ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Wand2 className="h-3 w-3" />
                        )}
                        <span>Write All ({scenes.length})</span>
                      </button>
                    )}
                  </div>
                </div>
                <textarea
                  rows={4}
                  value={activeScene.narration}
                  onChange={(e) => onUpdateScene(activeScene.id, { narration: e.target.value })}
                  placeholder="Write what should be spoken during this scene..."
                  className="w-full rounded-lg border border-slate-800 bg-[#070A12] p-3 text-xs leading-relaxed text-slate-100 placeholder:text-slate-600 focus:border-[#58C4DD] focus:outline-none"
                />
              </div>

              {/* 1. Free Live Microphone Recorder */}
              <div className="flex flex-col gap-2.5 rounded-lg border border-slate-800 bg-[#0A0F1A] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    1. Record Your Voice (Free · Exports in Video)
                  </span>
                  {recordingMic && (
                    <span className="font-mono text-xs tabular-nums text-rose-400">
                      REC 00:{String(micSeconds).padStart(2, '0')}
                    </span>
                  )}
                </div>

                {/* Live VU Meter */}
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
                  <div
                    className={`h-full rounded-full transition-all duration-75 ${
                      recordingMic ? 'bg-emerald-400' : 'bg-slate-700'
                    }`}
                    style={{ width: `${Math.round(micLevel * 100)}%` }}
                  />
                </div>

                <div className="flex items-center gap-2">
                  {recordingMic ? (
                    <button
                      type="button"
                      onClick={handleStopMicRecording}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg bg-rose-500 px-3 text-xs font-semibold text-white hover:bg-rose-400"
                    >
                      <Square className="h-3.5 w-3.5" />
                      <span>Stop &amp; Save to Scene</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStartMicRecording}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                    >
                      <Mic className="h-3.5 w-3.5" />
                      <span>Record Mic Voiceover</span>
                    </button>
                  )}
                </div>
                {micError && <div className="text-[11px] text-rose-400">{micError}</div>}
              </div>

              {/* Recorded / Synthesized Clip Preview */}
              {activeScene.voiceoverDataUrl && (
                <div className="flex flex-col gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-emerald-300">
                      Scene Audio Ready · {activeScene.voiceName || 'Voiceover'}
                    </span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {(voiceClipsMap[activeScene.id]?.duration ?? 0).toFixed(1)}s
                    </span>
                  </div>
                  {voiceClipsMap[activeScene.id]?.peaks && (
                    <div className="flex h-8 items-end gap-px overflow-hidden rounded bg-[#070A12] px-1.5 py-1">
                      {voiceClipsMap[activeScene.id].peaks.map((pk, idx) => (
                        <div
                          key={idx}
                          style={{ height: `${Math.max(12, Math.round(pk * 100))}%` }}
                          className="flex-1 rounded-sm bg-emerald-400/80"
                        />
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const a = new Audio(activeScene.voiceoverDataUrl!);
                        a.volume = audio.voiceVolume;
                        a.play().catch(() => {});
                      }}
                      className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded bg-slate-800 text-xs font-medium text-white hover:bg-slate-700"
                    >
                      <Play className="h-3 w-3" />
                      <span>Play Clip</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateScene(activeScene.id, {
                          voiceoverDataUrl: undefined,
                          voiceoverDuration: undefined,
                        })
                      }
                      aria-label="Delete scene voiceover"
                      className="inline-flex h-7 items-center gap-1 rounded border border-slate-700 px-2.5 text-xs text-slate-300 hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Clear</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 2. Free Instant Browser Narrator (Web Speech API) */}
              <div className="flex flex-col gap-2.5 rounded-lg border border-slate-800 bg-[#0A0F1A] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    2. Free Instant Narrator (Browser Speech)
                  </span>
                </div>

                {browserVoices.length > 0 && (
                  <select
                    value={selectedVoiceUri}
                    onChange={(e) => setSelectedVoiceUri(e.target.value)}
                    aria-label="Browser narrator voice"
                    className="h-8 rounded-lg border border-slate-800 bg-[#070A12] px-2.5 text-xs text-slate-200 focus:border-[#58C4DD] focus:outline-none"
                  >
                    {browserVoices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center gap-3">
                  <span className="text-[11px] text-slate-400">Speed</span>
                  <input
                    type="range"
                    min={0.75}
                    max={1.35}
                    step={0.05}
                    value={speechRate}
                    onChange={(e) => setSpeechRate(parseFloat(e.target.value))}
                    className="manim-slider flex-1"
                  />
                  <span className="font-mono text-[11px] tabular-nums text-slate-300">
                    {speechRate.toFixed(2)}x
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!activeScene.narration.trim()}
                    onClick={() =>
                      speakFreeBrowserNarration(activeScene.narration, {
                        rate: speechRate,
                        voiceURI: selectedVoiceUri,
                      })
                    }
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-slate-100 hover:border-[#58C4DD] disabled:opacity-40"
                  >
                    <Play className="h-3.5 w-3.5 text-[#58C4DD]" />
                    <span>Speak Scene Free</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopFreeBrowserNarration}
                    className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 px-3 text-xs text-slate-400 hover:text-white"
                  >
                    Stop
                  </button>
                </div>

                <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-[11px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={audio.freeSpeechPreview}
                    onChange={(e) => onUpdateAudio({ freeSpeechPreview: e.target.checked })}
                    className="h-3.5 w-3.5 rounded accent-[#58C4DD]"
                  />
                  <span>Auto-speak scenes during Studio preview when no recorded VO exists</span>
                </label>
              </div>

              {/* 3. AI Studio Voiceover (Local TTS Server or Cloud Gemini TTS) */}
              <div className="flex flex-col gap-2 rounded-lg border border-slate-800/80 bg-[#0A0F1A] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    3. AI Studio Voiceover ({aiCfg.audioMode === 'local-tts' ? `Local · ${aiCfg.ttsModel}` : aiCfg.audioMode === 'gemini' ? 'Cloud Gemini' : `Auto · ${aiCfg.ttsModel}`})
                  </span>
                  {onOpenLocalAi ? (
                    <button
                      type="button"
                      onClick={onOpenLocalAi}
                      className="inline-flex items-center gap-1 text-[10.5px] font-medium text-cyan-400 hover:text-cyan-300"
                    >
                      <Cpu className="h-3 w-3" />
                      <span>{formatActiveAiLabel(aiCfg)} Setup</span>
                    </button>
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[#7C6BFF]" />
                  )}
                </div>
                <button
                  type="button"
                  disabled={aiVoLoading || !activeScene.narration.trim()}
                  onClick={handleGenerateAiVoiceover}
                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[#7C6BFF]/90 px-3 text-xs font-semibold text-white hover:bg-[#7C6BFF] disabled:opacity-40"
                >
                  {aiVoLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Synthesizing Studio Audio…</span>
                    </>
                  ) : (
                    <span>Synthesize AI Narrator Audio</span>
                  )}
                </button>
                {aiVoError && (
                  <p className="text-[11px] leading-snug text-amber-300/90">{aiVoError}</p>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
