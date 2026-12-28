/**
 * 100% Free Built-In Procedural Audio, Music & Motion Foley Engine.
 * Runs entirely in the browser via Web Audio API (OfflineAudioContext + real 16-bit WAV export)
 * with zero external API keys or fees.
 */

import { DecodedAudioClip, extractWaveformPeaks, getAudioContext } from './audioEngine';
import { CompiledProjectSceneEntry } from './project';

export type FreeMusicMoodId =
  | 'cinematic-science'
  | 'keynote-pulse'
  | 'lofi-chill'
  | 'uplifting-explainer'
  | 'deep-space'
  | 'minimal-piano';

export interface FreeMusicMoodPreset {
  id: FreeMusicMoodId;
  name: string;
  tagline: string;
  defaultBpm: number;
  defaultKey: MusicKeyRoot;
  defaultEnergy: number;
  accentHex: string;
  chords: number[][]; // semitone intervals from key root
  arpPattern: number[];
  hasBeat: boolean;
  beatStyle: 'none' | 'pulse' | 'lofi' | 'uplifting';
  padCutoff: number;
}

export type MusicKeyRoot = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'Bb';

export const MUSIC_KEYS: { id: MusicKeyRoot; midi: number; label: string }[] = [
  { id: 'C', midi: 48, label: 'C' },
  { id: 'D', midi: 50, label: 'D' },
  { id: 'E', midi: 52, label: 'E' },
  { id: 'F', midi: 53, label: 'F' },
  { id: 'G', midi: 55, label: 'G' },
  { id: 'A', midi: 57, label: 'A' },
  { id: 'Bb', midi: 58, label: 'B♭' },
];

export const FREE_MUSIC_MOODS: FreeMusicMoodPreset[] = [
  {
    id: 'cinematic-science',
    name: 'Cinematic Science',
    tagline: 'Warm ambient pads + glassy arpeggios for tech & math explainers',
    defaultBpm: 96,
    defaultKey: 'D',
    defaultEnergy: 0.65,
    accentHex: '#58C4DD',
    // Dm9 -> Bbmaj7 -> Fmaj7 -> Csus4
    chords: [
      [0, 3, 7, 10, 14],
      [-4, 0, 3, 7, 10],
      [3, 7, 10, 14, 15],
      [-2, 2, 5, 7, 10],
    ],
    arpPattern: [0, 2, 3, 4, 2, 3, 1, 4],
    hasBeat: true,
    beatStyle: 'pulse',
    padCutoff: 1150,
  },
  {
    id: 'keynote-pulse',
    name: 'Keynote Pulse',
    tagline: 'Crisp modern product-launch groove with punchy bass & plucks',
    defaultBpm: 114,
    defaultKey: 'C',
    defaultEnergy: 0.78,
    accentHex: '#7C6BFF',
    // Cmaj9 -> Am9 -> Fmaj7 -> G6
    chords: [
      [0, 4, 7, 11, 14],
      [-3, 0, 4, 7, 11],
      [5, 9, 12, 16, 19],
      [7, 11, 14, 16, 19],
    ],
    arpPattern: [0, 1, 2, 4, 2, 1, 3, 2],
    hasBeat: true,
    beatStyle: 'uplifting',
    padCutoff: 1450,
  },
  {
    id: 'lofi-chill',
    name: 'Lo-Fi Focus',
    tagline: 'Dusty Rhodes-style chords, gentle swing & mellow study beat',
    defaultBpm: 82,
    defaultKey: 'F',
    defaultEnergy: 0.55,
    accentHex: '#F7D96F',
    // Fmaj9 -> Dm9 -> Gm9 -> C13
    chords: [
      [0, 4, 7, 11, 14],
      [-3, 0, 4, 7, 11],
      [2, 5, 9, 12, 16],
      [-5, -1, 2, 4, 9],
    ],
    arpPattern: [0, 2, 4, 3, 1, 2, 3, 4],
    hasBeat: true,
    beatStyle: 'lofi',
    padCutoff: 880,
  },
  {
    id: 'uplifting-explainer',
    name: 'Uplifting Story',
    tagline: 'Bright optimistic progression for tutorials, launches & demos',
    defaultBpm: 108,
    defaultKey: 'G',
    defaultEnergy: 0.72,
    accentHex: '#83C167',
    // G -> D/F# -> Em7 -> Cadd9
    chords: [
      [0, 4, 7, 12, 14],
      [-1, 2, 7, 11, 14],
      [-3, 0, 4, 7, 11],
      [5, 9, 12, 14, 16],
    ],
    arpPattern: [0, 2, 3, 2, 4, 3, 1, 2],
    hasBeat: true,
    beatStyle: 'uplifting',
    padCutoff: 1550,
  },
  {
    id: 'deep-space',
    name: 'Deep Space Ambient',
    tagline: 'Beatless ethereal soundscape for voiceover-heavy documentaries',
    defaultBpm: 72,
    defaultKey: 'A',
    defaultEnergy: 0.45,
    accentHex: '#B9A3FF',
    // Am9 -> Fmaj7#11 -> Cmaj9 -> Em9
    chords: [
      [0, 3, 7, 10, 14],
      [-4, 0, 3, 6, 10],
      [3, 7, 10, 14, 17],
      [-5, -2, 2, 5, 9],
    ],
    arpPattern: [0, 3, 4, 2, 1, 4, 3, 2],
    hasBeat: false,
    beatStyle: 'none',
    padCutoff: 950,
  },
  {
    id: 'minimal-piano',
    name: 'Minimal Keys',
    tagline: 'Clean acoustic-like felt keys for calm, articulate clarity',
    defaultBpm: 88,
    defaultKey: 'E',
    defaultEnergy: 0.5,
    accentHex: '#5CD0B3',
    // Emaj7 -> C#m9 -> Amaj7 -> Bsus4
    chords: [
      [0, 4, 7, 11, 16],
      [-3, 0, 4, 7, 11],
      [5, 9, 12, 16, 19],
      [-5, -2, 2, 7, 11],
    ],
    arpPattern: [0, 1, 2, 3, 4, 3, 2, 1],
    hasBeat: false,
    beatStyle: 'none',
    padCutoff: 1200,
  },
];

