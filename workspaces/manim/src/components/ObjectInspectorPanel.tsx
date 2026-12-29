import React, { useMemo, useState } from 'react';
import {
  Camera,
  MessageSquare,
  Plus,
  Sliders,
  Trash2,
  Users,
} from 'lucide-react';

interface ObjectInspectorPanelProps {
  code: string;
  selectedObjectId: string | null;
  onSelectObject: (id: string | null) => void;
  onChangeCode: (nextCode: string) => void;
  onCreateDialogueScene: (title: string, code: string, narration: string) => void;
  custom3DModels?: string[];
}

interface ParsedSceneObject {
  varName: string;
  ctor: string;
  lineIndex: number;
  rawLine: string;
  argsStr: string;
  tailStr: string;
}

const COLOR_SWATCHES = [
  { name: 'BLUE', hex: '#58C4DD' },
  { name: 'TEAL', hex: '#2DD4BF' },
  { name: 'GREEN', hex: '#4ADE80' },
  { name: 'YELLOW', hex: '#FACC15' },
  { name: 'GOLD', hex: '#F59E0B' },
  { name: 'ORANGE', hex: '#FB923C' },
  { name: 'RED', hex: '#F87171' },
  { name: 'PINK', hex: '#F472B6' },
  { name: 'PURPLE', hex: '#A78BFA' },
  { name: 'WHITE', hex: '#F8FAFC' },
];

const CHAR_ACTIONS = ['wave', 'present', 'walk', 'think', 'celebrate', 'point', 'typing', 'idle'];
const CHAR_EXPRESSIONS = ['happy', 'talking', 'thinking', 'excited', 'neutral'];
const CHAR_ACCESSORIES = ['none', 'glasses', 'headset', 'laptop'];
const MODEL_3D_IDS = ['robot', 'globe', 'laptop', 'smartphone', 'server', 'rocket', 'dna', 'chart3d'];

function findMatchingParen(str: string, openIdx: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let i = openIdx; i < str.length; i++) {
    const ch = str[i];
    if (quote) {
      if (ch === quote && str[i - 1] !== '\\') quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '(') {
      depth++;
    } else if (ch === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function parseSceneObjects(code: string): ParsedSceneObject[] {
  const lines = code.split('\n');
  const found: ParsedSceneObject[] = [];
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const match = trimmed.match(/^(\w+)\s*=\s*([A-Z]\w*)\s*\(/);
    if (!match) continue;
    const varName = match[1];
    const ctor = match[2];
    const openIdx = lines[i].indexOf('(', lines[i].indexOf(ctor));
    if (openIdx < 0) continue;
    const closeIdx = findMatchingParen(lines[i], openIdx);
    if (closeIdx < 0) continue;
    found.push({
      varName,
      ctor,
      lineIndex: i,
      rawLine: lines[i],
      argsStr: lines[i].slice(openIdx + 1, closeIdx),
      tailStr: lines[i].slice(closeIdx + 1),
    });
  }
  return found;
}

function readKwargString(argsStr: string, key: string): string {
  const re = new RegExp(`(?:^|,)\\s*${key}\\s*=\\s*["']([^"']*)["']`);
  const m = argsStr.match(re);
  return m ? m[1] : '';
}

function readKwargToken(argsStr: string, key: string): string {
  const re = new RegExp(`(?:^|,)\\s*${key}\\s*=\\s*([A-Za-z0-9_#.-]+)`);
  const m = argsStr.match(re);
  return m ? m[1] : '';
}

function readFirstQuotedArg(argsStr: string): string {
  const m = argsStr.trim().match(/^["']([^"']*)["']/);
  return m ? m[1] : '';
}

function setKwarg(argsStr: string, key: string, rawVal: string): string {
  const re = new RegExp(`((?:^|,)\\s*)${key}\\s*=\\s*(?:"[^"]*"|'[^']*'|[A-Za-z0-9_#.-]+)`);
  if (re.test(argsStr)) {
    return argsStr.replace(re, `$1${key}=${rawVal}`);
  }
  const trimmed = argsStr.trim();
  return trimmed ? `${trimmed}, ${key}=${rawVal}` : `${key}=${rawVal}`;
}

function replaceFirstQuotedArg(argsStr: string, nextVal: string): string {
  const escaped = nextVal.replace(/"/g, "'");
  if (/^\s*["'][^"']*["']/.test(argsStr)) {
    return argsStr.replace(/^(\s*)["'][^"']*["']/, `$1"${escaped}"`);
  }
  return argsStr;
}

function parseShiftCoords(tailStr: string): { x: number; y: number } {
  const shiftMatch = tailStr.match(/\.shift\(([^)]+)\)/);
  if (!shiftMatch) return { x: 0, y: 0 };
  const expr = shiftMatch[1];
  let x = 0;
  let y = 0;
  const rx = expr.match(/RIGHT\s*\*\s*([\d.]+)/);
  const lx = expr.match(/LEFT\s*\*\s*([\d.]+)/);
  const uy = expr.match(/UP\s*\*\s*([\d.]+)/);
  const dy = expr.match(/DOWN\s*\*\s*([\d.]+)/);
  if (rx) x += parseFloat(rx[1]);
  else if (/\bRIGHT\b/.test(expr)) x += 1;
  if (lx) x -= parseFloat(lx[1]);
  else if (/\bLEFT\b/.test(expr)) x -= 1;
  if (uy) y += parseFloat(uy[1]);
  else if (/\bUP\b/.test(expr)) y += 1;
  if (dy) y -= parseFloat(dy[1]);
  else if (/\bDOWN\b/.test(expr)) y -= 1;
  return { x, y };
}

function formatShiftChain(x: number, y: number): string {
  const parts: string[] = [];
  if (Math.abs(x) >= 0.05) {
    parts.push(`${x >= 0 ? 'RIGHT' : 'LEFT'} * ${Math.abs(x).toFixed(2)}`);
  }
  if (Math.abs(y) >= 0.05) {
    parts.push(`${y >= 0 ? 'UP' : 'DOWN'} * ${Math.abs(y).toFixed(2)}`);
  }
  return parts.length > 0 ? `.shift(${parts.join(' + ')})` : '';
}

function updateTailShift(tailStr: string, x: number, y: number): string {
  const shiftCode = formatShiftChain(x, y);
  const cleaned = tailStr
    .replace(/\.shift\([^)]*\)/g, '')
    .replace(/\.to_edge\([^)]*\)/g, '');
  return `${shiftCode}${cleaned}`;
}

