import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  AudioLines,
  Box,
  Camera,
  Copy,
  Download,
  FileJson,
  ImagePlus,
  Images,
  Layers,
  LayoutTemplate,
  Loader2,
  Mic,
  Music,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { synthesizeVoiceover } from '../engine/aiService';
import { DecodedAudioClip, fileToDataUrl } from '../engine/audioEngine';
import { PresenterOverlayOptions } from '../engine/characters';
import {
  FREE_MUSIC_MOODS,
  FreeMusicMoodId,
  generateFreeMusicTrack,
  speakFreeBrowserNarration,
  stopFreeBrowserNarration,
} from '../engine/freeAudioGenerator';
import { AssetCategory, SceneImageAsset } from '../engine/imageAssets';
import { ProjectAudioConfig, ProjectScene } from '../engine/project';
import { SCRIPT_TEMPLATES } from '../engine/scriptRunner';
import { TransitionType } from '../engine/stylePresets';

type LeftTab = 'scenes' | 'assets' | 'audio' | 'templates';

interface StudioLeftSidebarProps {
  scenes: ProjectScene[];
  activeSceneId: string;
  sceneDurations: Record<string, number>;
  onSelectScene: (id: string) => void;
  onAddScene: () => void;
  onDuplicateScene: (id: string) => void;
  onDeleteScene: (id: string) => void;
  onMoveScene: (idx: number, dir: -1 | 1) => void;
  onUpdateScene: (id: string, patch: Partial<ProjectScene>) => void;
  imageAssets: SceneImageAsset[];
  onUploadImages: (files: FileList) => void;
  onRemoveImage: (name: string) => void;
  onInsertAsset: (assetName: string) => void;
  audio: ProjectAudioConfig;
  onUpdateAudio: (patch: Partial<ProjectAudioConfig>) => void;
  voiceClipsMap: Record<string, DecodedAudioClip>;
  onSelectTemplateCode: (code: string) => void;
  onExportProjectJson: () => void;
  onImportProjectJson: (file: File) => void;
  onOpenSoundLab: () => void;
  presenterOverlay?: PresenterOverlayOptions | null;
  presenterError?: string | null;
  onStartWebcamPresenter?: () => void;
  onUploadPresenterMedia?: (file: File) => void;
  onUpdatePresenterOverlay?: (patch: Partial<PresenterOverlayOptions>) => void;
  onClearPresenter?: () => void;
  custom3DModels?: string[];
  onUpload3DModel?: (file: File) => void;
  onInsert3DModel?: (modelId: string) => void;
  onAiWriteNarration?: (sceneId: string) => Promise<void>;
  writingNarration?: boolean;
  onOpenLocalAi?: () => void;
}

const VOICES = [
  { id: 'Kore', label: 'Kore (Clear Documentary)' },
  { id: 'Charon', label: 'Charon (Deep Authoritative)' },
  { id: 'Puck', label: 'Puck (Bright Explainer)' },
  { id: 'Fenrir', label: 'Fenrir (Warm Studio)' },
  { id: 'Zephyr', label: 'Zephyr (Crisp Modern)' },
];

const DELIVERY_STYLES = [
  'Clear, measured educational documentary narrator',
  'Warm, engaging science explainer with crisp pauses',
  'Confident keynote presenter with polished pacing',
  'Energetic technology creator explaining step by step',
];

const TRANSITIONS: TransitionType[] = ['fade', 'zoom', 'pan', 'wipe', 'blur'];
const ASSET_CATEGORIES: ('All' | AssetCategory)[] = [
  'All',
  'Tech & Cloud',
  'Math & Science',
  'Devices & UI',
  'Uploaded',
];

