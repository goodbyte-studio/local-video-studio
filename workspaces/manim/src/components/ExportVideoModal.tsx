import React, { useEffect, useRef, useState } from 'react';
import { Check, Download, Film, Image as ImageIcon, Loader2, Volume2, X } from 'lucide-react';
import { createMixedExportAudioStream, DecodedAudioClip } from '../engine/audioEngine';
import { extractCueSfxEvents, getSfxBuffer } from '../engine/freeAudioGenerator';
import { CompiledProjectSceneEntry, ProjectAudioConfig } from '../engine/project';
import { ASPECT_PRESETS, AspectPreset } from '../engine/renderer';
import { PlaybackScope } from './MultiTrackTimeline';

interface ExportVideoModalProps {
  open: boolean;
  onClose: () => void;
  projectTitle: string;
  aspect: AspectPreset;
  showGrid: boolean;
  subtitlesEnabled: boolean;
  entries: CompiledProjectSceneEntry[];
  activeSceneId: string;
  voiceClipsMap: Record<string, DecodedAudioClip>;
  musicClip: DecodedAudioClip | null;
  audioConfig: ProjectAudioConfig;
  renderToCanvas: (
    canvas: HTMLCanvasElement,
    t: number,
    opts: { scope: PlaybackScope; includeGrid: boolean; includeSubtitles: boolean }
  ) => void;
  onExportCurrentPng: () => void;
}

type QualityTier = '720p' | '1080p' | '1440p';
type FpsOption = 24 | 30 | 60;

