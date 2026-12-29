import React, { useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Box,
  Camera,
  Columns2,
  Cpu,
  Gauge,
  GitCommitHorizontal,
  Globe2,
  Laptop,
  Layers,
  MessageCircle,
  MessageSquare,
  Plus,
  Sparkles,
  Subtitles,
  Type,
  Upload,
  User,
  UserRound,
  Workflow,
} from 'lucide-react';
import { CharacterAction, CharacterExpression } from '../engine/characters';
import { BUILTIN_3D_MODELS } from '../engine/threeModelEngine';

interface VisualBlockBuilderProps {
  code: string;
  onApplyCode: (nextCode: string) => void;
  custom3DModels?: string[];
  onUpload3DModel?: (file: File) => void;
}

type BlockKind =
  | 'StickFigure'
  | 'CharacterAvatar'
  | 'Model3D'
  | 'WorldMap'
  | 'MilestoneTimeline'
  | 'CompareCard'
  | 'ChatBubble'
  | 'LowerThird'
  | 'KineticTitle'
  | 'StatCard'
  | 'BarChart'
  | 'ProgressRing'
  | 'DeviceMockup'
  | 'ServerCluster'
  | 'DataFlow'
  | 'WaveformVisualizer'
  | 'CalloutCard'
  | 'ConfettiFX';

const BLOCK_CATALOG: {
  id: BlockKind;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'StickFigure', label: 'Stick Figure', desc: 'Rigged wave, walk, think', icon: User },
  { id: 'CharacterAvatar', label: 'Character', desc: 'Illustrated presenter rig', icon: UserRound },
  { id: 'Model3D', label: '3D Model', desc: 'Real moving Three.js 3D', icon: Box },
  { id: 'WorldMap', label: 'World Map', desc: 'Global hubs & flight arcs', icon: Globe2 },
  { id: 'MilestoneTimeline', label: 'Timeline', desc: 'Animated roadmap bar', icon: GitCommitHorizontal },
  { id: 'CompareCard', label: 'Before/After', desc: 'Split VS comparison card', icon: Columns2 },
  { id: 'ChatBubble', label: 'Chat Bubble', desc: 'Animated message card', icon: MessageCircle },
  { id: 'LowerThird', label: 'Lower Third', desc: 'Broadcast speaker bar', icon: Subtitles },
  { id: 'KineticTitle', label: 'Hero Title', desc: 'Kinetic headline + bar', icon: Type },
  { id: 'StatCard', label: 'Stat Card', desc: 'Glass KPI metric card', icon: Layers },
  { id: 'BarChart', label: 'Bar Chart', desc: 'Spring-animated bars', icon: BarChart3 },
  { id: 'ProgressRing', label: 'KPI Ring', desc: 'Glowing circular gauge', icon: Gauge },
  { id: 'DeviceMockup', label: 'Device UI', desc: 'Laptop, phone, browser', icon: Laptop },
  { id: 'ServerCluster', label: 'Server Rack', desc: 'Live blinking servers', icon: Cpu },
  { id: 'DataFlow', label: 'Data Stream', desc: 'Animated packet beam', icon: Workflow },
  { id: 'WaveformVisualizer', label: 'Audio Wave', desc: 'Live spectrum bars', icon: Activity },
  { id: 'CalloutCard', label: 'Step Card', desc: 'Numbered glass callout', icon: MessageSquare },
  { id: 'ConfettiFX', label: 'Burst / FX', desc: 'Confetti, sparks, ripple', icon: Sparkles },
];

const COLORS = [
  { name: 'BLUE', hex: '#58C4DD' },
  { name: 'TEAL', hex: '#5CD0B3' },
  { name: 'PURPLE', hex: '#9A72AC' },
  { name: 'GOLD', hex: '#F0AC5F' },
  { name: 'GREEN', hex: '#83C167' },
  { name: 'YELLOW', hex: '#FFFF00' },
  { name: 'PINK', hex: '#F472B6' },
];

const POSITIONS = [
  { id: 'CENTER', label: 'Center', expr: '' },
  { id: 'TOP', label: 'Top', expr: '.shift(UP * 2.3)' },
  { id: 'LEFT', label: 'Left', expr: '.shift(LEFT * 3.5)' },
  { id: 'RIGHT', label: 'Right', expr: '.shift(RIGHT * 3.5)' },
  { id: 'BOTTOM', label: 'Bottom', expr: '.shift(DOWN * 2.1)' },
];

