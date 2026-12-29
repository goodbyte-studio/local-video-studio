import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Grid3X3, Maximize2, Minimize2, Move, Scan, Volume2, VolumeX } from 'lucide-react';
import { DecodedAudioClip, getAudioContext } from '../engine/audioEngine';
import { drawPresenterOverlay, PresenterOverlayOptions } from '../engine/characters';
import {
  extractCueSfxEvents,
  getSfxBuffer,
  speakFreeBrowserNarration,
  stopFreeBrowserNarration,
} from '../engine/freeAudioGenerator';
import { Vec2 } from '../engine/geometry';
import {
  ASPECT_PRESETS,
  AspectPreset,
  canvasPxToWorld,
  compositeSceneTransition,
  createRenderContext,
  drawCoordinateOverlay,
  drawSafeAreaGuides,
  drawSubtitleOverlay,
  worldToCanvas,
} from '../engine/renderer';
import { CompiledProjectSceneEntry, BrandKitConfig, ProjectAudioConfig } from '../engine/project';
import { VisibleObjectBounds } from '../engine/scriptRunner';
import {
  drawBrandWatermark,
  drawProgressBarOverlay,
  drawRetroCrtPostProcess,
} from '../engine/storyBlocks';
import { GlobalStyleConfig, RenderStyleMode } from '../engine/stylePresets';
import { PlaybackScope } from './MultiTrackTimeline';

export interface StudioVideoViewportHandle {
  exportCurrentPng: (filename: string) => void;
  renderAtToCanvas: (
    targetCanvas: HTMLCanvasElement,
    t: number,
    opts: {
      scope: PlaybackScope;
      includeGrid: boolean;
      includeSubtitles: boolean;
    }
  ) => void;
}

interface StudioVideoViewportProps {
  projectTitle: string;
  scope: PlaybackScope;
  entries: CompiledProjectSceneEntry[];
  activeSceneId: string;
  aspect: AspectPreset;
  onChangeAspect: (a: AspectPreset) => void;
  globalStyle: GlobalStyleConfig;
  onChangeRenderStyle: (mode: RenderStyleMode) => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  showSafeGuides: boolean;
  onToggleSafeGuides: () => void;
  subtitlesEnabled: boolean;
  isPlaying: boolean;
  onTogglePlay: () => void;
  currentTime: number;
  duration: number;
  speed: number;
  loop: boolean;
  onTimeUpdate: (t: number) => void;
  onEnded: () => void;
  voiceClipsMap: Record<string, DecodedAudioClip>;
  musicClip: DecodedAudioClip | null;
  audioConfig: ProjectAudioConfig;
  onToggleMute: () => void;
  previewBadgeText?: string | null;
  presenterOverlay?: PresenterOverlayOptions | null;
  brandKit?: BrandKitConfig;
  watermarkImg?: HTMLImageElement | null;
  selectedObjectId?: string | null;
  onSelectObject?: (varName: string) => void;
  onActivateShortsMode?: () => void;
  onDragMoveObject?: (varName: string, dx: number, dy: number) => void;
}

const QUICK_RENDER_STYLES: { id: RenderStyleMode; label: string }[] = [
  { id: 'motion-pro', label: 'Motion' },
  { id: 'glass-3d', label: 'Glass' },
  { id: 'whiteboard', label: 'Whiteboard' },
  { id: 'chalkboard', label: 'Chalk' },
  { id: 'isometric', label: '2.5D' },
  { id: 'comic', label: 'Comic' },
  { id: 'synthwave', label: 'CRT' },
  { id: 'paper-cutout', label: 'Paper' },
];

export const StudioVideoViewport = React.forwardRef<
  StudioVideoViewportHandle,
  StudioVideoViewportProps
