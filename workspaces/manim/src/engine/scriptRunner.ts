/**
 * Comprehensive sandboxed Manim Python-subset parser & timeline compiler.
 * Supports:
 * - Variable assignments, inline mobjects inside self.play(...), chained methods
 * - .animate.shift / move_to / scale / rotate / set_color / set_fill / to_edge / to_corner
 * - .next_to(other, dir, buff), .align_to(), .get_left/right/top/bottom/center()
 * - ImageMobject, SVGMobject, Code, SurroundingRectangle, Brace, CurvedArrow, Vector, Arc, Annulus, NumberLine, VGroup
 * - Create, Uncreate, Write, Unwrite, FadeIn, FadeOut, GrowFromCenter, GrowArrow, SpinInFromNothing,
 *   Indicate, Wiggle, Circumscribe, Flash, MoveAlongPath, Transform, Rotate, LaggedStart, AnimationGroup
 */

import { interpolateColor, MANIM_COLORS, resolveManimColor } from './colors';
import {
  applyPointwiseFunction,
  createCirclePoints,
  createEllipsePoints,
  createFunctionGraphPoints,
  createLinePoints,
  createPolygonPoints,
  createRectanglePoints,
  createRegularPolygonPoints,
  createSquarePoints,
  createStarPoints,
  flipPoints,
  FRAME_HEIGHT,
  FRAME_WIDTH,
  getPointsCenter,
  interpolatePoints,
  PI,
  rotatePoints,
  scalePoints,
  TAU,
  translatePoints,
  Vec2,
} from './geometry';
import { resolveImageAsset, SceneImageAsset } from './imageAssets';
import { getRateFunction, RateFunctionName, there_and_back, wiggle as wiggleRate } from './rateFunctions';
import {
  clearStage,
  draw3DModel,
  drawBarChart,
  drawCalloutCard,
  drawCodeBlock,
  drawCometTrail,
  drawDataFlowBeam,
  drawDeviceMockup,
  drawDot,
  drawFlashBurst,
  drawImageElement,
  drawKineticTitle,
  drawParticleBurst,
  drawPolyline,
  drawProgressRing,
  drawRippleWave,
  drawServerCluster,
  drawStatCard,
  drawTextElement,
  drawWaveformVisualizer,
  RenderContext,
} from './renderer';
import {
  CharacterAction,
  CharacterExpression,
  drawCharacterAvatar,
  drawLowerThird,
  drawStickFigure,
} from './characters';
import {
  drawChatBubble,
  drawCompareCard,
  drawMilestoneTimeline,
  drawWorldMap,
} from './storyBlocks';

export interface SceneSegment {
  label: string;
  start: number;
  end: number;
  kind: 'play' | 'wait';
}

export interface CompiledMobject {
  id: string;
  kind:
    | 'path'
    | 'text'
    | 'dot'
    | 'grid'
    | 'group'
    | 'image'
    | 'code'
    | 'kinetic_title'
    | 'stat_card'
    | 'bar_chart'
    | 'progress_ring'
    | 'device'
    | 'server_cluster'
    | 'data_flow'
    | 'waveform'
    | 'callout_card'
    | 'stick_figure'
    | 'character'
    | 'model3d'
    | 'lower_third'
    | 'world_map'
    | 'milestone_timeline'
    | 'compare_card'
    | 'chat_bubble';
  points: Vec2[];
  extraPaths?: { points: Vec2[]; closed: boolean; filled?: boolean }[];
  closed: boolean;
  strokeColor: string;
  strokeWidth: number;
  strokeOpacity: number;
  fillColor: string;
  fillOpacity: number;
  text?: string;
  subtitle?: string;
  stepNumber?: string;
  fontSize?: number;
  isMath?: boolean;
  pos: Vec2;
  endPos?: Vec2;
  curvature?: number;
  radius?: number;
  boxWidth?: number;
  boxHeight?: number;
  values?: number[];
  labels?: string[];
  value01?: number;
  variant?: 'laptop' | 'phone' | 'browser';
  nodesCount?: number;
  barsCount?: number;
  childIds?: string[];
  dashed?: boolean;
  imageSrc?: string;
  imageWidth?: number;
  imageHeight?: number;
  rotation?: number;
  flipX?: boolean;
  flipY?: boolean;
  action?: string;
  expression?: CharacterExpression;
  facing?: 'left' | 'right';
  speech?: string;
  thought?: string;
  skinColor?: string;
  hairColor?: string;
  accessory?: 'none' | 'glasses' | 'headset' | 'laptop';
  charScale?: number;
  modelId?: string;
  orbitSpeed?: number;
  cameraTilt?: number;
  sizeUnits?: number;
  routes?: Array<[string, string]>;
  milestones?: string[];
  leftTitle?: string;
  leftBody?: string;
  rightTitle?: string;
  rightBody?: string;
  sender?: string;
  bubbleAlign?: 'left' | 'right';
}

type StepKind =
  | 'create'
  | 'uncreate'
  | 'fadein'
  | 'fadeout'
  | 'grow'
  | 'spin'
  | 'popin'
  | 'slidein'
  | 'zoomin'
  | 'flipin'
  | 'pulse'
  | 'float'
  | 'particles'
  | 'ripple'
  | 'transform'
  | 'rotate'
  | 'shift'
  | 'move_to'
  | 'scale'
  | 'set_color'
  | 'set_fill'
  | 'indicate'
  | 'wiggle'
  | 'circumscribe'
  | 'flash'
  | 'move_along_path'
  | 'write'
  | 'warp'
  | 'camera_focus'
  | 'camera_pan'
  | 'camera_zoom'
  | 'camera_shake'
  | 'camera_reset'
  | 'wait';

interface TimelineAction {
  kind: StepKind;
  targetIds: string[];
  toId?: string;
  pathId?: string;
  angle?: number;
  dx?: number;
  dy?: number;
  destPos?: Vec2;
  scaleFactor?: number;
  color?: string;
  opacity?: number;
  flashCenter?: Vec2;
  particleCount?: number;
  confettiMode?: boolean;
  cameraZoom?: number;
  shakeIntensity?: number;
  focusTargetId?: string;
  rateFunc: RateFunctionName;
  lagIndex?: number;
  lagTotal?: number;
  lagRatio?: number;
}

interface CompiledStep {
  start: number;
  end: number;
  label: string;
  kind: 'play' | 'wait';
  actions: TimelineAction[];
}

export interface VisibleObjectBounds {
  id: string;
  center: Vec2;
  width: number;
  height: number;
}

export interface CompiledScriptScene {
  name: string;
  duration: number;
  backgroundColor: string;
  segments: SceneSegment[];
  referencedImages: string[];
  errors: string[];
  render: (rc: RenderContext, t: number, bgOverride?: string) => void;
  getVisibleObjects?: (t: number) => VisibleObjectBounds[];
}

export const CSAI_EXPLAINER_SCRIPT = `from manim import *

class CSAIMotionExplainer(Scene):
    def construct(self):
        hero = KineticTitle("HOW CSAI WORKS", subtitle="Client-Side Ad Insertion in Real Time", color=BLUE).shift(UP * 0.4)
        wave = WaveformVisualizer(color=TEAL, bars=28, width=6.4, height=0.85).shift(DOWN * 2.1)

        self.play(PopIn(hero), Create(wave), run_time=1.1)
        self.play(ParticleBurst(ORIGIN + UP * 0.4, color=BLUE), run_time=0.8)
        self.wait(1.0)
        self.play(FadeOut(hero), FadeOut(wave), run_time=0.6)

        heading = Text("Live Player-to-Server Ad Request", color=BLUE_B, font_size=34).to_edge(UP, buff=0.45)
        player = DeviceMockup("laptop", label="VIDEO PLAYER", color=BLUE, width=4.0, height=2.5).shift(LEFT * 3.8 + DOWN * 0.2)
        server = ServerCluster("AD SERVER", nodes=3, color=PURPLE, width=3.1, height=2.9).shift(RIGHT * 3.8 + DOWN * 0.2)
        req_beam = DataFlow(LEFT * 1.6 + UP * 0.45, RIGHT * 2.0 + UP * 0.45, label="1. AD REQUEST", color=YELLOW, curve=0.14)
        res_beam = DataFlow(RIGHT * 2.0 + DOWN * 0.85, LEFT * 1.6 + DOWN * 0.85, label="2. VAST PAYLOAD", color=TEAL, curve=0.14)

        self.play(Write(heading), run_time=0.7)
        self.play(SlideIn(player, direction=LEFT), SlideIn(server, direction=RIGHT), run_time=1.0)
        self.play(Create(req_beam), Ripple(RIGHT * 3.8 + DOWN * 0.2, color=YELLOW), run_time=1.1)
        self.play(Create(res_beam), Ripple(LEFT * 3.8 + DOWN * 0.2, color=TEAL), run_time=1.1)
        self.wait(1.2)
`;

export const DEFAULT_CUSTOM_SCRIPT = CSAI_EXPLAINER_SCRIPT;

export const SCRIPT_TEMPLATES: { name: string; description: string; code: string }[] = [
  {
    name: 'Product Launch Metrics',
    description: 'Kinetic hero title, animated KPI stat cards, radial progress ring, and celebratory confetti.',
    code: `from manim import *

class ProductLaunch(Scene):
    def construct(self):
        hero = KineticTitle("NEXT-GEN STREAM ENGINE", subtitle="Zero-buffering adaptive delivery at scale", color=BLUE).to_edge(UP, buff=0.55)
        card1 = StatCard("99.98%", "UPTIME SLA", color=TEAL).shift(LEFT * 4.1 + DOWN * 0.85)
        card2 = StatCard("42ms", "EDGE LATENCY", color=YELLOW).shift(DOWN * 0.85)
        ring = ProgressRing(0.94, label="FILL RATE", color=PURPLE, radius=1.12).shift(RIGHT * 4.1 + DOWN * 0.85)

        self.play(PopIn(hero), run_time=1.0)
        self.play(LaggedStart(PopIn(card1), PopIn(card2), Create(ring), lag_ratio=0.25), run_time=1.5)
        self.play(Confetti(UP * 0.5), Pulse(card1), Pulse(card2), run_time=1.2)
        self.wait(1.4)
`,
  },
  {
    name: 'Data Story Bar Chart',
    description: 'Animated spring-physics BarChart with glowing gradient bars, step callout, and live counters.',
    code: `from manim import *

class DataStoryChart(Scene):
    def construct(self):
        heading = Text("Quarterly Revenue Growth ($M)", color=WHITE, font_size=36).to_edge(UP, buff=0.45)
        chart = BarChart([24, 48, 76, 118], labels=["Q1", "Q2", "Q3", "Q4"], color=BLUE, width=7.2, height=3.8).shift(LEFT * 1.9 + DOWN * 0.3)
        insight = StatCard("+391%", "YEAR OVER YEAR", color=GREEN, width=3.6, height=1.8).shift(RIGHT * 4.1 + UP * 0.7)
        step = CalloutCard("01", "AI Automation", "Cut manual render time 6x", color=YELLOW, width=3.6, height=1.4).shift(RIGHT * 4.1 + DOWN * 1.35)

        self.play(Write(heading), run_time=0.7)
        self.play(Create(chart), run_time=1.3)
        self.play(SlideIn(insight, direction=RIGHT), SlideIn(step, direction=RIGHT), run_time=0.9)
        self.play(ParticleBurst(RIGHT * 4.1 + UP * 0.7, color=GREEN), run_time=0.8)
        self.wait(1.4)
`,
  },
  {
    name: 'CSAI Architecture Flow',
    description: 'DeviceMockup laptop, ServerCluster rack, animated DataFlow energy beams, and shockwave ripples.',
    code: CSAI_EXPLAINER_SCRIPT,
  },
  {
    name: 'AI Pipeline Explainer',
    description: '3-stage CalloutCard workflow with animated DataFlow connectors and audio waveform visualizer.',
    code: `from manim import *

class AIPipeline(Scene):
    def construct(self):
        title = KineticTitle("REAL-TIME AI PIPELINE", subtitle="From prompt to broadcast-ready animation", color=PURPLE).to_edge(UP, buff=0.45)
        s1 = CalloutCard("01", "Prompt & Script", "Structure scenes cleanly", color=BLUE, width=3.7, height=1.35).shift(LEFT * 4.3 + DOWN * 0.35)
        s2 = CalloutCard("02", "Motion Engine", "60fps glass & spring FX", color=TEAL, width=3.7, height=1.35).shift(DOWN * 0.35)
        s3 = CalloutCard("03", "Audio & Export", "Free music + WebM master", color=GOLD, width=3.7, height=1.35).shift(RIGHT * 4.3 + DOWN * 0.35)
        f1 = DataFlow(LEFT * 2.35 + DOWN * 0.35, LEFT * 1.95 + DOWN * 0.35, color=BLUE)
        f2 = DataFlow(RIGHT * 1.95 + DOWN * 0.35, RIGHT * 2.35 + DOWN * 0.35, color=TEAL)
        wave = WaveformVisualizer(color=BLUE, bars=32, width=7.5, height=0.85).shift(DOWN * 2.45)

        self.play(PopIn(title), run_time=1.0)
        self.play(LaggedStart(PopIn(s1), PopIn(s2), PopIn(s3), lag_ratio=0.25), run_time=1.4)
        self.play(Create(f1), Create(f2), Create(wave), run_time=1.0)
        self.play(Ripple(DOWN * 0.35, color=TEAL), run_time=0.9)
        self.wait(1.2)
`,
  },
  {
    name: 'Code & Architecture',
    description: 'Sleek syntax-highlighted Code card paired with a live Browser Mockup and animated data beam.',
    code: `from manim import *

class CodeExplainer(Scene):
    def construct(self):
        title = Text("Streaming Edge Worker", color=BLUE_B, font_size=36).to_edge(UP, buff=0.45)
        snippet = Code("async function routeAd(req) {\\n  const bid = await auction(req);\\n  return stitchStream(bid);\\n}", font_size=24).shift(LEFT * 2.6 + DOWN * 0.25)
        browser = DeviceMockup("browser", label="LIVE STREAM", color=TEAL, width=4.1, height=2.65).shift(RIGHT * 3.7 + DOWN * 0.25)
        flow = DataFlow(RIGHT * 0.4 + DOWN * 0.25, RIGHT * 1.5 + DOWN * 0.25, color=YELLOW)

        self.play(Write(title), run_time=0.7)
        self.play(SlideIn(snippet, direction=LEFT), SlideIn(browser, direction=RIGHT), run_time=1.0)
        self.play(Create(flow), Ripple(RIGHT * 3.7 + DOWN * 0.25, color=TEAL), run_time=1.0)
        self.wait(1.4)
`,
  },
  {
    name: 'Kinetic Title Opener',
    description: 'High-impact studio title reveal with radial particles, wave bars, and spring typography.',
    code: `from manim import *

class TitleOpener(Scene):
    def construct(self):
        hero = KineticTitle("BUILD VIDEOS THAT POP", subtitle="Rich Motion Graphics · Free Audio · Zero Friction", color=GOLD).shift(UP * 0.35)
        wave = WaveformVisualizer(color=GOLD, bars=34, width=7.2, height=0.95).shift(DOWN * 1.95)

        self.play(PopIn(hero), run_time=1.1)
        self.play(Create(wave), Confetti(UP * 0.5), run_time=1.2)
        self.play(Pulse(hero), run_time=0.8)
        self.wait(1.2)
`,
  },
  {
    name: 'Stick Figure Storyteller',
    description: 'Rigged animated stick figures waving, thinking, presenting, and celebrating with speech bubbles.',
    code: `from manim import *

class StickFigureStory(Scene):
    def construct(self):
        title = KineticTitle("EXPLAIN ANYTHING", subtitle="Expressive Stick Figures & Whiteboard Motion", color=BLUE).to_edge(UP, buff=0.4)
        host = StickFigure(action="wave", expression="happy", speech="Hey! Watch how easy this is!", label="HOST", color=BLUE).shift(LEFT * 3.6 + DOWN * 0.65)
        thinker = StickFigure(action="think", expression="thinking", thought="How does it scale?", label="VIEWER", facing="left", color=YELLOW).shift(RIGHT * 3.6 + DOWN * 0.65)
        card = CalloutCard("01", "Visual Storytelling", "Characters hold 3x more viewer attention", color=TEAL, width=4.2, height=1.35).shift(DOWN * 0.45)

        self.play(PopIn(title), run_time=0.9)
        self.play(PopIn(host), PopIn(thinker), run_time=1.0)
        self.play(SlideIn(card, direction=UP), run_time=0.9)
        self.play(Confetti(UP * 0.4), run_time=1.1)
        self.wait(1.6)
`,
  },
  {
    name: '3D Models & Robot Showcase',
    description: 'Real-time PBR Three.js 3D models (AI Robot, Global Network, Launch Rocket) rendered at 60fps.',
    code: `from manim import *

class ThreeDShowcase(Scene):
    def construct(self):
        title = KineticTitle("REAL-TIME 3D STAGE", subtitle="Interactive WebGL Models Built Right Into Your Video", color=TEAL).to_edge(UP, buff=0.38)
        robot = Model3D("robot", label="AI ASSISTANT", color=BLUE, size=3.3, orbit_speed=0.75).shift(LEFT * 4.1 + DOWN * 0.55)
        globe = Model3D("globe", label="GLOBAL EDGE", color=TEAL, size=3.4, orbit_speed=0.6).shift(DOWN * 0.55)
        rocket = Model3D("rocket", label="LAUNCH READY", color=GOLD, size=3.3, orbit_speed=0.85).shift(RIGHT * 4.1 + DOWN * 0.55)

        self.play(PopIn(title), run_time=0.9)
        self.play(LaggedStart(ZoomIn(robot), ZoomIn(globe), ZoomIn(rocket), lag_ratio=0.25), run_time=1.5)
        self.play(Ripple(DOWN * 0.55, color=TEAL), run_time=1.0)
        self.wait(2.4)
`,
  },
  {
    name: 'Character & Lower-Third Broadcast',
    description: 'Illustrated Kurzgesagt-style character presenter with headset, broadcast lower-third, and 3D laptop.',
    code: `from manim import *

class BroadcastExplainer(Scene):
    def construct(self):
        presenter = CharacterAvatar(action="present", expression="talking", speech="Live 3D metrics update every frame!", label="ALEX CHEN", accessory="headset", color=BLUE, scale=1.05).shift(LEFT * 3.8 + DOWN * 0.25)
        laptop3d = Model3D("laptop", label="CLOUD STUDIO 3D", color=PURPLE, size=3.7, orbit_speed=0.55).shift(RIGHT * 2.4 + UP * 0.35)
        badge = LowerThird("Alex Chen", "Principal Motion Architect · Live Demo", color=TEAL).shift(LEFT * 2.9 + DOWN * 2.85)

        self.play(SlideIn(presenter, direction=LEFT), ZoomIn(laptop3d), run_time=1.1)
        self.play(SlideIn(badge, direction=LEFT), run_time=0.8)
        self.play(ParticleBurst(RIGHT * 2.4 + UP * 0.35, color=PURPLE), run_time=0.9)
        self.wait(2.2)
`,
  },
  {
    name: 'Global Route Map & Roadmap',
    description: 'Animated WorldMap with parabolic city routes, horizontal MilestoneTimeline, and smooth CameraFocus.',
    code: `from manim import *

class GlobalExpansion(Scene):
    def construct(self):
        world = WorldMap(routes=[("SFO", "NYC"), ("NYC", "LON"), ("LON", "DXB"), ("DXB", "TYO")], label="GLOBAL EDGE NETWORK", color=BLUE, width=8.6, height=4.1).shift(UP * 0.95)
        roadmap = MilestoneTimeline(["2023 Seed", "2024 Launch", "2025 1M Users", "2026 Global"], color=TEAL, width=10.6).shift(DOWN * 2.35)

        self.play(PopIn(world), run_time=1.2)
        self.play(Create(roadmap), run_time=1.35)
        self.play(CameraFocus(world, zoom=1.22), run_time=0.9)
        self.wait(1.0)
        self.play(CameraReset(), run_time=0.8)
        self.wait(1.0)
`,
  },
  {
    name: 'Before vs. After Product Pitch',
    description: 'High-impact CompareCard with animated chat reactions and kinetic CameraShake reveal.',
    code: `from manim import *

class BeforeAfterPitch(Scene):
    def construct(self):
        title = KineticTitle("10X FASTER WORKFLOW", subtitle="Old manual editing vs. Automated Studio Pipeline", color=GOLD).to_edge(UP, buff=0.35)
        compare = CompareCard("4 Hours", "Manual keyframes & exports", "2 Minutes", "1-Click Pro Studio Render", color=GREEN, width=9.4, height=3.1).shift(DOWN * 0.1)
        chat = ChatBubble("Wait, that exported in 60fps with voiceover?", sender="Maya", align="left", color=BLUE, width=6.0).shift(DOWN * 2.75)

        self.play(PopIn(title), run_time=0.85)
        self.play(PopIn(compare), CameraShake(0.18), run_time=1.0)
        self.play(SlideIn(chat, direction=UP), run_time=0.95)
        self.play(Confetti(UP * 0.2), run_time=1.0)
        self.wait(1.4)
`,
  },
  {
    name: '2-Character Dialogue & Camera Focus',
    description: 'Animated speaker-to-speaker conversation with automatic CameraFocus zooms and speech bubbles.',
    code: `from manim import *

class TwoPersonDialogue(Scene):
    def construct(self):
        alex = CharacterAvatar(action="present", expression="talking", speech="Why do explainer videos convert 3x higher?", label="ALEX", accessory="glasses", color=BLUE).shift(LEFT * 3.5 + DOWN * 0.4)
        maya = CharacterAvatar(action="celebrate", expression="happy", speech="Visuals + motion keep viewers hooked!", label="MAYA", accessory="headset", facing="left", color=PURPLE).shift(RIGHT * 3.5 + DOWN * 0.4)

        self.play(SlideIn(alex, direction=LEFT), SlideIn(maya, direction=RIGHT), run_time=0.95)
        self.play(CameraFocus(alex, zoom=1.35), run_time=0.8)
        self.wait(1.0)
        self.play(CameraFocus(maya, zoom=1.35), run_time=0.85)
        self.wait(1.0)
        self.play(CameraReset(), Confetti(UP * 0.6), run_time=0.9)
        self.wait(1.0)
`,
  },
];

