import React, { useState } from 'react';
import {
  Captions,
  Film,
  Layers,
  Mic,
  Music,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DecodedAudioClip } from '../engine/audioEngine';
import { CompiledProjectSceneEntry, ProjectAudioConfig } from '../engine/project';
import { SceneSegment } from '../engine/scriptRunner';
import { TransitionType } from '../engine/stylePresets';

export type PlaybackScope = 'scene' | 'movie';

interface MultiTrackTimelineProps {
  scope: PlaybackScope;
  onChangeScope: (scope: PlaybackScope) => void;
  entries: CompiledProjectSceneEntry[];
  activeSceneId: string;
  onSelectScene: (id: string) => void;
  onChangeSceneTransition: (sceneId: string, next: TransitionType) => void;
  activeSegments: SceneSegment[];
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  onStep: (delta: number) => void;
  onRestart: () => void;
  speed: number;
  onChangeSpeed: (s: number) => void;
  loop: boolean;
  onToggleLoop: () => void;
  subtitlesEnabled: boolean;
  onToggleSubtitles: () => void;
  voiceClipsMap: Record<string, DecodedAudioClip>;
  audio: ProjectAudioConfig;
}

const SCENE_COLORS = [
  'bg-[#5B4CE2]/75 border-[#8174FF]/60',
  'bg-[#1D74A8]/75 border-[#58C4DD]/60',
  'bg-[#1C7C6D]/75 border-[#5CD0B3]/60',
  'bg-[#8F642B]/75 border-[#F7D96F]/60',
  'bg-[#8C3B5E]/75 border-[#F472B6]/60',
];

const SPEEDS = [0.5, 1, 1.5, 2] as const;
const TRANSITION_ORDER: TransitionType[] = ['fade', 'zoom', 'pan', 'wipe', 'blur'];

function formatTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

function getCueTone(seg: SceneSegment, active: boolean): string {
  if (active) return 'bg-[#58C4DD] text-slate-950';
  if (seg.kind === 'wait') return 'bg-slate-800/80 text-slate-400 hover:bg-slate-700';
  if (/FadeOut|Uncreate|Unwrite|clear/i.test(seg.label)) {
    return 'bg-rose-500/40 text-rose-100 hover:bg-rose-500/60';
  }
  if (/Confetti|ParticleBurst|Ripple|Transform|Indicate|Wiggle|Flash|Circumscribe|MoveAlongPath|Rotate/i.test(seg.label)) {
    return 'bg-amber-500/40 text-amber-100 hover:bg-amber-500/60';
  }
  if (/PopIn|BounceIn|SlideIn|ZoomIn|Create|Grow|Spin|Spiral/i.test(seg.label)) {
    return 'bg-emerald-500/40 text-emerald-100 hover:bg-emerald-500/60';
  }
  return 'bg-sky-500/40 text-sky-100 hover:bg-sky-500/60';
}