>(function StudioVideoViewport(
  {
    projectTitle,
    scope,
    entries,
    activeSceneId,
    aspect,
    onChangeAspect,
    globalStyle,
    onChangeRenderStyle,
    showGrid,
    onToggleGrid,
    showSafeGuides,
    onToggleSafeGuides,
    subtitlesEnabled,
    isPlaying,
    onTogglePlay,
    currentTime,
    duration,
    speed,
    loop,
    onTimeUpdate,
    onEnded,
    voiceClipsMap,
    musicClip,
    audioConfig,
    onToggleMute,
    previewBadgeText,
    presenterOverlay,
    brandKit,
    watermarkImg,
    selectedObjectId,
    onSelectObject,
    onActivateShortsMode,
    onDragMoveObject,
  },
  ref
) {
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasBoxWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offA = useRef<HTMLCanvasElement | null>(null);
  const offB = useRef<HTMLCanvasElement | null>(null);

  const [hoverCoord, setHoverCoord] = useState<Vec2 | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [moveMode, setMoveMode] = useState(false);
  const [stageSize, setStageSize] = useState<{ width: number; height: number } | null>(null);

  // Interactive canvas drag state
  const dragRef = useRef<{
    obj: VisibleObjectBounds;
    startWorld: Vec2;
    dx: number;
    dy: number;
    snappedX: boolean;
    snappedY: boolean;
  } | null>(null);
  const hoverObjRef = useRef<VisibleObjectBounds | null>(null);

  const timeRef = useRef(currentTime);
  const lastUiSyncRef = useRef(0);
  const activeAudioNodesRef = useRef<AudioScheduledSourceNode[]>([]);

  // Latest props refs for 60fps rAF loop
  const propsRef = useRef({
    scope,
    entries,
    activeSceneId,
    globalStyle,
    showGrid,
    showSafeGuides,
    subtitlesEnabled,
    isPlaying,
    duration,
    speed,
    loop,
    onTimeUpdate,
    onEnded,
    presenterOverlay,
    brandKit,
    watermarkImg,
    selectedObjectId,
    moveMode,
  });
  propsRef.current = {
    scope,
    entries,
    activeSceneId,
    globalStyle,
    showGrid,
    showSafeGuides,
    subtitlesEnabled,
    isPlaying,
    duration,
    speed,
    loop,
    onTimeUpdate,
    onEnded,
    presenterOverlay,
    brandKit,
    watermarkImg,
    selectedObjectId,
    moveMode,
  };

  // Keep timeRef synced when paused or user seeks externally
  useEffect(() => {
    if (!propsRef.current.isPlaying || currentTime === 0 || Math.abs(currentTime - timeRef.current) > 0.03) {
      timeRef.current = currentTime;
    }
  }, [currentTime, isPlaying]);

  const stopPreviewAudio = useCallback(() => {
    activeAudioNodesRef.current.forEach((n) => {
      try {
        n.stop();
      } catch {
        // already stopped
      }
    });
    activeAudioNodesRef.current = [];
    stopFreeBrowserNarration();
  }, []);

  // Schedule synchronized WebAudio voiceovers, music, and Auto-SFX motion foley during live playback
  useEffect(() => {
    stopPreviewAudio();
    if (!isPlaying || audioConfig.muted) return;
    const hasVoices = entries.some((e) => Boolean(voiceClipsMap[e.scene.id]));
    const sfxEvents = audioConfig.sfxEnabled
      ? extractCueSfxEvents(entries, scope, activeSceneId)
      : [];

    const relevantEntries =
      scope === 'movie'
        ? entries
        : entries.filter((e) => e.scene.id === activeSceneId);

    // Optional free browser speech narrator for scenes without recorded voiceover
    const speechTimers: number[] = [];
    if (audioConfig.freeSpeechPreview) {
      const playFrom = timeRef.current;
      for (const entry of relevantEntries) {
        if (voiceClipsMap[entry.scene.id] || !entry.scene.narration.trim()) continue;
        const startT = scope === 'movie' ? entry.globalStart : 0;
        const endT = scope === 'movie' ? entry.globalEnd : entry.compiled.duration;
        if (endT <= playFrom + 0.2) continue;
        const delayMs = Math.max(0, ((startT - playFrom) / speed) * 1000);
        const timerId = window.setTimeout(() => {
          speakFreeBrowserNarration(entry.scene.narration, { rate: Math.min(1.3, Math.max(0.85, speed)) });
        }, delayMs);
        speechTimers.push(timerId);
      }
    }

    if (!hasVoices && !musicClip && sfxEvents.length === 0) {
      return () => {
        speechTimers.forEach((id) => window.clearTimeout(id));
        stopPreviewAudio();
      };
    }

    try {
      const ctx = getAudioContext();
      const now = ctx.currentTime + 0.02;
      const playFrom = timeRef.current;
      const nodes: AudioScheduledSourceNode[] = [];
      const voiceWindows: { start: number; end: number }[] = [];

      for (const entry of relevantEntries) {
        const clip = voiceClipsMap[entry.scene.id];
        if (!clip) continue;
        const clipStartInTimeline = scope === 'movie' ? entry.globalStart : 0;
        const clipEndInTimeline = clipStartInTimeline + clip.duration;
        if (clipEndInTimeline <= playFrom) continue;

        const src = ctx.createBufferSource();
        src.buffer = clip.buffer;
        src.playbackRate.value = speed;
        const gain = ctx.createGain();
        gain.gain.value = audioConfig.voiceVolume;
        src.connect(gain);
        gain.connect(ctx.destination);

        if (playFrom <= clipStartInTimeline) {
          const delay = (clipStartInTimeline - playFrom) / speed;
          src.start(now + delay, 0);
          voiceWindows.push({ start: now + delay, end: now + delay + clip.duration / speed });
        } else {
          const offset = playFrom - clipStartInTimeline;
          src.start(now, offset);
          voiceWindows.push({ start: now, end: now + (clip.duration - offset) / speed });
        }
        nodes.push(src);
      }

      // Schedule synthesized motion foley SFX cues
      if (audioConfig.sfxEnabled && audioConfig.sfxVolume > 0.01) {
        for (const ev of sfxEvents) {
          if (ev.timeSec < playFrom - 0.05) continue;
          const delay = Math.max(0, (ev.timeSec - playFrom) / speed);
          const src = ctx.createBufferSource();
          src.buffer = getSfxBuffer(ev.kind);
          const gain = ctx.createGain();
          gain.gain.value = audioConfig.sfxVolume * 0.72;
          src.connect(gain);
          gain.connect(ctx.destination);
          src.start(now + delay);
          nodes.push(src);
        }
      }

      if (musicClip && audioConfig.musicVolume > 0.001) {
        const mSrc = ctx.createBufferSource();
        mSrc.buffer = musicClip.buffer;
        mSrc.loop = true;
        const mGain = ctx.createGain();
        const baseVol = audioConfig.musicVolume;
        const duckVol = audioConfig.duckingEnabled ? baseVol * 0.28 : baseVol;
        mGain.gain.setValueAtTime(baseVol, now);

        if (audioConfig.duckingEnabled) {
          for (const w of voiceWindows) {
            mGain.gain.setValueAtTime(baseVol, Math.max(now, w.start - 0.15));
            mGain.gain.linearRampToValueAtTime(duckVol, Math.max(now, w.start + 0.05));
            mGain.gain.setValueAtTime(duckVol, w.end);
            mGain.gain.linearRampToValueAtTime(baseVol, w.end + 0.3);
          }
        }

        mSrc.connect(mGain);
        mGain.connect(ctx.destination);
        const musicOffset = playFrom % Math.max(0.1, musicClip.duration);
        mSrc.start(now, musicOffset);
        nodes.push(mSrc);
      }

      activeAudioNodesRef.current = nodes;
    } catch {
      // Browser autoplay policy before first click — silently allow visual playback
    }

    return () => {
      speechTimers.forEach((id) => window.clearTimeout(id));
      stopPreviewAudio();
    };
  }, [
    isPlaying,
    scope,
    activeSceneId,
    speed,
    audioConfig.muted,
    audioConfig.voiceVolume,
    audioConfig.musicVolume,
    audioConfig.duckingEnabled,
    audioConfig.sfxEnabled,
    audioConfig.sfxVolume,
    audioConfig.freeSpeechPreview,
    voiceClipsMap,
    musicClip,
    entries,
    stopPreviewAudio,
  ]);

  const ensureOffscreen = (w: number, h: number) => {
    if (!offA.current) offA.current = document.createElement('canvas');
    if (!offB.current) offB.current = document.createElement('canvas');
    if (offA.current.width !== w || offA.current.height !== h) {
      offA.current.width = w;
      offA.current.height = h;
    }
    if (offB.current.width !== w || offB.current.height !== h) {
      offB.current.width = w;
      offB.current.height = h;
    }
    return { a: offA.current, b: offB.current };
  };

  const renderAtToCanvas = useCallback(
    (
      targetCanvas: HTMLCanvasElement,
      t: number,
      opts: {
        scope: PlaybackScope;
        includeGrid: boolean;
        includeSubtitles: boolean;
      }
    ) => {
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;
      const w = targetCanvas.width;
      const h = targetCanvas.height;
      const {
        entries: curEntries,
        activeSceneId: curActiveId,
        globalStyle: style,
        presenterOverlay: presenter,
        brandKit: curBrandKit,
        watermarkImg: curWatermarkImg,
        duration: totalDur,
      } = propsRef.current;

      const applyFinalOverlays = (
        rc: ReturnType<typeof createRenderContext>,
        progress01: number
      ) => {
        if (presenter?.mediaEl) drawPresenterOverlay(rc, presenter);
        drawRetroCrtPostProcess(rc);
        drawBrandWatermark(rc, curWatermarkImg ?? null, curBrandKit);
        drawProgressBarOverlay(rc, progress01, curBrandKit);
        if (opts.includeGrid) drawCoordinateOverlay(rc);
      };

      if (opts.scope === 'scene') {
        const entry = curEntries.find((e) => e.scene.id === curActiveId) ?? curEntries[0];
        if (!entry) return;
        const rc = createRenderContext(ctx, w, h, style, t);
        entry.compiled.render(rc, t, style.bgPrimary);
        const p01 = t / Math.max(0.1, entry.compiled.duration);
        applyFinalOverlays(rc, p01);
        if (opts.includeSubtitles && entry.scene.narration.trim()) {
          drawSubtitleOverlay(rc, entry.scene.narration, p01);
        }
        return;
      }

      // Full Movie composite mode with scene-to-scene transitions
      if (curEntries.length === 0) return;
      const movieProgress01 = t / Math.max(0.1, totalDur);

      // Check if we're inside a transition overlap between entry[i-1] and entry[i]
      let transitionIdx = -1;
      for (let i = 1; i < curEntries.length; i++) {
        const curr = curEntries[i];
        const prev = curEntries[i - 1];
        if (t >= curr.globalStart && t < prev.globalEnd && curr.transitionInDur > 0.01) {
          transitionIdx = i;
          break;
        }
      }

      if (transitionIdx > 0) {
        const prev = curEntries[transitionIdx - 1];
        const next = curEntries[transitionIdx];
        const { a, b } = ensureOffscreen(w, h);
        const ctxA = a.getContext('2d');
        const ctxB = b.getContext('2d');
        if (ctxA && ctxB) {
          const rcA = createRenderContext(ctxA, w, h, style, t);
          prev.compiled.render(rcA, Math.max(0, t - prev.globalStart), style.bgPrimary);

          const rcB = createRenderContext(ctxB, w, h, style, t);
          next.compiled.render(rcB, Math.max(0, t - next.globalStart), style.bgPrimary);

          const alpha = (t - next.globalStart) / Math.max(0.01, prev.globalEnd - next.globalStart);
          compositeSceneTransition(ctx, w, h, a, b, next.scene.transition, alpha);

          const overlayRc = createRenderContext(ctx, w, h, style, t);
          applyFinalOverlays(overlayRc, movieProgress01);
          if (opts.includeSubtitles) {
            const activeSub = alpha < 0.5 ? prev : next;
            if (activeSub.scene.narration.trim()) {
              const localT = Math.max(0, t - activeSub.globalStart);
              drawSubtitleOverlay(
                overlayRc,
                activeSub.scene.narration,
                localT / Math.max(0.1, activeSub.compiled.duration)
              );
            }
          }
          return;
        }
      }

      // Single active scene in full movie timeline
      const activeEntry =
        curEntries.find((e) => t >= e.globalStart && t <= e.globalEnd) ??
        curEntries[curEntries.length - 1];
      const localT = Math.max(0, Math.min(activeEntry.compiled.duration, t - activeEntry.globalStart));
      const rc = createRenderContext(ctx, w, h, style, t);
      activeEntry.compiled.render(rc, localT, style.bgPrimary);
      applyFinalOverlays(rc, movieProgress01);
      if (opts.includeSubtitles && activeEntry.scene.narration.trim()) {
        drawSubtitleOverlay(
          rc,
          activeEntry.scene.narration,
          localT / Math.max(0.1, activeEntry.compiled.duration)
        );
      }
    },
    []
  );

  const paintLive = useCallback(
    (t: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const p = propsRef.current;
      renderAtToCanvas(canvas, t, {
        scope: p.scope,
        includeGrid: p.showGrid,
        includeSubtitles: p.subtitlesEnabled,
      });

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const rc = createRenderContext(ctx, canvas.width, canvas.height, p.globalStyle, t);

      if (p.showSafeGuides) {
        drawSafeAreaGuides(rc);
      }

      // Draw selection brackets around selectedObjectId (when paused or in Move mode)
      if (p.selectedObjectId && (!p.isPlaying || p.moveMode)) {
        const activeEntry =
          p.scope === 'scene'
            ? p.entries.find((en) => en.scene.id === p.activeSceneId) ?? p.entries[0]
            : p.entries.find((en) => t >= en.globalStart && t <= en.globalEnd) ?? p.entries[0];
        if (activeEntry?.compiled.getVisibleObjects) {
          const localT =
            p.scope === 'scene' ? t : Math.max(0, t - activeEntry.globalStart);
          const selObj = activeEntry.compiled
            .getVisibleObjects(localT)
            .find((b) => b.id === p.selectedObjectId);
          if (selObj && dragRef.current?.obj.id !== selObj.id) {
            const c = worldToCanvas(rc, selObj.center);
            const bw = selObj.width * rc.scale;
            const bh = selObj.height * rc.scale;
            const x1 = c.cx - bw / 2;
            const y1 = c.cy - bh / 2;
            const tagW = Math.max(66, selObj.id.length * 7.8 + 14);
            const tagX = Math.max(4, Math.min(canvas.width - tagW - 4, x1));
            const tagY = y1 > 24 ? y1 - 21 : Math.min(canvas.height - 22, y1 + 4);
            ctx.save();
            ctx.strokeStyle = 'rgba(88, 196, 221, 0.9)';
            ctx.lineWidth = 1.75;
            ctx.setLineDash([5, 4]);
            ctx.strokeRect(x1, y1, bw, bh);
            ctx.setLineDash([]);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
            ctx.fillRect(tagX, tagY, tagW, 18);
            ctx.fillStyle = '#9CDCEB';
            ctx.font = '600 10.5px "IBM Plex Mono", monospace';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(selObj.id, tagX + 6, tagY + 9);
            ctx.restore();
          }
        }
      }

      // Draw interactive selection / drag-reposition guides when Move Mode is active
      if (p.moveMode) {
        const activeDrag = dragRef.current;
        const hoverObj = hoverObjRef.current;

        if (activeDrag) {
          const { obj, dx, dy, snappedX, snappedY } = activeDrag;
          const destCenter = { x: obj.center.x + dx, y: obj.center.y + dy };
          const c = worldToCanvas(rc, destCenter);
          const bw = obj.width * rc.scale;
          const bh = obj.height * rc.scale;

          ctx.save();
          // Smart center snap guide lines
          ctx.setLineDash([5, 5]);
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
          if (snappedX) {
            const ox = worldToCanvas(rc, { x: 0, y: 0 }).cx;
            ctx.beginPath();
            ctx.moveTo(ox, 0);
            ctx.lineTo(ox, canvas.height);
            ctx.stroke();
          }
          if (snappedY) {
            const oy = worldToCanvas(rc, { x: 0, y: 0 }).cy;
            ctx.beginPath();
            ctx.moveTo(0, oy);
            ctx.lineTo(canvas.width, oy);
            ctx.stroke();
          }

          // Dragging ghost target box
          const boxX = c.cx - bw / 2;
          const boxY = c.cy - bh / 2;
          ctx.setLineDash([6, 4]);
          ctx.strokeStyle = '#58C4DD';
          ctx.fillStyle = 'rgba(88, 196, 221, 0.12)';
          ctx.lineWidth = 2;
          ctx.fillRect(boxX, boxY, bw, bh);
          ctx.strokeRect(boxX, boxY, bw, bh);

          // Variable tag (clamped inside canvas bounds)
          const dragLabel = `${obj.id} (${dx >= 0 ? '+' : ''}${dx.toFixed(1)}, ${dy >= 0 ? '+' : ''}${dy.toFixed(1)})`;
          const dragTagW = Math.max(128, dragLabel.length * 7.0 + 14);
          const dragTagX = Math.max(4, Math.min(canvas.width - dragTagW - 4, boxX));
          const dragTagY = boxY > 24 ? boxY - 22 : Math.min(canvas.height - 24, boxY + 4);
          ctx.setLineDash([]);
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(dragTagX, dragTagY, dragTagW, 20);
          ctx.fillStyle = '#9CDCEB';
          ctx.font = '600 11px "IBM Plex Mono", monospace';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(dragLabel, dragTagX + 6, dragTagY + 10);
          ctx.restore();
        } else if (hoverObj && hoverObj.id !== p.selectedObjectId) {
          const c = worldToCanvas(rc, hoverObj.center);
          const bw = hoverObj.width * rc.scale;
          const bh = hoverObj.height * rc.scale;
          const boxX = c.cx - bw / 2;
          const boxY = c.cy - bh / 2;
          const hovW = Math.max(66, hoverObj.id.length * 8 + 14);
          const hovX = Math.max(4, Math.min(canvas.width - hovW - 4, boxX));
          const hovY = boxY > 24 ? boxY - 21 : Math.min(canvas.height - 22, boxY + 4);
          ctx.save();
          ctx.strokeStyle = 'rgba(88, 196, 221, 0.75)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 4]);
          ctx.strokeRect(boxX, boxY, bw, bh);
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
          ctx.fillRect(hovX, hovY, hovW, 18);
          ctx.fillStyle = '#9CDCEB';
          ctx.font = '600 11px "IBM Plex Mono", monospace';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(hoverObj.id, hovX + 6, hovY + 9);
          ctx.restore();
        }
      }
    },
    [renderAtToCanvas]
  );

  // Paint immediately when paused or visual settings change
  useEffect(() => {
    paintLive(timeRef.current);
  }, [
    entries,
    activeSceneId,
    scope,
    aspect,
    globalStyle,
    showGrid,
    showSafeGuides,
    subtitlesEnabled,
    currentTime,
    presenterOverlay,
    brandKit,
    watermarkImg,
    selectedObjectId,
    moveMode,
    paintLive,
  ]);

  // 60fps animation loop
  useEffect(() => {
    let rafId = 0;
    let lastTs: number | null = null;

    const tick = (ts: number) => {
      if (lastTs === null) lastTs = ts;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const p = propsRef.current;
      if (p.isPlaying) {
        let next = timeRef.current + dt * p.speed;
        if (next >= p.duration) {
          if (p.loop) {
            next = p.duration > 0 ? next % p.duration : 0;
          } else {
            next = p.duration;
            timeRef.current = next;
            paintLive(next);
            p.onTimeUpdate(next);
            p.onEnded();
            rafId = requestAnimationFrame(tick);
            return;
          }
        }
        timeRef.current = next;
        paintLive(next);

        if (ts - lastUiSyncRef.current > 55) {
          lastUiSyncRef.current = ts;
          p.onTimeUpdate(next);
        }
      } else if (
        p.presenterOverlay?.mediaEl &&
        p.presenterOverlay.mediaEl instanceof HTMLVideoElement &&
        p.presenterOverlay.mediaEl.readyState >= 2
      ) {
        // Keep live webcam / presenter video crisp even while paused
        paintLive(timeRef.current);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [paintLive]);

  // Fullscreen & stage container ResizeObserver for exact proportional PC fit
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    const el = canvasBoxWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 20 && rect.height > 20) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      exportCurrentPng: (filename: string) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const a = document.createElement('a');
        a.download = `${filename.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
        a.href = canvas.toDataURL('image/png');
        a.click();
      },
      renderAtToCanvas,
    }),
    [renderAtToCanvas]
  );

  const preset = ASPECT_PRESETS[aspect];

  // Compute exact display CSS dimensions so the canvas fits inside the desktop viewport cleanly without clipping
  const canvasRatio = preset.previewWidth / preset.previewHeight;
  let fittedStyle: React.CSSProperties = {
    aspectRatio: `${preset.previewWidth} / ${preset.previewHeight}`,
  };
  if (stageSize && stageSize.width > 40 && stageSize.height > 40) {
    const availW = Math.max(120, stageSize.width - 12);
    const availH = Math.max(120, stageSize.height - 12);
    if (availW / availH > canvasRatio) {
      fittedStyle = {
        height: `${Math.floor(availH)}px`,
        width: `${Math.floor(availH * canvasRatio)}px`,
      };
    } else {
      fittedStyle = {
        width: `${Math.floor(availW)}px`,
        height: `${Math.floor(availW / canvasRatio)}px`,
      };
    }
  }

  const getWorldFromPointer = (e: React.PointerEvent<HTMLCanvasElement>): Vec2 | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const rc = createRenderContext(ctx, canvas.width, canvas.height, globalStyle, timeRef.current);
    return canvasPxToWorld(rc, px, py);
  };

  const hitTestSceneObject = (worldPt: Vec2): VisibleObjectBounds | null => {
    const activeEntry =
      scope === 'scene'
        ? entries.find((en) => en.scene.id === activeSceneId) ?? entries[0]
        : entries.find((en) => timeRef.current >= en.globalStart && timeRef.current <= en.globalEnd) ?? entries[0];
    if (!activeEntry?.compiled.getVisibleObjects) return null;
    const localT =
      scope === 'scene'
        ? timeRef.current
        : Math.max(0, timeRef.current - activeEntry.globalStart);
    const visible = activeEntry.compiled.getVisibleObjects(localT);
    // Search top-down (reverse draw order)
    for (let i = visible.length - 1; i >= 0; i--) {
      const b = visible[i];
      if (
        Math.abs(worldPt.x - b.center.x) <= b.width / 2 + 0.15 &&
        Math.abs(worldPt.y - b.center.y) <= b.height / 2 + 0.15
      ) {
        return b;
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const worldPt = getWorldFromPointer(e);
    if (!worldPt) return;

    // Shift-click anywhere or normal click in Move mode selects an object for editing
    if (!moveMode && !e.shiftKey) return;
    const hit = hitTestSceneObject(worldPt);
    if (!hit) return;

    onSelectObject?.(hit.id);

    if (!moveMode) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      obj: hit,
      startWorld: worldPt,
      dx: 0,
      dy: 0,
      snappedX: false,
      snappedY: false,
    };
    paintLive(timeRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const worldPt = getWorldFromPointer(e);
    if (!worldPt) return;
    setHoverCoord(worldPt);

    if (moveMode) {
      if (dragRef.current) {
        let dx = worldPt.x - dragRef.current.startWorld.x;
        let dy = worldPt.y - dragRef.current.startWorld.y;
        const targetX = dragRef.current.obj.center.x + dx;
        const targetY = dragRef.current.obj.center.y + dy;
        let snappedX = false;
        let snappedY = false;
        if (Math.abs(targetX) < 0.18) {
          dx = -dragRef.current.obj.center.x;
          snappedX = true;
        }
        if (Math.abs(targetY) < 0.18) {
          dy = -dragRef.current.obj.center.y;
          snappedY = true;
        }
        dragRef.current.dx = dx;
        dragRef.current.dy = dy;
        dragRef.current.snappedX = snappedX;
        dragRef.current.snappedY = snappedY;
        paintLive(timeRef.current);
      } else {
        const hit = hitTestSceneObject(worldPt);
        if (hoverObjRef.current?.id !== hit?.id) {
          hoverObjRef.current = hit;
          paintLive(timeRef.current);
        }
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return;
    const { obj, dx, dy } = dragRef.current;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // already released
    }
    if ((Math.abs(dx) > 0.04 || Math.abs(dy) > 0.04) && onDragMoveObject) {
      onDragMoveObject(obj.id, dx, dy);
    } else {
      paintLive(timeRef.current);
    }
  };

  const toggleFullscreen = () => {
    if (!stageContainerRef.current) return;
    if (!document.fullscreenElement) {
      stageContainerRef.current.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <div
      ref={stageContainerRef}
      className="flex h-full min-h-0 flex-col gap-2 rounded-xl border border-slate-800/90 bg-[#0B0F1A] p-2.5"
    >
      {/* Top Canvas Toolbar (Aligned 2-Row Layout) */}
      <div className="flex shrink-0 flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2 text-xs text-slate-400">
            <span className="truncate font-medium text-slate-200">{projectTitle}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums shrink-0">
              {preset.previewWidth}×{preset.previewHeight}
            </span>
            {previewBadgeText && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[#B9A3FF] whitespace-nowrap shrink-0">
                  {previewBadgeText}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Aspect Ratio Switcher */}
            <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5">
              {(['16:9', '9:16', '1:1'] as AspectPreset[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeAspect(id)}
                  className={`rounded px-2 py-0.5 font-mono text-[10px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    aspect === id ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {id}
                </button>
              ))}
            </div>

            {onActivateShortsMode && (
              <button
                type="button"
                onClick={onActivateShortsMode}
                title="1-Click Viral Shorts Mode: 9:16 vertical + Bold Pop captions + Progress bar"
                className={`inline-flex h-7 items-center rounded-md border px-2 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  aspect === '9:16' && globalStyle.subtitleStyle === 'shorts-pop'
                    ? 'border-amber-400/70 bg-amber-400/15 text-amber-200'
                    : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-amber-400/50 hover:text-white'
                }`}
              >
                Shorts
              </button>
            )}

            <button
              type="button"
              onClick={onToggleMute}
              title={audioConfig.muted ? 'Unmute preview audio' : 'Mute preview audio'}
              aria-label={audioConfig.muted ? 'Unmute audio' : 'Mute audio'}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-800 bg-slate-950 text-slate-400 hover:text-white shrink-0"
            >
              {audioConfig.muted ? (
                <VolumeX className="h-3.5 w-3.5 text-rose-400" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-[#58C4DD]" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              title="Toggle fullscreen preview"
              aria-label="Toggle fullscreen preview"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-800 bg-slate-950 text-slate-400 hover:text-white shrink-0"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Render Engine Style Switcher */}
          <div className="flex flex-wrap items-center gap-0.5 rounded-lg border border-slate-800 bg-slate-950 p-0.5">
            {QUICK_RENDER_STYLES.map((rs) => (
              <button
                key={rs.id}
                type="button"
                onClick={() => onChangeRenderStyle(rs.id)}
                className={`rounded px-2 py-0.5 text-[10.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  globalStyle.renderStyle === rs.id
                    ? 'bg-[#58C4DD]/20 text-[#9CDCEB]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {rs.label}
              </button>
            ))}
          </div>

          {/* Canvas Inspection Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setMoveMode((v) => !v)}
              aria-pressed={moveMode}
              title="Click or drag objects directly on canvas to select & reposition them"
              className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                moveMode
                  ? 'border-amber-400/70 bg-amber-400/15 text-amber-200'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Move className="h-3 w-3" />
              <span>Select / Move</span>
            </button>

            <button
              type="button"
              onClick={onToggleGrid}
              aria-pressed={showGrid}
              title="Toggle coordinate axes"
              className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                showGrid
                  ? 'border-[#58C4DD]/50 bg-[#58C4DD]/15 text-[#9CDCEB]'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Grid3X3 className="h-3 w-3" />
              <span>Axes</span>
            </button>

            <button
              type="button"
              onClick={onToggleSafeGuides}
              aria-pressed={showSafeGuides}
              title="Toggle safe-area & rule-of-thirds guides"
              className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                showSafeGuides
                  ? 'border-[#58C4DD]/50 bg-[#58C4DD]/15 text-[#9CDCEB]'
                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Scan className="h-3 w-3" />
              <span>Guides</span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Canvas Stage — Automatically fits 100% inside center PC bounds */}
      <div
        ref={canvasBoxWrapRef}
        className="relative flex min-h-[240px] w-full flex-1 items-center justify-center overflow-hidden rounded-lg bg-[#05070D] p-1.5"
      >
        <canvas
          ref={canvasRef}
          width={preset.previewWidth}
          height={preset.previewHeight}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            setHoverCoord(null);
            if (!dragRef.current && hoverObjRef.current) {
              hoverObjRef.current = null;
              paintLive(timeRef.current);
            }
          }}
          onClick={(e) => {
            if (!moveMode && !e.shiftKey) onTogglePlay();
          }}
          aria-label="Manim Studio live video viewport"
          style={fittedStyle}
          className={`block max-h-full max-w-full rounded-md border border-slate-900 bg-black shadow-2xl ${
            moveMode ? 'cursor-move' : 'cursor-pointer'
          }`}
        />
      </div>

      {/* Coordinate Inspection Footer */}
      <div className="flex shrink-0 items-center justify-between gap-3 text-[11px] text-slate-500">
        <span className="min-w-0 truncate">
          {moveMode
            ? 'Select/Move Mode: click to edit in Inspector or drag to reposition (auto-snaps to center)'
            : 'Click canvas to play/pause · Shift+click any element to edit visually'}
        </span>
        <span className="shrink-0 font-mono tabular-nums text-slate-400">
          {hoverCoord
            ? `x: ${hoverCoord.x >= 0 ? '+' : ''}${hoverCoord.x.toFixed(2)} · y: ${hoverCoord.y >= 0 ? '+' : ''}${hoverCoord.y.toFixed(2)}`
            : `Preset: ${globalStyle.presetName}`}
        </span>
      </div>
    </div>
  );
});