function stripInlineComment(line: string): string {
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote && line[i - 1] !== '\\') quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '#') {
      return line.slice(0, i);
    }
  }
  return line;
}

function collectLogicalStatements(source: string): { lineNum: number; text: string }[] {
  const rawLines = source.split('\n');
  const statements: { lineNum: number; text: string }[] = [];
  let buffer = '';
  let startLine = 1;
  let depth = 0;

  for (let i = 0; i < rawLines.length; i++) {
    const cleaned = stripInlineComment(rawLines[i]).trim();
    if (!cleaned) {
      if (depth === 0 && buffer) {
        statements.push({ lineNum: startLine, text: buffer });
        buffer = '';
      }
      continue;
    }

    if (!buffer) startLine = i + 1;
    buffer = buffer ? `${buffer} ${cleaned}` : cleaned;

    let quote: string | null = null;
    for (let j = 0; j < cleaned.length; j++) {
      const ch = cleaned[j];
      if (quote) {
        if (ch === quote && cleaned[j - 1] !== '\\') quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === '(' || ch === '[' || ch === '{') {
        depth++;
      } else if (ch === ')' || ch === ']' || ch === '}') {
        depth = Math.max(0, depth - 1);
      }
    }

    if (depth === 0) {
      statements.push({ lineNum: startLine, text: buffer });
      buffer = '';
    }
  }

  if (buffer) {
    statements.push({ lineNum: startLine, text: buffer });
  }
  return statements;
}

function evalNumber(expr: string, fallback = 0): number {
  const cleaned = expr
    .trim()
    .replace(/\bTAU\b/g, String(TAU))
    .replace(/\bPI\b/g, String(PI))
    .replace(/\bDEGREES\b/g, String(TAU / 360));
  if (!/^[\d\s+\-*/().eE]+$/.test(cleaned)) {
    return fallback;
  }
  try {
    const val = Function(`"use strict"; return (${cleaned});`)();
    return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  } catch {
    return fallback;
  }
}

function splitTopLevelArgs(argStr: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let current = '';

  for (let i = 0; i < argStr.length; i++) {
    const ch = argStr[i];
    if (quote) {
      current += ch;
      if (ch === quote && argStr[i - 1] !== '\\') quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
    } else if (ch === '(' || ch === '[' || ch === '{') {
      depth++;
      current += ch;
    } else if (ch === ')' || ch === ']' || ch === '}') {
      depth--;
      current += ch;
    } else if (ch === ',' && depth === 0) {
      if (current.trim()) args.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) args.push(current.trim());
  return args;
}

function parseKwargs(argStr: string): { positional: string[]; kw: Record<string, string> } {
  const args = splitTopLevelArgs(argStr);
  const positional: string[] = [];
  const kw: Record<string, string> = {};
  for (const a of args) {
    let depth = 0;
    let quote: string | null = null;
    let eqIdx = -1;
    for (let i = 0; i < a.length; i++) {
      const ch = a[i];
      if (quote) {
        if (ch === quote && a[i - 1] !== '\\') quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === '(' || ch === '[' || ch === '{') {
        depth++;
      } else if (ch === ')' || ch === ']' || ch === '}') {
        depth--;
      } else if (ch === '=' && depth === 0 && a[i - 1] !== '=' && a[i + 1] !== '=') {
        eqIdx = i;
        break;
      }
    }

    if (eqIdx > 0) {
      const k = a.slice(0, eqIdx).trim();
      const v = a.slice(eqIdx + 1).trim();
      if (/^\w+$/.test(k)) {
        kw[k] = v;
        continue;
      }
    }
    positional.push(a);
  }
  return { positional, kw };
}

function stripQuotes(s: string): string {
  return s.trim().replace(/^r?["']|["']$/g, '');
}

function resolveMathFn(name: string): (x: number) => number {
  const n = name.trim().toLowerCase();
  if (n.includes('cos')) return (x) => Math.cos(x);
  if (n.includes('tan')) return (x) => Math.tan(x) * 0.4;
  if (n.includes('x**2') || n.includes('square') || n.includes('parabola')) return (x) => 0.2 * x * x - 1.5;
  if (n.includes('exp')) return (x) => Math.exp(x * 0.4) - 1.5;
  return (x) => Math.sin(x) * 0.9;
}

function splitMethodChain(expr: string): string[] {
  const segments: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let cur = '';

  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (quote) {
      cur += ch;
      if (ch === quote && expr[i - 1] !== '\\') quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === '(' || ch === '[' || ch === '{') {
      depth++;
      cur += ch;
    } else if (ch === ')' || ch === ']' || ch === '}') {
      depth--;
      cur += ch;
    } else if (ch === '.' && depth === 0) {
      const prevIsDigit = /\d$/.test(cur);
      const nextIsDigit = /^\d/.test(expr.slice(i + 1));
      if (prevIsDigit && nextIsDigit) {
        cur += ch;
      } else {
        if (cur.trim()) segments.push(cur.trim());
        cur = '';
      }
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) segments.push(cur.trim());
  return segments;
}

function parseCall(segment: string): { name: string; argStr: string } | null {
  const openIdx = segment.indexOf('(');
  if (openIdx <= 0 || !segment.endsWith(')')) return null;
  const name = segment.slice(0, openIdx).trim();
  if (!/^\w+$/.test(name)) return null;
  return {
    name,
    argStr: segment.slice(openIdx + 1, -1),
  };
}

function createRoundedRectPoints(width: number, height: number, radius: number): Vec2[] {
  const r = Math.min(radius, width / 2, height / 2);
  const hw = width / 2;
  const hh = height / 2;
  const pts: Vec2[] = [];
  const arcSteps = 12;
  const corners = [
    { cx: hw - r, cy: hh - r, start: 0, end: PI / 2 },
    { cx: -hw + r, cy: hh - r, start: PI / 2, end: PI },
    { cx: -hw + r, cy: -hh + r, start: PI, end: (3 * PI) / 2 },
    { cx: hw - r, cy: -hh + r, start: (3 * PI) / 2, end: TAU },
  ];
  for (const c of corners) {
    for (let i = 0; i <= arcSteps; i++) {
      const a = c.start + (i / arcSteps) * (c.end - c.start);
      pts.push({ x: c.cx + Math.cos(a) * r, y: c.cy + Math.sin(a) * r });
    }
  }
  return createPolygonPoints(pts, 120);
}

function createArrowTip(start: Vec2, end: Vec2, tipLen = 0.28): Vec2[] {
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const wing = tipLen * 0.52;
  return [
    end,
    {
      x: end.x - tipLen * Math.cos(angle) - wing * Math.sin(angle),
      y: end.y - tipLen * Math.sin(angle) + wing * Math.cos(angle),
    },
    {
      x: end.x - tipLen * Math.cos(angle) + wing * Math.sin(angle),
      y: end.y - tipLen * Math.sin(angle) - wing * Math.cos(angle),
    },
  ];
}

function createCurvedArrowPoints(start: Vec2, end: Vec2, angle = 0.75, samples = 48): Vec2[] {
  const midX = (start.x + end.x) / 2;
  const midY = (start.y + end.y) / 2;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const ctrl = {
    x: midX - dy * angle * 0.4,
    y: midY + dx * angle * 0.4,
  };
  const pts: Vec2[] = [];
  for (let i = 0; i < samples; i++) {
    const t = i / (samples - 1);
    const mt = 1 - t;
    pts.push({
      x: mt * mt * start.x + 2 * mt * t * ctrl.x + t * t * end.x,
      y: mt * mt * start.y + 2 * mt * t * ctrl.y + t * t * end.y,
    });
  }
  return pts;
}

function getMobjectBounds(
  obj: CompiledMobject,
  allObjects?: Map<string, CompiledMobject>
): { minX: number; maxX: number; minY: number; maxY: number; width: number; height: number; center: Vec2 } {
  if (obj.kind === 'group' && obj.childIds && allObjects && obj.childIds.length > 0) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const cid of obj.childIds) {
      const child = allObjects.get(cid);
      if (!child) continue;
      const b = getMobjectBounds(child, allObjects);
      minX = Math.min(minX, b.minX);
      maxX = Math.max(maxX, b.maxX);
      minY = Math.min(minY, b.minY);
      maxY = Math.max(maxY, b.maxY);
    }
    if (Number.isFinite(minX)) {
      return {
        minX,
        maxX,
        minY,
        maxY,
        width: maxX - minX,
        height: maxY - minY,
        center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
      };
    }
  }

  if (obj.kind === 'path' && obj.points.length > 0) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of obj.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    return {
      minX,
      maxX,
      minY,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
      center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
    };
  }

  if (obj.kind === 'image') {
    const hw = (obj.imageWidth ?? 3.2) / 2;
    const hh = (obj.imageHeight ?? 2.4) / 2;
    return {
      minX: obj.pos.x - hw,
      maxX: obj.pos.x + hw,
      minY: obj.pos.y - hh,
      maxY: obj.pos.y + hh,
      width: hw * 2,
      height: hh * 2,
      center: { ...obj.pos },
    };
  }

  if (obj.kind === 'dot') {
    const r = obj.radius ?? 0.1;
    return {
      minX: obj.pos.x - r,
      maxX: obj.pos.x + r,
      minY: obj.pos.y - r,
      maxY: obj.pos.y + r,
      width: r * 2,
      height: r * 2,
      center: { ...obj.pos },
    };
  }

  if (obj.kind === 'text' || obj.kind === 'code') {
    const fs = obj.fontSize ?? 44;
    const lines = (obj.text ?? '').split(/\\n|\n/);
    const maxChars = Math.max(4, ...lines.map((l) => l.length));
    const unitCharW = (fs / 48) * 0.25;
    const unitLineH = (fs / 48) * 0.52;
    const w = Math.min(FRAME_WIDTH * 0.85, maxChars * unitCharW + (obj.kind === 'code' ? 0.9 : 0.2));
    const h = lines.length * unitLineH + (obj.kind === 'code' ? 0.7 : 0.1);
    return {
      minX: obj.pos.x - w / 2,
      maxX: obj.pos.x + w / 2,
      minY: obj.pos.y - h / 2,
      maxY: obj.pos.y + h / 2,
      width: w,
      height: h,
      center: { ...obj.pos },
    };
  }

  if (
    obj.kind === 'stat_card' ||
    obj.kind === 'bar_chart' ||
    obj.kind === 'device' ||
    obj.kind === 'server_cluster' ||
    obj.kind === 'waveform' ||
    obj.kind === 'callout_card'
  ) {
    const hw = (obj.boxWidth ?? 3.6) / 2;
    const hh = (obj.boxHeight ?? 2.0) / 2;
    return {
      minX: obj.pos.x - hw,
      maxX: obj.pos.x + hw,
      minY: obj.pos.y - hh,
      maxY: obj.pos.y + hh,
      width: hw * 2,
      height: hh * 2,
      center: { ...obj.pos },
    };
  }

  if (obj.kind === 'progress_ring') {
    const r = obj.radius ?? 1.15;
    return {
      minX: obj.pos.x - r,
      maxX: obj.pos.x + r,
      minY: obj.pos.y - r,
      maxY: obj.pos.y + r,
      width: r * 2,
      height: r * 2,
      center: { ...obj.pos },
    };
  }

  if (obj.kind === 'kinetic_title') {
    const hw = 4.6;
    const hh = obj.subtitle ? 0.95 : 0.55;
    return {
      minX: obj.pos.x - hw,
      maxX: obj.pos.x + hw,
      minY: obj.pos.y - hh,
      maxY: obj.pos.y + hh,
      width: hw * 2,
      height: hh * 2,
      center: { ...obj.pos },
    };
  }

  if (obj.kind === 'data_flow' && obj.endPos) {
    const minX = Math.min(obj.pos.x, obj.endPos.x);
    const maxX = Math.max(obj.pos.x, obj.endPos.x);
    const minY = Math.min(obj.pos.y, obj.endPos.y);
    const maxY = Math.max(obj.pos.y, obj.endPos.y);
    return {
      minX,
      maxX,
      minY,
      maxY,
      width: Math.max(0.4, maxX - minX),
      height: Math.max(0.4, maxY - minY),
      center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
    };
  }

  if (obj.kind === 'stick_figure' || obj.kind === 'character') {
    const s = obj.charScale ?? 1;
    const hw = 1.25 * s;
    const hh = 1.85 * s;
    return {
      minX: obj.pos.x - hw,
      maxX: obj.pos.x + hw,
      minY: obj.pos.y - hh,
      maxY: obj.pos.y + hh,
      width: hw * 2,
      height: hh * 2,
      center: { ...obj.pos },
    };
  }

  if (obj.kind === 'model3d') {
    const half = (obj.sizeUnits ?? 3.4) / 2;
    return {
      minX: obj.pos.x - half,
      maxX: obj.pos.x + half,
      minY: obj.pos.y - half,
      maxY: obj.pos.y + half,
      width: half * 2,
      height: half * 2,
      center: { ...obj.pos },
    };
  }

  if (obj.kind === 'lower_third') {
    const hw = (obj.boxWidth ?? 5.4) / 2;
    const hh = 0.65;
    return {
      minX: obj.pos.x - hw,
      maxX: obj.pos.x + hw,
      minY: obj.pos.y - hh,
      maxY: obj.pos.y + hh,
      width: hw * 2,
      height: hh * 2,
      center: { ...obj.pos },
    };
  }

  if (obj.kind === 'world_map' || obj.kind === 'compare_card') {
    const hw = (obj.boxWidth ?? 8.4) / 2;
    const hh = (obj.boxHeight ?? 3.8) / 2;
    return {
      minX: obj.pos.x - hw,
      maxX: obj.pos.x + hw,
      minY: obj.pos.y - hh,
      maxY: obj.pos.y + hh,
      width: hw * 2,
      height: hh * 2,
      center: { ...obj.pos },
    };
  }

  if (obj.kind === 'milestone_timeline') {
    const hw = (obj.boxWidth ?? 10.6) / 2;
    const hh = 1.45;
    return {
      minX: obj.pos.x - hw,
      maxX: obj.pos.x + hw,
      minY: obj.pos.y - hh,
      maxY: obj.pos.y + hh,
      width: hw * 2,
      height: hh * 2,
      center: { ...obj.pos },
    };
  }

  if (obj.kind === 'chat_bubble') {
    const hw = (obj.boxWidth ?? 5.4) / 2;
    const hh = 0.68;
    return {
      minX: obj.pos.x - hw,
      maxX: obj.pos.x + hw,
      minY: obj.pos.y - hh,
      maxY: obj.pos.y + hh,
      width: hw * 2,
      height: hh * 2,
      center: { ...obj.pos },
    };
  }

  return {
    minX: obj.pos.x - 1,
    maxX: obj.pos.x + 1,
    minY: obj.pos.y - 1,
    maxY: obj.pos.y + 1,
    width: 2,
    height: 2,
    center: { ...obj.pos },
  };
}

