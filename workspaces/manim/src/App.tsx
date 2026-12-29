import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cpu,
  Film,
  FolderOpen,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  Undo2,
} from 'lucide-react';
import { AiCommandBar } from './components/AiCommandBar';
import { AiDirectorView } from './components/AiDirectorView';
import { ExportVideoModal } from './components/ExportVideoModal';
import { LocalAiModal } from './components/LocalAiModal';
import { MathLabView } from './components/MathLabView';
import { MultiTrackTimeline, PlaybackScope } from './components/MultiTrackTimeline';
import { ProjectsModal } from './components/ProjectsModal';
import { SoundLabView } from './components/SoundLabView';
import { StudioLeftSidebar } from './components/StudioLeftSidebar';
import { StudioRightInspector } from './components/StudioRightInspector';
import {
  StudioVideoViewport,
  StudioVideoViewportHandle,
} from './components/StudioVideoViewport';
import { generateSceneNarrations, runAiCommand } from './engine/aiService';
import { decodeAudioDataUrl, DecodedAudioClip } from './engine/audioEngine';
import { PresenterOverlayOptions } from './engine/characters';
import {
  formatActiveAiLabel,
  loadLocalAiConfig,
  subscribeLocalAiConfig,
} from './engine/localAiConfig';
import {
  loadBuiltinAssets,
  loadImageFromUrl,
  optimizeUploadedImageFile,
  SceneImageAsset,
} from './engine/imageAssets';
import {
  BrandKitConfig,
  buildCompiledTimeline,
  createDefaultProject,
  createNewProject,
  createProjectId,
  createSceneId,
  duplicateProject,
  loadProjectsLibrary,
  normalizeProject,
  ProjectAudioConfig,
  ProjectScene,
  ProjectStarterKind,
  saveProjectsLibrary,
  StudioProject,
} from './engine/project';
import { CompiledScriptScene, compileManimScript } from './engine/scriptRunner';
import {
  getStylePresetById,
  GlobalStyleConfig,
  RenderStyleMode,
  StylePresetId,
  TransitionType,
} from './engine/stylePresets';
import { threeModelEngine } from './engine/threeModelEngine';

type WorkspaceTab = 'studio' | 'director' | 'soundlab' | 'mathlab';

