/**
 * Multi-project & multi-scene Project model, persistent Projects Library in localStorage,
 * JSON import/export, and timeline compositor.
 */

import { AspectPreset } from './renderer';
import { CompiledScriptScene } from './scriptRunner';
import {
  DEFAULT_GLOBAL_STYLE,
  getStylePresetById,
  GlobalStyleConfig,
  StylePresetId,
  TransitionType,
} from './stylePresets';

export interface ProjectScene {
  id: string;
  title: string;
  code: string;
  narration: string;
  transition: TransitionType;
  voiceName?: string;
  voiceoverDataUrl?: string;
  voiceoverDuration?: number;
}

export interface ProjectAudioConfig {
  musicName?: string;
  musicDataUrl?: string;
  musicVolume: number; // 0 to 1
  voiceVolume: number; // 0 to 1
  sfxEnabled: boolean;
  sfxVolume: number; // 0 to 1
  freeSpeechPreview: boolean;
  duckingEnabled: boolean;
  muted: boolean;
}

export type WatermarkCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export interface BrandKitConfig {
  brandName: string;
  ctaHandle: string;
  watermarkDataUrl?: string;
  watermarkName?: string;
  watermarkCorner: WatermarkCorner;
  watermarkOpacity: number; // 0.1 to 1
  watermarkSize: number; // 0.05 to 0.22 of stage width
  progressBarEnabled: boolean;
  progressBarPosition: 'top' | 'bottom';
  progressBarColor?: string;
}

export const DEFAULT_BRAND_KIT: BrandKitConfig = {
  brandName: 'Manim Studio',
  ctaHandle: '@yourchannel',
  watermarkCorner: 'top-right',
  watermarkOpacity: 0.82,
  watermarkSize: 0.11,
  progressBarEnabled: false,
  progressBarPosition: 'bottom',
};

export interface StudioProject {
  id: string;
  title: string;
  aspect: AspectPreset;
  globalStyle: GlobalStyleConfig;
  scenes: ProjectScene[];
  activeSceneId: string;
  subtitlesEnabled: boolean;
  audio: ProjectAudioConfig;
  brandKit: BrandKitConfig;
  updatedAt: number;
}

export interface CompiledProjectSceneEntry {
  scene: ProjectScene;
  compiled: CompiledScriptScene;
  globalStart: number;
  globalEnd: number;
  transitionInDur: number;
}

export const TRANSITION_DURATION_SEC = 0.65;

const SCENE_1_INTRO = `from manim import *

class CSAIIntro(Scene):
    def construct(self):
        hero = KineticTitle("HOW DOES CSAI WORK?", subtitle="Client-Side Ad Insertion · Modern Streaming Engine", color=BLUE).shift(UP * 1.15)
        card1 = StatCard("42ms", "EDGE BIDDING", color=TEAL, width=3.3, height=1.65).shift(LEFT * 3.8 + DOWN * 1.35)
        card2 = StatCard("99.4%", "AD FILL RATE", color=YELLOW, width=3.3, height=1.65).shift(DOWN * 1.35)
        card3 = StatCard("60fps", "SEAMLESS STITCH", color=PURPLE, width=3.3, height=1.65).shift(RIGHT * 3.8 + DOWN * 1.35)

        self.play(PopIn(hero), run_time=1.1)
        self.play(ParticleBurst(UP * 1.15, color=BLUE), run_time=0.7)
        self.play(LaggedStart(PopIn(card1), PopIn(card2), PopIn(card3), lag_ratio=0.22), run_time=1.3)
        self.play(Pulse(card2), run_time=0.8)
        self.wait(1.0)
`;