function normalizeSignature(expr: string): string {
  return expr.replace(/\s+/g, ' ').trim();
}

export function compileManimScript(
  source: string,
  imageAssets: SceneImageAsset[] = []
): CompiledScriptScene {
  const errors: string[] = [];
  const referencedImagesSet = new Set<string>();
  const objects = new Map<string, CompiledMobject>();
  const signatureToId = new Map<string, string>();
  const initialVisible = new Set<string>();
  const steps: CompiledStep[] = [];
  let cursorTime = 0;
  let sceneName = 'CustomScene';
  let backgroundColor = '#000000';
  let anonCounter = 0;

  const evalVector = (expr: string): Vec2 => {
    const cleaned = expr.trim();

    // Support [x, y] or [x, y, z] or np.array([x, y, z])
    const arrMatch = cleaned.match(/^(?:np\.array\s*\()?\s*\[([^\]]+)\]\s*\)?$/);
    if (arrMatch) {
      const parts = splitTopLevelArgs(arrMatch[1]);
      return {
        x: parts[0] ? evalNumber(parts[0], 0) : 0,
        y: parts[1] ? evalNumber(parts[1], 0) : 0,
      };
    }

    // Split top-level additive terms while respecting parentheses
    const terms: string[] = [];
    let depth = 0;
    let cur = '';
    for (let i = 0; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (ch === '(' || ch === '[') depth++;
      else if (ch === ')' || ch === ']') depth--;

      if ((ch === '+' || ch === '-') && depth === 0 && cur.trim() && !/[*/+\-(]$/.test(cur.trim())) {
        terms.push(cur.trim());
        cur = ch;
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) terms.push(cur.trim());

    let x = 0;
    let y = 0;

    for (const raw of terms) {
      let t = raw.trim();
      let sign = 1;
      if (t.startsWith('+')) {
        t = t.slice(1).trim();
      } else if (t.startsWith('-')) {
        sign = -1;
        t = t.slice(1).trim();
      }

      // Support mobj.get_right(), mobj.get_left(), mobj.get_top(), mobj.get_bottom(), mobj.get_center()
      const anchorMatch = t.match(/^(\w+)\.(get_center|get_left|get_right|get_top|get_bottom)\(\s*\)$/);
      if (anchorMatch) {
        const refObj = objects.get(anchorMatch[1]);
        if (refObj) {
          const b = getMobjectBounds(refObj, objects);
          if (anchorMatch[2] === 'get_left') {
            x += sign * b.minX;
            y += sign * b.center.y;
          } else if (anchorMatch[2] === 'get_right') {
            x += sign * b.maxX;
            y += sign * b.center.y;
          } else if (anchorMatch[2] === 'get_top') {
            x += sign * b.center.x;
            y += sign * b.maxY;
          } else if (anchorMatch[2] === 'get_bottom') {
            x += sign * b.center.x;
            y += sign * b.minY;
          } else {
            x += sign * b.center.x;
            y += sign * b.center.y;
          }
        }
        continue;
      }

      // Support passing another mobject variable directly as a point
      if (/^\w+$/.test(t) && objects.has(t)) {
        const b = getMobjectBounds(objects.get(t)!, objects);
        x += sign * b.center.x;
        y += sign * b.center.y;
        continue;
      }

      const factors = t.split('*').map((p) => p.trim());
      let dir: Vec2 | null = null;
      let coeff = sign;

      for (const part of factors) {
        const base = part.replace(/^\(|\)$/g, '').trim();
        if (base === 'RIGHT') dir = { x: 1, y: 0 };
        else if (base === 'LEFT') dir = { x: -1, y: 0 };
        else if (base === 'UP') dir = { x: 0, y: 1 };
        else if (base === 'DOWN') dir = { x: 0, y: -1 };
        else if (base === 'UL') dir = { x: -1, y: 1 };
        else if (base === 'UR') dir = { x: 1, y: 1 };
        else if (base === 'DL') dir = { x: -1, y: -1 };
        else if (base === 'DR') dir = { x: 1, y: -1 };
        else if (base === 'ORIGIN') dir = { x: 0, y: 0 };
        else if (base.includes('+') || base.includes('-')) {
          dir = evalVector(base);
        } else {
          coeff *= evalNumber(base, 1);
        }
      }

      if (dir) {
        x += dir.x * coeff;
        y += dir.y * coeff;
      }
    }
    return { x, y };
  };

  const translateObj = (target: CompiledMobject, dx: number, dy: number) => {
    target.points = translatePoints(target.points, dx, dy);
    if (target.extraPaths) {
      target.extraPaths = target.extraPaths.map((ep) => ({
        ...ep,
        points: translatePoints(ep.points, dx, dy),
      }));
    }
    target.pos = { x: target.pos.x + dx, y: target.pos.y + dy };
    if (target.endPos) {
      target.endPos = { x: target.endPos.x + dx, y: target.endPos.y + dy };
    }
  };

  const applyMutationToObject = (
    obj: CompiledMobject,
    method: string,
    argStr: string
  ) => {
    const { positional, kw } = parseKwargs(argStr);

    const mutateSingle = (target: CompiledMobject) => {
      if (method === 'shift') {
        const v = evalVector(positional[0] ?? 'ORIGIN');
        translateObj(target, v.x, v.y);
      } else if (method === 'move_to') {
        const dest = evalVector(positional[0] ?? 'ORIGIN');
        const b = getMobjectBounds(target, objects);
        translateObj(target, dest.x - b.center.x, dest.y - b.center.y);
      } else if (method === 'next_to') {
        const refName = positional[0]?.trim();
        const refObj = refName ? objects.get(refName) : undefined;
        const dir = positional[1]
          ? evalVector(positional[1])
          : kw.direction
            ? evalVector(kw.direction)
            : { x: 1, y: 0 };
        const buff = kw.buff
          ? evalNumber(kw.buff, 0.3)
          : positional[2]
            ? evalNumber(positional[2], 0.3)
            : 0.3;
        if (refObj) {
          const rb = getMobjectBounds(refObj, objects);
          const tb = getMobjectBounds(target, objects);
          const targetCenter: Vec2 = { x: rb.center.x, y: rb.center.y };
          if (dir.x > 0) targetCenter.x = rb.maxX + buff + tb.width / 2;
          else if (dir.x < 0) targetCenter.x = rb.minX - buff - tb.width / 2;
          if (dir.y > 0) targetCenter.y = rb.maxY + buff + tb.height / 2;
          else if (dir.y < 0) targetCenter.y = rb.minY - buff - tb.height / 2;
          translateObj(target, targetCenter.x - tb.center.x, targetCenter.y - tb.center.y);
        }
      } else if (method === 'align_to') {
        const refName = positional[0]?.trim();
        const refObj = refName ? objects.get(refName) : undefined;
        const dir = positional[1] ? evalVector(positional[1]) : { x: -1, y: 0 };
        if (refObj) {
          const rb = getMobjectBounds(refObj, objects);
          const tb = getMobjectBounds(target, objects);
          let dx = 0;
          let dy = 0;
          if (dir.x < 0) dx = rb.minX - tb.minX;
          else if (dir.x > 0) dx = rb.maxX - tb.maxX;
          if (dir.y > 0) dy = rb.maxY - tb.maxY;
          else if (dir.y < 0) dy = rb.minY - tb.minY;
          translateObj(target, dx, dy);
        }
      } else if (method === 'to_edge') {
        const dir = evalVector(positional[0] ?? 'UP');
        const buff = kw.buff ? evalNumber(kw.buff, 0.5) : 0.5;
        const tb = getMobjectBounds(target, objects);
        const dest: Vec2 = {
          x:
            dir.x !== 0
              ? Math.sign(dir.x) * (FRAME_WIDTH / 2 - buff - tb.width / 2)
              : tb.center.x,
          y:
            dir.y !== 0
              ? Math.sign(dir.y) * (FRAME_HEIGHT / 2 - buff - tb.height / 2)
              : tb.center.y,
        };
        translateObj(target, dest.x - tb.center.x, dest.y - tb.center.y);
      } else if (method === 'to_corner') {
        const dir = evalVector(positional[0] ?? 'UL');
        const buff = kw.buff ? evalNumber(kw.buff, 0.5) : 0.5;
        const tb = getMobjectBounds(target, objects);
        const dest: Vec2 = {
          x: Math.sign(dir.x || -1) * (FRAME_WIDTH / 2 - buff - tb.width / 2),
          y: Math.sign(dir.y || 1) * (FRAME_HEIGHT / 2 - buff - tb.height / 2),
        };
        translateObj(target, dest.x - tb.center.x, dest.y - tb.center.y);
      } else if (method === 'scale') {
        const f = evalNumber(positional[0] ?? '1', 1);
        target.points = scalePoints(target.points, f);
        if (target.extraPaths) {
          target.extraPaths = target.extraPaths.map((ep) => ({
            ...ep,
            points: scalePoints(ep.points, f, target.pos),
          }));
        }
        if (target.fontSize) target.fontSize *= f;
        if (target.radius) target.radius *= f;
        if (target.imageWidth) target.imageWidth *= f;
        if (target.imageHeight) target.imageHeight *= f;
      } else if (method === 'scale_to_fit_height' || method === 'set_height') {
        const h = evalNumber(positional[0] ?? '2.5', 2.5);
        if (target.imageHeight && target.imageWidth) {
          const ratio = target.imageWidth / target.imageHeight;
          target.imageHeight = h;
          target.imageWidth = h * ratio;
        }
      } else if (method === 'scale_to_fit_width' || method === 'set_width') {
        const w = evalNumber(positional[0] ?? '3.5', 3.5);
        if (target.imageHeight && target.imageWidth) {
          const ratio = target.imageHeight / target.imageWidth;
          target.imageWidth = w;
          target.imageHeight = w * ratio;
        }
      } else if (method === 'rotate') {
        const ang = evalNumber(positional[0] ?? '0', 0);
        target.points = rotatePoints(target.points, ang);
        target.rotation = (target.rotation ?? 0) + ang;
      } else if (method === 'flip') {
        const axis = positional[0] ? evalVector(positional[0]) : { x: 1, y: 0 };
        target.points = flipPoints(target.points, axis);
        if (Math.abs(axis.x) >= Math.abs(axis.y)) {
          target.flipY = !target.flipY;
        } else {
          target.flipX = !target.flipX;
        }
      } else if (method === 'set_color') {
        const c = resolveManimColor(positional[0] ?? kw.color ?? 'BLUE');
        target.strokeColor = c;
        target.fillColor = c;
      } else if (method === 'set_fill') {
        if (positional[0]) target.fillColor = resolveManimColor(positional[0]);
        if (kw.color) target.fillColor = resolveManimColor(kw.color);
        if (kw.opacity) target.fillOpacity = evalNumber(kw.opacity, 0.5);
        else if (positional[1]) target.fillOpacity = evalNumber(positional[1], 0.5);
      } else if (method === 'set_stroke') {
        if (kw.color) target.strokeColor = resolveManimColor(kw.color);
        else if (positional[0]) target.strokeColor = resolveManimColor(positional[0]);
        if (kw.width) target.strokeWidth = evalNumber(kw.width, 4);
        if (kw.opacity) target.strokeOpacity = evalNumber(kw.opacity, 1);
      } else if (method === 'set_opacity') {
        const op = evalNumber(positional[0] ?? '1', 1);
        target.strokeOpacity = op;
        target.fillOpacity = op;
      }
    };

    if (obj.kind === 'group' && obj.childIds) {
      if (method === 'arrange') {
        const dir = positional[0] ? evalVector(positional[0]) : { x: 1, y: 0 };
        const buff = kw.buff ? evalNumber(kw.buff, 0.7) : 0.7;
        const count = obj.childIds.length;
        obj.childIds.forEach((cid, i) => {
          const child = objects.get(cid);
          if (!child) return;
          const offset = (i - (count - 1) / 2) * (buff + 0.8);
          translateObj(child, dir.x * offset, dir.y * offset);
        });
      } else {
        obj.childIds.forEach((cid) => {
          const child = objects.get(cid);
          if (child) mutateSingle(child);
        });
      }
    } else {
      mutateSingle(obj);
    }
  };

  const constructMobject = (
    id: string,
    ctor: string,
    argStr: string,
    lineNum: number
  ): CompiledMobject | null => {
    const { positional, kw } = parseKwargs(argStr);
    const color = kw.color ? resolveManimColor(kw.color) : MANIM_COLORS.BLUE;
    const fillColor = kw.fill_color ? resolveManimColor(kw.fill_color) : color;
    const fillOpacity = kw.fill_opacity ? evalNumber(kw.fill_opacity, 0) : 0;
    const strokeWidth = kw.stroke_width ? evalNumber(kw.stroke_width, 4) : 4;

    if (ctor === 'Circle') {
      const radius = kw.radius
        ? evalNumber(kw.radius, 1.0)
        : positional[0]
          ? evalNumber(positional[0], 1.0)
          : 1.0;
      return {
        id,
        kind: 'path',
        points: createCirclePoints(radius, 120),
        closed: true,
        strokeColor: kw.color ? color : MANIM_COLORS.RED,
        strokeWidth,
        strokeOpacity: 1,
        fillColor,
        fillOpacity,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'Arc') {
      const radius = kw.radius ? evalNumber(kw.radius, 1.2) : 1.2;
      const startAngle = kw.start_angle ? evalNumber(kw.start_angle, 0) : 0;
      const angle = kw.angle ? evalNumber(kw.angle, PI / 2) : PI / 2;
      const pts: Vec2[] = [];
      for (let i = 0; i <= 64; i++) {
        const th = startAngle + (i / 64) * angle;
        pts.push({ x: Math.cos(th) * radius, y: Math.sin(th) * radius });
      }
      return {
        id,
        kind: 'path',
        points: pts,
        closed: false,
        strokeColor: color,
        strokeWidth,
        strokeOpacity: 1,
        fillColor: 'transparent',
        fillOpacity: 0,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'Annulus') {
      const innerR = kw.inner_radius ? evalNumber(kw.inner_radius, 0.7) : 0.7;
      const outerR = kw.outer_radius ? evalNumber(kw.outer_radius, 1.4) : 1.4;
      return {
        id,
        kind: 'path',
        points: createCirclePoints(outerR, 120),
        extraPaths: [{ points: createCirclePoints(innerR, 96), closed: true }],
        closed: true,
        strokeColor: color,
        strokeWidth,
        strokeOpacity: 1,
        fillColor,
        fillOpacity: kw.fill_opacity ? fillOpacity : 0.25,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'Ellipse') {
      const w = kw.width ? evalNumber(kw.width, 3) : 3;
      const h = kw.height ? evalNumber(kw.height, 1.8) : 1.8;
      return {
        id,
        kind: 'path',
        points: createEllipsePoints(w / 2, h / 2, 120),
        closed: true,
        strokeColor: color,
        strokeWidth,
        strokeOpacity: 1,
        fillColor,
        fillOpacity,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'Square') {
      const side = kw.side_length ? evalNumber(kw.side_length, 2.0) : 2.0;
      return {
        id,
        kind: 'path',
        points: createSquarePoints(side, 120),
        closed: true,
        strokeColor: kw.color ? color : MANIM_COLORS.WHITE,
        strokeWidth,
        strokeOpacity: 1,
        fillColor,
        fillOpacity,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'Rectangle') {
      const w = kw.width ? evalNumber(kw.width, 4.0) : 4.0;
      const h = kw.height ? evalNumber(kw.height, 2.0) : 2.0;
      return {
        id,
        kind: 'path',
        points: createRectanglePoints(w, h, 120),
        closed: true,
        strokeColor: kw.color ? color : MANIM_COLORS.WHITE,
        strokeWidth,
        strokeOpacity: 1,
        fillColor,
        fillOpacity,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'RoundedRectangle') {
      const w = kw.width ? evalNumber(kw.width, 4.0) : 4.0;
      const h = kw.height ? evalNumber(kw.height, 2.0) : 2.0;
      const r = kw.corner_radius ? evalNumber(kw.corner_radius, 0.3) : 0.3;
      return {
        id,
        kind: 'path',
        points: createRoundedRectPoints(w, h, r),
        closed: true,
        strokeColor: kw.color ? color : MANIM_COLORS.WHITE,
        strokeWidth,
        strokeOpacity: 1,
        fillColor,
        fillOpacity,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'SurroundingRectangle' || ctor === 'BackgroundRectangle') {
      const refName = positional[0]?.trim();
      const refObj = refName ? objects.get(refName) : undefined;
      const buff = kw.buff ? evalNumber(kw.buff, 0.22) : 0.22;
      const b = refObj
        ? getMobjectBounds(refObj, objects)
        : { width: 3.2, height: 1.8, center: { x: 0, y: 0 } };
      const pts = translatePoints(
        createRoundedRectPoints(b.width + buff * 2, b.height + buff * 2, 0.14),
        b.center.x,
        b.center.y
      );
      const isBg = ctor === 'BackgroundRectangle';
      return {
        id,
        kind: 'path',
        points: pts,
        closed: true,
        strokeColor: kw.color ? color : isBg ? MANIM_COLORS.BLACK : MANIM_COLORS.YELLOW,
        strokeWidth: isBg ? 0 : strokeWidth,
        strokeOpacity: isBg ? 0 : 1,
        fillColor: kw.color ? color : isBg ? MANIM_COLORS.BLACK : MANIM_COLORS.YELLOW,
        fillOpacity: kw.fill_opacity ? fillOpacity : isBg ? 0.75 : 0,
        pos: { ...b.center },
      };
    }

    if (ctor === 'Brace') {
      const refName = positional[0]?.trim();
      const refObj = refName ? objects.get(refName) : undefined;
      const dir = positional[1] ? evalVector(positional[1]) : kw.direction ? evalVector(kw.direction) : { x: 0, y: -1 };
      const b = refObj
        ? getMobjectBounds(refObj, objects)
        : { minX: -1.5, maxX: 1.5, minY: -0.5, maxY: 0.5, center: { x: 0, y: 0 } };
      const yBase = dir.y < 0 ? b.minY - 0.18 : b.maxY + 0.18;
      const tipY = yBase + (dir.y < 0 ? -0.22 : 0.22);
      const midX = (b.minX + b.maxX) / 2;
      const pts: Vec2[] = [
        { x: b.minX, y: yBase },
        { x: b.minX + 0.15, y: (yBase + tipY) / 2 },
        { x: midX - 0.15, y: (yBase + tipY) / 2 },
        { x: midX, y: tipY },
        { x: midX + 0.15, y: (yBase + tipY) / 2 },
        { x: b.maxX - 0.15, y: (yBase + tipY) / 2 },
        { x: b.maxX, y: yBase },
      ];
      return {
        id,
        kind: 'path',
        points: pts,
        closed: false,
        strokeColor: kw.color ? color : MANIM_COLORS.WHITE,
        strokeWidth: kw.stroke_width ? strokeWidth : 3.2,
        strokeOpacity: 1,
        fillColor: 'transparent',
        fillOpacity: 0,
        pos: { x: midX, y: tipY },
      };
    }

    if (ctor === 'Triangle') {
      const radius = kw.radius ? evalNumber(kw.radius, 1.2) : 1.2;
      return {
        id,
        kind: 'path',
        points: createRegularPolygonPoints(3, radius, 120),
        closed: true,
        strokeColor: color,
        strokeWidth,
        strokeOpacity: 1,
        fillColor,
        fillOpacity,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'RegularPolygon') {
      const n = kw.n
        ? Math.max(3, Math.round(evalNumber(kw.n, 6)))
        : positional[0]
          ? Math.max(3, Math.round(evalNumber(positional[0], 6)))
          : 6;
      const radius = kw.radius ? evalNumber(kw.radius, 1.5) : 1.5;
      return {
        id,
        kind: 'path',
        points: createRegularPolygonPoints(n, radius, 120),
        closed: true,
        strokeColor: color,
        strokeWidth,
        strokeOpacity: 1,
        fillColor,
        fillOpacity,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'Polygon') {
      const verts = positional.map((p) => evalVector(p));
      return {
        id,
        kind: 'path',
        points:
          verts.length >= 3
            ? createPolygonPoints(verts, 120)
            : createRegularPolygonPoints(3, 1.2, 120),
        closed: true,
        strokeColor: color,
        strokeWidth,
        strokeOpacity: 1,
        fillColor,
        fillOpacity,
        pos: getPointsCenter(verts),
      };
    }

    if (ctor === 'Star') {
      const n = kw.n ? Math.max(3, Math.round(evalNumber(kw.n, 5))) : 5;
      const outerR = kw.outer_radius ? evalNumber(kw.outer_radius, 1.4) : 1.4;
      const innerR = kw.inner_radius ? evalNumber(kw.inner_radius, outerR * 0.45) : outerR * 0.45;
      return {
        id,
        kind: 'path',
        points: createStarPoints(n, outerR, innerR, 120),
        closed: true,
        strokeColor: kw.color ? color : MANIM_COLORS.YELLOW,
        strokeWidth,
        strokeOpacity: 1,
        fillColor,
        fillOpacity,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'Line' || ctor === 'DashedLine') {
      const p1 = kw.start ? evalVector(kw.start) : positional[0] ? evalVector(positional[0]) : { x: -2, y: 0 };
      const p2 = kw.end ? evalVector(kw.end) : positional[1] ? evalVector(positional[1]) : { x: 2, y: 0 };
      return {
        id,
        kind: 'path',
        points: createLinePoints(p1, p2, 64),
        closed: false,
        strokeColor: kw.color ? color : MANIM_COLORS.WHITE,
        strokeWidth,
        strokeOpacity: 1,
        fillColor: 'transparent',
        fillOpacity: 0,
        pos: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
        dashed: ctor === 'DashedLine',
      };
    }

    if (ctor === 'NumberLine') {
      const len = kw.length ? evalNumber(kw.length, 10) : 10;
      const hw = len / 2;
      const ticks: { points: Vec2[]; closed: boolean }[] = [];
      const count = 10;
      for (let i = 0; i <= count; i++) {
        const x = -hw + (i / count) * len;
        ticks.push({
          points: [
            { x, y: -0.14 },
            { x, y: 0.14 },
          ],
          closed: false,
        });
      }
      return {
        id,
        kind: 'path',
        points: createLinePoints({ x: -hw, y: 0 }, { x: hw, y: 0 }, 64),
        extraPaths: ticks,
        closed: false,
        strokeColor: kw.color ? color : MANIM_COLORS.WHITE,
        strokeWidth: 3.2,
        strokeOpacity: 1,
        fillColor: 'transparent',
        fillOpacity: 0,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'Arrow' || ctor === 'DoubleArrow' || ctor === 'Vector' || ctor === 'CurvedArrow') {
      const isVec = ctor === 'Vector';
      const p1 = isVec
        ? { x: 0, y: 0 }
        : kw.start
          ? evalVector(kw.start)
          : positional[0]
            ? evalVector(positional[0])
            : { x: -2, y: 0 };
      const p2 = isVec
        ? positional[0]
          ? evalVector(positional[0])
          : { x: 2, y: 1 }
        : kw.end
          ? evalVector(kw.end)
          : positional[1]
            ? evalVector(positional[1])
            : { x: 2, y: 0 };

      const mainPts =
        ctor === 'CurvedArrow'
          ? createCurvedArrowPoints(p1, p2, kw.angle ? evalNumber(kw.angle, 0.8) : 0.8)
          : createLinePoints(p1, p2, 64);
      const tipStart = mainPts[Math.max(0, mainPts.length - 4)];
      const extraPaths: { points: Vec2[]; closed: boolean; filled?: boolean }[] = [
        { points: createArrowTip(tipStart, p2), closed: true, filled: true },
      ];
      if (ctor === 'DoubleArrow') {
        extraPaths.push({ points: createArrowTip(p2, p1), closed: true, filled: true });
      }
      return {
        id,
        kind: 'path',
        points: mainPts,
        extraPaths,
        closed: false,
        strokeColor: kw.color ? color : MANIM_COLORS.WHITE,
        strokeWidth,
        strokeOpacity: 1,
        fillColor: kw.color ? color : MANIM_COLORS.WHITE,
        fillOpacity: 1,
        pos: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
      };
    }

    if (ctor === 'FunctionGraph') {
      const fnToken = positional[0] ?? 'sin';
      const xMin = kw.x_min ? evalNumber(kw.x_min, -5.5) : -5.5;
      const xMax = kw.x_max ? evalNumber(kw.x_max, 5.5) : 5.5;
      return {
        id,
        kind: 'path',
        points: createFunctionGraphPoints(resolveMathFn(fnToken), xMin, xMax, 140),
        closed: false,
        strokeColor: kw.color ? color : MANIM_COLORS.GREEN,
        strokeWidth,
        strokeOpacity: 1,
        fillColor: 'transparent',
        fillOpacity: 0,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'Dot' || ctor === 'LabeledDot') {
      const pos = kw.point
        ? evalVector(kw.point)
        : positional[0] && ctor === 'Dot'
          ? evalVector(positional[0])
          : { x: 0, y: 0 };
      const radius = kw.radius ? evalNumber(kw.radius, 0.1) : 0.1;
      return {
        id,
        kind: 'dot',
        points: [],
        closed: true,
        strokeColor: kw.color ? color : MANIM_COLORS.WHITE,
        strokeWidth,
        strokeOpacity: 1,
        fillColor: kw.color ? color : MANIM_COLORS.WHITE,
        fillOpacity: 1,
        pos,
        radius,
      };
    }

    if (ctor === 'NumberPlane' || ctor === 'Axes') {
      return {
        id,
        kind: 'grid',
        points: [],
        closed: false,
        strokeColor: kw.color ? color : MANIM_COLORS.BLUE_D,
        strokeWidth: kw.stroke_width ? strokeWidth : 2.2,
        strokeOpacity: 1,
        fillColor: 'transparent',
        fillOpacity: 0,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'Code') {
      const rawCode = positional[0]
        ? stripQuotes(positional[0])
        : kw.code
          ? stripQuotes(kw.code)
          : kw.code_string
            ? stripQuotes(kw.code_string)
            : 'print("Hello Manim")';
      const fontSize = kw.font_size ? evalNumber(kw.font_size, 28) : 28;
      return {
        id,
        kind: 'code',
        points: [],
        closed: false,
        strokeColor: MANIM_COLORS.WHITE,
        strokeWidth: 0,
        strokeOpacity: 1,
        fillColor: MANIM_COLORS.WHITE,
        fillOpacity: 1,
        text: rawCode,
        fontSize,
        pos: { x: 0, y: 0 },
      };
    }

    if (
      ctor === 'Text' ||
      ctor === 'Tex' ||
      ctor === 'MathTex' ||
      ctor === 'MarkupText' ||
      ctor === 'Paragraph' ||
      ctor === 'DecimalNumber' ||
      ctor === 'Integer'
    ) {
      const content =
        ctor === 'Paragraph'
          ? positional.map(stripQuotes).join('\n')
          : positional[0]
            ? stripQuotes(positional[0])
            : ctor === 'DecimalNumber' || ctor === 'Integer'
              ? '0'
              : 'Manim';
      const fontSize = kw.font_size ? evalNumber(kw.font_size, 44) : 44;
      const textColor = kw.color ? color : MANIM_COLORS.WHITE;
      return {
        id,
        kind: 'text',
        points: [],
        closed: false,
        strokeColor: textColor,
        strokeWidth: 0,
        strokeOpacity: 1,
        fillColor: textColor,
        fillOpacity: 1,
        text: content,
        fontSize,
        isMath: ctor === 'MathTex' || ctor === 'DecimalNumber' || ctor === 'Integer',
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'ImageMobject' || ctor === 'SVGMobject') {
      const src = positional[0]
        ? stripQuotes(positional[0])
        : kw.filename_or_array
          ? stripQuotes(kw.filename_or_array)
          : kw.file_name
            ? stripQuotes(kw.file_name)
            : 'computer.png';

      referencedImagesSet.add(src);
      const matched = resolveImageAsset(src, imageAssets);
      const aspect =
        matched && matched.naturalHeight > 0
          ? matched.naturalWidth / matched.naturalHeight
          : 4 / 3;

      let imgH = kw.height ? evalNumber(kw.height, 3.2) : 3.2;
      let imgW = kw.width ? evalNumber(kw.width, imgH * aspect) : imgH * aspect;
      if (kw.width && !kw.height) {
        imgH = imgW / aspect;
      }

      return {
        id,
        kind: 'image',
        points: [],
        closed: false,
        strokeColor: MANIM_COLORS.WHITE,
        strokeWidth: 0,
        strokeOpacity: 1,
        fillColor: MANIM_COLORS.WHITE,
        fillOpacity: 1,
        pos: { x: 0, y: 0 },
        imageSrc: src,
        imageWidth: imgW,
        imageHeight: imgH,
        rotation: 0,
      };
    }

    if (ctor === 'KineticTitle') {
      const titleText = positional[0] ? stripQuotes(positional[0]) : 'MOTION STUDIO';
      const subtitle = kw.subtitle
        ? stripQuotes(kw.subtitle)
        : positional[1]
          ? stripQuotes(positional[1])
          : undefined;
      return {
        id,
        kind: 'kinetic_title',
        points: [],
        closed: false,
        strokeColor: color,
        strokeWidth: 0,
        strokeOpacity: 1,
        fillColor: color,
        fillOpacity: 1,
        text: titleText,
        subtitle,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'StatCard') {
      const valText = positional[0] ? stripQuotes(positional[0]) : '99.9%';
      const lbl = positional[1]
        ? stripQuotes(positional[1])
        : kw.label
          ? stripQuotes(kw.label)
          : 'METRIC';
      return {
        id,
        kind: 'stat_card',
        points: [],
        closed: true,
        strokeColor: color,
        strokeWidth: 2,
        strokeOpacity: 1,
        fillColor: color,
        fillOpacity: 1,
        text: valText,
        subtitle: lbl,
        boxWidth: kw.width ? evalNumber(kw.width, 3.4) : 3.4,
        boxHeight: kw.height ? evalNumber(kw.height, 1.9) : 1.9,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'BarChart') {
      const rawVals = positional[0] ?? '[30, 65, 90, 52]';
      const valsInner = rawVals.replace(/^\[|\]$/g, '');
      const values = splitTopLevelArgs(valsInner).map((v) => evalNumber(v, 50));
      const rawLabels = kw.labels ?? positional[1] ?? '';
      const labels = rawLabels
        ? splitTopLevelArgs(rawLabels.replace(/^\[|\]$/g, '')).map(stripQuotes)
        : values.map((_, i) => `Q${i + 1}`);
      return {
        id,
        kind: 'bar_chart',
        points: [],
        closed: true,
        strokeColor: color,
        strokeWidth: 2,
        strokeOpacity: 1,
        fillColor: color,
        fillOpacity: 1,
        values: values.length > 0 ? values : [40, 75, 95, 60],
        labels,
        boxWidth: kw.width ? evalNumber(kw.width, 6.8) : 6.8,
        boxHeight: kw.height ? evalNumber(kw.height, 3.6) : 3.6,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'ProgressRing') {
      const rawVal = positional[0] ? evalNumber(positional[0], 0.85) : 0.85;
      const value01 = rawVal > 1 ? rawVal / 100 : rawVal;
      const lbl = kw.label
        ? stripQuotes(kw.label)
        : positional[1]
          ? stripQuotes(positional[1])
          : 'COMPLETE';
      return {
        id,
        kind: 'progress_ring',
        points: [],
        closed: true,
        strokeColor: color,
        strokeWidth: 4,
        strokeOpacity: 1,
        fillColor: color,
        fillOpacity: 1,
        value01,
        text: lbl,
        radius: kw.radius ? evalNumber(kw.radius, 1.15) : 1.15,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'DeviceMockup') {
      const vRaw = (positional[0] ? stripQuotes(positional[0]) : kw.variant ? stripQuotes(kw.variant) : 'laptop').toLowerCase();
      const variant: 'laptop' | 'phone' | 'browser' =
        vRaw === 'phone' ? 'phone' : vRaw === 'browser' ? 'browser' : 'laptop';
      const lbl = kw.label
        ? stripQuotes(kw.label)
        : positional[1]
          ? stripQuotes(positional[1])
          : 'APP PREVIEW';
      return {
        id,
        kind: 'device',
        points: [],
        closed: true,
        strokeColor: color,
        strokeWidth: 2,
        strokeOpacity: 1,
        fillColor: color,
        fillOpacity: 1,
        variant,
        text: lbl,
        boxWidth: kw.width ? evalNumber(kw.width, variant === 'phone' ? 2.1 : 4.2) : variant === 'phone' ? 2.1 : 4.2,
        boxHeight: kw.height ? evalNumber(kw.height, variant === 'phone' ? 3.8 : 2.65) : variant === 'phone' ? 3.8 : 2.65,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'ServerCluster') {
      const lbl = positional[0] ? stripQuotes(positional[0]) : kw.label ? stripQuotes(kw.label) : 'SERVER CLUSTER';
      const nodesCount = kw.nodes ? Math.max(2, Math.min(5, Math.round(evalNumber(kw.nodes, 3)))) : 3;
      return {
        id,
        kind: 'server_cluster',
        points: [],
        closed: true,
        strokeColor: color,
        strokeWidth: 2,
        strokeOpacity: 1,
        fillColor: color,
        fillOpacity: 1,
        text: lbl,
        nodesCount,
        boxWidth: kw.width ? evalNumber(kw.width, 3.0) : 3.0,
        boxHeight: kw.height ? evalNumber(kw.height, 2.9) : 2.9,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'DataFlow') {
      const p1 = kw.start ? evalVector(kw.start) : positional[0] ? evalVector(positional[0]) : { x: -2.5, y: 0 };
      const p2 = kw.end ? evalVector(kw.end) : positional[1] ? evalVector(positional[1]) : { x: 2.5, y: 0 };
      const lbl = kw.label ? stripQuotes(kw.label) : positional[2] ? stripQuotes(positional[2]) : undefined;
      const curvature = kw.curve ? evalNumber(kw.curve, 0.12) : 0.12;
      return {
        id,
        kind: 'data_flow',
        points: createLinePoints(p1, p2, 32),
        closed: false,
        strokeColor: kw.color ? color : MANIM_COLORS.YELLOW,
        strokeWidth: 3,
        strokeOpacity: 1,
        fillColor: kw.color ? color : MANIM_COLORS.YELLOW,
        fillOpacity: 1,
        text: lbl,
        pos: p1,
        endPos: p2,
        curvature,
      };
    }

    if (ctor === 'WaveformVisualizer') {
      return {
        id,
        kind: 'waveform',
        points: [],
        closed: false,
        strokeColor: color,
        strokeWidth: 2,
        strokeOpacity: 1,
        fillColor: color,
        fillOpacity: 1,
        barsCount: kw.bars ? Math.round(evalNumber(kw.bars, 28)) : 28,
        boxWidth: kw.width ? evalNumber(kw.width, 6.2) : 6.2,
        boxHeight: kw.height ? evalNumber(kw.height, 1.1) : 1.1,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'CalloutCard') {
      const stepNum = positional[0] ? stripQuotes(positional[0]) : '01';
      const cardTitle = positional[1] ? stripQuotes(positional[1]) : 'Step Title';
      const cardSub = positional[2] ? stripQuotes(positional[2]) : kw.subtitle ? stripQuotes(kw.subtitle) : undefined;
      return {
        id,
        kind: 'callout_card',
        points: [],
        closed: true,
        strokeColor: color,
        strokeWidth: 2,
        strokeOpacity: 1,
        fillColor: color,
        fillOpacity: 1,
        stepNumber: stepNum,
        text: cardTitle,
        subtitle: cardSub,
        boxWidth: kw.width ? evalNumber(kw.width, 4.0) : 4.0,
        boxHeight: kw.height ? evalNumber(kw.height, 1.35) : 1.35,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'StickFigure') {
      const action = (
        kw.action ? stripQuotes(kw.action) : positional[0] ? stripQuotes(positional[0]) : 'wave'
      ).toLowerCase();
      const expression = (kw.expression ? stripQuotes(kw.expression) : 'happy').toLowerCase() as CharacterExpression;
      const facing = (kw.facing ? stripQuotes(kw.facing) : 'right').toLowerCase() === 'left' ? 'left' : 'right';
      return {
        id,
        kind: 'stick_figure',
        points: [],
        closed: false,
        strokeColor: color,
        strokeWidth: 3.5,
        strokeOpacity: 1,
        fillColor: color,
        fillOpacity: 1,
        action,
        expression,
        facing,
        speech: kw.speech ? stripQuotes(kw.speech) : undefined,
        thought: kw.thought ? stripQuotes(kw.thought) : undefined,
        text: kw.label ? stripQuotes(kw.label) : undefined,
        charScale: kw.scale ? evalNumber(kw.scale, 1) : 1,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'CharacterAvatar' || ctor === 'Character') {
      const action = (
        kw.action ? stripQuotes(kw.action) : positional[0] ? stripQuotes(positional[0]) : 'present'
      ).toLowerCase();
      const expression = (kw.expression ? stripQuotes(kw.expression) : 'talking').toLowerCase() as CharacterExpression;
      const facing = (kw.facing ? stripQuotes(kw.facing) : 'right').toLowerCase() === 'left' ? 'left' : 'right';
      const accRaw = (kw.accessory ? stripQuotes(kw.accessory) : 'none').toLowerCase();
      const accessory: 'none' | 'glasses' | 'headset' | 'laptop' =
        accRaw === 'glasses' || accRaw === 'headset' || accRaw === 'laptop' ? accRaw : 'none';
      return {
        id,
        kind: 'character',
        points: [],
        closed: false,
        strokeColor: color,
        strokeWidth: 2,
        strokeOpacity: 1,
        fillColor: color,
        fillOpacity: 1,
        action,
        expression,
        facing,
        speech: kw.speech ? stripQuotes(kw.speech) : undefined,
        thought: kw.thought ? stripQuotes(kw.thought) : undefined,
        text: kw.label ? stripQuotes(kw.label) : undefined,
        skinColor: kw.skin_color ? resolveManimColor(kw.skin_color) : undefined,
        hairColor: kw.hair_color ? resolveManimColor(kw.hair_color) : undefined,
        accessory,
        charScale: kw.scale ? evalNumber(kw.scale, 1) : 1,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'Model3D') {
      const modelId = positional[0]
        ? stripQuotes(positional[0])
        : kw.model
          ? stripQuotes(kw.model)
          : 'robot';
      return {
        id,
        kind: 'model3d',
        points: [],
        closed: true,
        strokeColor: color,
        strokeWidth: 2,
        strokeOpacity: 1,
        fillColor: color,
        fillOpacity: 1,
        modelId,
        action: kw.action ? stripQuotes(kw.action) : 'spin',
        sizeUnits: kw.size ? evalNumber(kw.size, 3.4) : 3.4,
        orbitSpeed: kw.orbit_speed ? evalNumber(kw.orbit_speed, 0.7) : 0.7,
        cameraTilt: kw.tilt ? evalNumber(kw.tilt, 0.22) : 0.22,
        text: kw.label ? stripQuotes(kw.label) : undefined,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'LowerThird') {
      const nameStr = positional[0] ? stripQuotes(positional[0]) : kw.name ? stripQuotes(kw.name) : 'Speaker Name';
      const roleStr = positional[1] ? stripQuotes(positional[1]) : kw.role ? stripQuotes(kw.role) : 'Creative Director';
      return {
        id,
        kind: 'lower_third',
        points: [],
        closed: true,
        strokeColor: color,
        strokeWidth: 2,
        strokeOpacity: 1,
        fillColor: color,
        fillOpacity: 1,
        text: nameStr,
        subtitle: roleStr,
        boxWidth: kw.width ? evalNumber(kw.width, 5.4) : 5.4,
        pos: { x: -2.8, y: -2.85 },
      };
    }

    if (ctor === 'WorldMap') {
      const rawRoutes = kw.routes ?? positional[0] ?? '';
      const routes: Array<[string, string]> = [];
      if (rawRoutes) {
        const inner = rawRoutes.trim().replace(/^\[|\]$/g, '');
        const pairs = splitTopLevelArgs(inner);
        for (const pair of pairs) {
          const cleanPair = pair.trim().replace(/^\(|^\[\s*|\)$|\]$/g, '');
          const parts = splitTopLevelArgs(cleanPair).map(stripQuotes);
          if (parts.length >= 2) {
            routes.push([parts[0], parts[1]]);
          }
        }
      }
      return {
        id,
        kind: 'world_map',
        points: [],
        closed: true,
        strokeColor: color,
        strokeWidth: 2,
        strokeOpacity: 1,
        fillColor: color,
        fillOpacity: 1,
        routes:
          routes.length > 0
            ? routes
            : [
                ['SFO', 'NYC'],
                ['NYC', 'LON'],
                ['LON', 'TYO'],
              ],
        text: kw.label ? stripQuotes(kw.label) : 'GLOBAL NETWORK',
        boxWidth: kw.width ? evalNumber(kw.width, 8.4) : 8.4,
        boxHeight: kw.height ? evalNumber(kw.height, 4.2) : 4.2,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'MilestoneTimeline') {
      const rawItems = positional[0] ?? kw.milestones ?? '["2023 Seed", "2024 Launch", "2025 Scale", "2026 Global"]';
      const inner = rawItems.trim().replace(/^\[|\]$/g, '');
      const milestones = splitTopLevelArgs(inner)
        .map(stripQuotes)
        .filter(Boolean);
      return {
        id,
        kind: 'milestone_timeline',
        points: [],
        closed: true,
        strokeColor: color,
        strokeWidth: 2,
        strokeOpacity: 1,
        fillColor: color,
        fillOpacity: 1,
        milestones: milestones.length > 0 ? milestones : ['Q1 Build', 'Q2 Ship', 'Q3 Scale', 'Q4 Lead'],
        boxWidth: kw.width ? evalNumber(kw.width, 10.6) : 10.6,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'CompareCard') {
      const leftTitle = positional[0] ? stripQuotes(positional[0]) : kw.left_title ? stripQuotes(kw.left_title) : 'Before';
      const leftBody = positional[1] ? stripQuotes(positional[1]) : kw.left_body ? stripQuotes(kw.left_body) : 'Manual workflow';
      const rightTitle = positional[2] ? stripQuotes(positional[2]) : kw.right_title ? stripQuotes(kw.right_title) : 'After';
      const rightBody = positional[3] ? stripQuotes(positional[3]) : kw.right_body ? stripQuotes(kw.right_body) : 'Automated 60fps';
      return {
        id,
        kind: 'compare_card',
        points: [],
        closed: true,
        strokeColor: color,
        strokeWidth: 2,
        strokeOpacity: 1,
        fillColor: color,
        fillOpacity: 1,
        leftTitle,
        leftBody,
        rightTitle,
        rightBody,
        boxWidth: kw.width ? evalNumber(kw.width, 9.2) : 9.2,
        boxHeight: kw.height ? evalNumber(kw.height, 3.4) : 3.4,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'ChatBubble') {
      const message = positional[0] ? stripQuotes(positional[0]) : kw.message ? stripQuotes(kw.message) : 'Looks incredible!';
      const sender = kw.sender ? stripQuotes(kw.sender) : positional[1] ? stripQuotes(positional[1]) : 'Alex';
      const alignRaw = (kw.align ? stripQuotes(kw.align) : 'left').toLowerCase();
      return {
        id,
        kind: 'chat_bubble',
        points: [],
        closed: true,
        strokeColor: color,
        strokeWidth: 2,
        strokeOpacity: 1,
        fillColor: color,
        fillOpacity: 1,
        text: message,
        sender,
        bubbleAlign: alignRaw === 'right' ? 'right' : 'left',
        boxWidth: kw.width ? evalNumber(kw.width, 5.6) : 5.6,
        pos: { x: 0, y: 0 },
      };
    }

    if (ctor === 'VGroup' || ctor === 'Group') {
      const childIds: string[] = [];
      for (const p of positional) {
        const resolved = resolveMobjectExpr(p, lineNum, false);
        if (resolved) childIds.push(...resolved);
      }
      return {
        id,
        kind: 'group',
        points: [],
        closed: false,
        strokeColor: color,
        strokeWidth,
        strokeOpacity: 1,
        fillColor,
        fillOpacity,
        pos: { x: 0, y: 0 },
        childIds,
      };
    }

    errors.push(`Line ${lineNum}: Unsupported constructor "${ctor}"`);
    return null;
  };

  const resolveMobjectExpr = (
    expr: string,
    lineNum: number,
    matchExisting: boolean,
    explicitId?: string
  ): string[] | null => {
    const trimmed = expr.trim();
    if (!trimmed) return null;

    if (/^\w+$/.test(trimmed)) {
      const existing = objects.get(trimmed);
      if (!existing) {
        errors.push(`Line ${lineNum}: Unknown mobject "${trimmed}"`);
        return null;
      }
      if (existing.kind === 'group' && existing.childIds) {
        return existing.childIds;
      }
      return [trimmed];
    }

    const sig = normalizeSignature(trimmed);
    if (matchExisting && signatureToId.has(sig)) {
      const existingId = signatureToId.get(sig)!;
      const existingObj = objects.get(existingId);
      if (existingObj?.kind === 'group' && existingObj.childIds) {
        return existingObj.childIds;
      }
      return [existingId];
    }

    const chain = splitMethodChain(trimmed);
    if (chain.length === 0) return null;

    const headCall = parseCall(chain[0]);
    if (!headCall) {
      errors.push(`Line ${lineNum}: Could not parse mobject expression "${trimmed}"`);
      return null;
    }

    const id = explicitId ?? `__inline_${++anonCounter}`;
    const obj = constructMobject(id, headCall.name, headCall.argStr, lineNum);
    if (!obj) return null;

    for (let i = 1; i < chain.length; i++) {
      const mCall = parseCall(chain[i]);
      if (mCall) {
        applyMutationToObject(obj, mCall.name, mCall.argStr);
      }
    }

    objects.set(id, obj);
    if (!explicitId) {
      signatureToId.set(sig, id);
    }

    if (obj.kind === 'group' && obj.childIds) {
      return obj.childIds;
    }
    return [id];
  };

  const parseSingleAnimation = (
    animExpr: string,
    lineNum: number,
    defaultRateFunc: RateFunctionName
  ): TimelineAction[] => {
    const trimmed = animExpr.trim();

    // Support obj.animate.shift(...) / obj.animate.scale(...) / obj.animate.rotate(...) / obj.animate.set_color(...) / obj.animate.move_to(...)
    const animChain = splitMethodChain(trimmed);
    const animateIdx = animChain.indexOf('animate');
    if (animateIdx >= 1 && animateIdx < animChain.length - 1) {
      const targetExpr = animChain.slice(0, animateIdx).join('.');
      const targetIds = resolveMobjectExpr(targetExpr, lineNum, true);
      if (!targetIds || targetIds.length === 0) return [];
      const out: TimelineAction[] = [];

      for (let i = animateIdx + 1; i < animChain.length; i++) {
        const call = parseCall(animChain[i]);
        if (!call) continue;
        const { positional, kw } = parseKwargs(call.argStr);
        if (call.name === 'shift') {
          const v = evalVector(positional[0] ?? 'ORIGIN');
          out.push({ kind: 'shift', targetIds, dx: v.x, dy: v.y, rateFunc: defaultRateFunc });
        } else if (call.name === 'move_to') {
          const dest = evalVector(positional[0] ?? 'ORIGIN');
          out.push({ kind: 'move_to', targetIds, destPos: dest, rateFunc: defaultRateFunc });
        } else if (call.name === 'to_edge') {
          const dir = evalVector(positional[0] ?? 'UP');
          const buff = kw.buff ? evalNumber(kw.buff, 0.5) : 0.5;
          const dest: Vec2 = {
            x: dir.x !== 0 ? Math.sign(dir.x) * (FRAME_WIDTH / 2 - buff - 1.2) : 0,
            y: dir.y !== 0 ? Math.sign(dir.y) * (FRAME_HEIGHT / 2 - buff - 0.6) : 0,
          };
          out.push({ kind: 'move_to', targetIds, destPos: dest, rateFunc: defaultRateFunc });
        } else if (call.name === 'scale') {
          const f = evalNumber(positional[0] ?? '1.2', 1.2);
          out.push({ kind: 'scale', targetIds, scaleFactor: f, rateFunc: defaultRateFunc });
        } else if (call.name === 'rotate') {
          const ang = evalNumber(positional[0] ?? 'PI / 2', PI / 2);
          out.push({ kind: 'rotate', targetIds, angle: ang, rateFunc: defaultRateFunc });
        } else if (call.name === 'set_color') {
          const c = resolveManimColor(positional[0] ?? kw.color ?? 'YELLOW');
          out.push({ kind: 'set_color', targetIds, color: c, rateFunc: defaultRateFunc });
        } else if (call.name === 'set_fill') {
          const c = positional[0] ? resolveManimColor(positional[0]) : undefined;
          const op = kw.opacity ? evalNumber(kw.opacity, 0.5) : positional[1] ? evalNumber(positional[1], 0.5) : 0.5;
          out.push({ kind: 'set_fill', targetIds, color: c, opacity: op, rateFunc: defaultRateFunc });
        }
      }
      return out;
    }

    const animCall = parseCall(trimmed);
    if (!animCall) {
      errors.push(`Line ${lineNum}: Could not parse animation "${trimmed}"`);
      return [];
    }

    const animName = animCall.name;
    const animParsed = parseKwargs(animCall.argStr);
    const animRateFunc = (
      animParsed.kw.rate_func ? animParsed.kw.rate_func.trim() : defaultRateFunc
    ) as RateFunctionName;

    // Composition: LaggedStart(...) & AnimationGroup(...)
    if (animName === 'LaggedStart' || animName === 'AnimationGroup') {
      const lagRatio = animParsed.kw.lag_ratio
        ? evalNumber(animParsed.kw.lag_ratio, animName === 'LaggedStart' ? 0.25 : 0)
        : animName === 'LaggedStart'
          ? 0.25
          : 0;
      const expanded: TimelineAction[] = [];
      const total = animParsed.positional.length;
      animParsed.positional.forEach((childExpr, idx) => {
        const subActions = parseSingleAnimation(childExpr, lineNum, animRateFunc);
        subActions.forEach((sa) => {
          expanded.push({
            ...sa,
            lagIndex: idx,
            lagTotal: total,
            lagRatio,
          });
        });
      });
      return expanded;
    }

    // Flash / ParticleBurst / Confetti / Ripple point effects
    if (animName === 'Flash') {
      const targetExpr = animParsed.positional[0]?.trim() ?? 'ORIGIN';
      const center = evalVector(targetExpr);
      const flashColor = animParsed.kw.color
        ? resolveManimColor(animParsed.kw.color)
        : MANIM_COLORS.YELLOW;
      return [{ kind: 'flash', targetIds: [], flashCenter: center, color: flashColor, rateFunc: animRateFunc }];
    }
    if (animName === 'ParticleBurst' || animName === 'Confetti') {
      const targetExpr = animParsed.positional[0]?.trim() ?? 'ORIGIN';
      const center = targetExpr ? evalVector(targetExpr) : { x: 0, y: 0 };
      const pColor = animParsed.kw.color
        ? resolveManimColor(animParsed.kw.color)
        : MANIM_COLORS.YELLOW;
      const pCount = animParsed.kw.count ? Math.round(evalNumber(animParsed.kw.count, 38)) : 38;
      return [
        {
          kind: 'particles',
          targetIds: [],
          flashCenter: center,
          color: pColor,
          particleCount: pCount,
          confettiMode: animName === 'Confetti',
          rateFunc: 'linear',
        },
      ];
    }
    if (animName === 'Ripple') {
      const targetExpr = animParsed.positional[0]?.trim() ?? 'ORIGIN';
      const center = targetExpr ? evalVector(targetExpr) : { x: 0, y: 0 };
      const rColor = animParsed.kw.color
        ? resolveManimColor(animParsed.kw.color)
        : MANIM_COLORS.BLUE;
      return [
        {
          kind: 'ripple',
          targetIds: [],
          flashCenter: center,
          color: rColor,
          rateFunc: 'linear',
        },
      ];
    }

    // Pro Camera Choreography actions: CameraFocus, CameraPan, CameraZoom, CameraShake, CameraReset
    if (animName === 'CameraFocus') {
      const rawTarget = animParsed.positional[0]?.trim() ?? '';
      const zoom = animParsed.kw.zoom
        ? evalNumber(animParsed.kw.zoom, 1.4)
        : animParsed.positional[1]
          ? evalNumber(animParsed.positional[1], 1.4)
          : 1.4;
      const focusTargetId = /^\w+$/.test(rawTarget) && objects.has(rawTarget) ? rawTarget : undefined;
      const destPos = focusTargetId ? undefined : rawTarget ? evalVector(rawTarget) : { x: 0, y: 0 };
      return [
        {
          kind: 'camera_focus',
          targetIds: [],
          focusTargetId,
          destPos,
          cameraZoom: Math.max(0.6, Math.min(2.6, zoom)),
          rateFunc: animRateFunc,
        },
      ];
    }
    if (animName === 'CameraPan') {
      let dx = 0;
      let dy = 0;
      if (animParsed.positional.length >= 2) {
        dx = evalNumber(animParsed.positional[0], 0);
        dy = evalNumber(animParsed.positional[1], 0);
      } else if (animParsed.positional[0]) {
        const v = evalVector(animParsed.positional[0]);
        dx = v.x;
        dy = v.y;
      } else {
        dx = animParsed.kw.dx ? evalNumber(animParsed.kw.dx, 0) : 0;
        dy = animParsed.kw.dy ? evalNumber(animParsed.kw.dy, 0) : 0;
      }
      return [{ kind: 'camera_pan', targetIds: [], dx, dy, rateFunc: animRateFunc }];
    }
    if (animName === 'CameraZoom') {
      const z = animParsed.positional[0]
        ? evalNumber(animParsed.positional[0], 1.35)
        : animParsed.kw.zoom
          ? evalNumber(animParsed.kw.zoom, 1.35)
          : 1.35;
      return [
        {
          kind: 'camera_zoom',
          targetIds: [],
          cameraZoom: Math.max(0.6, Math.min(2.6, z)),
          rateFunc: animRateFunc,
        },
      ];
    }
    if (animName === 'CameraShake') {
      const intensity = animParsed.positional[0]
        ? evalNumber(animParsed.positional[0], 0.22)
        : animParsed.kw.intensity
          ? evalNumber(animParsed.kw.intensity, 0.22)
          : 0.22;
      return [
        {
          kind: 'camera_shake',
          targetIds: [],
          shakeIntensity: Math.max(0.04, Math.min(0.8, intensity)),
          rateFunc: 'linear',
        },
      ];
    }
    if (animName === 'CameraReset') {
      return [{ kind: 'camera_reset', targetIds: [], rateFunc: animRateFunc }];
    }

    const targetExpr = animParsed.positional[0]?.trim() ?? '';
    const isExitAnim =
      animName === 'FadeOut' || animName === 'Uncreate' || animName === 'Unwrite';
    const targetIds = resolveMobjectExpr(targetExpr, lineNum, isExitAnim);
    if (!targetIds || targetIds.length === 0) return [];

    if (
      animName === 'Create' ||
      animName === 'ShowCreation' ||
      animName === 'DrawBorderThenFill' ||
      animName === 'GrowArrow'
    ) {
      return [{ kind: 'create', targetIds, rateFunc: animRateFunc }];
    }
    if (animName === 'Uncreate' || animName === 'Unwrite') {
      return [{ kind: 'uncreate', targetIds, rateFunc: animRateFunc }];
    }
    if (animName === 'Write' || animName === 'AddTextLetterByLetter') {
      return [{ kind: 'write', targetIds, rateFunc: animRateFunc }];
    }
    if (animName === 'PopIn' || animName === 'BounceIn') {
      return [{ kind: 'popin', targetIds, rateFunc: animRateFunc }];
    }
    if (animName === 'SlideIn') {
      const dir = animParsed.kw.direction
        ? evalVector(animParsed.kw.direction)
        : animParsed.positional[1]
          ? evalVector(animParsed.positional[1])
          : { x: -1, y: 0 };
      return [{ kind: 'slidein', targetIds, dx: dir.x * 2.1, dy: dir.y * 1.4, rateFunc: animRateFunc }];
    }
    if (animName === 'ZoomIn') {
      return [{ kind: 'zoomin', targetIds, rateFunc: animRateFunc }];
    }
    if (animName === 'FlipIn') {
      return [{ kind: 'flipin', targetIds, rateFunc: animRateFunc }];
    }
    if (animName === 'Pulse') {
      return [{ kind: 'pulse', targetIds, rateFunc: animRateFunc }];
    }
    if (animName === 'Float') {
      return [{ kind: 'float', targetIds, rateFunc: animRateFunc }];
    }
    if (animName === 'FadeIn') {
      const shiftVec = animParsed.kw.shift ? evalVector(animParsed.kw.shift) : undefined;
      return [
        {
          kind: 'fadein',
          targetIds,
          dx: shiftVec?.x,
          dy: shiftVec?.y,
          rateFunc: animRateFunc,
        },
      ];
    }
    if (animName === 'FadeOut') {
      const shiftVec = animParsed.kw.shift ? evalVector(animParsed.kw.shift) : undefined;
      return [
        {
          kind: 'fadeout',
          targetIds,
          dx: shiftVec?.x,
          dy: shiftVec?.y,
          rateFunc: animRateFunc,
        },
      ];
    }
    if (animName === 'GrowFromCenter' || animName === 'GrowFromEdge' || animName === 'SpiralIn') {
      return [{ kind: 'grow', targetIds, rateFunc: animRateFunc }];
    }
    if (animName === 'SpinInFromNothing') {
      return [{ kind: 'spin', targetIds, rateFunc: animRateFunc }];
    }
    if (animName === 'Indicate') {
      const col = animParsed.kw.color
        ? resolveManimColor(animParsed.kw.color)
        : MANIM_COLORS.YELLOW;
      const sf = animParsed.kw.scale_factor ? evalNumber(animParsed.kw.scale_factor, 1.18) : 1.18;
      return [{ kind: 'indicate', targetIds, color: col, scaleFactor: sf, rateFunc: animRateFunc }];
    }
    if (animName === 'Wiggle') {
      return [{ kind: 'wiggle', targetIds, rateFunc: animRateFunc }];
    }
    if (animName === 'Circumscribe') {
      const col = animParsed.kw.color
        ? resolveManimColor(animParsed.kw.color)
        : MANIM_COLORS.YELLOW;
      return [{ kind: 'circumscribe', targetIds, color: col, rateFunc: animRateFunc }];
    }
    if (animName === 'MoveAlongPath') {
      const pathExpr = animParsed.positional[1]?.trim() ?? '';
      const pathIds = resolveMobjectExpr(pathExpr, lineNum, true);
      if (pathIds && pathIds[0]) {
        return [{ kind: 'move_along_path', targetIds, pathId: pathIds[0], rateFunc: animRateFunc }];
      }
      return [];
    }
    if (
      animName === 'Transform' ||
      animName === 'ReplacementTransform' ||
      animName === 'FadeTransform' ||
      animName === 'TransformFromCopy'
    ) {
      const toExpr = animParsed.positional[1]?.trim() ?? '';
      const toIds = resolveMobjectExpr(toExpr, lineNum, false);
      if (toIds && toIds[0]) {
        return [{ kind: 'transform', targetIds, toId: toIds[0], rateFunc: animRateFunc }];
      }
      return [];
    }
    if (animName === 'Rotate') {
      const angle = animParsed.positional[1]
        ? evalNumber(animParsed.positional[1], PI / 2)
        : animParsed.kw.angle
          ? evalNumber(animParsed.kw.angle, PI / 2)
          : PI / 2;
      return [{ kind: 'rotate', targetIds, angle, rateFunc: animRateFunc }];
    }
    if (animName === 'ApplyPointwiseFunction') {
      return [{ kind: 'warp', targetIds, rateFunc: animRateFunc }];
    }

    errors.push(`Line ${lineNum}: Unsupported animation "${animName}"`);
    return [];
  };

  const statements = collectLogicalStatements(source);

  for (const stmt of statements) {
    const line = stmt.text;
    const lineNum = stmt.lineNum;

    if (
      !line ||
      line.startsWith('from ') ||
      line.startsWith('import ') ||
      line.startsWith('def ')
    ) {
      continue;
    }

    const classMatch = line.match(/^class\s+(\w+)\s*\(/);
    if (classMatch) {
      sceneName = classMatch[1];
      continue;
    }

    const bgMatch = line.match(/^self\.camera\.background_color\s*=\s*(.+)$/);
    if (bgMatch) {
      backgroundColor = resolveManimColor(bgMatch[1]);
      continue;
    }

    if (/^self\.clear\(\s*\)$/.test(line)) {
      const allIds = Array.from(objects.keys()).filter((k) => objects.get(k)?.kind !== 'group');
      if (allIds.length > 0) {
        steps.push({
          start: cursorTime,
          end: cursorTime + 0.05,
          label: 'clear()',
          kind: 'play',
          actions: [{ kind: 'fadeout', targetIds: allIds, rateFunc: 'linear' }],
        });
        cursorTime += 0.05;
      }
      continue;
    }

    const addMatch = line.match(/^self\.add\((.*)\)$/);
    if (addMatch) {
      const args = splitTopLevelArgs(addMatch[1]);
      for (const a of args) {
        const ids = resolveMobjectExpr(a, lineNum, false);
        ids?.forEach((id) => initialVisible.add(id));
      }
      continue;
    }

    const removeMatch = line.match(/^self\.remove\((.*)\)$/);
    if (removeMatch) {
      const args = splitTopLevelArgs(removeMatch[1]);
      const removeIds: string[] = [];
      for (const a of args) {
        const ids = resolveMobjectExpr(a, lineNum, true);
        if (ids) removeIds.push(...ids);
      }
      if (removeIds.length > 0) {
        steps.push({
          start: cursorTime,
          end: cursorTime + 0.05,
          label: 'remove()',
          kind: 'play',
          actions: [{ kind: 'fadeout', targetIds: removeIds, rateFunc: 'linear' }],
        });
        cursorTime += 0.05;
      }
      continue;
    }

    const waitMatch = line.match(/^self\.wait\((.*)\)$/);
    if (waitMatch) {
      const dur = waitMatch[1].trim() ? Math.max(0.1, evalNumber(waitMatch[1], 1.0)) : 1.0;
      steps.push({
        start: cursorTime,
        end: cursorTime + dur,
        label: `wait(${dur.toFixed(1)}s)`,
        kind: 'wait',
        actions: [{ kind: 'wait', targetIds: [], rateFunc: 'linear' }],
      });
      cursorTime += dur;
      continue;
    }

    const playMatch = line.match(/^self\.play\((.*)\)$/);
    if (playMatch) {
      const { positional, kw } = parseKwargs(playMatch[1]);
      const runTime = kw.run_time ? Math.max(0.15, evalNumber(kw.run_time, 1.0)) : 1.0;
      const defaultRateFunc = (kw.rate_func ? kw.rate_func.trim() : 'smooth') as RateFunctionName;
      const actions: TimelineAction[] = [];

      for (const animExpr of positional) {
        actions.push(...parseSingleAnimation(animExpr, lineNum, defaultRateFunc));
      }

      if (actions.length > 0) {
        const rawLabel = positional.join(', ');
        const cleanLabel = rawLabel.length > 42 ? `${rawLabel.slice(0, 42)}…` : rawLabel;
        steps.push({
          start: cursorTime,
          end: cursorTime + runTime,
          label: cleanLabel,
          kind: 'play',
          actions,
        });
        cursorTime += runTime;
      }
      continue;
    }

    const assignMatch = line.match(/^(\w+)\s*=\s*(.+)$/);
    if (assignMatch) {
      const [, varName, rhs] = assignMatch;
      resolveMobjectExpr(rhs, lineNum, false, varName);
      continue;
    }

    const chain = splitMethodChain(line);
    if (chain.length >= 2 && /^\w+$/.test(chain[0]) && chain[0] !== 'self') {
      const varName = chain[0];
      const obj = objects.get(varName);
      if (!obj) {
        errors.push(`Line ${lineNum}: Unknown mobject "${varName}"`);
        continue;
      }
      for (let i = 1; i < chain.length; i++) {
        const mCall = parseCall(chain[i]);
        if (mCall) {
          applyMutationToObject(obj, mCall.name, mCall.argStr);
        }
      }
      continue;
    }

    errors.push(`Line ${lineNum}: Unrecognized statement "${line}"`);
  }

  const totalDuration = Math.max(1.0, cursorTime);
  const segments: SceneSegment[] = steps.map((s) => ({
    label: s.label,
    start: s.start,
    end: s.end,
    kind: s.kind,
  }));

  const evaluateTimelineAt = (t: number) => {
    const live = new Map<
      string,
      {
        obj: CompiledMobject;
        visible: boolean;
        opacity: number;
        drawProp: number;
        scaleFactor: number;
        warpAlpha: number;
      }
    >();

    const overlays: {
      kind: 'flash' | 'circumscribe' | 'particles' | 'ripple' | 'comet';
      center: Vec2;
      width?: number;
      height?: number;
      color: string;
      alpha: number;
      particleCount?: number;
      confettiMode?: boolean;
      trailPoints?: Vec2[];
    }[] = [];

    const camera = {
      zoom: 1,
      panX: 0,
      panY: 0,
      shakeX: 0,
      shakeY: 0,
    };

    objects.forEach((obj, id) => {
      if (obj.kind === 'group') return;
      live.set(id, {
        obj: {
          ...obj,
          points: obj.points.map((p) => ({ ...p })),
          extraPaths: obj.extraPaths?.map((ep) => ({
            ...ep,
            points: ep.points.map((p) => ({ ...p })),
          })),
          pos: { ...obj.pos },
          endPos: obj.endPos ? { ...obj.endPos } : undefined,
        },
        visible: initialVisible.has(id),
        opacity: initialVisible.has(id) ? 1 : 0,
        drawProp: initialVisible.has(id) ? 1 : 0,
        scaleFactor: 1,
        warpAlpha: 0,
      });
    });

    for (const step of steps) {
      if (t < step.start) break;
      const stepRawA = t >= step.end ? 1 : (t - step.start) / (step.end - step.start);
      const isStepActive = t >= step.start && t <= step.end;

      for (const act of step.actions) {
        let localRaw = stepRawA;
        if (act.lagTotal && act.lagTotal > 1 && act.lagRatio && act.lagRatio > 0) {
          const idx = act.lagIndex ?? 0;
          const span = 1 / (1 + act.lagRatio * (act.lagTotal - 1));
          const subStart = idx * act.lagRatio * span;
          localRaw = Math.max(0, Math.min(1, (stepRawA - subStart) / span));
        }

        const a = getRateFunction(act.rateFunc)(localRaw);

        if (act.kind === 'camera_focus') {
          let targetX = act.destPos?.x ?? 0;
          let targetY = act.destPos?.y ?? 0;
          if (act.focusTargetId) {
            const liveTarget = live.get(act.focusTargetId);
            if (liveTarget) {
              const b = getMobjectBounds(liveTarget.obj);
              targetX = b.center.x;
              targetY = b.center.y;
            }
          }
          const targetZoom = act.cameraZoom ?? 1.4;
          camera.panX = camera.panX + (targetX - camera.panX) * a;
          camera.panY = camera.panY + (targetY - camera.panY) * a;
          camera.zoom = camera.zoom + (targetZoom - camera.zoom) * a;
          continue;
        }
        if (act.kind === 'camera_pan') {
          camera.panX += (act.dx ?? 0) * a;
          camera.panY += (act.dy ?? 0) * a;
          continue;
        }
        if (act.kind === 'camera_zoom') {
          const targetZoom = act.cameraZoom ?? 1.35;
          camera.zoom = camera.zoom + (targetZoom - camera.zoom) * a;
          continue;
        }
        if (act.kind === 'camera_reset') {
          camera.panX = camera.panX * (1 - a);
          camera.panY = camera.panY * (1 - a);
          camera.zoom = camera.zoom + (1 - camera.zoom) * a;
          continue;
        }
        if (act.kind === 'camera_shake' && isStepActive) {
          const damp = 1 - localRaw;
          const amp = (act.shakeIntensity ?? 0.22) * damp;
          camera.shakeX += Math.sin(localRaw * 46) * amp;
          camera.shakeY += Math.cos(localRaw * 39) * amp * 0.72;
          continue;
        }

        if (act.kind === 'flash' && act.flashCenter && isStepActive) {
          overlays.push({
            kind: 'flash',
            center: act.flashCenter,
            color: act.color ?? MANIM_COLORS.YELLOW,
            alpha: a,
          });
          continue;
        }
        if (act.kind === 'particles' && act.flashCenter && isStepActive) {
          overlays.push({
            kind: 'particles',
            center: act.flashCenter,
            color: act.color ?? MANIM_COLORS.YELLOW,
            alpha: localRaw,
            particleCount: act.particleCount ?? 38,
            confettiMode: Boolean(act.confettiMode),
          });
          continue;
        }
        if (act.kind === 'ripple' && act.flashCenter && isStepActive) {
          overlays.push({
            kind: 'ripple',
            center: act.flashCenter,
            color: act.color ?? MANIM_COLORS.BLUE,
            alpha: localRaw,
          });
          continue;
        }

        for (const targetId of act.targetIds) {
          const entry = live.get(targetId);
          if (!entry) continue;

          if (act.kind === 'create' || act.kind === 'write') {
            entry.visible = true;
            entry.opacity = 1;
            entry.drawProp = a;
            entry.scaleFactor = 1;
          } else if (act.kind === 'popin') {
            // Spring bounce overshoot entrance
            const c1 = 1.70158;
            const c3 = c1 + 1;
            const spring = 1 + c3 * Math.pow(localRaw - 1, 3) + c1 * Math.pow(localRaw - 1, 2);
            entry.visible = true;
            entry.drawProp = Math.min(1, localRaw * 1.15);
            entry.opacity = Math.min(1, localRaw * 2.2);
            entry.scaleFactor = Math.max(0.05, spring);
          } else if (act.kind === 'slidein') {
            const ease = 1 - Math.pow(1 - localRaw, 3);
            entry.visible = true;
            entry.drawProp = Math.min(1, localRaw * 1.1);
            entry.opacity = Math.min(1, localRaw * 1.8);
            entry.scaleFactor = 0.94 + 0.06 * ease;
            const rem = 1 - ease;
            translateObj(entry.obj, (act.dx ?? -1.8) * rem, (act.dy ?? 0) * rem);
          } else if (act.kind === 'zoomin') {
            const ease = 1 - Math.pow(1 - localRaw, 3);
            entry.visible = true;
            entry.drawProp = ease;
            entry.opacity = Math.min(1, localRaw * 1.8);
            entry.scaleFactor = 0.45 + 0.55 * ease;
          } else if (act.kind === 'flipin') {
            const ease = 1 - Math.pow(1 - localRaw, 3);
            entry.visible = true;
            entry.drawProp = ease;
            entry.opacity = Math.min(1, localRaw * 2);
            entry.scaleFactor = 0.72 + 0.28 * ease;
            translateObj(entry.obj, 0, (1 - ease) * -0.55);
          } else if (act.kind === 'pulse' && isStepActive) {
            const beat = Math.sin(localRaw * Math.PI * 2);
            entry.scaleFactor *= 1 + Math.abs(beat) * 0.08;
          } else if (act.kind === 'float' && isStepActive) {
            translateObj(entry.obj, 0, Math.sin(localRaw * Math.PI * 2) * 0.22);
          } else if (act.kind === 'uncreate') {
            entry.visible = a < 0.999;
            entry.opacity = 1;
            entry.drawProp = 1 - a;
          } else if (act.kind === 'fadein') {
            entry.visible = true;
            entry.drawProp = 1;
            entry.opacity = a;
            if (act.dx || act.dy) {
              const rem = 1 - a;
              translateObj(entry.obj, -(act.dx ?? 0) * rem, -(act.dy ?? 0) * rem);
            }
          } else if (act.kind === 'fadeout') {
            if (entry.visible) {
              entry.opacity = Math.min(entry.opacity, 1 - a);
              if (act.dx || act.dy) {
                translateObj(entry.obj, (act.dx ?? 0) * a, (act.dy ?? 0) * a);
              }
              if (a >= 0.999) entry.visible = false;
            }
          } else if (act.kind === 'grow') {
            entry.visible = true;
            entry.drawProp = 1;
            entry.opacity = Math.min(1, a * 1.4);
            entry.scaleFactor = Math.max(0.01, a);
          } else if (act.kind === 'spin') {
            entry.visible = true;
            entry.drawProp = 1;
            entry.opacity = Math.min(1, a * 1.4);
            entry.scaleFactor = Math.max(0.01, a);
            const spinAng = -(1 - a) * PI;
            entry.obj.points = rotatePoints(entry.obj.points, spinAng);
            entry.obj.rotation = (entry.obj.rotation ?? 0) + spinAng;
          } else if (act.kind === 'shift') {
            translateObj(entry.obj, (act.dx ?? 0) * a, (act.dy ?? 0) * a);
          } else if (act.kind === 'move_to' && act.destPos) {
            const b = getMobjectBounds(entry.obj);
            translateObj(
              entry.obj,
              (act.destPos.x - b.center.x) * a,
              (act.destPos.y - b.center.y) * a
            );
          } else if (act.kind === 'scale' && act.scaleFactor !== undefined) {
            const f = 1 + (act.scaleFactor - 1) * a;
            entry.obj.points = scalePoints(entry.obj.points, f);
            if (entry.obj.fontSize) entry.obj.fontSize *= f;
            if (entry.obj.imageWidth) entry.obj.imageWidth *= f;
            if (entry.obj.imageHeight) entry.obj.imageHeight *= f;
            if (entry.obj.boxWidth) entry.obj.boxWidth *= f;
            if (entry.obj.boxHeight) entry.obj.boxHeight *= f;
          } else if (act.kind === 'rotate' && act.angle !== undefined) {
            entry.obj.points = rotatePoints(entry.obj.points, act.angle * a);
            entry.obj.rotation = (entry.obj.rotation ?? 0) + act.angle * a;
          } else if (act.kind === 'set_color' && act.color) {
            entry.obj.strokeColor = interpolateColor(entry.obj.strokeColor, act.color, a);
            entry.obj.fillColor = interpolateColor(entry.obj.fillColor, act.color, a);
          } else if (act.kind === 'set_fill') {
            if (act.color) {
              entry.obj.fillColor = interpolateColor(entry.obj.fillColor, act.color, a);
            }
            if (act.opacity !== undefined) {
              entry.obj.fillOpacity =
                entry.obj.fillOpacity + (act.opacity - entry.obj.fillOpacity) * a;
            }
          } else if (act.kind === 'indicate' && isStepActive) {
            const pulse = there_and_back(localRaw);
            const sf = 1 + ((act.scaleFactor ?? 1.18) - 1) * pulse;
            entry.scaleFactor *= sf;
            if (act.color) {
              entry.obj.strokeColor = interpolateColor(entry.obj.strokeColor, act.color, pulse);
              entry.obj.fillColor = interpolateColor(entry.obj.fillColor, act.color, pulse);
            }
          } else if (act.kind === 'wiggle' && isStepActive) {
            const w = wiggleRate(localRaw);
            const ang = w * 0.28;
            entry.obj.points = rotatePoints(entry.obj.points, ang);
            entry.obj.rotation = (entry.obj.rotation ?? 0) + ang;
            entry.scaleFactor *= 1 + Math.abs(w) * 0.1;
          } else if (act.kind === 'circumscribe' && isStepActive) {
            const b = getMobjectBounds(entry.obj);
            overlays.push({
              kind: 'circumscribe',
              center: b.center,
              width: b.width + 0.36,
              height: b.height + 0.36,
              color: act.color ?? MANIM_COLORS.YELLOW,
              alpha: localRaw,
            });
          } else if (act.kind === 'move_along_path' && act.pathId) {
            const pathObj = objects.get(act.pathId);
            if (pathObj && pathObj.points.length >= 2) {
              entry.visible = true;
              entry.opacity = 1;
              entry.drawProp = 1;
              const idxFloat = a * (pathObj.points.length - 1);
              const idx0 = Math.floor(idxFloat);
              const idx1 = Math.min(pathObj.points.length - 1, idx0 + 1);
              const frac = idxFloat - idx0;
              const px = pathObj.points[idx0].x + (pathObj.points[idx1].x - pathObj.points[idx0].x) * frac;
              const py = pathObj.points[idx0].y + (pathObj.points[idx1].y - pathObj.points[idx0].y) * frac;
              const b = getMobjectBounds(entry.obj);
              translateObj(entry.obj, px - b.center.x, py - b.center.y);

              // Glowing comet trail behind traveling packet
              if (isStepActive) {
                const trailStart = Math.max(0, idx0 - 12);
                const trail = [...pathObj.points.slice(trailStart, idx0 + 1), { x: px, y: py }];
                overlays.push({
                  kind: 'comet',
                  center: { x: px, y: py },
                  color: entry.obj.fillColor || MANIM_COLORS.YELLOW,
                  alpha: entry.opacity,
                  trailPoints: trail,
                });
              }
            }
          } else if (act.kind === 'transform' && act.toId) {
            const targetObj = objects.get(act.toId);
            if (targetObj) {
              entry.visible = true;
              entry.opacity = 1;
              entry.drawProp = 1;
              entry.obj.points = interpolatePoints(
                entry.obj.points,
                targetObj.points,
                a,
                entry.obj.closed
              );
              entry.obj.strokeColor = interpolateColor(
                entry.obj.strokeColor,
                targetObj.strokeColor,
                a
              );
              entry.obj.fillColor = interpolateColor(entry.obj.fillColor, targetObj.fillColor, a);
              entry.obj.fillOpacity =
                entry.obj.fillOpacity + (targetObj.fillOpacity - entry.obj.fillOpacity) * a;
            }
          } else if (act.kind === 'warp') {
            entry.visible = true;
            entry.opacity = 1;
            entry.drawProp = 1;
            entry.warpAlpha = a;
            if (entry.obj.kind === 'path') {
              entry.obj.points = applyPointwiseFunction(
                entry.obj.points,
                (p) => ({ x: p.x + Math.sin(p.y), y: p.y + Math.sin(p.x) }),
                a
              );
            }
          }
        }
      }
    }

    return { live, overlays, camera };
  };

  const getVisibleObjects = (t: number): VisibleObjectBounds[] => {
    const { live } = evaluateTimelineAt(t);
    const results: VisibleObjectBounds[] = [];
    live.forEach((state, id) => {
      if (!state.visible || state.opacity <= 0.05) return;
      if (id.startsWith('__inline_')) return;
      const b = getMobjectBounds(state.obj);
      results.push({
        id,
        center: b.center,
        width: Math.max(0.8, b.width * state.scaleFactor),
        height: Math.max(0.6, b.height * state.scaleFactor),
      });
    });
    return results;
  };

  const render = (baseRc: RenderContext, t: number, bgOverride?: string) => {
    clearStage(baseRc, bgOverride ?? backgroundColor);
    const { live, overlays, camera } = evaluateTimelineAt(t);
    const rc: RenderContext = {
      ...baseRc,
      scale: baseRc.scale * camera.zoom,
      panX: baseRc.panX + camera.panX + camera.shakeX,
      panY: baseRc.panY + camera.panY + camera.shakeY,
    };

    // Draw visible mobjects
    live.forEach((state, id) => {
      if (!state.visible || state.opacity <= 0.001) return;
      const m = state.obj;

      if (m.kind === 'grid') {
        const warpFn = (p: Vec2): Vec2 => ({
          x: p.x + Math.sin(p.y),
          y: p.y + Math.sin(p.x),
        });
        for (let x = -7; x <= 7; x++) {
          const pts = createLinePoints({ x, y: -4.5 }, { x, y: 4.5 }, 54);
          drawPolyline(
            rc,
            {
              id: `${id}-v-${x}`,
              points: state.warpAlpha > 0 ? applyPointwiseFunction(pts, warpFn, state.warpAlpha) : pts,
              closed: false,
              style: {
                strokeColor: x === 0 ? MANIM_COLORS.WHITE : m.strokeColor,
                strokeWidth: x === 0 ? m.strokeWidth * 1.3 : m.strokeWidth,
                strokeOpacity: (x === 0 ? 0.9 : 0.6) * state.opacity * m.strokeOpacity,
                fillColor: 'transparent',
                fillOpacity: 0,
              },
            },
            state.drawProp
          );
        }
        for (let y = -4; y <= 4; y++) {
          const pts = createLinePoints({ x: -7.5, y }, { x: 7.5, y }, 72);
          drawPolyline(
            rc,
            {
              id: `${id}-h-${y}`,
              points: state.warpAlpha > 0 ? applyPointwiseFunction(pts, warpFn, state.warpAlpha) : pts,
              closed: false,
              style: {
                strokeColor: y === 0 ? MANIM_COLORS.WHITE : m.strokeColor,
                strokeWidth: y === 0 ? m.strokeWidth * 1.3 : m.strokeWidth,
                strokeOpacity: (y === 0 ? 0.9 : 0.6) * state.opacity * m.strokeOpacity,
                fillColor: 'transparent',
                fillOpacity: 0,
              },
            },
            state.drawProp
          );
        }
      } else if (m.kind === 'kinetic_title') {
        drawKineticTitle(rc, {
          title: m.text ?? 'MOTION STUDIO',
          subtitle: m.subtitle,
          pos: m.pos,
          color: m.fillColor,
          opacity: state.opacity,
          progress: state.drawProp,
          scaleFactor: state.scaleFactor,
        });
      } else if (m.kind === 'stat_card') {
        drawStatCard(rc, {
          valueText: m.text ?? '99.9%',
          label: m.subtitle ?? 'METRIC',
          pos: m.pos,
          widthUnits: m.boxWidth ?? 3.4,
          heightUnits: m.boxHeight ?? 1.9,
          color: m.fillColor,
          opacity: state.opacity,
          progress: state.drawProp,
          scaleFactor: state.scaleFactor,
        });
      } else if (m.kind === 'bar_chart') {
        drawBarChart(rc, {
          values: m.values ?? [40, 75, 95, 60],
          labels: m.labels ?? ['Q1', 'Q2', 'Q3', 'Q4'],
          pos: m.pos,
          widthUnits: m.boxWidth ?? 6.8,
          heightUnits: m.boxHeight ?? 3.6,
          color: m.fillColor,
          opacity: state.opacity,
          progress: state.drawProp,
          scaleFactor: state.scaleFactor,
        });
      } else if (m.kind === 'progress_ring') {
        drawProgressRing(rc, {
          value01: m.value01 ?? 0.85,
          label: m.text ?? 'COMPLETE',
          pos: m.pos,
          radiusUnits: m.radius ?? 1.15,
          color: m.fillColor,
          opacity: state.opacity,
          progress: state.drawProp,
          scaleFactor: state.scaleFactor,
        });
      } else if (m.kind === 'device') {
        drawDeviceMockup(rc, {
          variant: m.variant ?? 'laptop',
          label: m.text ?? 'PLAYER',
          pos: m.pos,
          widthUnits: m.boxWidth ?? 4.2,
          heightUnits: m.boxHeight ?? 2.65,
          color: m.fillColor,
          opacity: state.opacity,
          progress: state.drawProp,
          scaleFactor: state.scaleFactor,
        });
      } else if (m.kind === 'server_cluster') {
        drawServerCluster(rc, {
          label: m.text ?? 'SERVER',
          nodes: m.nodesCount ?? 3,
          pos: m.pos,
          widthUnits: m.boxWidth ?? 3.0,
          heightUnits: m.boxHeight ?? 2.9,
          color: m.fillColor,
          opacity: state.opacity,
          progress: state.drawProp,
          scaleFactor: state.scaleFactor,
        });
      } else if (m.kind === 'data_flow' && m.endPos) {
        drawDataFlowBeam(rc, {
          start: m.pos,
          end: m.endPos,
          label: m.text,
          color: m.strokeColor,
          opacity: state.opacity,
          progress: state.drawProp,
          curvature: m.curvature ?? 0.12,
        });
      } else if (m.kind === 'waveform') {
        drawWaveformVisualizer(rc, {
          pos: m.pos,
          widthUnits: m.boxWidth ?? 6.2,
          heightUnits: m.boxHeight ?? 1.1,
          bars: m.barsCount ?? 28,
          color: m.fillColor,
          opacity: state.opacity,
          progress: state.drawProp,
          scaleFactor: state.scaleFactor,
        });
      } else if (m.kind === 'callout_card') {
        drawCalloutCard(rc, {
          stepNumber: m.stepNumber ?? '01',
          title: m.text ?? 'Step',
          subtitle: m.subtitle,
          pos: m.pos,
          widthUnits: m.boxWidth ?? 4.0,
          heightUnits: m.boxHeight ?? 1.35,
          color: m.fillColor,
          opacity: state.opacity,
          progress: state.drawProp,
          scaleFactor: state.scaleFactor,
        });
      } else if (m.kind === 'path') {
        const drawPts =
          Math.abs(state.scaleFactor - 1) > 0.001
            ? scalePoints(m.points, state.scaleFactor)
            : m.points;

        if (m.dashed) {
          rc.ctx.save();
          rc.ctx.setLineDash([8, 6]);
        }

        drawPolyline(
          rc,
          {
            id,
            points: drawPts,
            closed: m.closed,
            style: {
              strokeColor: m.strokeColor,
              strokeWidth: m.strokeWidth,
              strokeOpacity: state.opacity * m.strokeOpacity,
              fillColor: m.fillColor,
              fillOpacity: m.fillOpacity * state.opacity,
            },
          },
          state.drawProp
        );

        if (m.dashed) {
          rc.ctx.restore();
        }

        if (m.extraPaths && state.drawProp > 0.7) {
          const tipOpacity = Math.min(1, (state.drawProp - 0.7) / 0.3) * state.opacity;
          m.extraPaths.forEach((ep, idx) => {
            drawPolyline(rc, {
              id: `${id}-tip-${idx}`,
              points: ep.points,
              closed: ep.closed,
              style: {
                strokeColor: m.strokeColor,
                strokeWidth: m.strokeWidth * 0.7,
                strokeOpacity: tipOpacity,
                fillColor: m.strokeColor,
                fillOpacity: ep.filled ? tipOpacity : 0,
              },
            });
          });
        }
      } else if (m.kind === 'dot') {
        const r = (m.radius ?? 0.1) * Math.max(0.05, state.drawProp * state.scaleFactor);
        drawDot(rc, m.pos, r, m.fillColor, state.opacity);
      } else if (m.kind === 'code' && m.text) {
        drawCodeBlock(
          rc,
          m.text,
          m.pos,
          (m.fontSize ?? 28) * state.scaleFactor,
          state.opacity,
          state.drawProp
        );
      } else if (m.kind === 'text' && m.text) {
        drawTextElement(rc, {
          id,
          text: m.text,
          x: m.pos.x,
          y: m.pos.y,
          fontSize: (m.fontSize ?? 44) * state.scaleFactor,
          color: m.fillColor,
          opacity: state.opacity,
          isMath: m.isMath,
          revealProgress: state.drawProp,
        });
      } else if (m.kind === 'image') {
        const asset = m.imageSrc ? resolveImageAsset(m.imageSrc, imageAssets) : undefined;
        drawImageElement(rc, {
          img: asset?.img,
          label: m.imageSrc ?? 'image',
          pos: m.pos,
          widthUnits: (m.imageWidth ?? 3.2) * state.scaleFactor,
          heightUnits: (m.imageHeight ?? 2.4) * state.scaleFactor,
          rotation: m.rotation ?? 0,
          opacity: state.opacity * m.fillOpacity,
          revealProgress: state.drawProp,
          flipX: m.flipX,
          flipY: m.flipY,
        });
      } else if (m.kind === 'stick_figure') {
        drawStickFigure(rc, {
          pos: m.pos,
          scaleFactor: (m.charScale ?? 1) * state.scaleFactor,
          color: m.strokeColor,
          action: (m.action ?? 'wave') as CharacterAction,
          expression: m.expression ?? 'happy',
          facing: m.facing ?? 'right',
          speech: m.speech,
          thought: m.thought,
          label: m.text,
          progress: state.drawProp,
          opacity: state.opacity,
        });
      } else if (m.kind === 'character') {
        drawCharacterAvatar(rc, {
          pos: m.pos,
          scaleFactor: (m.charScale ?? 1) * state.scaleFactor,
          color: m.fillColor,
          shirtColor: m.fillColor,
          skinColor: m.skinColor,
          hairColor: m.hairColor,
          action: (m.action ?? 'present') as CharacterAction,
          expression: m.expression ?? 'talking',
          facing: m.facing ?? 'right',
          speech: m.speech,
          thought: m.thought,
          label: m.text,
          accessory: m.accessory ?? 'none',
          progress: state.drawProp,
          opacity: state.opacity,
        });
      } else if (m.kind === 'model3d') {
        draw3DModel(rc, {
          pos: m.pos,
          modelId: m.modelId ?? 'robot',
          sizeUnits: (m.sizeUnits ?? 3.4) * state.scaleFactor,
          color: m.fillColor,
          orbitSpeed: m.orbitSpeed ?? 0.7,
          cameraTilt: m.cameraTilt ?? 0.22,
          action: m.action ?? 'spin',
          label: m.text,
          progress: state.drawProp,
          opacity: state.opacity,
        });
      } else if (m.kind === 'lower_third') {
        drawLowerThird(rc, {
          name: m.text ?? 'Speaker',
          role: m.subtitle ?? 'Presenter',
          pos: m.pos,
          color: m.fillColor,
          scaleFactor: state.scaleFactor,
          progress: state.drawProp,
          opacity: state.opacity,
        });
      } else if (m.kind === 'world_map') {
        drawWorldMap(rc, {
          pos: m.pos,
          widthUnits: (m.boxWidth ?? 8.4) * state.scaleFactor,
          heightUnits: (m.boxHeight ?? 4.2) * state.scaleFactor,
          routes: m.routes,
          label: m.text,
          color: m.fillColor,
          progress: state.drawProp,
          opacity: state.opacity,
        });
      } else if (m.kind === 'milestone_timeline') {
        drawMilestoneTimeline(rc, {
          pos: m.pos,
          milestones: m.milestones ?? [],
          widthUnits: (m.boxWidth ?? 10.6) * state.scaleFactor,
          color: m.fillColor,
          progress: state.drawProp,
          opacity: state.opacity,
        });
      } else if (m.kind === 'compare_card') {
        drawCompareCard(rc, {
          pos: m.pos,
          leftTitle: m.leftTitle ?? 'Before',
          leftBody: m.leftBody ?? 'Manual edits',
          rightTitle: m.rightTitle ?? 'After',
          rightBody: m.rightBody ?? '1-Click Studio',
          widthUnits: (m.boxWidth ?? 9.2) * state.scaleFactor,
          heightUnits: (m.boxHeight ?? 3.4) * state.scaleFactor,
          color: m.fillColor,
          progress: state.drawProp,
          opacity: state.opacity,
        });
      } else if (m.kind === 'chat_bubble') {
        drawChatBubble(rc, {
          pos: m.pos,
          message: m.text ?? 'Ready to ship!',
          sender: m.sender ?? 'Alex',
          align: m.bubbleAlign ?? 'left',
          widthUnits: (m.boxWidth ?? 5.6) * state.scaleFactor,
          color: m.fillColor,
          progress: state.drawProp,
          opacity: state.opacity,
        });
      }
    });

    // Draw transient effect overlays (Flash, ParticleBurst, Confetti, Ripple, Comet, Circumscribe)
    overlays.forEach((ov, idx) => {
      if (ov.kind === 'flash') {
        drawFlashBurst(rc, ov.center, ov.color, ov.alpha);
      } else if (ov.kind === 'particles') {
        drawParticleBurst(rc, ov.center, ov.color, ov.alpha, ov.particleCount ?? 38, ov.confettiMode);
      } else if (ov.kind === 'ripple') {
        drawRippleWave(rc, ov.center, ov.color, ov.alpha);
      } else if (ov.kind === 'comet' && ov.trailPoints) {
        drawCometTrail(rc, ov.trailPoints, ov.color, ov.alpha);
      } else if (ov.kind === 'circumscribe' && ov.width && ov.height) {
        const rectPts = translatePoints(
          createRoundedRectPoints(ov.width, ov.height, 0.16),
          ov.center.x,
          ov.center.y
        );
        const drawIn = Math.min(1, ov.alpha * 2);
        const fadeOut = ov.alpha > 0.5 ? 1 - (ov.alpha - 0.5) * 2 : 1;
        drawPolyline(
          rc,
          {
            id: `circum-${idx}`,
            points: rectPts,
            closed: true,
            style: {
              strokeColor: ov.color,
              strokeWidth: 4.5,
              strokeOpacity: fadeOut,
              fillColor: 'transparent',
              fillOpacity: 0,
            },
          },
          drawIn
        );
      }
    });
  };

  return {
    name: sceneName,
    duration: totalDuration,
    backgroundColor,
    segments,
    referencedImages: Array.from(referencedImagesSet),
    errors,
    render,
    getVisibleObjects,
  };
}