interface DialogueLine {
  id: string;
  speaker: 'A' | 'B';
  text: string;
  action: string;
}

export const ObjectInspectorPanel: React.FC<ObjectInspectorPanelProps> = ({
  code,
  selectedObjectId,
  onSelectObject,
  onChangeCode,
  onCreateDialogueScene,
  custom3DModels = [],
}) => {
  const [mode, setMode] = useState<'inspector' | 'dialogue'>('inspector');

  // 2-Character Dialogue Builder state
  const [charAName, setCharAName] = useState('ALEX');
  const [charAType, setCharAType] = useState<'CharacterAvatar' | 'StickFigure'>('CharacterAvatar');
  const [charAColor, setCharAColor] = useState('BLUE');
  const [charAAcc, setCharAAcc] = useState<'none' | 'glasses' | 'headset' | 'laptop'>('glasses');

  const [charBName, setCharBName] = useState('MAYA');
  const [charBType, setCharBType] = useState<'CharacterAvatar' | 'StickFigure'>('CharacterAvatar');
  const [charBColor, setCharBColor] = useState('PURPLE');
  const [charBAcc, setCharBAcc] = useState<'none' | 'glasses' | 'headset' | 'laptop'>('headset');

  const [autoCameraFocus, setAutoCameraFocus] = useState(true);
  const [dialogueLines, setDialogueLines] = useState<DialogueLine[]>([
    {
      id: 'd1',
      speaker: 'A',
      text: 'How do we make our product explainer stand out?',
      action: 'present',
    },
    {
      id: 'd2',
      speaker: 'B',
      text: 'Add animated characters, live charts, and smooth camera zooms!',
      action: 'celebrate',
    },
    {
      id: 'd3',
      speaker: 'A',
      text: 'And we can export it in 60fps with voiceover in one click.',
      action: 'wave',
    },
  ]);

  const sceneObjects = useMemo(() => parseSceneObjects(code), [code]);

  const activeObj = useMemo(() => {
    if (selectedObjectId) {
      const exact = sceneObjects.find((o) => o.varName === selectedObjectId);
      if (exact) return exact;
    }
    return sceneObjects[0] ?? null;
  }, [sceneObjects, selectedObjectId]);

  const patchActiveObject = (
    updater: (argsStr: string, tailStr: string) => { argsStr: string; tailStr: string }
  ) => {
    if (!activeObj) return;
    const lines = code.split('\n');
    const line = lines[activeObj.lineIndex];
    const openIdx = line.indexOf('(', line.indexOf(activeObj.ctor));
    const closeIdx = findMatchingParen(line, openIdx);
    if (openIdx < 0 || closeIdx < 0) return;

    const { argsStr, tailStr } = updater(activeObj.argsStr, activeObj.tailStr);
    lines[activeObj.lineIndex] = `${line.slice(0, openIdx + 1)}${argsStr})${tailStr}`;
    onChangeCode(lines.join('\n'));
  };

  const handleAppendCameraFocus = () => {
    if (!activeObj) return;
    const focusLine = `        self.play(CameraFocus(${activeObj.varName}, zoom=1.38), run_time=0.85)`;
    const resetLine = `        self.wait(0.8)\n        self.play(CameraReset(), run_time=0.75)`;
    onChangeCode(`${code.trimEnd()}\n${focusLine}\n${resetLine}\n`);
  };

  const handleDeleteObject = () => {
    if (!activeObj) return;
    const lines = code.split('\n');
    const filtered = lines.filter((line, idx) => {
      if (idx === activeObj.lineIndex) return false;
      const singlePlayRe = new RegExp(
        `^\\s*self\\.play\\(\\s*\\w+\\(\\s*${activeObj.varName}\\s*(?:,[^)]*)?\\)\\s*(?:,\\s*run_time\\s*=\\s*[\\d.]+)?\\s*\\)\\s*$`
      );
      return !singlePlayRe.test(line);
    });
    onChangeCode(filtered.join('\n'));
    onSelectObject(null);
  };

  const handleBuildDialogueScene = () => {
    const cleanA = charAName.trim() || 'ALEX';
    const cleanB = charBName.trim() || 'MAYA';
    const linesToUse = dialogueLines.filter((d) => d.text.trim().length > 0);
    if (linesToUse.length === 0) return;

    const firstA = linesToUse.find((l) => l.speaker === 'A') ?? linesToUse[0];
    const firstB = linesToUse.find((l) => l.speaker === 'B') ?? linesToUse[0];
    const esc = (s: string) => s.replace(/"/g, "'");

    const buildCharDecl = (
      varName: string,
      type: 'CharacterAvatar' | 'StickFigure',
      name: string,
      color: string,
      acc: string,
      facing: 'left' | 'right',
      speech: string,
      action: string,
      shiftExpr: string
    ) => {
      if (type === 'StickFigure') {
        return `        ${varName} = StickFigure(action="${action}", expression="talking", speech="${esc(speech)}", label="${esc(name)}", facing="${facing}", color=${color}).shift(${shiftExpr})`;
      }
      return `        ${varName} = CharacterAvatar(action="${action}", expression="talking", speech="${esc(speech)}", label="${esc(name)}", accessory="${acc}", facing="${facing}", color=${color}).shift(${shiftExpr})`;
    };

    const declLines: string[] = [
      buildCharDecl(
        'speaker_a',
        charAType,
        cleanA,
        charAColor,
        charAAcc,
        'right',
        firstA.text,
        firstA.action,
        'LEFT * 3.5 + DOWN * 0.45'
      ),
      buildCharDecl(
        'speaker_b',
        charBType,
        cleanB,
        charBColor,
        charBAcc,
        'left',
        firstB.text,
        firstB.action,
        'RIGHT * 3.5 + DOWN * 0.45'
      ),
    ];

    const playLines: string[] = [
      '        self.play(SlideIn(speaker_a, direction=LEFT), SlideIn(speaker_b, direction=RIGHT), run_time=0.9)',
    ];

    linesToUse.forEach((line, idx) => {
      const targetVar = line.speaker === 'A' ? 'speaker_a' : 'speaker_b';
      const sender = line.speaker === 'A' ? cleanA : cleanB;
      const color = line.speaker === 'A' ? charAColor : charBColor;
      const align = line.speaker === 'A' ? 'left' : 'right';
      const yShift = idx % 2 === 0 ? 'UP * 2.55' : 'UP * 2.55';
      const xShift = line.speaker === 'A' ? 'LEFT * 1.4' : 'RIGHT * 1.4';
      const msgVar = `msg_${idx + 1}`;
      declLines.push(
        `        ${msgVar} = ChatBubble("${esc(line.text)}", sender="${esc(sender)}", align="${align}", color=${color}, width=6.2).shift(${xShift} + ${yShift})`
      );
      if (autoCameraFocus) {
        playLines.push(
          `        self.play(PopIn(${msgVar}), CameraFocus(${targetVar}, zoom=1.24), run_time=0.85)`
        );
      } else {
        playLines.push(`        self.play(PopIn(${msgVar}), Pulse(${targetVar}), run_time=0.85)`);
      }
      playLines.push('        self.wait(1.0)');
      if (idx < linesToUse.length - 1) {
        playLines.push(`        self.play(FadeOut(${msgVar}), run_time=0.35)`);
      }
    });

    if (autoCameraFocus) {
      playLines.push('        self.play(CameraReset(), run_time=0.75)');
    }
    playLines.push('        self.wait(0.8)');

    const generatedCode = `from manim import *\n\nclass DialogueScene(Scene):\n    def construct(self):\n${declLines.join('\n')}\n\n${playLines.join('\n')}\n`;
    const narration = linesToUse.map((l) => l.text.trim()).join(' ');
    onCreateDialogueScene(`${cleanA} & ${cleanB} Dialogue`, generatedCode, narration);
  };

  // Current active object derived fields
  const shiftCoords = activeObj ? parseShiftCoords(activeObj.tailStr) : { x: 0, y: 0 };
  const currentColor = activeObj ? readKwargToken(activeObj.argsStr, 'color') || 'BLUE' : 'BLUE';
  const isCharacter =
    activeObj?.ctor === 'CharacterAvatar' ||
    activeObj?.ctor === 'Character' ||
    activeObj?.ctor === 'StickFigure';
  const isModel3D = activeObj?.ctor === 'Model3D';
  const hasPositionalText =
    activeObj &&
    [
      'Text',
      'MathTex',
      'KineticTitle',
      'StatCard',
      'LowerThird',
      'ChatBubble',
      'ServerCluster',
    ].includes(activeObj.ctor);

  const currentPrimaryText = activeObj
    ? isCharacter
      ? readKwargString(activeObj.argsStr, 'label')
      : hasPositionalText
        ? readFirstQuotedArg(activeObj.argsStr)
        : readKwargString(activeObj.argsStr, 'label')
    : '';
  const currentSubtitle = activeObj ? readKwargString(activeObj.argsStr, 'subtitle') : '';
  const hasSubtitleKwarg = Boolean(
    activeObj &&
      (activeObj.ctor === 'KineticTitle' ||
        /(?:^|,)\s*subtitle\s*=/.test(activeObj.argsStr))
  );
  const currentSpeech = activeObj ? readKwargString(activeObj.argsStr, 'speech') : '';
  const currentAction = activeObj ? readKwargString(activeObj.argsStr, 'action') || 'present' : 'present';
  const currentExpr = activeObj ? readKwargString(activeObj.argsStr, 'expression') || 'happy' : 'happy';
  const currentFacing = activeObj ? readKwargString(activeObj.argsStr, 'facing') || 'right' : 'right';
  const currentAccessory = activeObj ? readKwargString(activeObj.argsStr, 'accessory') || 'none' : 'none';
  const currentCharScale = activeObj
    ? parseFloat(readKwargToken(activeObj.argsStr, 'scale') || '1') || 1
    : 1;
  const currentModelId = activeObj ? readFirstQuotedArg(activeObj.argsStr) || 'robot' : 'robot';
  const allModelIds = Array.from(new Set([...MODEL_3D_IDS, ...custom3DModels, ...(isModel3D && currentModelId ? [currentModelId] : [])]));
  const currentOrbitSpeed = activeObj
    ? parseFloat(readKwargToken(activeObj.argsStr, 'orbit_speed') || '0.7') || 0.7
    : 0.7;
  const currentModelSize = activeObj
    ? parseFloat(readKwargToken(activeObj.argsStr, 'size') || '3.4') || 3.4
    : 3.4;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Sub-mode Toggle */}
      <div className="grid grid-cols-2 gap-1 border-b border-slate-800/80 bg-[#0A0E18] p-2">
        <button
          type="button"
          onClick={() => setMode('inspector')}
          className={`inline-flex h-7 items-center justify-center gap-1.5 rounded-md text-[11px] font-medium transition-colors ${
            mode === 'inspector'
              ? 'bg-[#58C4DD]/20 text-[#9CDCEB]'
              : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          <span>Object Editor</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('dialogue')}
          className={`inline-flex h-7 items-center justify-center gap-1.5 rounded-md text-[11px] font-medium transition-colors ${
            mode === 'dialogue'
              ? 'bg-purple-500/20 text-purple-200'
              : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>Dialogue Maker</span>
        </button>
      </div>

      {mode === 'inspector' ? (
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3">
          {sceneObjects.length === 0 ? (
            <div className="rounded-lg border border-slate-800 bg-[#070B14] p-3 text-xs text-slate-400">
              No editable elements in this scene yet. Add a character, 3D model, chart, or card from the Blocks tab.
            </div>
          ) : (
            <>
              {/* Scene Element Selector */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="font-semibold text-slate-200">Scene Elements</span>
                  <span>Shift+click canvas to pick</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {sceneObjects.map((obj) => {
                    const isSelected = activeObj?.varName === obj.varName;
                    return (
                      <button
                        key={obj.varName}
                        type="button"
                        onClick={() => onSelectObject(obj.varName)}
                        className={`rounded-md border px-2 py-1 text-[11px] font-mono transition-colors ${
                          isSelected
                            ? 'border-[#58C4DD] bg-[#58C4DD]/15 text-white'
                            : 'border-slate-800 bg-[#0A0F1A] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {obj.varName}
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeObj && (
                <div className="flex flex-col gap-3 rounded-lg border border-slate-800/90 bg-[#0A0F1A] p-3">
                  <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                    <div>
                      <div className="font-mono text-xs font-semibold text-white">
                        {activeObj.varName}
                      </div>
                      <div className="text-[10px] text-[#58C4DD]">{activeObj.ctor}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handleAppendCameraFocus}
                        title="Add smooth CameraFocus zoom on this object"
                        className="inline-flex h-7 items-center gap-1 rounded border border-[#58C4DD]/40 bg-[#58C4DD]/10 px-2 text-[10px] font-medium text-[#9CDCEB] hover:bg-[#58C4DD]/20"
                      >
                        <Camera className="h-3 w-3" />
                        <span>Focus</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteObject}
                        title="Remove element from scene"
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-800 bg-slate-950 text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Position X / Y Sliders */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[11px] text-slate-400">
                        <span>Position X</span>
                        <span className="font-mono tabular-nums text-[#58C4DD]">
                          {shiftCoords.x.toFixed(1)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-5.8}
                        max={5.8}
                        step={0.1}
                        value={shiftCoords.x}
                        onChange={(e) => {
                          const nextX = parseFloat(e.target.value);
                          patchActiveObject((a, t) => ({
                            argsStr: a,
                            tailStr: updateTailShift(t, nextX, shiftCoords.y),
                          }));
                        }}
                        className="manim-slider w-full"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <div className="flex justify-between text-[11px] text-slate-400">
                        <span>Position Y</span>
                        <span className="font-mono tabular-nums text-[#58C4DD]">
                          {shiftCoords.y.toFixed(1)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-3.2}
                        max={3.2}
                        step={0.1}
                        value={shiftCoords.y}
                        onChange={(e) => {
                          const nextY = parseFloat(e.target.value);
                          patchActiveObject((a, t) => ({
                            argsStr: a,
                            tailStr: updateTailShift(t, shiftCoords.x, nextY),
                          }));
                        }}
                        className="manim-slider w-full"
                      />
                    </div>
                  </div>

                  {/* Color Palette */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] text-slate-400">Accent Color</span>
                    <div className="grid grid-cols-5 gap-1.5">
                      {COLOR_SWATCHES.map((sw) => (
                        <button
                          key={sw.name}
                          type="button"
                          onClick={() =>
                            patchActiveObject((a, t) => ({
                              argsStr: setKwarg(a, 'color', sw.name),
                              tailStr: t,
                            }))
                          }
                          title={sw.name}
                          className={`flex h-6 items-center justify-center rounded border text-[9px] font-mono ${
                            currentColor === sw.name
                              ? 'border-white ring-1 ring-[#58C4DD]'
                              : 'border-slate-700'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Primary Label / Text */}
                  {(hasPositionalText || isCharacter || isModel3D || activeObj.ctor === 'WorldMap' || activeObj.ctor === 'DeviceMockup') && (
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] text-slate-400">
                        {isCharacter || isModel3D || activeObj.ctor === 'WorldMap' || activeObj.ctor === 'DeviceMockup'
                          ? 'Label / Title'
                          : 'Display Text'}
                      </label>
                      <input
                        type="text"
                        value={currentPrimaryText}
                        onChange={(e) => {
                          const val = e.target.value.replace(/"/g, "'");
                          patchActiveObject((a, t) => ({
                            argsStr:
                              hasPositionalText && !isCharacter
                                ? replaceFirstQuotedArg(a, val)
                                : setKwarg(a, 'label', `"${val}"`),
                            tailStr: t,
                          }));
                        }}
                        className="h-8 rounded-md border border-slate-700 bg-[#070B14] px-2.5 text-xs text-slate-100 focus:border-[#58C4DD] focus:outline-none"
                      />
                    </div>
                  )}

                  {hasSubtitleKwarg && (
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] text-slate-400">Subtitle</label>
                      <input
                        type="text"
                        value={currentSubtitle}
                        onChange={(e) => {
                          const val = e.target.value.replace(/"/g, "'");
                          patchActiveObject((a, t) => ({
                            argsStr: setKwarg(a, 'subtitle', `"${val}"`),
                            tailStr: t,
                          }));
                        }}
                        className="h-8 rounded-md border border-slate-700 bg-[#070B14] px-2.5 text-xs text-slate-100 focus:border-[#58C4DD] focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Character-Specific Customizer */}
                  {isCharacter && (
                    <>
                      <div className="flex flex-col gap-1">
                        <label className="text-[11px] text-slate-400">Speech Bubble</label>
                        <input
                          type="text"
                          value={currentSpeech}
                          placeholder="Type dialogue line..."
                          onChange={(e) => {
                            const val = e.target.value.replace(/"/g, "'");
                            patchActiveObject((a, t) => ({
                              argsStr: setKwarg(a, 'speech', `"${val}"`),
                              tailStr: t,
                            }));
                          }}
                          className="h-8 rounded-md border border-slate-700 bg-[#070B14] px-2.5 text-xs text-slate-100 focus:border-[#58C4DD] focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                          <span className="text-[11px] text-slate-400">Action</span>
                          <select
                            value={currentAction}
                            onChange={(e) =>
                              patchActiveObject((a, t) => ({
                                argsStr: setKwarg(a, 'action', `"${e.target.value}"`),
                                tailStr: t,
                              }))
                            }
                            className="h-8 rounded-md border border-slate-700 bg-[#070B14] px-2 text-xs text-slate-100"
                          >
                            {CHAR_ACTIONS.map((act) => (
                              <option key={act} value={act}>
                                {act}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex flex-col gap-1">
                          <span className="text-[11px] text-slate-400">Expression</span>
                          <select
                            value={currentExpr}
                            onChange={(e) =>
                              patchActiveObject((a, t) => ({
                                argsStr: setKwarg(a, 'expression', `"${e.target.value}"`),
                                tailStr: t,
                              }))
                            }
                            className="h-8 rounded-md border border-slate-700 bg-[#070B14] px-2 text-xs text-slate-100"
                          >
                            {CHAR_EXPRESSIONS.map((ex) => (
                              <option key={ex} value={ex}>
                                {ex}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                          <span className="text-[11px] text-slate-400">Facing</span>
                          <div className="grid grid-cols-2 gap-1">
                            {(['left', 'right'] as const).map((dir) => (
                              <button
                                key={dir}
                                type="button"
                                onClick={() =>
                                  patchActiveObject((a, t) => ({
                                    argsStr: setKwarg(a, 'facing', `"${dir}"`),
                                    tailStr: t,
                                  }))
                                }
                                className={`h-7 rounded border text-[11px] capitalize ${
                                  currentFacing === dir
                                    ? 'border-[#58C4DD] bg-[#58C4DD]/15 text-white'
                                    : 'border-slate-800 bg-[#070B14] text-slate-400'
                                }`}
                              >
                                {dir}
                              </button>
                            ))}
                          </div>
                        </div>

                        {activeObj.ctor !== 'StickFigure' && (
                          <div className="flex flex-col gap-1">
                            <span className="text-[11px] text-slate-400">Accessory</span>
                            <select
                              value={currentAccessory}
                              onChange={(e) =>
                                patchActiveObject((a, t) => ({
                                  argsStr: setKwarg(a, 'accessory', `"${e.target.value}"`),
                                  tailStr: t,
                                }))
                              }
                              className="h-7 rounded-md border border-slate-700 bg-[#070B14] px-2 text-xs text-slate-100"
                            >
                              {CHAR_ACCESSORIES.map((acc) => (
                                <option key={acc} value={acc}>
                                  {acc}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col gap-1">
                        <div className="flex justify-between text-[11px] text-slate-400">
                          <span>Character Scale</span>
                          <span className="font-mono tabular-nums text-[#58C4DD]">
                            {currentCharScale.toFixed(2)}x
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.65}
                          max={1.75}
                          step={0.05}
                          value={currentCharScale}
                          onChange={(e) =>
                            patchActiveObject((a, t) => ({
                              argsStr: setKwarg(a, 'scale', parseFloat(e.target.value).toFixed(2)),
                              tailStr: t,
                            }))
                          }
                          className="manim-slider w-full"
                        />
                      </div>
                    </>
                  )}

                  {/* 3D Model Customizer */}
                  {isModel3D && (
                    <>
                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] text-slate-400">3D Model Asset</span>
                        <select
                          value={currentModelId}
                          onChange={(e) =>
                            patchActiveObject((a, t) => ({
                              argsStr: replaceFirstQuotedArg(a, e.target.value),
                              tailStr: t,
                            }))
                          }
                          className="h-8 rounded-md border border-slate-700 bg-[#070B14] px-2 text-xs text-slate-100"
                        >
                          {allModelIds.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between text-[11px] text-slate-400">
                            <span>Size</span>
                            <span className="font-mono tabular-nums">{currentModelSize.toFixed(1)}</span>
                          </div>
                          <input
                            type="range"
                            min={1.8}
                            max={5.4}
                            step={0.1}
                            value={currentModelSize}
                            onChange={(e) =>
                              patchActiveObject((a, t) => ({
                                argsStr: setKwarg(a, 'size', parseFloat(e.target.value).toFixed(1)),
                                tailStr: t,
                              }))
                            }
                            className="manim-slider w-full"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between text-[11px] text-slate-400">
                            <span>Spin Speed</span>
                            <span className="font-mono tabular-nums">{currentOrbitSpeed.toFixed(2)}</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={2.2}
                            step={0.05}
                            value={currentOrbitSpeed}
                            onChange={(e) =>
                              patchActiveObject((a, t) => ({
                                argsStr: setKwarg(a, 'orbit_speed', parseFloat(e.target.value).toFixed(2)),
                                tailStr: t,
                              }))
                            }
                            className="manim-slider w-full"
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        /* 2-Character Animated Conversation Builder */
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3">
          <div className="text-[11px] text-slate-400">
            Create an animated back-and-forth conversation scene with automatic speech bubbles and camera focus.
          </div>

          {/* Speakers Config */}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5 rounded-lg border border-slate-800 bg-[#0A0F1A] p-2">
              <span className="text-[10px] font-semibold text-[#58C4DD]">SPEAKER A (LEFT)</span>
              <input
                type="text"
                value={charAName}
                onChange={(e) => setCharAName(e.target.value)}
                className="h-7 rounded border border-slate-700 bg-[#070B14] px-2 text-xs text-white"
              />
              <select
                value={charAType}
                onChange={(e) => setCharAType(e.target.value as 'CharacterAvatar' | 'StickFigure')}
                className="h-7 rounded border border-slate-700 bg-[#070B14] px-1.5 text-[11px] text-slate-200"
              >
                <option value="CharacterAvatar">Character Avatar</option>
                <option value="StickFigure">Stick Figure</option>
              </select>
              <div className="grid grid-cols-2 gap-1">
                <select
                  value={charAColor}
                  onChange={(e) => setCharAColor(e.target.value)}
                  className="h-6 rounded border border-slate-800 bg-[#070B14] px-1 text-[10px] text-slate-200"
                >
                  {COLOR_SWATCHES.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={charAAcc}
                  onChange={(e) =>
                    setCharAAcc(e.target.value as 'none' | 'glasses' | 'headset' | 'laptop')
                  }
                  className="h-6 rounded border border-slate-800 bg-[#070B14] px-1 text-[10px] text-slate-200"
                >
                  {CHAR_ACCESSORIES.map((acc) => (
                    <option key={acc} value={acc}>
                      {acc}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 rounded-lg border border-slate-800 bg-[#0A0F1A] p-2">
              <span className="text-[10px] font-semibold text-purple-300">SPEAKER B (RIGHT)</span>
              <input
                type="text"
                value={charBName}
                onChange={(e) => setCharBName(e.target.value)}
                className="h-7 rounded border border-slate-700 bg-[#070B14] px-2 text-xs text-white"
              />
              <select
                value={charBType}
                onChange={(e) => setCharBType(e.target.value as 'CharacterAvatar' | 'StickFigure')}
                className="h-7 rounded border border-slate-700 bg-[#070B14] px-1.5 text-[11px] text-slate-200"
              >
                <option value="CharacterAvatar">Character Avatar</option>
                <option value="StickFigure">Stick Figure</option>
              </select>
              <div className="grid grid-cols-2 gap-1">
                <select
                  value={charBColor}
                  onChange={(e) => setCharBColor(e.target.value)}
                  className="h-6 rounded border border-slate-800 bg-[#070B14] px-1 text-[10px] text-slate-200"
                >
                  {COLOR_SWATCHES.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={charBAcc}
                  onChange={(e) =>
                    setCharBAcc(e.target.value as 'none' | 'glasses' | 'headset' | 'laptop')
                  }
                  className="h-6 rounded border border-slate-800 bg-[#070B14] px-1 text-[10px] text-slate-200"
                >
                  {CHAR_ACCESSORIES.map((acc) => (
                    <option key={acc} value={acc}>
                      {acc}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Dialogue Turns */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-200">Conversation Lines</span>
              <button
                type="button"
                onClick={() =>
                  setDialogueLines((prev) => [
                    ...prev,
                    {
                      id: `d_${Date.now()}`,
                      speaker: prev.length % 2 === 0 ? 'A' : 'B',
                      text: '',
                      action: 'present',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300 hover:border-[#58C4DD] hover:text-white"
              >
                <Plus className="h-3 w-3" />
                <span>Add Turn</span>
              </button>
            </div>

            {dialogueLines.map((line, idx) => (
              <div
                key={line.id}
                className="flex flex-col gap-1.5 rounded-lg border border-slate-800 bg-[#0A0F1A] p-2"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setDialogueLines((prev) =>
                        prev.map((l) =>
                          l.id === line.id ? { ...l, speaker: l.speaker === 'A' ? 'B' : 'A' } : l
                        )
                      )
                    }
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                      line.speaker === 'A'
                        ? 'bg-[#58C4DD]/20 text-[#9CDCEB]'
                        : 'bg-purple-500/20 text-purple-200'
                    }`}
                  >
                    {line.speaker === 'A' ? charAName || 'A' : charBName || 'B'}
                  </button>
                  <div className="flex items-center gap-1">
                    <span className="font-mono text-[10px] text-slate-500">#{idx + 1}</span>
                    {dialogueLines.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDialogueLines((prev) => prev.filter((l) => l.id !== line.id))
                        }
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="text"
                  value={line.text}
                  placeholder="Enter dialogue line..."
                  onChange={(e) =>
                    setDialogueLines((prev) =>
                      prev.map((l) => (l.id === line.id ? { ...l, text: e.target.value } : l))
                    )
                  }
                  className="h-7 rounded border border-slate-800 bg-[#070B14] px-2 text-xs text-slate-100 focus:border-[#58C4DD] focus:outline-none"
                />
              </div>
            ))}
          </div>

          <label className="flex cursor-pointer items-center justify-between text-xs text-slate-300">
            <span>Auto CameraFocus on active speaker</span>
            <input
              type="checkbox"
              checked={autoCameraFocus}
              onChange={(e) => setAutoCameraFocus(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[#58C4DD]"
            />
          </label>

          <button
            type="button"
            onClick={handleBuildDialogueScene}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#58C4DD] px-3 text-xs font-semibold text-slate-950 transition-colors hover:bg-[#7AD4E8]"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Generate Dialogue Scene</span>
          </button>
        </div>
      )}
    </div>
  );
};