const SCENE_2_ARCHITECTURE = `from manim import *

class CSAIArchitecture(Scene):
    def construct(self):
        heading = Text("Real-Time Ad Request & VAST Payload", color=BLUE_B, font_size=34).to_edge(UP, buff=0.45)
        player = DeviceMockup("laptop", label="VIDEO PLAYER", color=BLUE, width=4.0, height=2.55).shift(LEFT * 3.8 + DOWN * 0.15)
        server = ServerCluster("AD SERVER", nodes=3, color=PURPLE, width=3.0, height=2.9).shift(RIGHT * 3.9 + DOWN * 0.15)
        req_beam = DataFlow(LEFT * 1.65 + UP * 0.45, RIGHT * 2.15 + UP * 0.45, label="1. AD REQUEST", color=YELLOW, curve=0.14)
        res_beam = DataFlow(RIGHT * 2.15 + DOWN * 0.85, LEFT * 1.65 + DOWN * 0.85, label="2. VAST PAYLOAD", color=TEAL, curve=0.14)

        self.play(Write(heading), run_time=0.7)
        self.play(SlideIn(player, direction=LEFT), SlideIn(server, direction=RIGHT), run_time=0.95)
        self.play(Create(req_beam), Ripple(RIGHT * 3.9 + DOWN * 0.15, color=YELLOW), run_time=1.1)
        self.play(Create(res_beam), Ripple(LEFT * 3.8 + DOWN * 0.15, color=TEAL), run_time=1.1)
        self.play(Pulse(player), run_time=0.75)
        self.wait(0.9)
`;

const SCENE_3_METRICS = `from manim import *

class CSAIPerformance(Scene):
    def construct(self):
        heading = Text("Playback Completion & Engagement Impact", color=TEAL, font_size=34).to_edge(UP, buff=0.45)
        chart = BarChart([48, 72, 89, 96], labels=["Pre-Roll", "Mid-Roll", "Adaptive", "CSAI Pro"], color=BLUE, width=6.9, height=3.55).shift(LEFT * 2.1 + DOWN * 0.2)
        ring = ProgressRing(0.96, label="COMPLETION", color=GOLD, radius=1.22).shift(RIGHT * 4.0 + UP * 0.55)
        wave = WaveformVisualizer(color=TEAL, bars=24, width=3.6, height=0.85).shift(RIGHT * 4.0 + DOWN * 1.55)

        self.play(Write(heading), run_time=0.7)
        self.play(Create(chart), Create(ring), run_time=1.35)
        self.play(Create(wave), Confetti(RIGHT * 4.0 + UP * 0.55), run_time=1.1)
        self.wait(1.3)
`;

const BLANK_STARTER_SCENE = `from manim import *

class OpeningScene(Scene):
    def construct(self):
        title = KineticTitle("YOUR VIDEO TITLE", subtitle="Add blocks, characters, 3D models, or AI scenes", color=BLUE).shift(UP * 0.6)
        host = CharacterAvatar(action="wave", expression="happy", accessory="headset", speech="Let's build something great!", label="HOST", color=TEAL).shift(DOWN * 1.4)

        self.play(PopIn(title), SlideIn(host, direction=UP), run_time=1.0)
        self.wait(1.6)
`;

const SHORTS_STARTER_SCENE = `from manim import *

class ViralShortHook(Scene):
    def construct(self):
        hook = KineticTitle("3 SECRETS TO FASTER VIDEOS", subtitle="Vertical 9:16 Ready · 60fps Studio", color=YELLOW).shift(UP * 1.9)
        stat = StatCard("10x", "FASTER PRODUCTION", color=TEAL, width=4.2, height=1.8).shift(UP * 0.1)
        host = CharacterAvatar(action="present", expression="excited", speech="Watch this breakdown!", label="CREATOR", accessory="headset", color=BLUE).shift(DOWN * 2.0)

        self.play(PopIn(hook), run_time=0.85)
        self.play(PopIn(stat), SlideIn(host, direction=UP), run_time=0.95)
        self.play(Confetti(UP * 0.4), run_time=1.0)
        self.wait(1.2)
`;

