/**
 * Web Audio engine for decoding WAV/MP3 tracks, extracting real waveform peaks,
 * and routing synchronized voiceovers + background music (with auto-ducking) during preview and export.
 */

export interface DecodedAudioClip {
  buffer: AudioBuffer;
  duration: number;
  peaks: number[];
}

let sharedAudioCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  if (!sharedAudioCtx) {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function extractWaveformPeaks(buffer: AudioBuffer, bars = 48): number[] {
  const channel = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(channel.length / bars));
  const peaks: number[] = [];
  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    const end = Math.min(channel.length, start + blockSize);
    let max = 0;
    for (let j = start; j < end; j++) {
      const v = Math.abs(channel[j]);
      if (v > max) max = v;
    }
    peaks.push(Math.max(0.08, Math.min(1, max)));
  }
  return peaks;
}

export async function decodeAudioDataUrl(dataUrl: string, bars = 48): Promise<DecodedAudioClip> {
  const res = await fetch(dataUrl);
  const arrayBuf = await res.arrayBuffer();
  const ctx = getAudioContext();
  const buffer = await ctx.decodeAudioData(arrayBuf.slice(0));
  return {
    buffer,
    duration: buffer.duration,
    peaks: extractWaveformPeaks(buffer, bars),
  };
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read audio file.'));
    reader.readAsDataURL(file);
  });
}

export interface ScheduledAudioClip {
  buffer: AudioBuffer;
  startSec: number;
  volume: number;
  loop?: boolean;
  totalDuration?: number;
}

export interface ExportSfxEvent {
  timeSec: number;
  buffer: AudioBuffer;
}

/**
 * Mix voiceover clips, background music (with automatic ducking), and synthesized motion foley SFX
 * into a MediaStream suitable for attaching to a MediaRecorder WebM video export.
 */
export function createMixedExportAudioStream(params: {
  voiceClips: { buffer: AudioBuffer; startSec: number }[];
  musicBuffer?: AudioBuffer;
  sfxEvents?: ExportSfxEvent[];
  sfxEnabled?: boolean;
  sfxVolume?: number;
  totalDuration: number;
  voiceVolume: number;
  musicVolume: number;
  duckingEnabled: boolean;
  muted: boolean;
}): { stream: MediaStream | null; stop: () => void } {
  const hasSfx = Boolean(params.sfxEnabled && params.sfxEvents && params.sfxEvents.length > 0);
  if (params.muted || (params.voiceClips.length === 0 && !params.musicBuffer && !hasSfx)) {
    return { stream: null, stop: () => {} };
  }

  const ctx = getAudioContext();
  const dest = ctx.createMediaStreamDestination();
  const now = ctx.currentTime + 0.03;
  const activeNodes: AudioScheduledSourceNode[] = [];

  // Schedule voiceover tracks
  for (const clip of params.voiceClips) {
    const src = ctx.createBufferSource();
    src.buffer = clip.buffer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(params.voiceVolume, now + clip.startSec);
    src.connect(gain);
    gain.connect(dest);
    src.start(now + clip.startSec);
    activeNodes.push(src);
  }

  // Schedule synthesized motion foley SFX cues
  if (hasSfx && params.sfxEvents) {
    const sfxGainLevel = Math.max(0, Math.min(1, params.sfxVolume ?? 0.45));
    for (const ev of params.sfxEvents) {
      if (ev.timeSec > params.totalDuration) continue;
      const src = ctx.createBufferSource();
      src.buffer = ev.buffer;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(sfxGainLevel, now + Math.max(0, ev.timeSec));
      src.connect(gain);
      gain.connect(dest);
      src.start(now + Math.max(0, ev.timeSec));
      activeNodes.push(src);
    }
  }

  // Schedule background music with automatic ducking under narration clips
  if (params.musicBuffer && params.musicVolume > 0.001) {
    const musicSrc = ctx.createBufferSource();
    musicSrc.buffer = params.musicBuffer;
    musicSrc.loop = true;

    const musicGain = ctx.createGain();
    const baseVol = params.musicVolume;
    const duckVol = params.duckingEnabled ? baseVol * 0.28 : baseVol;

    musicGain.gain.setValueAtTime(0.0001, now);
    musicGain.gain.linearRampToValueAtTime(baseVol, now + Math.min(0.6, params.totalDuration * 0.15));

    if (params.duckingEnabled) {
      for (const clip of params.voiceClips) {
        const duckStart = now + clip.startSec;
        const duckEnd = duckStart + clip.buffer.duration;
        musicGain.gain.setValueAtTime(baseVol, Math.max(now + 0.02, duckStart - 0.2));
        musicGain.gain.linearRampToValueAtTime(duckVol, duckStart + 0.05);
        musicGain.gain.setValueAtTime(duckVol, duckEnd);
        musicGain.gain.linearRampToValueAtTime(baseVol, duckEnd + 0.35);
      }
    }

    // Gentle fade out at end of video
    const fadeStart = now + Math.max(0.1, params.totalDuration - 0.8);
    musicGain.gain.setValueAtTime(baseVol, fadeStart);
    musicGain.gain.linearRampToValueAtTime(0.0001, now + params.totalDuration);

    musicSrc.connect(musicGain);
    musicGain.connect(dest);
    musicSrc.start(now);
    musicSrc.stop(now + params.totalDuration + 0.2);
    activeNodes.push(musicSrc);
  }

  return {
    stream: dest.stream,
    stop: () => {
      activeNodes.forEach((node) => {
        try {
          node.stop();
        } catch {
          // already stopped
        }
      });
    },
  };
}