export function App() {
  const viewportRef = useRef<StudioVideoViewportHandle | null>(null);

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('studio');

  // Multi-Project Library with localStorage persistence + per-project Undo/Redo
  const [initialLibrary] = useState(() => loadProjectsLibrary());
  const [projects, setProjects] = useState<StudioProject[]>(initialLibrary.projects);
  const [activeProjectId, setActiveProjectId] = useState<string>(initialLibrary.activeProjectId);
  const [projectsModalOpen, setProjectsModalOpen] = useState(false);

  const project = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId]
  );

  const [undoStack, setUndoStack] = useState<StudioProject[]>([]);
  const [redoStack, setRedoStack] = useState<StudioProject[]>([]);

  // Studio playback & panel layout state (paused and non-looping by default)
  const [playbackScope, setPlaybackScope] = useState<PlaybackScope>('movie');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(2.2);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [showSafeGuides, setShowSafeGuides] = useState(false);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [exportOpen, setExportOpen] = useState(false);
  const [localAiModalOpen, setLocalAiModalOpen] = useState(false);
  const [localAiCfg, setLocalAiCfg] = useState(() => loadLocalAiConfig());
  const [fixingErrors, setFixingErrors] = useState(false);
  const [writingNarration, setWritingNarration] = useState(false);

  useEffect(() => subscribeLocalAiConfig(setLocalAiCfg), []);

  // Active scene code draft & non-destructive AI live preview code
  const activeScene = useMemo(
    () => project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0],
    [project.scenes, project.activeSceneId]
  );

  const [codeDraft, setCodeDraft] = useState(activeScene.code);
  const [aiPreviewCode, setAiPreviewCode] = useState<string | null>(null);

  // Sync draft when switching projects/scenes or applying undo/redo/AI Director updates
  useEffect(() => {
    setCodeDraft(activeScene.code);
    setAiPreviewCode(null);
  }, [project.id, activeScene.id, activeScene.code]);

  // Autosave entire projects library + active project ID to localStorage
  useEffect(() => {
    saveProjectsLibrary(projects, activeProjectId);
  }, [projects, activeProjectId]);

  // Helper to commit active project mutations with undo history
  const commitProject = useCallback(
    (updater: (prev: StudioProject) => StudioProject, recordUndo = true) => {
      setProjects((prevList) =>
        prevList.map((p) => {
          if (p.id !== activeProjectId) return p;
          const next = updater(p);
          if (recordUndo) {
            setUndoStack((st) => [...st.slice(-24), p]);
            setRedoStack([]);
          }
          return { ...next, updatedAt: Date.now() };
        })
      );
    },
    [activeProjectId]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((st) => {
      if (st.length === 0) return st;
      const previous = st[st.length - 1];
      setRedoStack((r) => [...r.slice(-24), project]);
      setProjects((prevList) =>
        prevList.map((p) => (p.id === activeProjectId ? previous : p))
      );
      return st.slice(0, -1);
    });
  }, [project, activeProjectId]);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const restored = r[r.length - 1];
      setUndoStack((st) => [...st.slice(-24), project]);
      setProjects((prevList) =>
        prevList.map((p) => (p.id === activeProjectId ? restored : p))
      );
      return r.slice(0, -1);
    });
  }, [project, activeProjectId]);

  // Asset Library
  const [imageAssets, setImageAssets] = useState<SceneImageAsset[]>([]);
  const [custom3DModels, setCustom3DModels] = useState<string[]>([]);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [watermarkImg, setWatermarkImg] = useState<HTMLImageElement | null>(null);

  // Decode Brand Kit watermark logo image whenever dataUrl changes
  useEffect(() => {
    const src = project.brandKit?.watermarkDataUrl;
    if (!src) {
      setWatermarkImg(null);
      return;
    }
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (active) setWatermarkImg(img);
    };
    img.onerror = () => {
      if (active) setWatermarkImg(null);
    };
    img.src = src;
    return () => {
      active = false;
    };
  }, [project.brandKit?.watermarkDataUrl]);

  // Live Presenter PiP Overlay (Webcam / Uploaded Video / Portrait)
  const [presenterOverlay, setPresenterOverlay] = useState<PresenterOverlayOptions | null>(null);
  const [presenterError, setPresenterError] = useState<string | null>(null);
  const presenterStreamRef = useRef<MediaStream | null>(null);
  const presenterBlobUrlRef = useRef<string | null>(null);

  const stopPresenterResources = useCallback(() => {
    if (presenterStreamRef.current) {
      presenterStreamRef.current.getTracks().forEach((tr) => tr.stop());
      presenterStreamRef.current = null;
    }
    if (presenterBlobUrlRef.current) {
      URL.revokeObjectURL(presenterBlobUrlRef.current);
      presenterBlobUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopPresenterResources();
    };
  }, [stopPresenterResources]);

  useEffect(() => {
    let mounted = true;
    loadBuiltinAssets()
      .then((list) => {
        if (mounted) setImageAssets((prev) => [...prev.filter((a) => !a.isBuiltin), ...list]);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  // Compile every scene in the project (applying live AI preview override to active scene if active)
  const compiledMap = useMemo(() => {
    const map = new Map<string, CompiledScriptScene>();
    for (const sc of project.scenes) {
      const source = sc.id === activeScene.id && aiPreviewCode ? aiPreviewCode : sc.code;
      map.set(sc.id, compileManimScript(source, imageAssets));
    }
    return map;
  }, [project.scenes, activeScene.id, aiPreviewCode, imageAssets]);

  // Auto-load any direct http(s)/data URLs referenced in scripts
  useEffect(() => {
    const allRefs = new Set<string>();
    compiledMap.forEach((c) => c.referencedImages.forEach((r) => allRefs.add(r)));
    allRefs.forEach((src) => {
      if (
        (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('data:image/')) &&
        !imageAssets.some((a) => a.name.toLowerCase() === src.toLowerCase())
      ) {
        loadImageFromUrl(src, src, false, 'Uploaded', ['url'])
          .then((asset) => {
            setImageAssets((prev) =>
              prev.some((a) => a.name === asset.name) ? prev : [asset, ...prev]
            );
          })
          .catch(() => {});
      }
    });
  }, [compiledMap, imageAssets]);

  const { entries: timelineEntries, totalDuration: movieDuration } = useMemo(
    () => buildCompiledTimeline(project.scenes, compiledMap),
    [project.scenes, compiledMap]
  );

  const activeCompiled =
    compiledMap.get(activeScene.id) ??
    timelineEntries[0]?.compiled ??
    compileManimScript(activeScene.code, imageAssets);

  const activeDuration =
    playbackScope === 'movie' ? movieDuration : Math.max(0.5, activeCompiled.duration);

  const sceneDurations = useMemo(() => {
    const out: Record<string, number> = {};
    compiledMap.forEach((val, key) => {
      out[key] = val.duration;
    });
    return out;
  }, [compiledMap]);

  // Decode scene voiceovers and project soundtrack into AudioBuffers + real waveform peaks
  const [voiceClipsMap, setVoiceClipsMap] = useState<Record<string, DecodedAudioClip>>({});
  const [musicClip, setMusicClip] = useState<DecodedAudioClip | null>(null);
  const decodedVoiceUrlsRef = useRef<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    for (const sc of project.scenes) {
      const url = sc.voiceoverDataUrl;
      if (!url) {
        if (decodedVoiceUrlsRef.current[sc.id]) {
          delete decodedVoiceUrlsRef.current[sc.id];
          setVoiceClipsMap((prev) => {
            const copy = { ...prev };
            delete copy[sc.id];
            return copy;
          });
        }
        continue;
      }
      if (decodedVoiceUrlsRef.current[sc.id] === url) continue;
      decodedVoiceUrlsRef.current[sc.id] = url;

      decodeAudioDataUrl(url, 44)
        .then((clip) => {
          if (active) {
            setVoiceClipsMap((prev) => ({ ...prev, [sc.id]: clip }));
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [project.scenes]);

  useEffect(() => {
    let active = true;
    if (!project.audio.musicDataUrl) {
      setMusicClip(null);
      return;
    }
    decodeAudioDataUrl(project.audio.musicDataUrl, 48)
      .then((clip) => {
        if (active) setMusicClip(clip);
      })
      .catch(() => {
        if (active) setMusicClip(null);
      });
    return () => {
      active = false;
    };
  }, [project.audio.musicDataUrl]);

  // Clamp playhead when switching to shorter scenes/projects
  useEffect(() => {
    setCurrentTime((t) => (t > activeDuration ? Math.max(0, activeDuration - 0.05) : t));
  }, [activeDuration]);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      if (!prev && currentTime >= activeDuration - 0.05) {
        setCurrentTime(0);
      }
      return !prev;
    });
  }, [currentTime, activeDuration]);

  // Global Studio Keyboard Shortcuts (Space, Left/Right arrows, Ctrl+Z)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inEditable) return;

      if (workspaceTab === 'studio') {
        if (e.code === 'Space') {
          e.preventDefault();
          handleTogglePlay();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setIsPlaying(false);
          setCurrentTime((t) => Math.max(0, t - 0.25));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setIsPlaying(false);
          setCurrentTime((t) => Math.min(activeDuration, t + 0.25));
        } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          if (e.shiftKey) handleRedo();
          else handleUndo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [workspaceTab, activeDuration, handleTogglePlay, handleUndo, handleRedo]);

  // Multi-Project Library Operations
  const handleSelectProject = (projectId: string) => {
    if (projectId === activeProjectId) return;
    setIsPlaying(false);
    setSelectedObjectId(null);
    setAiPreviewCode(null);
    setUndoStack([]);
    setRedoStack([]);
    setActiveProjectId(projectId);
    setCurrentTime(1.8);
    setWorkspaceTab('studio');
  };

  const handleCreateProject = ({ title, starter }: { title: string; starter: ProjectStarterKind }) => {
    const created = createNewProject({ title, starter });
    setProjects((prev) => [created, ...prev]);
    setIsPlaying(false);
    setSelectedObjectId(null);
    setAiPreviewCode(null);
    setUndoStack([]);
    setRedoStack([]);
    setActiveProjectId(created.id);
    setPlaybackScope('movie');
    setCurrentTime(1.8);
    setWorkspaceTab('studio');
  };

  const handleDuplicateProject = (projectId: string) => {
    const source = projects.find((p) => p.id === projectId);
    if (!source) return;
    const copy = duplicateProject(source);
    setProjects((prev) => [copy, ...prev]);
    setIsPlaying(false);
    setSelectedObjectId(null);
    setAiPreviewCode(null);
    setUndoStack([]);
    setRedoStack([]);
    setActiveProjectId(copy.id);
    setCurrentTime(1.8);
  };

  const handleDeleteProject = (projectId: string) => {
    if (projects.length <= 1) return;
    const remaining = projects.filter((p) => p.id !== projectId);
    setProjects(remaining);
    if (activeProjectId === projectId) {
      setIsPlaying(false);
      setSelectedObjectId(null);
      setAiPreviewCode(null);
      setUndoStack([]);
      setRedoStack([]);
      setActiveProjectId(remaining[0].id);
      setCurrentTime(1.8);
    }
  };

  const handleRenameProject = (projectId: string, title: string) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, title, updatedAt: Date.now() } : p))
    );
  };

  // Scene operations
  const handleSelectScene = (id: string) => {
    commitProject((prev) => ({ ...prev, activeSceneId: id }), false);
    if (playbackScope === 'scene') {
      setCurrentTime(0);
    } else {
      const entry = timelineEntries.find((e) => e.scene.id === id);
      if (entry) setCurrentTime(entry.globalStart + 0.01);
    }
  };

  const handleUpdateScene = useCallback(
    (id: string, patch: Partial<ProjectScene>) => {
      commitProject((prev) => ({
        ...prev,
        scenes: prev.scenes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      }));
    },
    [commitProject]
  );

  // Live object property edit in Inspector stays at current playhead without restarting playback
  const handleLiveEditCode = useCallback(
    (nextCode: string) => {
      setAiPreviewCode(null);
      setCodeDraft(nextCode);
      handleUpdateScene(activeScene.id, { code: nextCode });
    },
    [activeScene.id, handleUpdateScene]
  );

  const handleAddScene = () => {
    const idx = project.scenes.length + 1;
    const newScene: ProjectScene = {
      id: createSceneId(),
      title: `${idx}. Motion Slide`,
      code: `from manim import *\n\nclass MotionSlide${idx}(Scene):\n    def construct(self):\n        hero = KineticTitle("KEY TAKEAWAY ${idx}", subtitle="Use Blocks, Code, or AI Director to customize", color=BLUE, font_size=46).shift(UP * 2.0)\n        kpi_a = StatCard("10x", "Faster Creation", delta="60fps", color=TEAL).shift(LEFT * 2.4 + DOWN * 0.7)\n        kpi_b = StatCard("100%", "Free Audio + FX", delta="WAV", color=PURPLE).shift(RIGHT * 2.4 + DOWN * 0.7)\n\n        self.play(PopIn(hero), run_time=0.95)\n        self.play(SlideIn(kpi_a, direction=LEFT), SlideIn(kpi_b, direction=RIGHT), run_time=0.9)\n        self.play(Ripple(ORIGIN + DOWN * 0.7, color=BLUE), run_time=0.9)\n        self.wait(1.0)\n`,
      narration: 'Now let us highlight the next major milestone with rich motion graphics.',
      transition: project.globalStyle.defaultTransition,
      voiceName: 'Kore',
    };
    commitProject((prev) => ({
      ...prev,
      scenes: [...prev.scenes, newScene],
      activeSceneId: newScene.id,
    }));
    setPlaybackScope('scene');
    setCurrentTime(0);
    setIsPlaying(true);
  };

  const handleDuplicateScene = (id: string) => {
    const orig = project.scenes.find((s) => s.id === id);
    if (!orig) return;
    const copy: ProjectScene = {
      ...orig,
      id: createSceneId(),
      title: `${orig.title} (Copy)`,
    };
    const idx = project.scenes.findIndex((s) => s.id === id);
    commitProject((prev) => {
      const nextScenes = [...prev.scenes];
      nextScenes.splice(idx + 1, 0, copy);
      return { ...prev, scenes: nextScenes, activeSceneId: copy.id };
    });
  };

  const handleDeleteScene = (id: string) => {
    if (project.scenes.length <= 1) return;
    commitProject((prev) => {
      const remaining = prev.scenes.filter((s) => s.id !== id);
      const nextActive =
        prev.activeSceneId === id ? remaining[0].id : prev.activeSceneId;
      return { ...prev, scenes: remaining, activeSceneId: nextActive };
    });
    setCurrentTime(0);
  };

  const handleMoveScene = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= project.scenes.length) return;
    commitProject((prev) => {
      const copy = [...prev.scenes];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return { ...prev, scenes: copy };
    });
  };

  const handleRunActiveScript = () => {
    setAiPreviewCode(null);
    handleUpdateScene(activeScene.id, { code: codeDraft });
    setPlaybackScope('scene');
    setCurrentTime(0);
    setIsPlaying(true);
  };

  const handleApplyUpgradedCode = (upgraded: string) => {
    setAiPreviewCode(null);
    setCodeDraft(upgraded);
    handleUpdateScene(activeScene.id, { code: upgraded });
    setPlaybackScope('scene');
    setCurrentTime(0);
    setIsPlaying(true);
  };

  const handleInsertAssetIntoActiveScene = (assetName: string) => {
    const safeVar = assetName
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .toLowerCase();
    const varName = /^[a-z_]/.test(safeVar) ? safeVar : `img_${safeVar}`;
    const snippet = `        ${varName} = ImageMobject("${assetName}", height=2.6)\n        self.play(PopIn(${varName}), run_time=0.85)\n`;
    const nextCode = codeDraft.endsWith('\n') ? `${codeDraft}${snippet}` : `${codeDraft}\n${snippet}`;
    setCodeDraft(nextCode);
    handleUpdateScene(activeScene.id, { code: nextCode });
    setRightOpen(true);
  };

  const handleUploadImages = (files: FileList) => {
    Array.from(files).forEach((file) => {
      optimizeUploadedImageFile(file)
        .then((asset) => {
          setImageAssets((prev) => {
            const filtered = prev.filter(
              (a) => a.isBuiltin || a.name.toLowerCase() !== asset.name.toLowerCase()
            );
            return [asset, ...filtered];
          });
        })
        .catch(() => {});
    });
  };

  const handleRemoveImage = (name: string) => {
    setImageAssets((prev) => {
      const target = prev.find((a) => !a.isBuiltin && a.name === name);
      if (target && target.url.startsWith('blob:')) URL.revokeObjectURL(target.url);
      return prev.filter((a) => a.isBuiltin || a.name !== name);
    });
  };

  const handleUpdateAudio = (patch: Partial<ProjectAudioConfig>) => {
    commitProject((prev) => ({
      ...prev,
      audio: { ...prev.audio, ...patch },
    }));
  };

  const handleSelectStylePreset = (presetId: StylePresetId) => {
    const def = getStylePresetById(presetId);
    commitProject((prev) => ({
      ...prev,
      globalStyle: { ...def.config },
    }));
  };

  const handleChangeStyle = (nextStyle: GlobalStyleConfig) => {
    commitProject((prev) => ({
      ...prev,
      globalStyle: nextStyle,
    }));
  };

  const handleChangeRenderStyle = (mode: RenderStyleMode) => {
    commitProject((prev) => {
      // Automatically pair thematic atmospheres when switching to Whiteboard, Chalkboard, or Isometric 2.5D
      let patch: Partial<GlobalStyleConfig> = { renderStyle: mode };
      if (mode === 'whiteboard') {
        patch = {
          renderStyle: 'whiteboard',
          bgMode: 'paper',
          bgPrimary: '#FAF8F3',
          bgSecondary: '#F1EFE8',
          isLightTheme: true,
          glowIntensity: 0,
          particlesEnabled: false,
          presetName: 'Whiteboard Sketch',
        };
      } else if (mode === 'chalkboard') {
        patch = {
          renderStyle: 'chalkboard',
          bgMode: 'chalkboard',
          bgPrimary: '#162C24',
          bgSecondary: '#203E33',
          isLightTheme: false,
          glowIntensity: 0.12,
          presetName: 'Chalkboard Studio',
        };
      } else if (mode === 'isometric') {
        patch = {
          renderStyle: 'isometric',
          bgMode: 'isometric-grid',
          bgPrimary: '#0B1120',
          bgSecondary: '#16223C',
          isLightTheme: false,
          glowIntensity: 0.34,
          presetName: 'Isometric 2.5D',
        };
      } else if (mode === 'comic') {
        patch = {
          renderStyle: 'comic',
          bgMode: 'halftone',
          bgPrimary: '#FFF6D1',
          bgSecondary: '#FFE38A',
          accentPrimary: '#EF4444',
          accentSecondary: '#2563EB',
          isLightTheme: true,
          glowIntensity: 0,
          particlesEnabled: false,
          strokeScale: 1.32,
          presetName: 'Comic Pop-Art',
        };
      } else if (mode === 'synthwave') {
        patch = {
          renderStyle: 'synthwave',
          bgMode: 'synthwave-grid',
          bgPrimary: '#0E041D',
          bgSecondary: '#2A0B4A',
          accentPrimary: '#22D3EE',
          accentSecondary: '#F43F5E',
          isLightTheme: false,
          glowIntensity: 0.85,
          particlesEnabled: true,
          presetName: 'Synthwave CRT',
        };
      } else if (mode === 'paper-cutout') {
        patch = {
          renderStyle: 'paper-cutout',
          bgMode: 'craft-paper',
          bgPrimary: '#EFE5D3',
          bgSecondary: '#DFCFAF',
          accentPrimary: '#D97706',
          accentSecondary: '#0F766E',
          isLightTheme: true,
          glowIntensity: 0,
          particlesEnabled: false,
          presetName: 'Paper Cutout',
        };
      } else if (prev.globalStyle.isLightTheme && (mode === 'motion-pro' || mode === 'neon-cinema' || mode === 'glass-3d')) {
        patch = {
          renderStyle: mode,
          bgMode: mode === 'neon-cinema' ? 'studio-grid' : 'mesh',
          bgPrimary: '#060A15',
          bgSecondary: '#151E3B',
          isLightTheme: false,
          glowIntensity: mode === 'neon-cinema' ? 0.72 : 0.48,
        };
      }
      return {
        ...prev,
        globalStyle: { ...prev.globalStyle, ...patch },
      };
    });
  };

  const handleChangeBrandKit = (nextBrandKit: BrandKitConfig) => {
    commitProject((prev) => ({ ...prev, brandKit: nextBrandKit }));
  };

  const handleActivateShortsMode = () => {
    commitProject((prev) => ({
      ...prev,
      aspect: '9:16',
      subtitlesEnabled: true,
      globalStyle: {
        ...prev.globalStyle,
        subtitleStyle: 'shorts-pop',
      },
      brandKit: {
        ...prev.brandKit,
        progressBarEnabled: true,
        progressBarPosition: 'bottom',
      },
    }));
  };

  const handleInsertIntroScene = () => {
    const brand = (project.brandKit?.brandName || project.title || 'MANIM STUDIO').replace(/"/g, "'");
    const handle = (project.brandKit?.ctaHandle || '@yourchannel').replace(/"/g, "'");
    const introScene: ProjectScene = {
      id: createSceneId(),
      title: 'Intro Brand Card',
      code: `from manim import *\n\nclass BrandIntro(Scene):\n    def construct(self):\n        hero = KineticTitle("${brand.toUpperCase()}", subtitle="${handle} · Presents", color=BLUE).shift(UP * 0.4)\n        wave = WaveformVisualizer(color=TEAL, bars=24, width=5.6, height=0.75).shift(DOWN * 1.9)\n\n        self.play(PopIn(hero), Create(wave), run_time=1.0)\n        self.play(ParticleBurst(UP * 0.4, color=BLUE), run_time=0.8)\n        self.wait(0.9)\n`,
      narration: `Welcome to ${brand}.`,
      transition: 'fade',
      voiceName: 'Kore',
    };
    commitProject((prev) => ({
      ...prev,
      scenes: [introScene, ...prev.scenes],
      activeSceneId: introScene.id,
    }));
    setPlaybackScope('scene');
    setCurrentTime(0);
    setIsPlaying(true);
  };

  const handleInsertOutroScene = () => {
    const brand = (project.brandKit?.brandName || project.title || 'MANIM STUDIO').replace(/"/g, "'");
    const handle = (project.brandKit?.ctaHandle || '@yourchannel').replace(/"/g, "'");
    const outroScene: ProjectScene = {
      id: createSceneId(),
      title: 'Outro CTA Card',
      code: `from manim import *\n\nclass BrandOutro(Scene):\n    def construct(self):\n        cta = KineticTitle("THANKS FOR WATCHING", subtitle="Follow ${handle} · ${brand}", color=GOLD).shift(UP * 1.0)\n        host = CharacterAvatar(action="celebrate", expression="happy", speech="Subscribe for more!", label="${brand.toUpperCase()}", accessory="headset", color=BLUE).shift(DOWN * 1.15)\n\n        self.play(PopIn(cta), SlideIn(host, direction=UP), run_time=1.0)\n        self.play(Confetti(UP * 0.6), run_time=1.1)\n        self.wait(1.2)\n`,
      narration: `Thanks for watching! Follow ${handle} for more videos.`,
      transition: 'zoom',
      voiceName: 'Kore',
    };
    commitProject((prev) => ({
      ...prev,
      scenes: [...prev.scenes, outroScene],
      activeSceneId: outroScene.id,
    }));
    setPlaybackScope('scene');
    setCurrentTime(0);
    setIsPlaying(true);
  };

  const handleCreateDialogueScene = (title: string, genCode: string, narration: string) => {
    const newScene: ProjectScene = {
      id: createSceneId(),
      title: `${project.scenes.length + 1}. ${title}`,
      code: genCode,
      narration,
      transition: project.globalStyle.defaultTransition,
      voiceName: 'Kore',
    };
    commitProject((prev) => ({
      ...prev,
      scenes: [...prev.scenes, newScene],
      activeSceneId: newScene.id,
    }));
    setPlaybackScope('scene');
    setCurrentTime(0);
    setIsPlaying(true);
  };

  // Realistic Presenter PiP handlers
  const handleStartWebcamPresenter = async () => {
    setPresenterError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setPresenterError('Webcam API not available in this browser.');
      return;
    }
    try {
      stopPresenterResources();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 640 }, facingMode: 'user' },
        audio: false,
      });
      presenterStreamRef.current = stream;
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      setPresenterOverlay((prev) => ({
        mediaEl: video,
        shape: prev?.shape ?? 'circle',
        corner: prev?.corner ?? 'bottom-right',
        sizeFraction: prev?.sizeFraction ?? 0.22,
        mirrored: prev?.mirrored ?? true,
        label: prev?.label ?? 'LIVE PRESENTER',
        accentColor: project.globalStyle.accentPrimary,
      }));
    } catch {
      setPresenterError('Camera permission denied or unavailable. Try uploading a video or portrait instead.');
    }
  };

  const handleUploadPresenterMedia = (file: File) => {
    setPresenterError(null);
    stopPresenterResources();
    const url = URL.createObjectURL(file);
    presenterBlobUrlRef.current = url;

    if (file.type.startsWith('video/')) {
      const video = document.createElement('video');
      video.src = url;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.onloadeddata = () => {
        video.play().catch(() => {});
        setPresenterOverlay((prev) => ({
          mediaEl: video,
          shape: prev?.shape ?? 'circle',
          corner: prev?.corner ?? 'bottom-right',
          sizeFraction: prev?.sizeFraction ?? 0.24,
          mirrored: false,
          label: prev?.label ?? '',
          accentColor: project.globalStyle.accentPrimary,
        }));
      };
      video.onerror = () => setPresenterError('Could not load presenter video file.');
    } else {
      const img = new Image();
      img.src = url;
      img.onload = () => {
        setPresenterOverlay((prev) => ({
          mediaEl: img,
          shape: prev?.shape ?? 'circle',
          corner: prev?.corner ?? 'bottom-right',
          sizeFraction: prev?.sizeFraction ?? 0.22,
          mirrored: false,
          label: prev?.label ?? '',
          accentColor: project.globalStyle.accentPrimary,
        }));
      };
      img.onerror = () => setPresenterError('Could not load presenter portrait image.');
    }
  };

  const handleUpdatePresenterOverlay = (patch: Partial<PresenterOverlayOptions>) => {
    setPresenterOverlay((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleClearPresenter = () => {
    stopPresenterResources();
    setPresenterOverlay(null);
    setPresenterError(null);
  };

  // Custom 3D (.glb / .gltf) Upload & Insert
  const handleUpload3DModel = (file: File) => {
    threeModelEngine
      .registerCustomModelFile(file)
      .then((modelId) => {
        setCustom3DModels((prev) => (prev.includes(modelId) ? prev : [modelId, ...prev]));
      })
      .catch(() => {});
  };

  const handleInsert3DModel = (modelId: string) => {
    const safeVar = modelId
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .toLowerCase();
    const varName = /^[a-z_]/.test(safeVar) ? `m3d_${safeVar}` : `m3d_model`;
    const snippet = `        ${varName} = Model3D("${modelId}", label="${modelId.replace(/\.[^.]+$/, '').toUpperCase()}", color=BLUE, size=3.5)\n        self.play(ZoomIn(${varName}), run_time=1.0)\n`;
    const nextCode = codeDraft.endsWith('\n') ? `${codeDraft}${snippet}` : `${codeDraft}\n${snippet}`;
    setCodeDraft(nextCode);
    handleUpdateScene(activeScene.id, { code: nextCode });
  };

  // Pro Video Editor Direct Canvas Drag-to-Reposition
  const handleDragMoveObject = (varName: string, dx: number, dy: number) => {
    const rDx = Math.round(dx * 100) / 100;
    const rDy = Math.round(dy * 100) / 100;
    const parts: string[] = [];
    if (Math.abs(rDx) >= 0.04) {
      parts.push(rDx > 0 ? `RIGHT * ${rDx.toFixed(2)}` : `LEFT * ${Math.abs(rDx).toFixed(2)}`);
    }
    if (Math.abs(rDy) >= 0.04) {
      parts.push(rDy > 0 ? `UP * ${rDy.toFixed(2)}` : `DOWN * ${Math.abs(rDy).toFixed(2)}`);
    }
    if (parts.length === 0) return;
    const shiftExpr = `.shift(${parts.join(' + ')})`;

    const lines = codeDraft.split('\n');
    const declRegex = new RegExp(`^(\\s*)${varName}\\s*=\\s*(.+)$`);
    let updated = false;
    const nextLines = lines.map((line) => {
      if (!updated && declRegex.test(line)) {
        updated = true;
        return `${line.trimEnd()}${shiftExpr}`;
      }
      return line;
    });

    if (updated) {
      const nextCode = nextLines.join('\n');
      setCodeDraft(nextCode);
      handleUpdateScene(activeScene.id, { code: nextCode });
    }
  };

  const handleExportProjectJson = (targetProject: StudioProject = project) => {
    const blob = new Blob([JSON.stringify(targetProject, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${targetProject.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.manim-project.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const handleImportProjectJson = (file: File) => {
    file
      .text()
      .then((txt) => {
        const parsed = normalizeProject(JSON.parse(txt) as Partial<StudioProject>);
        if (parsed) {
          const uniqueProject: StudioProject = projects.some((p) => p.id === parsed.id)
            ? { ...parsed, id: createProjectId(), updatedAt: Date.now() }
            : { ...parsed, updatedAt: Date.now() };
          setProjects((prev) => [uniqueProject, ...prev]);
          setIsPlaying(false);
          setSelectedObjectId(null);
          setAiPreviewCode(null);
          setUndoStack([]);
          setRedoStack([]);
          setActiveProjectId(uniqueProject.id);
          setCurrentTime(1.8);
          setWorkspaceTab('studio');
        }
      })
      .catch(() => {});
  };

  // AI Video Director approval handler — saves as a new project cleanly without overwriting current work
  const handleApproveAiProject = (payload: {
    projectTitle: string;
    presetId: StylePresetId;
    scenes: ProjectScene[];
  }) => {
    const styleDef = getStylePresetById(payload.presetId);
    const base = createDefaultProject();
    const created: StudioProject = {
      ...base,
      id: createProjectId(),
      title: payload.projectTitle,
      globalStyle: { ...styleDef.config },
      scenes: payload.scenes,
      activeSceneId: payload.scenes[0].id,
      updatedAt: Date.now(),
    };
    setProjects((prev) => [created, ...prev]);
    setSelectedObjectId(null);
    setAiPreviewCode(null);
    setUndoStack([]);
    setRedoStack([]);
    setActiveProjectId(created.id);
    setPlaybackScope('movie');
    setCurrentTime(0);
    setIsPlaying(true);
    setWorkspaceTab('studio');
  };

  // Math Lab → Studio scene bridge
  const handleSendMathLabScene = (title: string, code: string, narration: string) => {
    const newScene: ProjectScene = {
      id: createSceneId(),
      title: `${project.scenes.length + 1}. ${title}`,
      code,
      narration,
      transition: project.globalStyle.defaultTransition,
      voiceName: 'Kore',
    };
    commitProject((prev) => ({
      ...prev,
      scenes: [...prev.scenes, newScene],
      activeSceneId: newScene.id,
    }));
    setPlaybackScope('scene');
    setCurrentTime(0);
    setIsPlaying(true);
    setWorkspaceTab('studio');
  };

  const availableAssetNames = useMemo(() => imageAssets.map((a) => a.name), [imageAssets]);

  const handleAiFixDiagnostics = async () => {
    if (activeCompiled.errors.length === 0) return;
    setFixingErrors(true);
    try {
      const res = await runAiCommand({
        command:
          'Fix all script compilation diagnostics cleanly while preserving the educational meaning and visual layout.',
        code: codeDraft,
        errors: activeCompiled.errors,
        stylePreset: project.globalStyle.presetName,
        availableAssets: availableAssetNames,
      });
      if (res.updatedCode) {
        handleApplyUpgradedCode(res.updatedCode);
      }
    } catch {
      // Errors stay visible in Diagnostics panel if AI server unreachable
    } finally {
      setFixingErrors(false);
    }
  };

  const handleAiWriteSceneNarration = async (sceneId: string) => {
    const target = project.scenes.find((s) => s.id === sceneId);
    if (!target) return;
    setWritingNarration(true);
    try {
      const res = await generateSceneNarrations({
        stylePreset: project.globalStyle.presetName,
        scenes: [
          {
            id: target.id,
            title: target.title,
            durationSec: Math.max(4, sceneDurations[target.id] ?? 7),
            code: target.code,
          },
        ],
      });
      const hit = res.narrations.find((n) => n.id === target.id) ?? res.narrations[0];
      if (hit?.narration) {
        handleUpdateScene(target.id, { narration: hit.narration });
      }
    } catch {
      // leave existing narration untouched
    } finally {
      setWritingNarration(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#080C15] text-slate-100">
      {/* Strict 3-Zone PC Desktop Studio Top Bar */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-slate-800/90 bg-[#0B0F1A]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[52px] max-w-[1920px] items-center justify-between gap-4 px-4">
          {/* Zone 1: Brand Wordmark + Projects Switcher + Title + Undo/Redo */}
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setWorkspaceTab('studio')}
              className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              Manim <span className="text-[#58C4DD]">Studio</span>
            </button>

            <button
              type="button"
              onClick={() => setProjectsModalOpen(true)}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-900/90 px-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#58C4DD]/60 hover:text-white whitespace-nowrap shrink-0"
            >
              <FolderOpen className="h-3.5 w-3.5 text-[#58C4DD]" />
              <span>Projects</span>
              <span className="font-mono text-[10.5px] tabular-nums text-slate-400">
                ({projects.length})
              </span>
            </button>

            <span className="hidden text-slate-700 md:inline" aria-hidden="true">
              /
            </span>

            <input
              type="text"
              value={project.title}
              onChange={(e) =>
                commitProject((prev) => ({ ...prev, title: e.target.value }), false)
              }
              aria-label="Project title"
              className="hidden w-40 truncate rounded-md border border-transparent bg-transparent px-2 py-1 text-xs font-medium text-slate-300 hover:border-slate-800 focus:border-[#58C4DD] focus:bg-[#070A12] focus:text-white focus:outline-none md:block xl:w-48"
            />

            {workspaceTab === 'studio' && (
              <div className="hidden items-center gap-0.5 lg:flex">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  title="Undo (Ctrl+Z)"
                  aria-label="Undo"
                  className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  title="Redo (Ctrl+Shift+Z)"
                  aria-label="Redo"
                  className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Zone 2: Focused 4-Link Primary Studio Navigation */}
          <nav aria-label="Primary studio navigation" className="flex items-center gap-5 overflow-x-auto">
            {(
              [
                { id: 'studio', label: 'Studio' },
                { id: 'director', label: 'AI Director' },
                { id: 'soundlab', label: 'Sound Lab' },
                { id: 'mathlab', label: 'Math Lab' },
              ] as const
            ).map((item) => {
              const active = workspaceTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setWorkspaceTab(item.id)}
                  className={`relative py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:text-sm ${
                    active ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-[#58C4DD]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Local AI Engine + Panel Toggles + Primary Export CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLocalAiModalOpen(true)}
              title="Connect Ollama, LM Studio, Local TTS Audio, or Cloud Gemini"
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-900/90 px-2.5 text-xs font-medium text-cyan-300 transition-colors hover:border-cyan-500/60 hover:text-white whitespace-nowrap shrink-0"
            >
              <Cpu className="h-3.5 w-3.5" />
              <span className="hidden sm:inline max-w-[140px] truncate">
                {formatActiveAiLabel(localAiCfg)}
              </span>
            </button>

            {workspaceTab === 'studio' && (
              <div className="hidden items-center gap-0.5 lg:flex">
                <button
                  type="button"
                  onClick={() => setLeftOpen((v) => !v)}
                  title={leftOpen ? 'Collapse left sidebar' : 'Expand left sidebar'}
                  aria-label="Toggle left sidebar"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  {leftOpen ? (
                    <PanelLeftClose className="h-4 w-4" />
                  ) : (
                    <PanelLeftOpen className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setRightOpen((v) => !v)}
                  title={rightOpen ? 'Collapse right inspector' : 'Expand right inspector'}
                  aria-label="Toggle right inspector"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  {rightOpen ? (
                    <PanelRightClose className="h-4 w-4" />
                  ) : (
                    <PanelRightOpen className="h-4 w-4" />
                  )}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                if (workspaceTab !== 'studio') setWorkspaceTab('studio');
                setExportOpen(true);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#58C4DD] px-3.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-[#9CDCEB] whitespace-nowrap shrink-0"
            >
              <Film className="h-3.5 w-3.5" />
              <span>Export Video</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-h-0">
        {/* VIEW 1: PC DESKTOP STUDIO WORKSTATION */}
        {workspaceTab === 'studio' && (
          <div className="mx-auto flex max-w-[1920px] flex-col gap-2.5 p-3 lg:h-[calc(100vh-52px)] lg:overflow-hidden">
            {/* Upper 3-Column Studio Deck (Fixed Legible Sidebars + Adaptive Center Stage) */}
            <div className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
              {leftOpen && (
                <aside className="min-h-0 w-full shrink-0 lg:h-full lg:w-[272px] xl:w-[296px]">
                  <StudioLeftSidebar
                    scenes={project.scenes}
                    activeSceneId={activeScene.id}
                    sceneDurations={sceneDurations}
                    onSelectScene={handleSelectScene}
                    onAddScene={handleAddScene}
                    onDuplicateScene={handleDuplicateScene}
                    onDeleteScene={handleDeleteScene}
                    onMoveScene={handleMoveScene}
                    onUpdateScene={handleUpdateScene}
                    imageAssets={imageAssets}
                    onUploadImages={handleUploadImages}
                    onRemoveImage={handleRemoveImage}
                    onInsertAsset={handleInsertAssetIntoActiveScene}
                    audio={project.audio}
                    onUpdateAudio={handleUpdateAudio}
                    voiceClipsMap={voiceClipsMap}
                    onSelectTemplateCode={(tplCode) => {
                      setCodeDraft(tplCode);
                      handleUpdateScene(activeScene.id, { code: tplCode });
                      setPlaybackScope('scene');
                      setCurrentTime(0);
                      setIsPlaying(true);
                    }}
                    onExportProjectJson={() => handleExportProjectJson(project)}
                    onImportProjectJson={handleImportProjectJson}
                    onOpenSoundLab={() => setWorkspaceTab('soundlab')}
                    presenterOverlay={presenterOverlay}
                    presenterError={presenterError}
                    onStartWebcamPresenter={handleStartWebcamPresenter}
                    onUploadPresenterMedia={handleUploadPresenterMedia}
                    onUpdatePresenterOverlay={handleUpdatePresenterOverlay}
                    onClearPresenter={handleClearPresenter}
                    custom3DModels={custom3DModels}
                    onUpload3DModel={handleUpload3DModel}
                    onInsert3DModel={handleInsert3DModel}
                    onAiWriteNarration={handleAiWriteSceneNarration}
                    writingNarration={writingNarration}
                    onOpenLocalAi={() => setLocalAiModalOpen(true)}
                  />
                </aside>
              )}

              {/* Center Video Viewport + AI Command Bar */}
              <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 lg:h-full">
                <div className="min-h-0 flex-1">
                  <StudioVideoViewport
                    ref={viewportRef}
                    projectTitle={
                      playbackScope === 'movie'
                        ? `${project.title} · Full Movie`
                        : `${project.title} · ${activeScene.title}`
                    }
                    scope={playbackScope}
                    entries={timelineEntries}
                    activeSceneId={activeScene.id}
                    aspect={project.aspect}
                    onChangeAspect={(a) => commitProject((p) => ({ ...p, aspect: a }))}
                    globalStyle={project.globalStyle}
                    onChangeRenderStyle={handleChangeRenderStyle}
                    showGrid={showGrid}
                    onToggleGrid={() => setShowGrid((g) => !g)}
                    showSafeGuides={showSafeGuides}
                    onToggleSafeGuides={() => setShowSafeGuides((s) => !s)}
                    subtitlesEnabled={project.subtitlesEnabled}
                    isPlaying={isPlaying}
                    onTogglePlay={handleTogglePlay}
                    currentTime={currentTime}
                    duration={activeDuration}
                    speed={speed}
                    loop={loop}
                    onTimeUpdate={setCurrentTime}
                    onEnded={() => setIsPlaying(false)}
                    voiceClipsMap={voiceClipsMap}
                    musicClip={musicClip}
                    audioConfig={project.audio}
                    onToggleMute={() => handleUpdateAudio({ muted: !project.audio.muted })}
                    previewBadgeText={aiPreviewCode ? 'Live AI Preview' : null}
                    presenterOverlay={presenterOverlay}
                    brandKit={project.brandKit}
                    watermarkImg={watermarkImg}
                    selectedObjectId={selectedObjectId}
                    onSelectObject={(id) => {
                      setSelectedObjectId(id);
                      setRightOpen(true);
                    }}
                    onActivateShortsMode={handleActivateShortsMode}
                    onDragMoveObject={handleDragMoveObject}
                  />
                </div>

                <AiCommandBar
                  code={codeDraft}
                  errors={activeCompiled.errors}
                  stylePresetName={project.globalStyle.presetName}
                  availableAssets={availableAssetNames}
                  onPreviewCode={(preview) => {
                    setAiPreviewCode(preview);
                    if (preview) {
                      setPlaybackScope('scene');
                      setCurrentTime(0);
                      setIsPlaying(true);
                    }
                  }}
                  onAcceptCode={handleApplyUpgradedCode}
                  onOpenLocalAi={() => setLocalAiModalOpen(true)}
                />
              </section>

              {/* Right Inspector: Blocks / Edit / Code / Style & FX / Quality Engine */}
              {rightOpen && (
                <aside className="min-h-0 w-full shrink-0 lg:h-full lg:w-[392px] xl:w-[424px]">
                  <StudioRightInspector
                    sceneTitle={activeScene.title}
                    code={codeDraft}
                    onChangeCode={setCodeDraft}
                    onRunScript={handleRunActiveScript}
                    errors={activeCompiled.errors}
                    duration={activeCompiled.duration}
                    segmentCount={activeCompiled.segments.length}
                    globalStyle={project.globalStyle}
                    onChangeStyle={handleChangeStyle}
                    onSelectStylePreset={handleSelectStylePreset}
                    onPreviewCode={(preview) => {
                      setAiPreviewCode(preview);
                      if (preview) {
                        setPlaybackScope('scene');
                        setCurrentTime(0);
                        setIsPlaying(true);
                      }
                    }}
                    onApplyMakeoverCode={handleApplyUpgradedCode}
                    onLiveEditCode={handleLiveEditCode}
                    custom3DModels={custom3DModels}
                    onUpload3DModel={handleUpload3DModel}
                    selectedObjectId={selectedObjectId}
                    onSelectObject={setSelectedObjectId}
                    onCreateDialogueScene={handleCreateDialogueScene}
                    brandKit={project.brandKit}
                    onChangeBrandKit={handleChangeBrandKit}
                    onInsertIntroScene={handleInsertIntroScene}
                    onInsertOutroScene={handleInsertOutroScene}
                    onAiFixErrors={handleAiFixDiagnostics}
                    fixingErrors={fixingErrors}
                    onOpenLocalAi={() => setLocalAiModalOpen(true)}
                  />
                </aside>
              )}
            </div>

            {/* Bottom Multi-Track Timeline */}
            <div className="shrink-0">
              <MultiTrackTimeline
                scope={playbackScope}
                onChangeScope={(sc) => {
                  setPlaybackScope(sc);
                  setCurrentTime(0);
                }}
                entries={timelineEntries}
                activeSceneId={activeScene.id}
                onSelectScene={handleSelectScene}
                onChangeSceneTransition={(sceneId: string, next: TransitionType) =>
                  handleUpdateScene(sceneId, { transition: next })
                }
                activeSegments={activeCompiled.segments}
                currentTime={currentTime}
                duration={activeDuration}
                isPlaying={isPlaying}
                onTogglePlay={handleTogglePlay}
                onSeek={(t) => {
                  setIsPlaying(false);
                  setCurrentTime(Math.max(0, Math.min(activeDuration, t)));
                }}
                onStep={(delta) => {
                  setIsPlaying(false);
                  setCurrentTime((t) => Math.max(0, Math.min(activeDuration, t + delta)));
                }}
                onRestart={() => {
                  setCurrentTime(0);
                  setIsPlaying(true);
                }}
                speed={speed}
                onChangeSpeed={setSpeed}
                loop={loop}
                onToggleLoop={() => setLoop((l) => !l)}
                subtitlesEnabled={project.subtitlesEnabled}
                onToggleSubtitles={() =>
                  commitProject((p) => ({ ...p, subtitlesEnabled: !p.subtitlesEnabled }))
                }
                voiceClipsMap={voiceClipsMap}
                audio={project.audio}
              />
            </div>
          </div>
        )}

        {/* VIEW 2: AI VIDEO DIRECTOR */}
        {workspaceTab === 'director' && (
          <AiDirectorView
            activePresetId={project.globalStyle.presetId}
            availableAssets={availableAssetNames}
            onApproveProject={handleApproveAiProject}
            onOpenLocalAi={() => setLocalAiModalOpen(true)}
          />
        )}

        {/* VIEW 3: FREE SOUND LAB */}
        {workspaceTab === 'soundlab' && (
          <SoundLabView
            scenes={project.scenes}
            activeSceneId={activeScene.id}
            sceneDurations={sceneDurations}
            stylePresetName={project.globalStyle.presetName}
            onSelectScene={handleSelectScene}
            onUpdateScene={handleUpdateScene}
            audio={project.audio}
            onUpdateAudio={handleUpdateAudio}
            voiceClipsMap={voiceClipsMap}
            musicClip={musicClip}
            onJumpToStudio={() => setWorkspaceTab('studio')}
            onOpenLocalAi={() => setLocalAiModalOpen(true)}
          />
        )}

        {/* VIEW 4: MATHEMATICAL VISUALIZATION LAB */}
        {workspaceTab === 'mathlab' && (
          <MathLabView
            globalStyle={project.globalStyle}
            onSendSceneToStudio={handleSendMathLabScene}
          />
        )}
      </main>

      {/* Upgraded Video + Mixed Audio WebM Export Modal */}
      <ExportVideoModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        projectTitle={project.title}
        aspect={project.aspect}
        showGrid={showGrid}
        subtitlesEnabled={project.subtitlesEnabled}
        entries={timelineEntries}
        activeSceneId={activeScene.id}
        voiceClipsMap={voiceClipsMap}
        musicClip={musicClip}
        audioConfig={project.audio}
        renderToCanvas={(canvas, t, opts) => {
          viewportRef.current?.renderAtToCanvas(canvas, t, opts);
        }}
        onExportCurrentPng={() => {
          viewportRef.current?.exportCurrentPng(project.title);
        }}
      />

      {/* Multi-Project Library Modal */}
      <ProjectsModal
        open={projectsModalOpen}
        onClose={() => setProjectsModalOpen(false)}
        projects={projects}
        activeProjectId={activeProjectId}
        onSelectProject={handleSelectProject}
        onCreateProject={handleCreateProject}
        onDuplicateProject={handleDuplicateProject}
        onDeleteProject={handleDeleteProject}
        onRenameProject={handleRenameProject}
        onExportProjectJson={handleExportProjectJson}
        onImportProjectJson={handleImportProjectJson}
      />

      {/* Local AI & Audio Configuration Modal (Ollama / LM Studio / Kokoro TTS) */}
      <LocalAiModal
        isOpen={localAiModalOpen}
        onClose={() => setLocalAiModalOpen(false)}
      />
    </div>
  );
}

export default App;