export const MultiTrackTimeline: React.FC<MultiTrackTimelineProps> = ({
  scope,
  onChangeScope,
  entries,
  activeSceneId,
  onSelectScene,
  onChangeSceneTransition,
  activeSegments,
  currentTime,
  duration,
  isPlaying,
  onTogglePlay,
  onSeek,
  onStep,
  onRestart,
  speed,
  onChangeSpeed,
  loop,
  onToggleLoop,
  subtitlesEnabled,
  onToggleSubtitles,
  voiceClipsMap,
  audio,
}) => {
  const [zoom, setZoom] = useState(1);

  const totalMovieDur = entries.length > 0 ? entries[entries.length - 1].globalEnd : duration;
  const playheadPct = duration > 0 ? Math.max(0, Math.min(100, (currentTime / duration) * 100)) : 0;

  return (
    <div className="flex flex-col rounded-xl border border-slate-800/90 bg-[#0E1320]">
      {/* Transport Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 px-3.5 py-2 xl:flex-nowrap">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#58C4DD] px-3.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-[#9CDCEB] whitespace-nowrap shrink-0"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={() => onStep(-0.25)}
            title="Step back 0.25s"
            aria-label="Step back"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:text-white"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onStep(0.25)}
            title="Step forward 0.25s"
            aria-label="Step forward"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:text-white"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRestart}
            title="Restart from 00:00.0"
            aria-label="Restart"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <span className="ml-2 font-mono text-xs tabular-nums text-slate-200 whitespace-nowrap">
            {formatTimecode(currentTime)}{' '}
            <span className="text-slate-500">/ {formatTimecode(duration)}</span>
          </span>
        </div>

        {/* Scope Toggle: Current Scene vs Full Movie */}
        <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5">
          <button
            type="button"
            onClick={() => onChangeScope('movie')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              scope === 'movie'
                ? 'bg-[#7C6BFF] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Film className="h-3 w-3" />
            <span>Full Movie ({entries.length})</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeScope('scene')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              scope === 'scene'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="h-3 w-3" />
            <span>Active Scene</span>
          </button>
        </div>

        {/* Speed, Loop, Captions, Zoom */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5">
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onChangeSpeed(s)}
                className={`rounded px-2 py-1 font-mono text-[10px] tabular-nums transition-colors ${
                  speed === s ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleLoop}
            aria-pressed={loop}
            title={loop ? 'Looping enabled (click to pause at end)' : 'Loop disabled (stops cleanly at end)'}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
              loop
                ? 'border-[#58C4DD]/50 bg-[#58C4DD]/10 text-[#9CDCEB]'
                : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Repeat className="h-3 w-3" />
            <span>{loop ? 'Loop On' : 'Loop'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSubtitles}
            aria-pressed={subtitlesEnabled}
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium transition-colors ${
              subtitlesEnabled
                ? 'border-[#58C4DD]/50 bg-[#58C4DD]/10 text-[#9CDCEB]'
                : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Captions className="h-3.5 w-3.5" />
            <span>Captions</span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
              disabled={zoom <= 1}
              aria-label="Zoom out timeline"
              className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.5).toFixed(1))))}
              disabled={zoom >= 2.5}
              aria-label="Zoom in timeline"
              className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Multi-Track Canvas */}
      <div className="studio-scroll overflow-x-auto px-3.5 py-2.5">
        <div
          className="relative flex flex-col gap-1.5"
          style={{ width: `${Math.round(zoom * 100)}%`, minWidth: '100%' }}
        >
          {/* Scrubber Bar */}
          <div className="flex items-center gap-3">
            <span className="w-24 shrink-0 font-mono text-[10px] uppercase tracking-wider text-slate-500">
              Playhead
            </span>
            <div className="relative flex-1 px-[4px]">
              <input
                type="range"
                min={0}
                max={duration}
                step={0.01}
                value={currentTime}
                onChange={(e) => onSeek(parseFloat(e.target.value))}
                aria-label="Master timeline scrubber"
                className="manim-slider w-full"
              />
            </div>
          </div>

          {/* Vertical Playhead Line aligned strictly to track inner width */}
          <div className="pointer-events-none absolute top-6 right-[4px] bottom-0 left-[112px]">
            <div
              className="absolute top-0 bottom-0 z-20 w-0.5 -translate-x-1/2 bg-[#58C4DD]"
              style={{ left: `${playheadPct}%` }}
            />
          </div>

          {/* Track 1: Scene Track with clickable inline transition cycle */}
          <div className="flex items-center gap-3">
            <span className="flex w-24 shrink-0 items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
              <Film className="h-3 w-3 text-[#8174FF]" />
              <span>Scenes</span>
            </span>
            <div className="flex h-8 flex-1 items-stretch gap-1 overflow-hidden rounded-lg bg-[#080C15] p-1">
              {entries.map((entry, idx) => {
                const dur = Math.max(0.5, entry.globalEnd - entry.globalStart);
                const isSelected = entry.scene.id === activeSceneId;
                const tone = SCENE_COLORS[idx % SCENE_COLORS.length];
                const nextTransition =
                  TRANSITION_ORDER[
                    (TRANSITION_ORDER.indexOf(entry.scene.transition) + 1) % TRANSITION_ORDER.length
                  ];
                return (
                  <React.Fragment key={entry.scene.id}>
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => onChangeSceneTransition(entry.scene.id, nextTransition)}
                        title={`Transition: ${entry.scene.transition} (click to cycle)`}
                        className="shrink-0 rounded border border-slate-700/80 bg-slate-900 px-1.5 font-mono text-[9px] uppercase text-slate-300 hover:border-[#58C4DD] hover:text-white"
                      >
                        {entry.scene.transition}
                      </button>
                    )}
                    <button
                      type="button"
                      style={{ flexGrow: dur, flexBasis: 0 }}
                      onClick={() => {
                        onSelectScene(entry.scene.id);
                        if (scope === 'movie') {
                          onSeek(entry.globalStart + 0.01);
                        } else {
                          onSeek(0);
                        }
                      }}
                      title={`${entry.scene.title} (${dur.toFixed(1)}s · ${entry.scene.transition})`}
                      className={`flex min-w-[36px] items-center justify-between gap-1.5 truncate rounded border px-2 text-left text-[11px] font-medium text-white transition-all ${tone} ${
                        isSelected ? 'ring-1 ring-white' : 'opacity-80 hover:opacity-100'
                      }`}
                    >
                      <span className="truncate">{entry.scene.title}</span>
                      <span className="hidden font-mono text-[10px] text-white/80 sm:inline">
                        {dur.toFixed(1)}s
                      </span>
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* Track 2: Animation Cues Track */}
          <div className="flex items-center gap-3">
            <span className="flex w-24 shrink-0 items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
              <Layers className="h-3 w-3 text-[#58C4DD]" />
              <span>Cues</span>
            </span>
            <div className="flex h-6 flex-1 gap-0.5 overflow-hidden rounded-lg bg-[#080C15] p-1">
              {scope === 'scene'
                ? activeSegments.map((seg, idx) => {
                    const segDur = Math.max(0.05, seg.end - seg.start);
                    const active =
                      currentTime >= seg.start &&
                      (currentTime < seg.end ||
                        (idx === activeSegments.length - 1 && currentTime <= seg.end));
                    return (
                      <button
                        key={`${seg.label}-${idx}`}
                        type="button"
                        onClick={() => onSeek(seg.start + 0.005)}
                        style={{ flexGrow: segDur, flexBasis: 0 }}
                        title={`${seg.label} (${seg.start.toFixed(1)}s–${seg.end.toFixed(1)}s)`}
                        className={`min-w-[3px] truncate rounded px-1 font-mono text-[9px] transition-colors ${getCueTone(
                          seg,
                          active
                        )}`}
                      >
                        {segDur > 0.85 ? seg.label : ''}
                      </button>
                    );
                  })
                : entries.flatMap((entry) =>
                    entry.compiled.segments.map((seg, idx) => {
                      const gStart = entry.globalStart + seg.start;
                      const gEnd = entry.globalStart + seg.end;
                      const segDur = Math.max(0.05, seg.end - seg.start);
                      const active = currentTime >= gStart && currentTime < gEnd;
                      return (
                        <button
                          key={`${entry.scene.id}-${idx}`}
                          type="button"
                          onClick={() => onSeek(gStart + 0.005)}
                          style={{ flexGrow: segDur, flexBasis: 0 }}
                          title={`${entry.scene.title}: ${seg.label}`}
                          className={`min-w-[2px] rounded transition-colors ${getCueTone(
                            seg,
                            active
                          )}`}
                        />
                      );
                    })
                  )}
            </div>
          </div>

          {/* Track 3: Voiceover, Music & Auto-SFX Audio Track */}
          <div className="flex items-center gap-3">
            <span className="flex w-24 shrink-0 items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
              <Mic className="h-3 w-3 text-emerald-400" />
              <span>Audio</span>
            </span>
            <div className="relative flex h-7 flex-1 items-center gap-1 overflow-hidden rounded-lg bg-[#080C15] px-1 py-1">
              {entries.map((entry) => {
                const dur = Math.max(0.5, entry.globalEnd - entry.globalStart);
                const clip = voiceClipsMap[entry.scene.id];
                const isShown = scope === 'movie' || entry.scene.id === activeSceneId;
                if (!isShown) return null;
                return (
                  <div
                    key={`aud-${entry.scene.id}`}
                    style={{ flexGrow: dur, flexBasis: 0 }}
                    className={`flex h-full items-end gap-px overflow-hidden rounded px-1.5 ${
                      clip ? 'border border-emerald-500/30 bg-emerald-950/60' : 'bg-slate-900/50'
                    }`}
                  >
                    {clip ? (
                      clip.peaks.slice(0, 32).map((pk, idx) => (
                        <div
                          key={idx}
                          style={{ height: `${Math.max(15, Math.round(pk * 100))}%` }}
                          className="flex-1 rounded-sm bg-emerald-400/75"
                        />
                      ))
                    ) : (
                      <span className="my-auto flex items-center gap-2 truncate font-mono text-[9px] text-slate-500">
                        {audio.musicName ? (
                          <span className="inline-flex items-center gap-1 text-sky-400/80">
                            <Music className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate">{audio.musicName}</span>
                          </span>
                        ) : (
                          <span>Compose free soundtrack in Sound Lab</span>
                        )}
                        {audio.sfxEnabled && (
                          <span className="hidden items-center gap-0.5 text-amber-300/75 sm:inline-flex">
                            · <Volume2 className="h-2.5 w-2.5" /> Auto-SFX
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Track 4: Subtitles Track */}
          <div className="flex items-center gap-3">
            <span className="flex w-24 shrink-0 items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
              <Captions className="h-3 w-3 text-amber-300" />
              <span>Captions</span>
            </span>
            <div className="flex h-6 flex-1 gap-1 overflow-hidden rounded-lg bg-[#080C15] p-1">
              {entries.map((entry) => {
                const isShown = scope === 'movie' || entry.scene.id === activeSceneId;
                if (!isShown) return null;
                const dur = Math.max(0.5, entry.globalEnd - entry.globalStart);
                return (
                  <div
                    key={`sub-${entry.scene.id}`}
                    style={{ flexGrow: dur, flexBasis: 0 }}
                    className={`flex items-center truncate rounded px-2 text-[10px] ${
                      subtitlesEnabled && entry.scene.narration.trim()
                        ? 'border border-amber-500/25 bg-amber-500/15 text-amber-200/90'
                        : 'bg-slate-900/40 text-slate-600'
                    }`}
                  >
                    <span className="truncate">
                      {entry.scene.narration.trim() || 'No captions'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Total duration hint */}
          {scope === 'scene' && entries.length > 1 && (
            <div className="text-right font-mono text-[10px] text-slate-500">
              Full movie duration: {formatTimecode(totalMovieDur)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