export interface GenerateMusicOptions {
  mood: FreeMusicMoodId;
  bpm: number;
  keyRoot: MusicKeyRoot;
  energy: number; // 0..1
  durationSec: number; // 12..60
  seed?: number;
}

export interface GeneratedMusicResult {
  name: string;
  dataUrl: string;
  wavBlob: Blob;
  clip: DecodedAudioClip;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function seededRand(seed: number): () => number {
  let s = (seed >>> 0) || 1337;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

/**
 * Encode an AudioBuffer into a standard 16-bit PCM WAV Blob.
 */
export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const ch0 = buffer.getChannelData(0);
  const ch1 = numChannels > 1 ? buffer.getChannelData(1) : ch0;

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const s0 = Math.max(-1, Math.min(1, ch0[i]));
    view.setInt16(offset, s0 < 0 ? s0 * 0x8000 : s0 * 0x7fff, true);
    offset += 2;
    if (numChannels > 1) {
      const s1 = Math.max(-1, Math.min(1, ch1[i]));
      view.setInt16(offset, s1 < 0 ? s1 * 0x8000 : s1 * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([out], { type: 'audio/wav' });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to encode audio data.'));
    reader.readAsDataURL(blob);
  });
}

function createNoiseBuffer(ctx: BaseAudioContext, seconds = 1): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    // Slight pink tilt for warmer percussion & whooshes
    last = (last + 0.08 * white) / 1.08;
    data[i] = white * 0.65 + last * 1.6;
  }
  return buf;
}

/**
 * Render a complete studio-grade royalty-free soundtrack using OfflineAudioContext.
 */