const ENTRANCES = ['PopIn', 'SlideIn', 'ZoomIn', 'BounceIn', 'FadeIn', 'Create'] as const;

const CHARACTER_ACTIONS: { id: CharacterAction; label: string }[] = [
  { id: 'wave', label: 'Wave' },
  { id: 'present', label: 'Present' },
  { id: 'walk', label: 'Walk' },
  { id: 'point', label: 'Point' },
  { id: 'celebrate', label: 'Celebrate' },
  { id: 'think', label: 'Think' },
  { id: 'typing', label: 'Typing' },
  { id: 'idle', label: 'Idle' },
];

const CHARACTER_EXPRESSIONS: CharacterExpression[] = [
  'happy',
  'talking',
  'thinking',
  'excited',
  'neutral',
];

function escapePyStr(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export const VisualBlockBuilder: React.FC<VisualBlockBuilderProps> = ({
  code,
  onApplyCode,
  custom3DModels = [],
  onUpload3DModel,
}) => {
  const [selected, setSelected] = useState<BlockKind>('StickFigure');
  const [color, setColor] = useState('BLUE');
  const [position, setPosition] = useState('CENTER');
  const [entrance, setEntrance] = useState<(typeof ENTRANCES)[number]>('PopIn');

  // Character & Stick Figure parameters
  const [charAction, setCharAction] = useState<CharacterAction>('wave');
  const [charExpr, setCharExpr] = useState<CharacterExpression>('happy');
  const [charFacing, setCharFacing] = useState<'right' | 'left'>('right');
  const [charSpeech, setCharSpeech] = useState('Watch how this works!');
  const [charLabel, setCharLabel] = useState('HOST');
  const [charAccessory, setCharAccessory] = useState<'none' | 'glasses' | 'headset' | 'laptop'>('headset');

  // 3D Model parameters
  const [modelId, setModelId] = useState<string>('robot');
  const [modelSize, setModelSize] = useState(3.4);
  const [modelOrbitSpeed, setModelOrbitSpeed] = useState(0.75);
  const [modelLabel, setModelLabel] = useState('AI ENGINE 3D');
  const glbInputRef = useRef<HTMLInputElement | null>(null);

  // Lower Third & Motion Block parameters
  const [titleText, setTitleText] = useState('Alex Chen');
  const [subText, setSubText] = useState('Motion Architect · Live Explainer');
  const [metricValue, setMetricValue] = useState('98.4%');
  const [chartValues, setChartValues] = useState('32, 58, 84, 96');
  const [chartLabels, setChartLabels] = useState('Q1, Q2, Q3, Q4');
  const [ringPercent, setRingPercent] = useState(88);
  const [deviceKind, setDeviceKind] = useState<'laptop' | 'phone' | 'browser'>('laptop');
  const [stepNum, setStepNum] = useState('01');

  // Story Blocks parameters (WorldMap, MilestoneTimeline, CompareCard, ChatBubble)
  const [mapRoutesText, setMapRoutesText] = useState('SFO-NYC, NYC-LON, LON-DXB, DXB-TYO');
  const [mapLabel, setMapLabel] = useState('GLOBAL EDGE NETWORK');
  const [milestonesText, setMilestonesText] = useState('2023 Seed, 2024 Launch, 2025 1M Users, 2026 Global');
  const [compareLeftTitle, setCompareLeftTitle] = useState('4 Hours');
  const [compareLeftBody, setCompareLeftBody] = useState('Manual keyframes & editing');
  const [compareRightTitle, setCompareRightTitle] = useState('2 Minutes');
  const [compareRightBody, setCompareRightBody] = useState('Automated 60fps studio');
  const [chatSender, setChatSender] = useState('Maya');
  const [chatMessage, setChatMessage] = useState('That rendered at 60fps with audio!');
  const [chatAlign, setChatAlign] = useState<'left' | 'right'>('left');

  const injectSnippet = (snippet: string, clearFirst = false) => {
    if (clearFirst) {
      const fresh = `from manim import *\n\nclass MotionSlide(Scene):\n    def construct(self):\n${snippet}        self.wait(1.8)\n`;
      onApplyCode(fresh);
      return;
    }
    const base = code.trimEnd();
    const next = `${base}\n${snippet}`;
    onApplyCode(next);
  };

  const buildBlockCode = (): string => {
    const posExpr = POSITIONS.find((p) => p.id === position)?.expr ?? '';
    const uid = Math.floor(Math.random() * 900 + 100);
    const animWrap = (varName: string) =>
      entrance === 'SlideIn'
        ? `SlideIn(${varName}, direction=UP)`
        : `${entrance}(${varName})`;

    switch (selected) {
      case 'StickFigure': {
        const speechArg = charSpeech.trim() ? `, speech="${escapePyStr(charSpeech.trim())}"` : '';
        const labelArg = charLabel.trim() ? `, label="${escapePyStr(charLabel.trim())}"` : '';
        return `        fig_${uid} = StickFigure(action="${charAction}", expression="${charExpr}", facing="${charFacing}"${speechArg}${labelArg}, color=${color})${posExpr}\n        self.play(${animWrap(`fig_${uid}`)}, run_time=0.95)\n`;
      }

      case 'CharacterAvatar': {
        const speechArg = charSpeech.trim() ? `, speech="${escapePyStr(charSpeech.trim())}"` : '';
        const labelArg = charLabel.trim() ? `, label="${escapePyStr(charLabel.trim())}"` : '';
        return `        char_${uid} = CharacterAvatar(action="${charAction}", expression="${charExpr}", facing="${charFacing}", accessory="${charAccessory}"${speechArg}${labelArg}, color=${color})${posExpr}\n        self.play(${animWrap(`char_${uid}`)}, run_time=0.95)\n`;
      }

      case 'Model3D': {
        const lblArg = modelLabel.trim() ? `, label="${escapePyStr(modelLabel.trim())}"` : '';
        return `        m3d_${uid} = Model3D("${escapePyStr(modelId)}"${lblArg}, color=${color}, size=${modelSize.toFixed(1)}, orbit_speed=${modelOrbitSpeed.toFixed(2)})${posExpr}\n        self.play(${animWrap(`m3d_${uid}`)}, run_time=1.0)\n`;
      }

      case 'WorldMap': {
        const pairs = mapRoutesText
          .split(',')
          .map((seg) => seg.trim().split(/[-–>]+/).map((s) => s.trim().toUpperCase()))
          .filter((p) => p.length >= 2 && p[0] && p[1])
          .map(([a, b]) => `("${escapePyStr(a)}", "${escapePyStr(b)}")`);
        const safePairs = pairs.length > 0 ? pairs : ['("SFO", "NYC")', '("NYC", "LON")', '("LON", "TYO")'];
        return `        map_${uid} = WorldMap(routes=[${safePairs.join(', ')}], label="${escapePyStr(mapLabel)}", color=${color})${posExpr}\n        self.play(${animWrap(`map_${uid}`)}, run_time=1.15)\n`;
      }

      case 'MilestoneTimeline': {
        const items = milestonesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s) => `"${escapePyStr(s)}"`);
        const safeItems = items.length > 0 ? items : ['"2023 Seed"', '"2024 Launch"', '"2025 Scale"', '"2026 Global"'];
        return `        tl_${uid} = MilestoneTimeline([${safeItems.join(', ')}], color=${color})${posExpr}\n        self.play(Create(tl_${uid}), run_time=1.25)\n`;
      }

      case 'CompareCard':
        return `        cmp_${uid} = CompareCard("${escapePyStr(compareLeftTitle)}", "${escapePyStr(compareLeftBody)}", "${escapePyStr(compareRightTitle)}", "${escapePyStr(compareRightBody)}", color=${color})${posExpr}\n        self.play(${animWrap(`cmp_${uid}`)}, run_time=0.95)\n`;

      case 'ChatBubble':
        return `        chat_${uid} = ChatBubble("${escapePyStr(chatMessage)}", sender="${escapePyStr(chatSender)}", align="${chatAlign}", color=${color})${posExpr}\n        self.play(${animWrap(`chat_${uid}`)}, run_time=0.85)\n`;

      case 'LowerThird':
        return `        lt_${uid} = LowerThird("${escapePyStr(titleText)}", "${escapePyStr(subText)}", color=${color})${posExpr}\n        self.play(SlideIn(lt_${uid}, direction=LEFT), run_time=0.8)\n`;

      case 'KineticTitle':
        return `        title_${uid} = KineticTitle("${escapePyStr(titleText)}", subtitle="${escapePyStr(subText)}", color=${color})${posExpr}\n        self.play(${animWrap(`title_${uid}`)}, run_time=0.95)\n`;

      case 'StatCard':
        return `        stat_${uid} = StatCard("${escapePyStr(metricValue)}", "${escapePyStr(subText)}", color=${color})${posExpr}\n        self.play(${animWrap(`stat_${uid}`)}, run_time=0.85)\n`;

      case 'BarChart': {
        const vals = chartValues
          .split(',')
          .map((n) => parseFloat(n.trim()))
          .filter((n) => Number.isFinite(n));
        const safeVals = vals.length > 0 ? vals : [25, 50, 75, 95];
        const lbls = chartLabels
          .split(',')
          .map((s) => `"${escapePyStr(s.trim())}"`)
          .filter((s) => s !== '""');
        const safeLbls = lbls.length > 0 ? lbls : ['"Q1"', '"Q2"', '"Q3"', '"Q4"'];
        return `        chart_${uid} = BarChart([${safeVals.join(', ')}], labels=[${safeLbls.join(', ')}], color=${color})${posExpr}\n        self.play(Create(chart_${uid}), run_time=1.2)\n`;
      }

      case 'ProgressRing':
        return `        ring_${uid} = ProgressRing(${(ringPercent / 100).toFixed(2)}, label="${escapePyStr(subText)}", color=${color})${posExpr}\n        self.play(Create(ring_${uid}), run_time=1.0)\n`;

      case 'DeviceMockup':
        return `        dev_${uid} = DeviceMockup("${deviceKind}", label="${escapePyStr(titleText)}", color=${color})${posExpr}\n        self.play(${animWrap(`dev_${uid}`)}, run_time=0.9)\n`;

      case 'ServerCluster':
        return `        srv_${uid} = ServerCluster("${escapePyStr(titleText)}", nodes=3, color=${color})${posExpr}\n        self.play(${animWrap(`srv_${uid}`)}, run_time=0.9)\n`;

      case 'DataFlow':
        return `        flow_${uid} = DataFlow(LEFT * 3.2, RIGHT * 3.2, label="${escapePyStr(titleText)}", color=${color})${posExpr}\n        self.play(Create(flow_${uid}), run_time=1.1)\n`;

      case 'WaveformVisualizer':
        return `        wave_${uid} = WaveformVisualizer(bars=28, width=6.4, height=1.1, color=${color})${posExpr}\n        self.play(Create(wave_${uid}), run_time=0.9)\n`;

      case 'CalloutCard':
        return `        callout_${uid} = CalloutCard("${escapePyStr(stepNum)}", "${escapePyStr(titleText)}", "${escapePyStr(subText)}", color=${color})${posExpr}\n        self.play(${animWrap(`callout_${uid}`)}, run_time=0.85)\n`;

      case 'ConfettiFX':
        return `        self.play(Confetti(ORIGIN), Ripple(ORIGIN, color=${color}), run_time=1.1)\n`;
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto p-3.5">
      <div>
        <div className="text-xs font-semibold text-white">Visual Motion &amp; 3D Block Builder</div>
        <p className="mt-0.5 text-[11px] text-slate-400">
          Drop rigged characters, moving 3D models, and broadcast graphics directly onto your stage.
        </p>
      </div>

      {/* 2-Column Component Palette */}
      <div className="grid grid-cols-2 gap-1.5">
        {BLOCK_CATALOG.map((item) => {
          const Icon = item.icon;
          const active = selected === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelected(item.id)}
              className={`flex items-start gap-2 rounded-lg border p-2 text-left transition-colors ${
                active
                  ? 'border-[#58C4DD] bg-[#58C4DD]/12 text-white'
                  : 'border-slate-800 bg-[#0A0F1A] text-slate-300 hover:border-slate-700'
              }`}
            >
              <Icon
                className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${active ? 'text-[#58C4DD]' : 'text-slate-400'}`}
              />
              <div className="min-w-0">
                <div className="truncate text-[11px] font-semibold">{item.label}</div>
                <div className="truncate text-[9.5px] text-slate-500">{item.desc}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Dynamic Properties Form */}
      <div className="flex flex-col gap-2.5 rounded-lg border border-slate-800 bg-[#0A0F1A] p-3">
        {/* STICK FIGURE & ILLUSTRATED CHARACTER CONTROLS */}
        {(selected === 'StickFigure' || selected === 'CharacterAvatar') && (
          <>
            <div className="flex flex-col gap-1">
              <span className="text-[10.5px] font-medium text-slate-400">Animation Action</span>
              <div className="grid grid-cols-4 gap-1">
                {CHARACTER_ACTIONS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setCharAction(a.id)}
                    className={`rounded py-1 text-[10px] font-medium ${
                      charAction === a.id
                        ? 'bg-[#58C4DD] text-slate-950'
                        : 'bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-[10.5px] font-medium text-slate-400">Expression</label>
                <select
                  value={charExpr}
                  onChange={(e) => setCharExpr(e.target.value as CharacterExpression)}
                  className="h-8 rounded-md border border-slate-800 bg-[#070A12] px-2 text-xs capitalize text-white focus:border-[#58C4DD] focus:outline-none"
                >
                  {CHARACTER_EXPRESSIONS.map((ex) => (
                    <option key={ex} value={ex}>
                      {ex}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10.5px] font-medium text-slate-400">Facing</label>
                <div className="grid h-8 grid-cols-2 gap-1 rounded-md border border-slate-800 bg-[#070A12] p-0.5">
                  {(['right', 'left'] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setCharFacing(dir)}
                      className={`rounded text-[10.5px] font-medium capitalize ${
                        charFacing === dir ? 'bg-slate-800 text-white' : 'text-slate-400'
                      }`}
                    >
                      {dir}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {selected === 'CharacterAvatar' && (
              <div className="flex flex-col gap-1">
                <span className="text-[10.5px] font-medium text-slate-400">Accessory</span>
                <div className="grid grid-cols-4 gap-1">
                  {(['none', 'glasses', 'headset', 'laptop'] as const).map((acc) => (
                    <button
                      key={acc}
                      type="button"
                      onClick={() => setCharAccessory(acc)}
                      className={`rounded py-1 text-[10px] font-medium capitalize ${
                        charAccessory === acc
                          ? 'bg-[#7C6BFF] text-white'
                          : 'bg-slate-900 text-slate-400 hover:text-white'
                      }`}
                    >
                      {acc}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label className="text-[10.5px] font-medium text-slate-400">Speech Bubble (optional)</label>
              <input
                type="text"
                value={charSpeech}
                onChange={(e) => setCharSpeech(e.target.value)}
                placeholder="Type dialogue shown above character..."
                className="h-8 rounded-md border border-slate-800 bg-[#070A12] px-2.5 text-xs text-white focus:border-[#58C4DD] focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10.5px] font-medium text-slate-400">Nameplate</label>
              <input
                type="text"
                value={charLabel}
                onChange={(e) => setCharLabel(e.target.value)}
                placeholder="e.g. HOST, ENGINEER"
                className="h-8 rounded-md border border-slate-800 bg-[#070A12] px-2.5 text-xs text-white focus:border-[#58C4DD] focus:outline-none"
              />
            </div>
          </>
        )}

        {/* REAL 3D MODEL (THREE.JS) CONTROLS */}
        {selected === 'Model3D' && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-medium text-slate-400">3D Model Asset</span>
              {onUpload3DModel && (
                <>
                  <input
                    ref={glbInputRef}
                    type="file"
                    accept=".glb,.gltf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        onUpload3DModel(f);
                        setModelId(f.name);
                      }
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => glbInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-[#B9A3FF] hover:bg-slate-700"
                  >
                    <Upload className="h-2.5 w-2.5" />
                    <span>Upload .GLB</span>
                  </button>
                </>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1">
              {BUILTIN_3D_MODELS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setModelId(m.id);
                    setModelLabel(m.label.toUpperCase());
                  }}
                  className={`rounded border px-2 py-1.5 text-left transition-colors ${
                    modelId === m.id
                      ? 'border-[#58C4DD] bg-[#58C4DD]/15 text-white'
                      : 'border-slate-800 bg-[#070A12] text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="truncate text-[10.5px] font-semibold">{m.label}</div>
                  <div className="truncate text-[9px] text-slate-500">{m.desc}</div>
                </button>
              ))}
              {custom3DModels.map((cname) => (
                <button
                  key={cname}
                  type="button"
                  onClick={() => {
                    setModelId(cname);
                    setModelLabel(cname.replace(/\.[^.]+$/, '').toUpperCase());
                  }}
                  className={`rounded border px-2 py-1.5 text-left transition-colors ${
                    modelId === cname
                      ? 'border-[#A78BFA] bg-[#A78BFA]/15 text-white'
                      : 'border-slate-800 bg-[#070A12] text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="truncate font-mono text-[10.5px] font-semibold">{cname}</div>
                  <div className="truncate text-[9px] text-[#B9A3FF]">Uploaded GLB</div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Scale</span>
                  <span className="font-mono tabular-nums">{modelSize.toFixed(1)}u</span>
                </div>
                <input
                  type="range"
                  min={2.0}
                  max={5.2}
                  step={0.2}
                  value={modelSize}
                  onChange={(e) => setModelSize(parseFloat(e.target.value))}
                  className="manim-slider w-full"
                />
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Spin</span>
                  <span className="font-mono tabular-nums">{modelOrbitSpeed.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2.0}
                  step={0.05}
                  value={modelOrbitSpeed}
                  onChange={(e) => setModelOrbitSpeed(parseFloat(e.target.value))}
                  className="manim-slider w-full"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10.5px] font-medium text-slate-400">3D Caption Badge</label>
              <input
                type="text"
                value={modelLabel}
                onChange={(e) => setModelLabel(e.target.value)}
                className="h-8 rounded-md border border-slate-800 bg-[#070A12] px-2.5 text-xs text-white focus:border-[#58C4DD] focus:outline-none"
              />
            </div>
          </>
        )}

        {/* SHARED TITLE / SUBTITLE / METRICS FIELDS */}
        {(selected === 'LowerThird' ||
          selected === 'KineticTitle' ||
          selected === 'DeviceMockup' ||
          selected === 'ServerCluster' ||
          selected === 'DataFlow' ||
          selected === 'CalloutCard') && (
          <div className="flex flex-col gap-1">
            <label className="text-[10.5px] font-medium text-slate-400">
              {selected === 'LowerThird' ? 'Speaker Name' : 'Title / Label'}
            </label>
            <input
              type="text"
              value={titleText}
              onChange={(e) => setTitleText(e.target.value)}
              className="h-8 rounded-md border border-slate-800 bg-[#070A12] px-2.5 text-xs text-white focus:border-[#58C4DD] focus:outline-none"
            />
          </div>
        )}

        {(selected === 'LowerThird' ||
          selected === 'KineticTitle' ||
          selected === 'StatCard' ||
          selected === 'ProgressRing' ||
          selected === 'CalloutCard') && (
          <div className="flex flex-col gap-1">
            <label className="text-[10.5px] font-medium text-slate-400">
              {selected === 'LowerThird'
                ? 'Role / Subtitle'
                : selected === 'StatCard'
                  ? 'Metric Label'
                  : 'Subtitle / Body'}
            </label>
            <input
              type="text"
              value={subText}
              onChange={(e) => setSubText(e.target.value)}
              className="h-8 rounded-md border border-slate-800 bg-[#070A12] px-2.5 text-xs text-white focus:border-[#58C4DD] focus:outline-none"
            />
          </div>
        )}

        {selected === 'StatCard' && (
          <div className="flex flex-col gap-1">
            <label className="text-[10.5px] font-medium text-slate-400">Animated Value</label>
            <input
              type="text"
              value={metricValue}
              onChange={(e) => setMetricValue(e.target.value)}
              className="h-8 rounded-md border border-slate-800 bg-[#070A12] px-2.5 font-mono text-xs text-white focus:border-[#58C4DD] focus:outline-none"
            />
          </div>
        )}

        {selected === 'BarChart' && (
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <label className="text-[10.5px] font-medium text-slate-400">Values (CSV)</label>
              <input
                type="text"
                value={chartValues}
                onChange={(e) => setChartValues(e.target.value)}
                className="h-8 rounded-md border border-slate-800 bg-[#070A12] px-2 font-mono text-xs text-white focus:border-[#58C4DD] focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10.5px] font-medium text-slate-400">Labels (CSV)</label>
              <input
                type="text"
                value={chartLabels}
                onChange={(e) => setChartLabels(e.target.value)}
                className="h-8 rounded-md border border-slate-800 bg-[#070A12] px-2 font-mono text-xs text-white focus:border-[#58C4DD] focus:outline-none"
              />
            </div>
          </div>
        )}

        {selected === 'ProgressRing' && (
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Target Percentage</span>
              <span className="font-mono tabular-nums text-[#58C4DD]">{ringPercent}%</span>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              step={1}
              value={ringPercent}
              onChange={(e) => setRingPercent(parseInt(e.target.value, 10))}
              className="manim-slider w-full"
            />
          </div>
        )}

        {selected === 'DeviceMockup' && (
          <div className="grid grid-cols-3 gap-1">
            {(['laptop', 'phone', 'browser'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setDeviceKind(k)}
                className={`rounded py-1 text-[11px] font-medium capitalize ${
                  deviceKind === k
                    ? 'bg-[#58C4DD] text-slate-950'
                    : 'bg-slate-900 text-slate-400 hover:text-white'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
        )}

        {selected === 'CalloutCard' && (
          <div className="flex flex-col gap-1">
            <label className="text-[10.5px] font-medium text-slate-400">Step Number</label>
            <input
              type="text"
              value={stepNum}
              onChange={(e) => setStepNum(e.target.value)}
              className="h-8 w-24 rounded-md border border-slate-800 bg-[#070A12] px-2.5 font-mono text-xs text-white focus:border-[#58C4DD] focus:outline-none"
            />
          </div>
        )}

        {selected === 'WorldMap' && (
          <>
            <div className="flex flex-col gap-1">
              <label className="text-[10.5px] font-medium text-slate-400">Map Title</label>
              <input
                type="text"
                value={mapLabel}
                onChange={(e) => setMapLabel(e.target.value)}
                className="h-8 rounded-md border border-slate-800 bg-[#070A12] px-2.5 text-xs text-white focus:border-[#58C4DD] focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10.5px] font-medium text-slate-400">
                Routes (hubs: SFO, NYC, LON, PAR, DXB, DEL, SIN, TYO, SYD)
              </label>
              <input
                type="text"
                value={mapRoutesText}
                onChange={(e) => setMapRoutesText(e.target.value)}
                className="h-8 rounded-md border border-slate-800 bg-[#070A12] px-2.5 font-mono text-xs text-white focus:border-[#58C4DD] focus:outline-none"
              />
            </div>
          </>
        )}

        {selected === 'MilestoneTimeline' && (
          <div className="flex flex-col gap-1">
            <label className="text-[10.5px] font-medium text-slate-400">Milestones (comma-separated)</label>
            <input
              type="text"
              value={milestonesText}
              onChange={(e) => setMilestonesText(e.target.value)}
              className="h-8 rounded-md border border-slate-800 bg-[#070A12] px-2.5 text-xs text-white focus:border-[#58C4DD] focus:outline-none"
            />
          </div>
        )}

        {selected === 'CompareCard' && (
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-medium text-rose-300">Before Title</label>
              <input
                type="text"
                value={compareLeftTitle}
                onChange={(e) => setCompareLeftTitle(e.target.value)}
                className="h-7 rounded border border-slate-800 bg-[#070A12] px-2 text-xs text-white"
              />
              <input
                type="text"
                value={compareLeftBody}
                onChange={(e) => setCompareLeftBody(e.target.value)}
                placeholder="Before detail"
                className="h-7 rounded border border-slate-800 bg-[#070A12] px-2 text-[11px] text-slate-300"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-medium text-emerald-300">After Title</label>
              <input
                type="text"
                value={compareRightTitle}
                onChange={(e) => setCompareRightTitle(e.target.value)}
                className="h-7 rounded border border-slate-800 bg-[#070A12] px-2 text-xs text-white"
              />
              <input
                type="text"
                value={compareRightBody}
                onChange={(e) => setCompareRightBody(e.target.value)}
                placeholder="After detail"
                className="h-7 rounded border border-slate-800 bg-[#070A12] px-2 text-[11px] text-slate-300"
              />
            </div>
          </div>
        )}

        {selected === 'ChatBubble' && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-[10.5px] font-medium text-slate-400">Sender</label>
                <input
                  type="text"
                  value={chatSender}
                  onChange={(e) => setChatSender(e.target.value)}
                  className="h-7 rounded border border-slate-800 bg-[#070A12] px-2 text-xs text-white"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10.5px] font-medium text-slate-400">Side</label>
                <div className="grid h-7 grid-cols-2 gap-1 rounded border border-slate-800 bg-[#070A12] p-0.5">
                  {(['left', 'right'] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => setChatAlign(side)}
                      className={`rounded text-[10.5px] capitalize ${
                        chatAlign === side ? 'bg-slate-800 text-white' : 'text-slate-400'
                      }`}
                    >
                      {side}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10.5px] font-medium text-slate-400">Message</label>
              <input
                type="text"
                value={chatMessage}
                onChange={(e) => setChatMessage(e.target.value)}
                className="h-8 rounded-md border border-slate-800 bg-[#070A12] px-2.5 text-xs text-white focus:border-[#58C4DD] focus:outline-none"
              />
            </div>
          </>
        )}

        {/* Color & Placement */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-[10.5px] font-medium text-slate-400">Accent</span>
          <div className="flex items-center gap-1.5">
            {COLORS.map((c) => (
              <button
                key={c.name}
                type="button"
                title={c.name}
                onClick={() => setColor(c.name)}
                className={`h-5 w-5 rounded border transition-transform ${
                  color === c.name ? 'scale-115 border-white ring-1 ring-[#58C4DD]' : 'border-white/20'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        </div>

        {selected !== 'ConfettiFX' && (
          <>
            <div className="grid grid-cols-5 gap-1">
              {POSITIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPosition(p.id)}
                  className={`rounded py-1 text-[10px] font-medium ${
                    position === p.id
                      ? 'bg-slate-800 text-white'
                      : 'bg-slate-950 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-medium text-slate-400">Motion</span>
              <select
                value={entrance}
                onChange={(e) => setEntrance(e.target.value as (typeof ENTRANCES)[number])}
                aria-label="Entrance animation"
                className="h-7 rounded border border-slate-800 bg-[#070A12] px-2 font-mono text-[11px] text-slate-200 focus:border-[#58C4DD] focus:outline-none"
              >
                {ENTRANCES.map((an) => (
                  <option key={an} value={an}>
                    {an}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {/* Inject & Render Buttons */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => injectSnippet(buildBlockCode(), false)}
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#58C4DD] px-3 text-xs font-semibold text-slate-950 transition-colors hover:bg-[#9CDCEB]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add &amp; Render</span>
          </button>
          <button
            type="button"
            title="Replace current scene with this clean motion block"
            onClick={() => injectSnippet(buildBlockCode(), true)}
            className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-[11px] font-medium text-slate-300 hover:text-white"
          >
            Replace
          </button>
        </div>
      </div>

      {/* 1-Click Motion & Camera FX */}
      <div className="flex flex-col gap-1.5 border-t border-slate-800/80 pt-3">
        <span className="text-[11px] font-semibold text-slate-300">1-Click Camera &amp; Scene FX</span>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              injectSnippet(`        self.play(CameraZoom(1.32), run_time=0.85)\n`)
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0A0F1A] px-2.5 py-2 text-left text-[11px] font-medium text-slate-200 hover:border-[#58C4DD]/50 hover:text-white"
          >
            <Camera className="h-3 w-3 text-[#58C4DD]" />
            <span>+ Camera Zoom</span>
          </button>
          <button
            type="button"
            onClick={() =>
              injectSnippet(`        self.play(CameraShake(0.22), run_time=0.65)\n`)
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0A0F1A] px-2.5 py-2 text-left text-[11px] font-medium text-slate-200 hover:border-amber-400/50 hover:text-white"
          >
            <Camera className="h-3 w-3 text-amber-300" />
            <span>+ Impact Shake</span>
          </button>
          <button
            type="button"
            onClick={() =>
              injectSnippet(`        self.play(CameraReset(), run_time=0.8)\n`)
            }
            className="rounded-lg border border-slate-800 bg-[#0A0F1A] px-2.5 py-2 text-left text-[11px] font-medium text-slate-200 hover:border-[#58C4DD]/50 hover:text-white"
          >
            + Camera Reset
          </button>
          <button
            type="button"
            onClick={() =>
              injectSnippet(`        self.play(Confetti(ORIGIN), ParticleBurst(ORIGIN, color=GOLD), run_time=1.1)\n`)
            }
            className="rounded-lg border border-slate-800 bg-[#0A0F1A] px-2.5 py-2 text-left text-[11px] font-medium text-slate-200 hover:border-[#58C4DD]/50 hover:text-white"
          >
            + Confetti Finale
          </button>
        </div>
      </div>
    </div>
  );
};