export const StudioLeftSidebar: React.FC<StudioLeftSidebarProps> = ({
  scenes,
  activeSceneId,
  sceneDurations,
  onSelectScene,
  onAddScene,
  onDuplicateScene,
  onDeleteScene,
  onMoveScene,
  onUpdateScene,
  imageAssets,
  onUploadImages,
  onRemoveImage,
  onInsertAsset,
  audio,
  onUpdateAudio,
  voiceClipsMap,
  onSelectTemplateCode,
  onExportProjectJson,
  onImportProjectJson,
  onOpenSoundLab,
  presenterOverlay,
  presenterError,
  onStartWebcamPresenter,
  onUploadPresenterMedia,
  onUpdatePresenterOverlay,
  onClearPresenter,
  custom3DModels = [],
  onUpload3DModel,
  onInsert3DModel,
  onAiWriteNarration,
  writingNarration = false,
  onOpenLocalAi,
}) => {
  const [tab, setTab] = useState<LeftTab>('scenes');
  const [assetQuery, setAssetQuery] = useState('');
  const [assetCategory, setAssetCategory] = useState<'All' | AssetCategory>('All');
  const [dragActive, setDragActive] = useState(false);

  // Audio synthesis state
  const [deliveryStyle, setDeliveryStyle] = useState(DELIVERY_STYLES[0]);
  const [synthesizing, setSynthesizing] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [quickMood, setQuickMood] = useState<FreeMusicMoodId>('cinematic-science');
  const [generatingMusic, setGeneratingMusic] = useState(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const presenterInputRef = useRef<HTMLInputElement | null>(null);
  const model3DInputRef = useRef<HTMLInputElement | null>(null);
  const musicInputRef = useRef<HTMLInputElement | null>(null);
  const projectImportRef = useRef<HTMLInputElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
    };
  }, []);

  const activeScene = scenes.find((s) => s.id === activeSceneId) ?? scenes[0];

  const filteredAssets = useMemo(() => {
    const q = assetQuery.trim().toLowerCase();
    return imageAssets.filter((a) => {
      if (assetCategory !== 'All' && a.category !== assetCategory) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [imageAssets, assetQuery, assetCategory]);

  const handleGenerateVoiceover = async () => {
    if (!activeScene?.narration.trim()) {
      setAudioError('Enter narration text for this scene first.');
      return;
    }
    setAudioError(null);
    setSynthesizing(true);
    try {
      const voiceName = activeScene.voiceName || 'Kore';
      const res = await synthesizeVoiceover({
        text: activeScene.narration.trim(),
        voiceName,
        style: deliveryStyle,
      });
      const dataUrl = `data:${res.mimeType};base64,${res.base64Audio}`;
      onUpdateScene(activeScene.id, {
        voiceoverDataUrl: dataUrl,
        voiceName: res.voiceName,
      });
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'AI voiceover unavailable — try Free Speech or Mic in Sound Lab.');
    } finally {
      setSynthesizing(false);
    }
  };

  const handleQuickComposeFreeMusic = async () => {
    setGeneratingMusic(true);
    setAudioError(null);
    try {
      const preset = FREE_MUSIC_MOODS.find((m) => m.id === quickMood) ?? FREE_MUSIC_MOODS[0];
      const res = await generateFreeMusicTrack({
        mood: preset.id,
        bpm: preset.defaultBpm,
        keyRoot: preset.defaultKey,
        energy: preset.defaultEnergy,
        durationSec: 20,
        seed: Math.floor(Math.random() * 99999),
      });
      onUpdateAudio({
        musicName: res.name,
        musicDataUrl: res.dataUrl,
        muted: false,
      });
    } catch {
      setAudioError('Could not synthesize soundtrack in this browser.');
    } finally {
      setGeneratingMusic(false);
    }
  };

  const handlePlayVoicePreview = () => {
    if (!activeScene?.voiceoverDataUrl) return;
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    const el = new Audio(activeScene.voiceoverDataUrl);
    el.volume = audio.voiceVolume;
    previewAudioRef.current = el;
    el.play().catch(() => {});
  };

  const handleMusicUpload = async (file: File) => {
    try {
      const dataUrl = await fileToDataUrl(file);
      onUpdateAudio({ musicName: file.name, musicDataUrl: dataUrl });
    } catch {
      setAudioError('Could not load uploaded audio track.');
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-slate-800/90 bg-[#101521]">
      {/* Left Navigation Strip */}
      <div className="grid shrink-0 grid-cols-4 gap-1 border-b border-slate-800/90 p-1.5">
        {(
          [
            { id: 'scenes', label: 'Scenes', icon: Layers },
            { id: 'assets', label: 'Assets', icon: Images },
            { id: 'audio', label: 'Audio', icon: AudioLines },
            { id: 'templates', label: 'Library', icon: LayoutTemplate },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#58C4DD]' : ''}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB: SCENES */}
      {tab === 'scenes' && (
        <div className="studio-scroll flex flex-1 min-h-0 flex-col gap-3 overflow-y-auto p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">
              Project Scenes ({scenes.length})
            </span>
            <button
              type="button"
              onClick={onAddScene}
              className="inline-flex h-7 items-center gap-1 rounded-md bg-slate-800 px-2.5 text-[11px] font-medium text-slate-100 transition-colors hover:bg-slate-700"
            >
              <Plus className="h-3 w-3 text-[#58C4DD]" />
              <span>New</span>
            </button>
          </div>

          <div className="flex flex-col gap-2">
            {scenes.map((scene, idx) => {
              const selected = scene.id === activeSceneId;
              const dur = sceneDurations[scene.id] ?? 0;
              return (
                <div
                  key={scene.id}
                  onClick={() => onSelectScene(scene.id)}
                  className={`group flex cursor-pointer flex-col gap-2 rounded-lg border p-2.5 transition-colors ${
                    selected
                      ? 'border-[#58C4DD]/60 bg-[#182135]'
                      : 'border-slate-800/90 bg-[#0A0F1A] hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={scene.title}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => onUpdateScene(scene.id, { title: e.target.value })}
                      aria-label={`Scene ${idx + 1} title`}
                      className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-white focus:outline-none"
                    />
                    <span className="font-mono text-[11px] tabular-nums text-slate-400 shrink-0">
                      {dur.toFixed(1)}s
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      {idx > 0 && (
                        <select
                          aria-label={`Transition into ${scene.title}`}
                          value={scene.transition}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            onUpdateScene(scene.id, {
                              transition: e.target.value as TransitionType,
                            })
                          }
                          className="h-6 rounded border border-slate-700/80 bg-slate-950 px-1.5 font-mono text-[10px] text-slate-300 focus:border-[#58C4DD] focus:outline-none"
                        >
                          {TRANSITIONS.map((tr) => (
                            <option key={tr} value={tr}>
                              {tr}
                            </option>
                          ))}
                        </select>
                      )}
                      {scene.voiceoverDataUrl && (
                        <span
                          title="AI Voiceover ready"
                          className="inline-flex items-center gap-1 text-[10px] text-[#83C167]"
                        >
                          <Mic className="h-3 w-3" />
                          VO
                        </span>
                      )}
                    </div>

                    <div
                      className="flex items-center gap-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveScene(idx, -1)}
                        title="Move up"
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === scenes.length - 1}
                        onClick={() => onMoveScene(idx, 1)}
                        title="Move down"
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateScene(scene.id)}
                        title="Duplicate scene"
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={scenes.length <= 1}
                        onClick={() => onDeleteScene(scene.id)}
                        title="Delete scene"
                        className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-red-400 disabled:opacity-30"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: ASSETS */}
      {tab === 'assets' && (
        <div className="studio-scroll flex flex-1 min-h-0 flex-col gap-3 overflow-y-auto p-3">
          {/* Realistic Presenter PiP Overlay (Webcam / Uploaded Video / Portrait) */}
          <div className="flex flex-col gap-2 rounded-lg border border-[#58C4DD]/30 bg-[#0A1120] p-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                <Camera className="h-3.5 w-3.5 text-[#58C4DD]" />
                <span>Presenter PiP</span>
              </span>
              {presenterOverlay?.mediaEl && onClearPresenter && (
                <button
                  type="button"
                  onClick={onClearPresenter}
                  className="text-[10.5px] font-medium text-rose-400 hover:text-rose-300"
                >
                  Remove
                </button>
              )}
            </div>

            <input
              ref={presenterInputRef}
              type="file"
              accept="video/*,image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file && onUploadPresenterMedia) onUploadPresenterMedia(file);
                e.target.value = '';
              }}
            />

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={onStartWebcamPresenter}
                className="inline-flex h-7 items-center justify-center gap-1 rounded-md bg-[#58C4DD]/18 px-2 text-[10.5px] font-semibold text-[#9CDCEB] hover:bg-[#58C4DD]/28"
              >
                <Video className="h-3 w-3" />
                <span>Live Webcam</span>
              </button>
              <button
                type="button"
                onClick={() => presenterInputRef.current?.click()}
                className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 text-[10.5px] font-medium text-slate-200 hover:border-slate-600"
              >
                <Upload className="h-3 w-3" />
                <span>Video / Photo</span>
              </button>
            </div>

            {presenterError && (
              <div className="text-[10.5px] text-rose-300">{presenterError}</div>
            )}

            {presenterOverlay?.mediaEl && onUpdatePresenterOverlay && (
              <div className="flex flex-col gap-2 border-t border-slate-800/80 pt-2">
                <div className="grid grid-cols-3 gap-1">
                  {(['circle', 'rounded', 'card'] as const).map((sh) => (
                    <button
                      key={sh}
                      type="button"
                      onClick={() => onUpdatePresenterOverlay({ shape: sh })}
                      className={`rounded py-1 text-[10px] font-medium capitalize ${
                        presenterOverlay.shape === sh
                          ? 'bg-[#58C4DD]/20 text-[#9CDCEB]'
                          : 'bg-slate-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {sh}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'bottom-right', lbl: 'BR' },
                      { id: 'bottom-left', lbl: 'BL' },
                      { id: 'top-right', lbl: 'TR' },
                      { id: 'top-left', lbl: 'TL' },
                    ] as const
                  ).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onUpdatePresenterOverlay({ corner: c.id })}
                      className={`rounded py-0.5 font-mono text-[10px] ${
                        presenterOverlay.corner === c.id
                          ? 'bg-slate-700 text-white'
                          : 'bg-slate-950 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {c.lbl}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-slate-400">Size</span>
                  <input
                    type="range"
                    min={0.14}
                    max={0.34}
                    step={0.02}
                    value={presenterOverlay.sizeFraction ?? 0.22}
                    onChange={(e) =>
                      onUpdatePresenterOverlay({ sizeFraction: parseFloat(e.target.value) })
                    }
                    className="manim-slider flex-1"
                  />
                </div>

                <input
                  type="text"
                  value={presenterOverlay.label ?? ''}
                  onChange={(e) => onUpdatePresenterOverlay({ label: e.target.value })}
                  placeholder="Presenter nameplate (optional)"
                  className="h-7 rounded border border-slate-800 bg-[#070A12] px-2 text-[11px] text-slate-100 placeholder:text-slate-600 focus:border-[#58C4DD] focus:outline-none"
                />

                <label className="flex cursor-pointer items-center justify-between text-[10.5px] text-slate-300">
                  <span>Mirror webcam</span>
                  <input
                    type="checkbox"
                    checked={presenterOverlay.mirrored ?? true}
                    onChange={(e) => onUpdatePresenterOverlay({ mirrored: e.target.checked })}
                    className="h-3.5 w-3.5 rounded accent-[#58C4DD]"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Custom 3D Models (.glb / .gltf) */}
          <div className="flex flex-col gap-1.5 rounded-lg border border-slate-800 bg-[#0A0F1A] p-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Box className="h-3.5 w-3.5 text-[#A78BFA]" />
                <span>3D Models (.glb)</span>
              </span>
              <input
                ref={model3DInputRef}
                type="file"
                accept=".glb,.gltf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file && onUpload3DModel) onUpload3DModel(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => model3DInputRef.current?.click()}
                className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-[#B9A3FF] hover:bg-slate-700"
              >
                + Upload GLB
              </button>
            </div>
            {custom3DModels.length > 0 ? (
              <div className="flex flex-col gap-1">
                {custom3DModels.map((name) => (
                  <div
                    key={name}
                    className="flex items-center justify-between gap-2 rounded bg-[#070A12] px-2 py-1"
                  >
                    <span className="truncate font-mono text-[10px] text-slate-300">{name}</span>
                    {onInsert3DModel && (
                      <button
                        type="button"
                        onClick={() => onInsert3DModel(name)}
                        className="shrink-0 text-[10px] font-medium text-[#9CDCEB] hover:text-white"
                      >
                        + Insert
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <span className="text-[10px] text-slate-500">
                8 built-in 3D models ready in Blocks, or upload any .glb/.gltf file.
              </span>
            )}
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={assetQuery}
              onChange={(e) => setAssetQuery(e.target.value)}
              placeholder="Search icons, diagrams..."
              className="h-8 w-full rounded-lg border border-slate-800 bg-[#070A12] pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#58C4DD] focus:outline-none"
            />
          </div>

          {/* Categories */}
          <div className="flex flex-wrap gap-1">
            {ASSET_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setAssetCategory(cat)}
                className={`rounded-md px-2 py-1 text-[10px] font-medium transition-colors ${
                  assetCategory === cat
                    ? 'bg-[#58C4DD]/20 text-[#9CDCEB]'
                    : 'bg-slate-950 text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files.length > 0) onUploadImages(e.dataTransfer.files);
            }}
            className={`flex flex-col items-center gap-1.5 rounded-lg border border-dashed px-3 py-3 text-center transition-colors ${
              dragActive
                ? 'border-[#58C4DD] bg-[#58C4DD]/10'
                : 'border-slate-700 bg-[#070A12] hover:border-slate-600'
            }`}
          >
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onUploadImages(e.target.files);
                  e.target.value = '';
                }
              }}
            />
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9CDCEB] hover:text-white"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>Upload PNG / JPG / SVG</span>
            </button>
            <span className="text-[10px] text-slate-500">Auto-optimized for 60fps canvas</span>
          </div>

          {/* 2-Column Visual Grid */}
          <div className="grid grid-cols-2 gap-2">
            {filteredAssets.map((asset) => (
              <div
                key={`${asset.isBuiltin ? 'b' : 'u'}-${asset.name}`}
                className="flex flex-col gap-1.5 rounded-lg border border-slate-800 bg-[#0A0F1A] p-2"
              >
                <div className="relative flex h-14 items-center justify-center rounded bg-[#05070D] p-1.5">
                  <img
                    src={asset.url}
                    alt={asset.name}
                    referrerPolicy="no-referrer"
                    className="max-h-full max-w-full object-contain"
                  />
                  {!asset.isBuiltin && (
                    <button
                      type="button"
                      onClick={() => onRemoveImage(asset.name)}
                      aria-label={`Remove ${asset.name}`}
                      className="absolute top-0.5 right-0.5 rounded p-0.5 text-slate-500 hover:bg-slate-800 hover:text-red-400"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <div className="truncate font-mono text-[10px] text-slate-300" title={asset.name}>
                  {asset.name}
                </div>
                <button
                  type="button"
                  onClick={() => onInsertAsset(asset.name)}
                  className="rounded bg-slate-900 py-1 text-[10px] font-medium text-[#9CDCEB] transition-colors hover:bg-slate-800 hover:text-white"
                >
                  + Insert
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: AUDIO STUDIO */}
      {tab === 'audio' && activeScene && (
        <div className="studio-scroll flex flex-1 min-h-0 flex-col gap-3.5 overflow-y-auto p-3">
          {/* Free Built-In Soundtrack Composer (Quick Controls) */}
          <div className="flex flex-col gap-2 rounded-lg border border-[#58C4DD]/30 bg-[#58C4DD]/8 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                <Wand2 className="h-3.5 w-3.5 text-[#58C4DD]" />
                <span>Free Soundtrack</span>
              </span>
              <button
                type="button"
                onClick={onOpenSoundLab}
                className="text-[10.5px] font-medium text-[#9CDCEB] hover:text-white"
              >
                Sound Lab →
              </button>
            </div>

            <select
              value={quickMood}
              onChange={(e) => setQuickMood(e.target.value as FreeMusicMoodId)}
              aria-label="Free soundtrack mood"
              className="h-8 rounded-md border border-slate-800 bg-[#070A12] px-2 text-xs text-slate-100 focus:border-[#58C4DD] focus:outline-none"
            >
              {FREE_MUSIC_MOODS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.defaultBpm} BPM)
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={generatingMusic}
              onClick={handleQuickComposeFreeMusic}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md bg-[#58C4DD] px-3 text-xs font-semibold text-slate-950 transition-colors hover:bg-[#9CDCEB] disabled:opacity-50"
            >
              {generatingMusic ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Composing WAV…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Generate Free Music</span>
                </>
              )}
            </button>
          </div>

          {/* Auto-SFX Motion Foley */}
          <div className="flex flex-col gap-2 rounded-lg border border-slate-800 bg-[#0A0F1A] p-2.5">
            <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-slate-200">
              <span>Auto-Sync Motion SFX</span>
              <input
                type="checkbox"
                checked={audio.sfxEnabled}
                onChange={(e) => onUpdateAudio({ sfxEnabled: e.target.checked })}
                className="h-3.5 w-3.5 rounded accent-[#58C4DD]"
              />
            </label>
            {audio.sfxEnabled && (
              <div className="flex items-center gap-2">
                <span className="text-[10.5px] text-slate-400">SFX</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audio.sfxVolume}
                  onChange={(e) => onUpdateAudio({ sfxVolume: parseFloat(e.target.value) })}
                  className="manim-slider flex-1"
                />
                <span className="font-mono text-[10px] tabular-nums text-slate-400">
                  {Math.round(audio.sfxVolume * 100)}%
                </span>
              </div>
            )}
          </div>

          {/* Scene Narration & Captions */}
          <div className="flex flex-col gap-1.5 border-t border-slate-800 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-100">
                Scene Narration &amp; Voiceover
              </span>
              {onAiWriteNarration && (
                <button
                  type="button"
                  disabled={writingNarration}
                  onClick={() => onAiWriteNarration(activeScene.id)}
                  className="inline-flex items-center gap-1 rounded bg-[#7C6BFF]/20 px-2 py-0.5 text-[10px] font-medium text-[#C4B5FD] hover:bg-[#7C6BFF]/35 disabled:opacity-50"
                >
                  {writingNarration ? (
                    <>
                      <Loader2 className="h-2.5 w-2.5 animate-spin" />
                      <span>Writing…</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-2.5 w-2.5" />
                      <span>AI Write</span>
                    </>
                  )}
                </button>
              )}
            </div>
            <span className="truncate text-[11px] text-slate-400">
              Active: <strong className="text-slate-200">{activeScene.title}</strong>
            </span>

            <textarea
              rows={3}
              value={activeScene.narration}
              onChange={(e) => onUpdateScene(activeScene.id, { narration: e.target.value })}
              placeholder="Write spoken narration for this scene (also generates live karaoke captions)..."
              className="w-full rounded-lg border border-slate-800 bg-[#070A12] p-2 text-xs leading-relaxed text-slate-100 placeholder:text-slate-600 focus:border-[#58C4DD] focus:outline-none"
            />

            {/* Free Browser Speech Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!activeScene.narration.trim()}
                onClick={() => speakFreeBrowserNarration(activeScene.narration)}
                className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-slate-700 bg-slate-900 text-[11px] font-medium text-slate-200 hover:border-[#58C4DD] disabled:opacity-40"
              >
                <Play className="h-3 w-3 text-[#58C4DD]" />
                <span>Speak Free</span>
              </button>
              <button
                type="button"
                onClick={stopFreeBrowserNarration}
                className="inline-flex h-7 items-center justify-center rounded-md border border-slate-800 bg-slate-950 px-2 text-[11px] text-slate-400 hover:text-white"
              >
                Stop
              </button>
              <button
                type="button"
                onClick={onOpenSoundLab}
                title="Record microphone voiceover in Sound Lab"
                className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-950/30 px-2 text-[11px] font-medium text-emerald-300 hover:bg-emerald-950/60"
              >
                <Mic className="h-3 w-3" />
                <span>Mic</span>
              </button>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
              <input
                type="checkbox"
                checked={audio.freeSpeechPreview}
                onChange={(e) => onUpdateAudio({ freeSpeechPreview: e.target.checked })}
                className="h-3.5 w-3.5 rounded accent-[#58C4DD]"
              />
              <span>Auto-speak narration in preview</span>
            </label>
          </div>

          {/* Studio AI Voiceover (Local TTS or Gemini) */}
          <div className="flex flex-col gap-2 border-t border-slate-800 pt-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-medium text-slate-400">
                AI Voice (Local TTS / Gemini)
              </label>
              {onOpenLocalAi && (
                <button
                  type="button"
                  onClick={onOpenLocalAi}
                  className="text-[10.5px] font-medium text-cyan-400 hover:text-cyan-300"
                >
                  Local TTS Setup
                </button>
              )}
            </div>
            <select
              value={activeScene.voiceName || 'Kore'}
              onChange={(e) => onUpdateScene(activeScene.id, { voiceName: e.target.value })}
              className="h-8 rounded-lg border border-slate-800 bg-[#070A12] px-2.5 text-xs text-slate-100 focus:border-[#58C4DD] focus:outline-none"
            >
              {VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>

            <select
              value={deliveryStyle}
              onChange={(e) => setDeliveryStyle(e.target.value)}
              aria-label="Voiceover delivery style"
              className="h-8 rounded-lg border border-slate-800 bg-[#070A12] px-2.5 text-xs text-slate-100 focus:border-[#58C4DD] focus:outline-none"
            >
              {DELIVERY_STYLES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={synthesizing || !activeScene.narration.trim()}
              onClick={handleGenerateVoiceover}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[#7C6BFF] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#9182FF] disabled:opacity-50"
            >
              {synthesizing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Synthesizing WAV…</span>
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5" />
                  <span>Generate AI Voiceover</span>
                </>
              )}
            </button>
          </div>

          {audioError && (
            <div className="flex items-start gap-1.5 rounded-lg border border-red-500/40 bg-red-950/30 p-2.5 text-[11px] text-red-200">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
              <span>{audioError}</span>
            </div>
          )}

          {/* Voiceover Waveform Preview */}
          {activeScene.voiceoverDataUrl && (
            <div className="flex flex-col gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-emerald-300">
                  Voiceover ({activeScene.voiceName || 'Kore'})
                </span>
                <span className="font-mono tabular-nums text-slate-300">
                  {(voiceClipsMap[activeScene.id]?.duration ?? 0).toFixed(1)}s
                </span>
              </div>

              {voiceClipsMap[activeScene.id]?.peaks && (
                <div className="flex h-8 items-end gap-px overflow-hidden rounded bg-[#070A12] px-1.5 py-1">
                  {voiceClipsMap[activeScene.id].peaks.map((pk, i) => (
                    <div
                      key={i}
                      style={{ height: `${Math.max(12, Math.round(pk * 100))}%` }}
                      className="flex-1 rounded-sm bg-emerald-400/80"
                    />
                  ))}
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePlayVoicePreview}
                  className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded bg-slate-800 text-[11px] font-medium text-white hover:bg-slate-700"
                >
                  <Play className="h-3 w-3" />
                  <span>Preview</span>
                </button>
                <a
                  href={activeScene.voiceoverDataUrl}
                  download={`${activeScene.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.wav`}
                  className="inline-flex h-7 items-center justify-center gap-1 rounded border border-slate-700 px-2.5 text-[11px] text-slate-200 hover:text-white"
                >
                  <Download className="h-3 w-3" />
                  <span>WAV</span>
                </a>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateScene(activeScene.id, {
                      voiceoverDataUrl: undefined,
                      voiceoverDuration: undefined,
                    })
                  }
                  aria-label="Remove voiceover"
                  className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Background Music & Mixer */}
          <div className="flex flex-col gap-2.5 border-t border-slate-800 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">Music Track &amp; Mix</span>
              <button
                type="button"
                onClick={() => onUpdateAudio({ muted: !audio.muted })}
                aria-label={audio.muted ? 'Unmute audio' : 'Mute audio'}
                className="text-slate-400 hover:text-white"
              >
                {audio.muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-[#58C4DD]" />}
              </button>
            </div>

            <input
              ref={musicInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleMusicUpload(file);
                e.target.value = '';
              }}
            />

            {audio.musicName ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0A0F1A] px-2.5 py-2 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <Music className="h-3.5 w-3.5 shrink-0 text-[#58C4DD]" />
                  <span className="truncate font-mono text-[11px] text-slate-200">
                    {audio.musicName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateAudio({ musicName: undefined, musicDataUrl: undefined })}
                  className="text-slate-500 hover:text-red-400"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => musicInputRef.current?.click()}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload MP3 / WAV</span>
              </button>
            )}

            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>Voice Volume</span>
                <span className="font-mono tabular-nums">{Math.round(audio.voiceVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audio.voiceVolume}
                onChange={(e) => onUpdateAudio({ voiceVolume: parseFloat(e.target.value) })}
                className="manim-slider w-full"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>Music Volume</span>
                <span className="font-mono tabular-nums">{Math.round(audio.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audio.musicVolume}
                onChange={(e) => onUpdateAudio({ musicVolume: parseFloat(e.target.value) })}
                className="manim-slider w-full"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={audio.duckingEnabled}
                onChange={(e) => onUpdateAudio({ duckingEnabled: e.target.checked })}
                className="h-3.5 w-3.5 rounded accent-[#58C4DD]"
              />
              <span>Auto-duck music during voiceover</span>
            </label>
          </div>
        </div>
      )}

      {/* TAB: TEMPLATES & PROJECT FILES */}
      {tab === 'templates' && (
        <div className="studio-scroll flex flex-1 min-h-0 flex-col gap-3 overflow-y-auto p-3">
          <div className="text-xs font-semibold text-slate-200">Scene Templates</div>
          <div className="flex flex-col gap-2">
            {SCRIPT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.name}
                type="button"
                onClick={() => onSelectTemplateCode(tpl.code)}
                className="flex flex-col gap-1 rounded-lg border border-slate-800 bg-[#0A0F1A] p-2.5 text-left transition-colors hover:border-[#58C4DD]/50 hover:bg-slate-900"
              >
                <span className="text-xs font-semibold text-slate-100">{tpl.name}</span>
                <span className="text-[11px] leading-relaxed text-slate-400">
                  {tpl.description}
                </span>
              </button>
            ))}
          </div>

          <div className="mt-2 flex flex-col gap-2 border-t border-slate-800 pt-3">
            <div className="text-xs font-semibold text-slate-200">Project Backup</div>
            <button
              type="button"
              onClick={onExportProjectJson}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white"
            >
              <FileJson className="h-3.5 w-3.5 text-[#58C4DD]" />
              <span>Export Project (.json)</span>
            </button>

            <input
              ref={projectImportRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportProjectJson(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => projectImportRef.current?.click()}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import Project (.json)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