export async function generateFreeMusicTrack(
  opts: GenerateMusicOptions
): Promise<GeneratedMusicResult> {
  const preset = FREE_MUSIC_MOODS.find((m) => m.id === opts.mood) ?? FREE_MUSIC_MOODS[0];
  const keyInfo = MUSIC_KEYS.find((k) => k.id === opts.keyRoot) ?? MUSIC_KEYS[0];
  const bpm = Math.max(60, Math.min(150, opts.bpm));
  const energy = Math.max(0.15, Math.min(1, opts.energy));
  const durationSec = Math.max(8, Math.min(48, opts.durationSec));
  const rand = seededRand(opts.seed ?? Math.floor(Math.random() * 100000));

  const sampleRate = 22050; // Crisp stereo WAV while staying lightweight for autosave & instant render
  const frameCount = Math.ceil(sampleRate * durationSec);
  const offline = new OfflineAudioContext(2, frameCount, sampleRate);

  // Master bus: Warm compressor + gentle stereo echo send
  const masterGain = offline.createGain();
  masterGain.gain.setValueAtTime(0.001, 0);
  masterGain.gain.linearRampToValueAtTime(0.86, Math.min(0.8, durationSec * 0.08));
  masterGain.gain.setValueAtTime(0.86, Math.max(0.8, durationSec - 1.4));
  masterGain.gain.linearRampToValueAtTime(0.0001, durationSec);

  const compressor = offline.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 18;
  compressor.ratio.value = 3.5;
  compressor.attack.value = 0.01;
  compressor.release.value = 0.18;

  masterGain.connect(compressor);
  compressor.connect(offline.destination);

  // Stereo dotted-eighth delay send for studio airiness
  const beatSec = 60 / bpm;
  const delayL = offline.createDelay(2);
  const delayR = offline.createDelay(2);
  delayL.delayTime.value = beatSec * 0.75;
  delayR.delayTime.value = beatSec * 0.5;
  const delayFbL = offline.createGain();
  const delayFbR = offline.createGain();
  delayFbL.gain.value = 0.28;
  delayFbR.gain.value = 0.25;
  const delayFilter = offline.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.value = 2400;
  const delayWet = offline.createGain();
  delayWet.gain.value = 0.26;

  const delayIn = offline.createGain();
  delayIn.connect(delayFilter);
  delayFilter.connect(delayL);
  delayFilter.connect(delayR);
  delayL.connect(delayFbL);
  delayFbL.connect(delayR);
  delayR.connect(delayFbR);
  delayFbR.connect(delayL);

  const merger = offline.createChannelMerger(2);
  delayL.connect(merger, 0, 0);
  delayR.connect(merger, 0, 1);
  merger.connect(delayWet);
  delayWet.connect(masterGain);

  const barSec = beatSec * 4;
  const totalBars = Math.ceil(durationSec / barSec);
  const noiseBuf = createNoiseBuffer(offline, 0.5);

  // 1) Lush Warm Pads + Sub-Bass per bar
  for (let bar = 0; bar < totalBars; bar++) {
    const chord = preset.chords[bar % preset.chords.length];
    const barStart = bar * barSec;
    const barEnd = Math.min(durationSec, barStart + barSec + 0.18);
    if (barStart >= durationSec) break;

    // Warm filtered stereo pad
    const padFilter = offline.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.setValueAtTime(preset.padCutoff * (0.75 + energy * 0.45), barStart);
    padFilter.frequency.linearRampToValueAtTime(
      preset.padCutoff * (1.1 + energy * 0.5),
      barStart + barSec * 0.55
    );
    padFilter.frequency.linearRampToValueAtTime(
      preset.padCutoff * 0.8,
      Math.min(durationSec, barStart + barSec)
    );
    padFilter.Q.value = 0.9;

    const padGain = offline.createGain();
    const padLevel = preset.id === 'minimal-piano' ? 0.08 : 0.16 + energy * 0.05;
    padGain.gain.setValueAtTime(0.0001, barStart);
    padGain.gain.linearRampToValueAtTime(padLevel, barStart + Math.min(0.65, barSec * 0.28));
    padGain.gain.setValueAtTime(padLevel * 0.92, Math.max(barStart + 0.7, barEnd - 0.55));
    padGain.gain.linearRampToValueAtTime(0.0001, barEnd);

    padFilter.connect(padGain);
    padGain.connect(masterGain);
    padGain.connect(delayIn);

    const voicedNotes = chord.slice(0, 4);
    voicedNotes.forEach((semi, idx) => {
      const midi = keyInfo.midi + semi + (idx >= 2 ? 0 : 0);
      const freq = midiToFreq(midi);
      for (const detune of [-7, 7]) {
        const osc = offline.createOscillator();
        osc.type = preset.id === 'deep-space' ? 'triangle' : 'sawtooth';
        osc.frequency.value = freq;
        osc.detune.value = detune;
        const nGain = offline.createGain();
        nGain.gain.value = 1 / (voicedNotes.length * 2.2);
        osc.connect(nGain);
        nGain.connect(padFilter);
        osc.start(barStart);
        osc.stop(barEnd + 0.05);
      }
    });

    // Warm Sub-Bass on root note
    const bassMidi = keyInfo.midi + chord[0] - 12;
    const bassFreq = midiToFreq(bassMidi);
    const bassOsc = offline.createOscillator();
    bassOsc.type = 'sine';
    bassOsc.frequency.value = bassFreq;

    const bassHarm = offline.createOscillator();
    bassHarm.type = 'triangle';
    bassHarm.frequency.value = bassFreq * 2;

    const bassFilter = offline.createBiquadFilter();
    bassFilter.type = 'lowpass';
    bassFilter.frequency.value = 260;

    const bassGain = offline.createGain();
    const bassVol = preset.hasBeat ? 0.24 : 0.16;
    bassGain.gain.setValueAtTime(0.0001, barStart);
    bassGain.gain.linearRampToValueAtTime(bassVol, barStart + 0.06);
    bassGain.gain.exponentialRampToValueAtTime(bassVol * 0.65, Math.min(durationSec, barStart + barSec * 0.85));
    bassGain.gain.linearRampToValueAtTime(0.0001, barEnd);

    const harmGain = offline.createGain();
    harmGain.gain.value = 0.22;

    bassOsc.connect(bassGain);
    bassHarm.connect(harmGain);
    harmGain.connect(bassFilter);
    bassFilter.connect(bassGain);
    bassGain.connect(masterGain);

    bassOsc.start(barStart);
    bassHarm.start(barStart);
    bassOsc.stop(barEnd + 0.05);
    bassHarm.stop(barEnd + 0.05);

    // 2) Expressive Melodic Plucks / Keys / Arpeggio (8th notes)
    const stepsPerBar = 8;
    const stepSec = barSec / stepsPerBar;
    for (let s = 0; s < stepsPerBar; s++) {
      const t = barStart + s * stepSec;
      if (t >= durationSec - 0.1) break;

      // Probabilistic tasteful density based on energy & seed
      const density = preset.id === 'deep-space' ? 0.42 : 0.55 + energy * 0.4;
      if (s !== 0 && rand() > density) continue;

      const patIdx = preset.arpPattern[s % preset.arpPattern.length];
      const semi = chord[patIdx % chord.length];
      const octaveBoost = preset.id === 'minimal-piano' ? 12 : s % 3 === 2 ? 24 : 12;
      const noteFreq = midiToFreq(keyInfo.midi + semi + octaveBoost);

      const osc = offline.createOscillator();
      osc.type = preset.id === 'minimal-piano' ? 'triangle' : 'sine';
      osc.frequency.value = noteFreq;

      const overtone = offline.createOscillator();
      overtone.type = 'triangle';
      overtone.frequency.value = noteFreq * 2;
      const overGain = offline.createGain();
      overGain.gain.value = preset.id === 'lofi-chill' ? 0.14 : 0.22;

      const env = offline.createGain();
      const vel = (s === 0 ? 1 : 0.65 + rand() * 0.35) * (0.12 + energy * 0.08);
      const decay = preset.id === 'minimal-piano' ? stepSec * 2.4 : stepSec * 1.45;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(vel, t + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, Math.min(durationSec, t + decay));

      const panner = offline.createStereoPanner();
      panner.pan.value = Math.sin((bar * 8 + s) * 0.9) * 0.45;

      osc.connect(env);
      overtone.connect(overGain);
      overGain.connect(env);
      env.connect(panner);
      panner.connect(masterGain);
      panner.connect(delayIn);

      osc.start(t);
      overtone.start(t);
      osc.stop(Math.min(durationSec, t + decay + 0.05));
      overtone.stop(Math.min(durationSec, t + decay + 0.05));
    }

    // 3) Soft Modern Percussion Groove (if enabled for mood)
    if (preset.hasBeat && energy > 0.28) {
      for (let beat = 0; beat < 4; beat++) {
        const bt = barStart + beat * beatSec;
        if (bt >= durationSec - 0.05) break;

        // Soft warm kick
        const playKick =
          preset.beatStyle === 'uplifting'
            ? beat === 0 || beat === 2
            : preset.beatStyle === 'pulse'
              ? beat === 0 || beat === 2
              : beat === 0 || (beat === 2 && rand() > 0.35);

        if (playKick) {
          const kickOsc = offline.createOscillator();
          kickOsc.type = 'sine';
          kickOsc.frequency.setValueAtTime(118, bt);
          kickOsc.frequency.exponentialRampToValueAtTime(42, bt + 0.11);

          const kickGain = offline.createGain();
          const kVol = 0.26 * energy;
          kickGain.gain.setValueAtTime(kVol, bt);
          kickGain.gain.exponentialRampToValueAtTime(0.0001, bt + 0.22);

          kickOsc.connect(kickGain);
          kickGain.connect(masterGain);
          kickOsc.start(bt);
          kickOsc.stop(bt + 0.24);
        }

        // Soft snare / rim on beats 2 & 4
        if (beat === 1 || beat === 3) {
          const nSrc = offline.createBufferSource();
          nSrc.buffer = noiseBuf;
          const bp = offline.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = preset.beatStyle === 'lofi' ? 1100 : 1900;
          bp.Q.value = 1.2;

          const sGain = offline.createGain();
          const sVol = (preset.beatStyle === 'pulse' ? 0.07 : 0.12) * energy;
          sGain.gain.setValueAtTime(sVol, bt);
          sGain.gain.exponentialRampToValueAtTime(0.0001, bt + 0.12);

          nSrc.connect(bp);
          bp.connect(sGain);
          sGain.connect(masterGain);
          nSrc.start(bt);
          nSrc.stop(bt + 0.14);
        }

        // Gentle hi-hat / shaker ticks on 8th notes
        for (const sub of [0, 0.5]) {
          const ht = bt + sub * beatSec + (preset.beatStyle === 'lofi' && sub === 0.5 ? 0.025 : 0);
          if (ht >= durationSec - 0.04) break;
          const hSrc = offline.createBufferSource();
          hSrc.buffer = noiseBuf;
          const hp = offline.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 6500;

          const hGain = offline.createGain();
          const hVol = (sub === 0 ? 0.045 : 0.03) * energy;
          hGain.gain.setValueAtTime(hVol, ht);
          hGain.gain.exponentialRampToValueAtTime(0.0001, ht + 0.045);

          hSrc.connect(hp);
          hp.connect(hGain);
          hGain.connect(masterGain);
          hSrc.start(ht);
          hSrc.stop(ht + 0.055);
        }
      }
    }
  }

  const rendered = await offline.startRendering();
  const wavBlob = audioBufferToWavBlob(rendered);
  const dataUrl = await blobToDataUrl(wavBlob);

  return {
    name: `${preset.name} (${keyInfo.label} · ${bpm} BPM).wav`,
    dataUrl,
    wavBlob,
    clip: {
      buffer: rendered,
      duration: rendered.duration,
      peaks: extractWaveformPeaks(rendered, 56),
    },
  };
}