const DIALOGUE_STARTER_SCENE = `from manim import *

class DialogueHook(Scene):
    def construct(self):
        alex = CharacterAvatar(action="present", expression="talking", speech="Ready to animate our story?", label="ALEX", accessory="glasses", facing="right", color=BLUE).shift(LEFT * 3.5 + DOWN * 0.45)
        maya = CharacterAvatar(action="celebrate", expression="happy", speech="Yes! With smooth camera zooms!", label="MAYA", accessory="headset", facing="left", color=PURPLE).shift(RIGHT * 3.5 + DOWN * 0.45)
        msg1 = ChatBubble("Add characters, 3D models, and world maps in clicks.", sender="ALEX", align="left", color=BLUE, width=6.2).shift(LEFT * 1.3 + UP * 2.4)

        self.play(SlideIn(alex, direction=LEFT), SlideIn(maya, direction=RIGHT), run_time=0.9)
        self.play(PopIn(msg1), CameraFocus(alex, zoom=1.22), run_time=0.85)
        self.wait(0.8)
        self.play(CameraFocus(maya, zoom=1.22), run_time=0.8)
        self.wait(0.7)
        self.play(CameraReset(), run_time=0.75)
`;

export function createProjectId(): string {
  return `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function createSceneId(): string {
  return `scene_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export type ProjectStarterKind = 'explainer' | 'blank' | 'shorts' | 'dialogue';

export function createDefaultProject(): StudioProject {
  const s1: ProjectScene = {
    id: 'scene_intro',
    title: '1. Kinetic Hook',
    code: SCENE_1_INTRO,
    narration: 'Ever wondered how streaming apps stitch targeted ads into your player at 60 frames per second? That is Client-Side Ad Insertion.',
    transition: 'fade',
    voiceName: 'Kore',
  };
  const s2: ProjectScene = {
    id: 'scene_arch',
    title: '2. Live Request Flow',
    code: SCENE_2_ARCHITECTURE,
    narration: 'When an ad break approaches, your video player sends a real-time request to the ad server and receives a dynamic VAST payload.',
    transition: 'zoom',
    voiceName: 'Kore',
  };
  const s3: ProjectScene = {
    id: 'scene_metrics',
    title: '3. Impact & Playback',
    code: SCENE_3_METRICS,
    narration: 'Adaptive client-side stitching drives 96 percent ad completion with zero buffering before returning seamlessly to your main show.',
    transition: 'pan',
    voiceName: 'Kore',
  };

  return {
    id: 'proj_default_v2',
    title: 'CSAI Motion Explainer',
    aspect: '16:9',
    globalStyle: { ...DEFAULT_GLOBAL_STYLE },
    scenes: [s1, s2, s3],
    activeSceneId: s1.id,
    subtitlesEnabled: true,
    audio: {
      musicVolume: 0.28,
      voiceVolume: 1.0,
      sfxEnabled: true,
      sfxVolume: 0.45,
      freeSpeechPreview: false,
      duckingEnabled: true,
      muted: false,
    },
    brandKit: { ...DEFAULT_BRAND_KIT },
    updatedAt: Date.now(),
  };
}

export function createNewProject(opts?: {
  title?: string;
  presetId?: StylePresetId;
  aspect?: AspectPreset;
  starter?: ProjectStarterKind;
}): StudioProject {
  const starter = opts?.starter ?? 'blank';
  const preset = opts?.presetId ? getStylePresetById(opts.presetId).config : { ...DEFAULT_GLOBAL_STYLE };
  const base = createDefaultProject();
  const id = createProjectId();

  if (starter === 'explainer') {
    const clonedScenes = base.scenes.map((s) => ({ ...s, id: createSceneId() }));
    return {
      ...base,
      id,
      title: opts?.title?.trim() || 'Tech Explainer Video',
      aspect: opts?.aspect ?? '16:9',
      globalStyle: { ...preset },
      scenes: clonedScenes,
      activeSceneId: clonedScenes[0].id,
      updatedAt: Date.now(),
    };
  }

  if (starter === 'shorts') {
    const s1: ProjectScene = {
      id: createSceneId(),
      title: '1. Vertical Hook',
      code: SHORTS_STARTER_SCENE,
      narration: 'Here are three quick ways to create crisp animated shorts in minutes.',
      transition: 'fade',
      voiceName: 'Kore',
    };
    return {
      ...base,
      id,
      title: opts?.title?.trim() || 'Viral Short 9:16',
      aspect: opts?.aspect ?? '9:16',
      globalStyle: { ...preset, subtitleStyle: 'shorts-pop' },
      scenes: [s1],
      activeSceneId: s1.id,
      subtitlesEnabled: true,
      brandKit: {
        ...DEFAULT_BRAND_KIT,
        progressBarEnabled: true,
        progressBarPosition: 'bottom',
      },
      updatedAt: Date.now(),
    };
  }

  if (starter === 'dialogue') {
    const s1: ProjectScene = {
      id: createSceneId(),
      title: '1. Speaker Dialogue',
      code: DIALOGUE_STARTER_SCENE,
      narration: 'Ready to animate our story with smooth camera zooms and characters?',
      transition: 'fade',
      voiceName: 'Kore',
    };
    return {
      ...base,
      id,
      title: opts?.title?.trim() || 'Two-Speaker Dialogue',
      aspect: opts?.aspect ?? '16:9',
      globalStyle: { ...preset },
      scenes: [s1],
      activeSceneId: s1.id,
      updatedAt: Date.now(),
    };
  }

  const blankScene: ProjectScene = {
    id: createSceneId(),
    title: '1. Opening Scene',
    code: BLANK_STARTER_SCENE,
    narration: 'Welcome to your new animated video project.',
    transition: 'fade',
    voiceName: 'Kore',
  };
  return {
    ...base,
    id,
    title: opts?.title?.trim() || 'Untitled Video Project',
    aspect: opts?.aspect ?? '16:9',
    globalStyle: { ...preset },
    scenes: [blankScene],
    activeSceneId: blankScene.id,
    updatedAt: Date.now(),
  };
}

export function duplicateProject(source: StudioProject): StudioProject {
  const newScenes = source.scenes.map((sc) => ({
    ...sc,
    id: createSceneId(),
  }));
  const activeIdx = Math.max(
    0,
    source.scenes.findIndex((s) => s.id === source.activeSceneId)
  );
  return {
    ...source,
    id: createProjectId(),
    title: `${source.title} (Copy)`,
    globalStyle: { ...source.globalStyle },
    audio: { ...source.audio },
    brandKit: { ...source.brandKit },
    scenes: newScenes,
    activeSceneId: newScenes[activeIdx]?.id ?? newScenes[0].id,
    updatedAt: Date.now(),
  };
}

export function normalizeProject(raw: Partial<StudioProject>): StudioProject | null {
  if (!raw || !Array.isArray(raw.scenes) || raw.scenes.length === 0) return null;
  const fallback = createDefaultProject();
  const scenes = raw.scenes.map((s, idx) => ({
    id: s.id || createSceneId(),
    title: s.title || `Scene ${idx + 1}`,
    code: typeof s.code === 'string' ? s.code : BLANK_STARTER_SCENE,
    narration: typeof s.narration === 'string' ? s.narration : '',
    transition: s.transition ?? 'fade',
    voiceName: s.voiceName ?? 'Kore',
    voiceoverDataUrl: s.voiceoverDataUrl,
    voiceoverDuration: s.voiceoverDuration,
  }));
  return {
    ...fallback,
    ...raw,
    id: raw.id || createProjectId(),
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title : 'Untitled Project',
    aspect: raw.aspect === '9:16' || raw.aspect === '1:1' ? raw.aspect : '16:9',
    globalStyle: {
      ...DEFAULT_GLOBAL_STYLE,
      ...(raw.globalStyle ?? {}),
    },
    audio: {
      ...fallback.audio,
      ...(raw.audio ?? {}),
    },
    brandKit: {
      ...DEFAULT_BRAND_KIT,
      ...(raw.brandKit ?? {}),
    },
    scenes,
    activeSceneId: scenes.some((s) => s.id === raw.activeSceneId)
      ? (raw.activeSceneId as string)
      : scenes[0].id,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

const LEGACY_STORAGE_KEY = 'manim_studio_x_project_v2';
const PROJECTS_LIBRARY_KEY = 'manim_studio_projects_library_v3';
const ACTIVE_PROJECT_KEY = 'manim_studio_active_project_v3';

function compactProjectMedia(project: StudioProject, stripAllHeavy = false): StudioProject {
  return {
    ...project,
    scenes: project.scenes.map((s) => ({
      ...s,
      voiceoverDataUrl:
        !stripAllHeavy && s.voiceoverDataUrl && s.voiceoverDataUrl.length < 550_000
          ? s.voiceoverDataUrl
          : undefined,
    })),
    audio: {
      ...project.audio,
      musicDataUrl:
        !stripAllHeavy && project.audio.musicDataUrl && project.audio.musicDataUrl.length < 1_200_000
          ? project.audio.musicDataUrl
          : undefined,
    },
    brandKit: {
      ...project.brandKit,
      watermarkDataUrl:
        !stripAllHeavy &&
        project.brandKit?.watermarkDataUrl &&
        project.brandKit.watermarkDataUrl.length < 450_000
          ? project.brandKit.watermarkDataUrl
          : undefined,
    },
  };
}

export function saveProjectsLibrary(projects: StudioProject[], activeProjectId: string): void {
  if (projects.length === 0) return;
  try {
    const compacted = projects.map((p) => compactProjectMedia(p, p.id !== activeProjectId));
    localStorage.setItem(PROJECTS_LIBRARY_KEY, JSON.stringify(compacted));
    localStorage.setItem(ACTIVE_PROJECT_KEY, activeProjectId);
  } catch {
    try {
      // Fallback: strip heavy audio/image blobs across projects so scripts & structure always save
      const slim = projects.map((p) => compactProjectMedia(p, true));
      localStorage.setItem(PROJECTS_LIBRARY_KEY, JSON.stringify(slim));
      localStorage.setItem(ACTIVE_PROJECT_KEY, activeProjectId);
    } catch {
      // Private mode or storage disabled
    }
  }
}

export function loadProjectsLibrary(): { projects: StudioProject[]; activeProjectId: string } {
  try {
    const rawLib = localStorage.getItem(PROJECTS_LIBRARY_KEY);
    if (rawLib) {
      const parsedArr = JSON.parse(rawLib);
      if (Array.isArray(parsedArr)) {
        const valid = parsedArr
          .map((item) => normalizeProject(item as Partial<StudioProject>))
          .filter((p): p is StudioProject => p !== null);
        if (valid.length > 0) {
          const savedActiveId = localStorage.getItem(ACTIVE_PROJECT_KEY);
          const activeProjectId = valid.some((p) => p.id === savedActiveId)
            ? (savedActiveId as string)
            : valid[0].id;
          return { projects: valid, activeProjectId };
        }
      }
    }

    // Migrate legacy single project if it exists
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacyParsed = normalizeProject(JSON.parse(legacyRaw) as Partial<StudioProject>);
      if (legacyParsed) {
        return { projects: [legacyParsed], activeProjectId: legacyParsed.id };
      }
    }
  } catch {
    // Fall back to starter project
  }

  const starter = createDefaultProject();
  return { projects: [starter], activeProjectId: starter.id };
}

export function saveProjectToStorage(project: StudioProject): void {
  const lib = loadProjectsLibrary();
  const exists = lib.projects.some((p) => p.id === project.id);
  const nextProjects = exists
    ? lib.projects.map((p) => (p.id === project.id ? project : p))
    : [project, ...lib.projects];
  saveProjectsLibrary(nextProjects, project.id);
}

export function loadProjectFromStorage(): StudioProject | null {
  const lib = loadProjectsLibrary();
  return lib.projects.find((p) => p.id === lib.activeProjectId) ?? lib.projects[0] ?? null;
}

export function buildCompiledTimeline(
  scenes: ProjectScene[],
  compiledMap: Map<string, CompiledScriptScene>
): { entries: CompiledProjectSceneEntry[]; totalDuration: number } {
  const entries: CompiledProjectSceneEntry[] = [];
  let cursor = 0;

  scenes.forEach((scene, idx) => {
    const compiled = compiledMap.get(scene.id);
    if (!compiled) return;
    const dur = Math.max(1, compiled.duration);
    const transIn = idx === 0 ? 0 : Math.min(TRANSITION_DURATION_SEC, dur * 0.35);
    const start = idx === 0 ? 0 : Math.max(0, cursor - transIn);
    const end = start + dur;
    entries.push({
      scene,
      compiled,
      globalStart: start,
      globalEnd: end,
      transitionInDur: transIn,
    });
    cursor = end;
  });

  return {
    entries,
    totalDuration: Math.max(1, cursor),
  };
}