export const ExportVideoModal: React.FC<ExportVideoModalProps> = ({
  open,
  onClose,
  projectTitle,
  aspect,
  showGrid,
  subtitlesEnabled,
  entries,
  activeSceneId,
  voiceClipsMap,
  musicClip,
  audioConfig,
  renderToCanvas,
  onExportCurrentPng,
}) => {
  const [exportScope, setExportScope] = useState<PlaybackScope>('movie');
  const [selectedAspect, setSelectedAspect] = useState<AspectPreset>(aspect);
  const [quality, setQuality] = useState<QualityTier>('1080p');
  const [fps, setFps] = useState<FpsOption>(60);
  const [includeGrid, setIncludeGrid] = useState(showGrid);
  const [includeSubtitles, setIncludeSubtitles] = useState(subtitlesEnabled);
  const [includeAudio, setIncludeAudio] = useState(true);

  const [recording, setRecording] = useState(false);
  const [progress, setProgress] = useState(0);
  const [etaSec, setEtaSec] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const cancelRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const stopAudioRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedAspect(aspect);
      setIncludeGrid(showGrid);
      setIncludeSubtitles(subtitlesEnabled);
      setStatusMessage(null);
      setErrorMessage(null);
      setProgress(0);
      setEtaSec(null);
    }
  }, [open, aspect, showGrid, subtitlesEnabled]);

  useEffect(() => {
    return () => {
      cancelRef.current = true;
      stopAudioRef.current?.();
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // already inactive
        }
      }
    };
  }, []);

  if (!open) return null;

  const activeEntry = entries.find((e) => e.scene.id === activeSceneId) ?? entries[0];
  const movieDuration = entries.length > 0 ? entries[entries.length - 1].globalEnd : 4;
  const exportDuration =
    exportScope === 'movie' ? movieDuration : activeEntry?.compiled.duration ?? 4;

  const preset = ASPECT_PRESETS[selectedAspect];
  const scaleMul = quality === '1440p' ? 1.3333 : quality === '1080p' ? 1 : 0.6667;
  const outWidth = Math.round((preset.hdWidth * scaleMul) / 2) * 2;
  const outHeight = Math.round((preset.hdHeight * scaleMul) / 2) * 2;

  const hasAudioAvailable =
    Boolean(musicClip) ||
    audioConfig.sfxEnabled ||
    entries.some((e) => Boolean(voiceClipsMap[e.scene.id]));

  const handleCancel = () => {
    cancelRef.current = true;
    stopAudioRef.current?.();
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
    setProgress(0);
    setEtaSec(null);
  };

  const handleRecordWebM = () => {
    if (typeof MediaRecorder === 'undefined') {
      setErrorMessage('MediaRecorder is not supported in this browser.');
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setRecording(true);
    setProgress(0);
    setEtaSec(Math.ceil(exportDuration));
    cancelRef.current = false;

    const canvas = document.createElement('canvas');
    canvas.width = outWidth;
    canvas.height = outHeight;

    renderToCanvas(canvas, 0, {
      scope: exportScope,
      includeGrid,
      includeSubtitles,
    });

    const videoStream = canvas.captureStream(fps);
    const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

    // Attach real mixed audio stream (voiceovers + free soundtrack + motion foley Auto-SFX)
    let audioHandle: { stream: MediaStream | null; stop: () => void } = {
      stream: null,
      stop: () => {},
    };
    if (includeAudio && hasAudioAvailable && !audioConfig.muted) {
      const relevant =
        exportScope === 'movie' ? entries : activeEntry ? [activeEntry] : [];
      const voiceClips = relevant
        .map((e) => {
          const clip = voiceClipsMap[e.scene.id];
          if (!clip) return null;
          return {
            buffer: clip.buffer,
            startSec: exportScope === 'movie' ? e.globalStart : 0,
          };
        })
        .filter((x): x is { buffer: AudioBuffer; startSec: number } => x !== null);

      const sfxEvents = audioConfig.sfxEnabled
        ? extractCueSfxEvents(entries, exportScope, activeSceneId).map((ev) => ({
            timeSec: ev.timeSec,
            buffer: getSfxBuffer(ev.kind),
          }))
        : [];

      audioHandle = createMixedExportAudioStream({
        voiceClips,
        musicBuffer: musicClip?.buffer,
        sfxEvents,
        sfxEnabled: audioConfig.sfxEnabled,
        sfxVolume: audioConfig.sfxVolume * 0.72,
        totalDuration: exportDuration,
        voiceVolume: audioConfig.voiceVolume,
        musicVolume: audioConfig.musicVolume,
        duckingEnabled: audioConfig.duckingEnabled,
        muted: audioConfig.muted,
      });

      if (audioHandle.stream) {
        combinedTracks.push(...audioHandle.stream.getAudioTracks());
      }
    }
    stopAudioRef.current = audioHandle.stop;

    const finalStream = new MediaStream(combinedTracks);
    const hasAudioTrack = combinedTracks.some((t) => t.kind === 'audio');
    const mimeCandidates = hasAudioTrack
      ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';

    const chunks: BlobPart[] = [];
    const bitrate =
      quality === '1440p' ? 12_000_000 : quality === '1080p' ? 8_000_000 : 4_500_000;
    const recorder = new MediaRecorder(finalStream, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: bitrate,
    });
    recorderRef.current = recorder;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onstop = () => {
      audioHandle.stop();
      finalStream.getTracks().forEach((tr) => tr.stop());
      if (cancelRef.current) {
        setRecording(false);
        return;
      }
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      if (blob.size < 100) {
        setErrorMessage('Export produced an empty video file. Please try again.');
        setRecording(false);
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      a.href = url;
      a.download = `${slug}-${outWidth}x${outHeight}-${fps}fps.webm`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setRecording(false);
      setProgress(100);
      setEtaSec(0);
      setStatusMessage(
        `Saved ${a.download} (${(blob.size / (1024 * 1024)).toFixed(2)} MB${hasAudioTrack ? ' with audio' : ''})`
      );
    };

    recorder.start(200);
    const startPerf = performance.now();

    const stepFrame = () => {
      if (cancelRef.current) return;
      const elapsedSec = (performance.now() - startPerf) / 1000;
      const t = Math.min(exportDuration, elapsedSec);

      renderToCanvas(canvas, t, {
        scope: exportScope,
        includeGrid,
        includeSubtitles,
      });

      const pct = Math.min(99, Math.round((t / Math.max(0.1, exportDuration)) * 100));
      setProgress(pct);
      setEtaSec(Math.max(0, Math.ceil(exportDuration - elapsedSec)));

      if (elapsedSec < exportDuration) {
        requestAnimationFrame(stepFrame);
      } else {
        window.setTimeout(() => {
          if (recorder.state !== 'inactive') {
            recorder.stop();
          }
        }, 150);
      }
    };

    requestAnimationFrame(stepFrame);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-[#101521] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 id="export-modal-title" className="font-display text-lg font-bold text-white">
              Final Render &amp; Video Export
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {projectTitle} ·{' '}
              <span className="font-mono tabular-nums">{exportDuration.toFixed(1)}s</span> ·{' '}
              <span className="font-mono tabular-nums">
                {outWidth}×{outHeight} @ {fps}fps
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={recording ? handleCancel : onClose}
            aria-label="Close export dialog"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex flex-col gap-4">
          {/* Export Scope */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={recording}
              onClick={() => setExportScope('movie')}
              className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                exportScope === 'movie'
                  ? 'border-[#7C6BFF] bg-[#7C6BFF]/15 text-white'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="text-xs font-semibold">Full Movie ({entries.length} scenes)</div>
              <div className="font-mono text-[10px] text-slate-400">
                {movieDuration.toFixed(1)}s with transitions
              </div>
            </button>
            <button
              type="button"
              disabled={recording}
              onClick={() => setExportScope('scene')}
              className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                exportScope === 'scene'
                  ? 'border-[#58C4DD] bg-[#58C4DD]/15 text-white'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="text-xs font-semibold">Active Scene Only</div>
              <div className="truncate font-mono text-[10px] text-slate-400">
                {activeEntry?.scene.title} ({(activeEntry?.compiled.duration ?? 0).toFixed(1)}s)
              </div>
            </button>
          </div>

          {/* Aspect Format */}
          <div className="grid grid-cols-3 gap-2">
            {(['16:9', '9:16', '1:1'] as AspectPreset[]).map((id) => {
              const active = selectedAspect === id;
              const label =
                id === '16:9' ? 'YouTube 16:9' : id === '9:16' ? 'Shorts 9:16' : 'Square 1:1';
              return (
                <button
                  key={id}
                  type="button"
                  disabled={recording}
                  onClick={() => setSelectedAspect(id)}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#58C4DD] bg-[#58C4DD]/12 text-white'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Resolution & FPS */}
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-300">Resolution</span>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1">
                {(['720p', '1080p', '1440p'] as QualityTier[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={recording}
                    onClick={() => setQuality(q)}
                    className={`rounded py-1.5 font-mono text-[11px] transition-colors ${
                      quality === q ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-slate-300">Frame Rate</span>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1">
                {([24, 30, 60] as FpsOption[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    disabled={recording}
                    onClick={() => setFps(f)}
                    className={`rounded py-1.5 font-mono text-[11px] tabular-nums transition-colors ${
                      fps === f ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {f} fps
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Output Options */}
          <div className="flex flex-col gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs">
            <label className="flex cursor-pointer items-center justify-between text-slate-300">
              <span>Burn in synchronized captions / subtitles</span>
              <input
                type="checkbox"
                checked={includeSubtitles}
                disabled={recording}
                onChange={(e) => setIncludeSubtitles(e.target.checked)}
                className="h-4 w-4 rounded accent-[#58C4DD]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                <span>
                  Mux audio track{' '}
                  {hasAudioAvailable
                    ? `(${[
                        entries.some((e) => Boolean(voiceClipsMap[e.scene.id])) ? 'VO' : null,
                        musicClip ? 'Music' : null,
                        audioConfig.sfxEnabled ? 'Auto-SFX' : null,
                      ]
                        .filter(Boolean)
                        .join(' + ')} ready)`
                    : '(no audio added yet)'}
                </span>
              </span>
              <input
                type="checkbox"
                checked={includeAudio && hasAudioAvailable}
                disabled={recording || !hasAudioAvailable}
                onChange={(e) => setIncludeAudio(e.target.checked)}
                className="h-4 w-4 rounded accent-[#58C4DD]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between text-slate-300">
              <span>Include coordinate grid overlay</span>
              <input
                type="checkbox"
                checked={includeGrid}
                disabled={recording}
                onChange={(e) => setIncludeGrid(e.target.checked)}
                className="h-4 w-4 rounded accent-[#58C4DD]"
              />
            </label>
          </div>

          {/* Render Progress */}
          {recording && (
            <div className="flex flex-col gap-2 rounded-lg border border-[#58C4DD]/35 bg-[#58C4DD]/10 p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-[#9CDCEB]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Rendering final WebM master…
                </span>
                <span className="font-mono tabular-nums text-slate-200">
                  {progress}%{etaSec !== null ? ` · ~${etaSec}s left` : ''}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-[#58C4DD] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {statusMessage && (
            <div className="flex items-center gap-2 text-xs text-[#83C167]">
              <Check className="h-4 w-4 shrink-0" />
              <span className="truncate font-mono">{statusMessage}</span>
            </div>
          )}

          {errorMessage && <div className="text-xs text-red-400">{errorMessage}</div>}

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              disabled={recording}
              onClick={() => {
                onExportCurrentPng();
                setStatusMessage('Saved PNG frame snapshot');
              }}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:text-white disabled:opacity-50 whitespace-nowrap"
            >
              <ImageIcon className="h-4 w-4" />
              <span>Export PNG Frame</span>
            </button>

            {recording ? (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-500/50 bg-red-950/40 px-4 text-xs font-medium text-red-200 hover:bg-red-950/70"
              >
                Cancel Render
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRecordWebM}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#58C4DD] px-5 text-xs font-semibold text-slate-950 transition-colors hover:bg-[#9CDCEB] whitespace-nowrap"
              >
                <Film className="h-4 w-4" />
                <span>Render WebM Video</span>
                <Download className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