// ---------------------------------------------------------------------------
// Synthesized Motion Foley & Auto-SFX Engine (100% Free, Zero Assets Needed)
// ---------------------------------------------------------------------------

export type SfxKind =
  | 'whoosh'
  | 'pop'
  | 'chime'
  | 'data-pulse'
  | 'type-tick'
  | 'success-chord';

export interface SfxPresetMeta {
  id: SfxKind;
  label: string;
  description: string;
  accentHex: string;
}

export const SFX_PRESETS: SfxPresetMeta[] = [
  { id: 'whoosh', label: 'Silk Whoosh', description: 'Slides, transitions & data sweeps', accentHex: '#58C4DD' },
  { id: 'pop', label: 'Spring Pop', description: 'Cards, metrics, charts & bounces', accentHex: '#7C6BFF' },
  { id: 'chime', label: 'Glass Chime', description: 'Hero titles, callouts & highlights', accentHex: '#F7D96F' },
  { id: 'data-pulse', label: 'Data Ping', description: 'Servers, devices & network flow', accentHex: '#5CD0B3' },
  { id: 'type-tick', label: 'Crisp Tick', description: 'Code reveal & typing accents', accentHex: '#94A3B8' },
  { id: 'success-chord', label: 'Sparkle Chord', description: 'Confetti, bursts & finale reveals', accentHex: '#83C167' },
];

const sfxBufferCache = new Map<SfxKind, AudioBuffer>();

export function getSfxBuffer(kind: SfxKind): AudioBuffer {
  const cached = sfxBufferCache.get(kind);
  if (cached) return cached;

  const ctx = getAudioContext();
  const sr = ctx.sampleRate;

  const makeMono = (dur: number, fill: (t: number, i: number) => number): AudioBuffer => {
    const len = Math.max(1, Math.floor(sr * dur));
    const buf = ctx.createBuffer(1, len, sr);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = Math.max(-1, Math.min(1, fill(i / sr, i)));
    }
    return buf;
  };

  let buf: AudioBuffer;
  if (kind === 'pop') {
    buf = makeMono(0.11, (t) => {
      const env = Math.exp(-t * 42) * Math.min(1, t / 0.004);
      const freq = 340 + 460 * Math.exp(-t * 32);
      return Math.sin(2 * Math.PI * freq * t) * env * 0.55;
    });
  } else if (kind === 'whoosh') {
    let lp = 0;
    let lp2 = 0;
    buf = makeMono(0.32, (t) => {
      const env = Math.sin((t / 0.32) * Math.PI);
      const white = Math.random() * 2 - 1;
      const alpha = 0.04 + 0.16 * env;
      lp += alpha * (white - lp);
      lp2 += 0.025 * (lp - lp2);
      const band = lp - lp2;
      return band * env * 0.85;
    });
  } else if (kind === 'chime') {
    buf = makeMono(0.46, (t) => {
      const env = Math.exp(-t * 8.5) * Math.min(1, t / 0.006);
      const s1 = Math.sin(2 * Math.PI * 880 * t);
      const s2 = Math.sin(2 * Math.PI * 1318.5 * t) * 0.45 * Math.exp(-t * 4);
      const s3 = Math.sin(2 * Math.PI * 1760 * t) * 0.22 * Math.exp(-t * 9);
      return (s1 + s2 + s3) * env * 0.34;
    });
  } else if (kind === 'data-pulse') {
    buf = makeMono(0.22, (t) => {
      const env = Math.exp(-t * 18) * Math.min(1, t / 0.005);
      const f1 = 660 + 220 * Math.min(1, t / 0.07);
      const s1 = Math.sin(2 * Math.PI * f1 * t);
      const s2 = Math.sin(2 * Math.PI * 1320 * t) * 0.35;
      return (s1 + s2) * env * 0.36;
    });
  } else if (kind === 'type-tick') {
    buf = makeMono(0.045, (t) => {
      const env = Math.exp(-t * 110);
      const click = (Math.random() * 2 - 1) * 0.25 + Math.sin(2 * Math.PI * 1400 * t) * 0.5;
      return click * env * 0.35;
    });
  } else {
    // success-chord
    buf = makeMono(0.58, (t) => {
      const env = Math.exp(-t * 5.5) * Math.min(1, t / 0.012);
      const freqs = [523.25, 659.25, 783.99, 1174.66];
      let sum = 0;
      for (let k = 0; k < freqs.length; k++) {
        const dt = Math.max(0, t - k * 0.025);
        sum += Math.sin(2 * Math.PI * freqs[k] * dt) * Math.exp(-dt * 4.5);
      }
      return sum * env * 0.18;
    });
  }

  sfxBufferCache.set(kind, buf);
  return buf;
}

export function playOneShotSfx(kind: SfxKind, volume = 0.5): void {
  try {
    const ctx = getAudioContext();
    const src = ctx.createBufferSource();
    src.buffer = getSfxBuffer(kind);
    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1, volume));
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  } catch {
    // Ignore autoplay restriction before user gesture
  }
}

export interface ScheduledSfxEvent {
  timeSec: number;
  kind: SfxKind;
}

function classifyCueLabelToSfx(label: string): SfxKind | null {
  if (/wait|clear/i.test(label)) return null;
  if (/Confetti|ParticleBurst|Circumscribe|Flash/i.test(label)) return 'success-chord';
  if (/PopIn|BounceIn|ZoomIn|FlipIn|GrowFromCenter|GrowArrow/i.test(label)) return 'pop';
  if (/SlideIn|MoveAlongPath|Transform|ReplacementTransform|Shift|animate/i.test(label)) return 'whoosh';
  if (/Ripple|Pulse|Indicate|Wiggle|Create/i.test(label)) return 'data-pulse';
  if (/Write/i.test(label)) return 'chime';
  if (/FadeIn/i.test(label)) return 'type-tick';
  return null;
}

/**
 * Inspect compiled animation segments and scene transitions to produce
 * cleanly spaced motion foley SFX events for both live preview and WebM export.
 */
export function extractCueSfxEvents(
  entries: CompiledProjectSceneEntry[],
  scope: 'scene' | 'movie',
  activeSceneId: string
): ScheduledSfxEvent[] {
  const raw: ScheduledSfxEvent[] = [];
  const list =
    scope === 'movie'
      ? entries
      : entries.filter((e) => e.scene.id === activeSceneId);

  list.forEach((entry, idx) => {
    const offset = scope === 'movie' ? entry.globalStart : 0;
    if (scope === 'movie' && idx > 0) {
      raw.push({ timeSec: Math.max(0, offset - 0.04), kind: 'whoosh' });
    }
    for (const seg of entry.compiled.segments) {
      if (seg.kind !== 'play') continue;
      const kind = classifyCueLabelToSfx(seg.label);
      if (kind) {
        raw.push({ timeSec: offset + seg.start, kind });
      }
    }
  });

  raw.sort((a, b) => a.timeSec - b.timeSec);
  // Debounce so events never stack awkwardly within 0.22s
  const filtered: ScheduledSfxEvent[] = [];
  let lastT = -1;
  for (const ev of raw) {
    if (ev.timeSec - lastT >= 0.22) {
      filtered.push(ev);
      lastT = ev.timeSec;
    }
  }
  return filtered;
}

// ---------------------------------------------------------------------------
// Free Built-In Browser Speech Narrator (Web Speech API, Zero API Key)
// ---------------------------------------------------------------------------

export function getFreeBrowserVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  return voices.filter((v) => v.lang.toLowerCase().startsWith('en')).slice(0, 12);
}

export function speakFreeBrowserNarration(
  text: string,
  opts?: { rate?: number; pitch?: number; voiceURI?: string }
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const cleaned = text.trim();
  if (!cleaned) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(cleaned);
    u.rate = opts?.rate ?? 1.0;
    u.pitch = opts?.pitch ?? 1.0;
    if (opts?.voiceURI) {
      const found = window.speechSynthesis.getVoices().find((v) => v.voiceURI === opts.voiceURI);
      if (found) u.voice = found;
    }
    window.speechSynthesis.speak(u);
  } catch {
    // Browser speech not available
  }
}

export function stopFreeBrowserNarration(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}
