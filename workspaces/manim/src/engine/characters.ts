/**
 * Animated Articulated Characters, Stick Figures, Broadcast Lower-Thirds,
 * Whiteboard Sketch Pen Hand, and Live Presenter PiP Video Overlay.
 */

import { hexToRgba } from './colors';
import { Vec2 } from './geometry';
import { RenderContext, worldToCanvas } from './renderer';

export type CharacterAction =
  | 'idle'
  | 'wave'
  | 'walk'
  | 'point'
  | 'present'
  | 'celebrate'
  | 'think'
  | 'typing';

export type CharacterExpression = 'happy' | 'talking' | 'thinking' | 'excited' | 'neutral';

export interface StickFigureOptions {
  pos: Vec2;
  color: string;
  scaleFactor: number;
  opacity: number;
  progress: number;
  action: CharacterAction;
  expression: CharacterExpression;
  facing: 'right' | 'left';
  speech?: string;
  thought?: string;
  label?: string;
}

export interface CharacterAvatarOptions extends StickFigureOptions {
  shirtColor?: string;
  skinColor?: string;
  hairColor?: string;
  accessory?: 'none' | 'glasses' | 'headset' | 'laptop';
}

export interface LowerThirdOptions {
  name: string;
  role: string;
  pos: Vec2;
  color: string;
  opacity: number;
  progress: number;
  scaleFactor: number;
}

export interface PresenterOverlayOptions {
  mediaEl: HTMLVideoElement | HTMLImageElement | null;
  shape: 'circle' | 'rounded' | 'card';
  corner: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  sizeFraction: number; // 0.14..0.34 of stage height
  accentColor: string;
  label?: string;
  mirrored?: boolean;
}

function easeOutBack(x: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const t = Math.max(0, Math.min(1, x));
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  accent: string,
  isThought: boolean,
  isLight: boolean,
  scale: number,
  popProgress: number
): void {
  if (!text.trim() || popProgress <= 0.02) return;
  const s = easeOutBack(Math.min(1, popProgress));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  const fontSize = Math.max(11, Math.round(scale * 0.2));
  ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;

  // Wrap text to max ~220px
  const maxW = Math.max(140, scale * 3.1);
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);

  const lineH = fontSize * 1.32;
  const measuredW = Math.max(...lines.map((l) => ctx.measureText(l).width), 48);
  const padX = 14;
  const padY = 10;
  const bw = measuredW + padX * 2;
  const bh = lines.length * lineH + padY * 2;

  const bx = -bw * 0.28;
  const by = -bh - 18;

  ctx.shadowColor = isLight ? 'rgba(15,23,42,0.14)' : 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;

  ctx.fillStyle = isLight ? '#FFFFFF' : 'rgba(15, 23, 42, 0.94)';
  ctx.strokeStyle = isLight ? '#0F172A' : hexToRgba(accent, 0.78);
  ctx.lineWidth = isLight ? 2 : 1.75;

  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, isThought ? 18 : 12);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.stroke();

  // Tail or thought dots
  if (isThought) {
    ctx.beginPath();
    ctx.arc(0, -10, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-6, -2, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-2, by + bh);
    ctx.lineTo(-10, by + bh + 12);
    ctx.lineTo(10, by + bh);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = isLight ? '#0F172A' : '#F8FAFC';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  lines.forEach((line, idx) => {
    ctx.fillText(line, bx + padX, by + padY + idx * lineH);
  });

  ctx.restore();
}

interface SkeletalPose {
  headBob: number;
  headTilt: number;
  bodyLean: number;
  // angles in radians relative to downward vertical (0 = straight down, + = forward/right)
  lShoulder: number;
  lElbow: number;
  rShoulder: number;
  rElbow: number;
  lHip: number;
  lKnee: number;
  rHip: number;
  rKnee: number;
}

function computeSkeletalPose(action: CharacterAction, t: number): SkeletalPose {
  const breath = Math.sin(t * 2.4) * 0.03;

  switch (action) {
    case 'wave':
      return {
        headBob: Math.sin(t * 4) * 0.04,
        headTilt: Math.sin(t * 2.5) * 0.1,
        bodyLean: -0.04,
        lShoulder: -0.25 + Math.sin(t * 2.2) * 0.06,
        lElbow: 0.18,
        rShoulder: 2.35 + Math.sin(t * 7.5) * 0.22,
        rElbow: 0.55 + Math.sin(t * 7.5 - 0.6) * 0.45,
        lHip: -0.14,
        lKnee: 0.05,
        rHip: 0.14,
        rKnee: -0.05,
      };
    case 'walk': {
      const cyc = t * 5.2;
      const stride = Math.sin(cyc);
      return {
        headBob: Math.abs(Math.sin(cyc)) * 0.09,
        headTilt: 0.04,
        bodyLean: 0.1,
        lShoulder: -stride * 0.58,
        lElbow: 0.35 + Math.max(0, -stride) * 0.3,
        rShoulder: stride * 0.58,
        rElbow: 0.35 + Math.max(0, stride) * 0.3,
        lHip: stride * 0.52,
        lKnee: -Math.max(0, -Math.cos(cyc)) * 0.72,
        rHip: -stride * 0.52,
        rKnee: -Math.max(0, Math.cos(cyc)) * 0.72,
      };
    }
    case 'point':
      return {
        headBob: breath,
        headTilt: -0.06,
        bodyLean: 0.08,
        lShoulder: -0.28,
        lElbow: 0.4,
        rShoulder: 1.52 + Math.sin(t * 3.5) * 0.08,
        rElbow: 0.06,
        lHip: -0.18,
        lKnee: 0.08,
        rHip: 0.2,
        rKnee: -0.06,
      };
    case 'present':
      return {
        headBob: Math.sin(t * 3.2) * 0.035,
        headTilt: Math.sin(t * 1.9) * 0.08,
        bodyLean: 0.03,
        lShoulder: -0.45 + Math.sin(t * 2.6) * 0.14,
        lElbow: 0.85,
        rShoulder: 1.15 + Math.sin(t * 3.1) * 0.22,
        rElbow: 0.45 + Math.cos(t * 3.1) * 0.15,
        lHip: -0.15,
        lKnee: 0.04,
        rHip: 0.16,
        rKnee: -0.04,
      };
    case 'celebrate': {
      const jump = Math.abs(Math.sin(t * 6.2));
      return {
        headBob: jump * 0.28,
        headTilt: Math.sin(t * 6.2) * 0.12,
        bodyLean: 0,
        lShoulder: -2.45 - Math.sin(t * 8) * 0.25,
        lElbow: -0.35,
        rShoulder: 2.45 + Math.sin(t * 8) * 0.25,
        rElbow: 0.35,
        lHip: -0.24 - jump * 0.18,
        lKnee: -jump * 0.35,
        rHip: 0.24 + jump * 0.18,
        rKnee: -jump * 0.35,
      };
    }
    case 'think':
      return {
        headBob: breath * 0.6,
        headTilt: 0.18 + Math.sin(t * 1.4) * 0.05,
        bodyLean: -0.04,
        lShoulder: -0.3,
        lElbow: 0.95,
        rShoulder: 0.72,
        rElbow: 1.85 + Math.sin(t * 2.2) * 0.08,
        lHip: -0.14,
        lKnee: 0.04,
        rHip: 0.14,
        rKnee: -0.04,
      };
    case 'typing':
      return {
        headBob: Math.sin(t * 8) * 0.02,
        headTilt: 0.22,
        bodyLean: 0.14,
        lShoulder: 0.72 + Math.sin(t * 12) * 0.07,
        lElbow: 0.9 + Math.cos(t * 14) * 0.12,
        rShoulder: 0.8 + Math.cos(t * 13) * 0.07,
        rElbow: 0.85 + Math.sin(t * 15) * 0.12,
        lHip: -0.14,
        lKnee: 0.05,
        rHip: 0.14,
        rKnee: -0.05,
      };
    default:
      return {
        headBob: breath,
        headTilt: Math.sin(t * 1.3) * 0.04,
        bodyLean: Math.sin(t * 1.1) * 0.02,
        lShoulder: -0.22 + Math.sin(t * 2.0) * 0.05,
        lElbow: 0.15,
        rShoulder: 0.22 - Math.sin(t * 2.0) * 0.05,
        rElbow: 0.15,
        lHip: -0.15,
        lKnee: 0.04,
        rHip: 0.15,
        rKnee: -0.04,
      };
  }
}

function drawFaceExpression(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  headR: number,
  strokeColor: string,
  expression: CharacterExpression,
  timeSec: number,
  isTalkingOverride: boolean
): void {
  // Periodic realistic blink
  const blinkCycle = timeSec % 3.8;
  const isBlinking = blinkCycle > 3.65;
  const eyeY = hy - headR * 0.12;
  const eyeSpacing = headR * 0.34;
  const eyeR = Math.max(1.5, headR * 0.11);

  ctx.fillStyle = strokeColor;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(1.5, headR * 0.1);
  ctx.lineCap = 'round';

  for (const dx of [-eyeSpacing * 0.55, eyeSpacing * 0.85]) {
    if (isBlinking) {
      ctx.beginPath();
      ctx.moveTo(hx + dx - eyeR, eyeY);
      ctx.lineTo(hx + dx + eyeR, eyeY);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(hx + dx, eyeY, eyeR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Mouth
  const my = hy + headR * 0.28;
  const mx = hx + headR * 0.15;
  const talkActive = expression === 'talking' || isTalkingOverride;

  if (talkActive) {
    const openH = Math.max(2, headR * (0.1 + 0.16 * Math.abs(Math.sin(timeSec * 11.5))));
    ctx.beginPath();
    ctx.ellipse(mx, my, headR * 0.22, openH, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expression === 'excited' || expression === 'happy') {
    ctx.beginPath();
    ctx.arc(mx, my - headR * 0.06, headR * 0.26, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (expression === 'thinking') {
    ctx.beginPath();
    ctx.moveTo(mx - headR * 0.18, my + 1);
    ctx.quadraticCurveTo(mx, my - headR * 0.08, mx + headR * 0.2, my + 1);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(mx - headR * 0.2, my);
    ctx.lineTo(mx + headR * 0.2, my);
    ctx.stroke();
  }
}

export function drawStickFigure(rc: RenderContext, opts: StickFigureOptions): void {
  if (opts.opacity <= 0.001) return;
  const { ctx, scale, style, timeSec } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const renderStyle = style?.renderStyle ?? 'motion-pro';
  const isLight = Boolean(style?.isLightTheme || renderStyle === 'whiteboard');
  const isChalk = renderStyle === 'chalkboard';
  const isWhiteboard = renderStyle === 'whiteboard';

  const unit = scale * opts.scaleFactor;
  const pose = computeSkeletalPose(opts.action, timeSec);
  const p = easeOutBack(Math.min(1, opts.progress));
  const dir = opts.facing === 'left' ? -1 : 1;

  const inkColor = isWhiteboard
    ? '#1E293B'
    : isChalk
      ? '#F8FAFC'
      : opts.color;

  ctx.save();
  ctx.globalAlpha = opts.opacity;

  // Soft ground shadow
  ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + unit * 1.25, unit * 0.56 * p, unit * 0.12 * p, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(cx, cy - pose.headBob * unit);
  ctx.scale(dir * p, p);

  const headR = unit * 0.34;
  const neckY = -unit * 0.42;
  const headX = Math.sin(pose.bodyLean) * unit * 0.22;
  const headY = neckY - headR * 1.05;
  const hipX = 0;
  const hipY = unit * 0.34;
  const upperArm = unit * 0.42;
  const lowerArm = unit * 0.38;
  const upperLeg = unit * 0.48;
  const lowerLeg = unit * 0.44;

  const strokeW = Math.max(3, unit * 0.075);
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = strokeW;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (!isLight && !isChalk) {
    ctx.shadowColor = hexToRgba(inkColor, 0.45);
    ctx.shadowBlur = 12;
  }

  const drawLimb = (
    sx: number,
    sy: number,
    a1: number,
    l1: number,
    a2: number,
    l2: number
  ) => {
    const jx = sx + Math.sin(a1) * l1;
    const jy = sy + Math.cos(a1) * l1;
    const ex = jx + Math.sin(a1 + a2) * l2;
    const ey = jy + Math.cos(a1 + a2) * l2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(jx, jy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    // Subtle joint dot
    ctx.beginPath();
    ctx.arc(ex, ey, strokeW * 0.48, 0, Math.PI * 2);
    ctx.fillStyle = inkColor;
    ctx.fill();
  };

  // Back arm & back leg
  ctx.globalAlpha = opts.opacity * 0.72;
  drawLimb(headX * 0.65, neckY + unit * 0.08, pose.lShoulder, upperArm, pose.lElbow, lowerArm);
  drawLimb(hipX, hipY, pose.lHip, upperLeg, pose.lKnee, lowerLeg);

  // Spine
  ctx.globalAlpha = opts.opacity;
  ctx.beginPath();
  ctx.moveTo(headX * 0.7, neckY);
  ctx.quadraticCurveTo(headX * 0.3, (neckY + hipY) / 2, hipX, hipY);
  ctx.stroke();

  // Front arm & front leg
  drawLimb(headX * 0.65, neckY + unit * 0.08, pose.rShoulder, upperArm, pose.rElbow, lowerArm);
  drawLimb(hipX, hipY, pose.rHip, upperLeg, pose.rKnee, lowerLeg);

  // Head circle
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(pose.headTilt);
  ctx.fillStyle = isWhiteboard ? '#FFFDF7' : isChalk ? '#1E332B' : '#0B1222';
  ctx.beginPath();
  ctx.arc(0, 0, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  drawFaceExpression(
    ctx,
    0,
    0,
    headR,
    inkColor,
    opts.expression,
    timeSec,
    Boolean(opts.speech)
  );
  ctx.restore();

  ctx.restore();

  // Optional speech / thought bubble
  if (opts.speech || opts.thought) {
    drawSpeechBubble(
      ctx,
      cx + dir * unit * 0.55,
      cy - unit * 1.18,
      opts.speech || opts.thought || '',
      opts.color,
      Boolean(opts.thought && !opts.speech),
      isLight,
      scale,
      Math.max(0, (opts.progress - 0.35) / 0.65)
    );
  }

  // Optional nameplate label beneath feet
  if (opts.label) {
    ctx.font = `600 ${Math.max(11, Math.round(unit * 0.21))}px ${style?.bodyFont ?? '"Plus Jakarta Sans", sans-serif'}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = isLight ? '#334155' : '#CBD5E1';
    ctx.fillText(opts.label, cx, cy + unit * 1.38);
  }

  ctx.restore();
}

export function drawCharacterAvatar(rc: RenderContext, opts: CharacterAvatarOptions): void {
  if (opts.opacity <= 0.001) return;
  const { ctx, scale, style, timeSec } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const renderStyle = style?.renderStyle ?? 'motion-pro';
  const isLight = Boolean(style?.isLightTheme || renderStyle === 'whiteboard');

  const unit = scale * opts.scaleFactor;
  const pose = computeSkeletalPose(opts.action, timeSec);
  const p = easeOutBack(Math.min(1, opts.progress));
  const dir = opts.facing === 'left' ? -1 : 1;

  const jacket = opts.shirtColor || opts.color || '#58C4DD';
  const skin = opts.skinColor || '#F2C6A0';
  const hair = opts.hairColor || '#1E293B';
  const pants = '#1E293B';

  ctx.save();
  ctx.globalAlpha = opts.opacity;

  // Ground shadow
  ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + unit * 1.3, unit * 0.65 * p, unit * 0.14 * p, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(cx, cy - pose.headBob * unit);
  ctx.scale(dir * p, p);

  const headR = unit * 0.36;
  const shoulderY = -unit * 0.36;
  const hipY = unit * 0.38;
  const upperArm = unit * 0.42;
  const lowerArm = unit * 0.36;
  const upperLeg = unit * 0.46;
  const lowerLeg = unit * 0.42;
  const limbW = Math.max(6, unit * 0.15);

  const drawStylizedLeg = (a1: number, a2: number, shade: string) => {
    const kx = Math.sin(a1) * upperLeg;
    const ky = hipY + Math.cos(a1) * upperLeg;
    const fx = kx + Math.sin(a1 + a2) * lowerLeg;
    const fy = ky + Math.cos(a1 + a2) * lowerLeg;
    ctx.strokeStyle = shade;
    ctx.lineWidth = limbW * 1.05;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, hipY);
    ctx.lineTo(kx, ky);
    ctx.lineTo(fx, fy);
    ctx.stroke();

    // Shoe
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.ellipse(fx + unit * 0.08, fy + unit * 0.04, unit * 0.14, unit * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  const drawStylizedArm = (sx: number, a1: number, a2: number, sleeveColor: string) => {
    const ex = sx + Math.sin(a1) * upperArm;
    const ey = shoulderY + unit * 0.08 + Math.cos(a1) * upperArm;
    const hx = ex + Math.sin(a1 + a2) * lowerArm;
    const hy = ey + Math.cos(a1 + a2) * lowerArm;

    ctx.strokeStyle = sleeveColor;
    ctx.lineWidth = limbW * 0.9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, shoulderY + unit * 0.08);
    ctx.lineTo(ex, ey);
    ctx.lineTo(hx, hy);
    ctx.stroke();

    // Hand
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(hx, hy, limbW * 0.55, 0, Math.PI * 2);
    ctx.fill();
  };

  // Back leg & back arm
  drawStylizedLeg(pose.lHip, pose.lKnee, '#0F172A');
  drawStylizedArm(-unit * 0.16, pose.lShoulder, pose.lElbow, hexToRgba(jacket, 0.72));

  // Front leg
  drawStylizedLeg(pose.rHip, pose.rKnee, pants);

  // Shaded Torso / Hoodie
  const torsoGrad = ctx.createLinearGradient(-unit * 0.3, shoulderY, unit * 0.35, hipY);
  torsoGrad.addColorStop(0, jacket);
  torsoGrad.addColorStop(1, hexToRgba(jacket, 0.75));
  ctx.fillStyle = torsoGrad;
  ctx.beginPath();
  ctx.roundRect(-unit * 0.3, shoulderY, unit * 0.6, hipY - shoulderY + unit * 0.08, [
    unit * 0.22,
    unit * 0.22,
    unit * 0.12,
    unit * 0.12,
  ]);
  ctx.fill();

  // Collar / Shirt highlight detail
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, shoulderY + unit * 0.06, unit * 0.14, unit * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();

  // Neck
  ctx.fillStyle = skin;
  ctx.fillRect(-unit * 0.08, shoulderY - unit * 0.14, unit * 0.16, unit * 0.2);

  // Head + Hair + Face + Accessories
  ctx.save();
  ctx.translate(Math.sin(pose.bodyLean) * unit * 0.16, shoulderY - headR * 1.15);
  ctx.rotate(pose.headTilt);

  // Head silhouette
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, 0, headR, 0, Math.PI * 2);
  ctx.fill();

  // Stylized swept hair cap
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(-headR * 0.06, -headR * 0.15, headR * 1.03, Math.PI * 0.95, Math.PI * 2.08);
  ctx.quadraticCurveTo(headR * 0.35, -headR * 0.38, -headR * 0.95, -headR * 0.12);
  ctx.closePath();
  ctx.fill();

  // Expressive face
  drawFaceExpression(
    ctx,
    0,
    headR * 0.06,
    headR,
    '#0F172A',
    opts.expression,
    timeSec,
    Boolean(opts.speech)
  );

  // Optional Glasses / Headset
  if (opts.accessory === 'glasses') {
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = Math.max(1.8, headR * 0.08);
    ctx.strokeRect(-headR * 0.34, -headR * 0.22, headR * 0.32, headR * 0.24);
    ctx.strokeRect(headR * 0.12, -headR * 0.22, headR * 0.32, headR * 0.24);
    ctx.beginPath();
    ctx.moveTo(-headR * 0.02, -headR * 0.1);
    ctx.lineTo(headR * 0.12, -headR * 0.1);
    ctx.stroke();
  } else if (opts.accessory === 'headset') {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = Math.max(2.2, headR * 0.1);
    ctx.beginPath();
    ctx.arc(0, 0, headR * 1.08, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(-headR * 0.95, 0, headR * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Front arm
  drawStylizedArm(unit * 0.16, pose.rShoulder, pose.rElbow, jacket);

  // Optional floating mini laptop when typing
  if (opts.action === 'typing' || opts.accessory === 'laptop') {
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(unit * 0.34, unit * 0.05, unit * 0.56, unit * 0.08, 3);
    ctx.fill();
    ctx.fillStyle = '#58C4DD';
    ctx.beginPath();
    ctx.moveTo(unit * 0.72, unit * 0.05);
    ctx.lineTo(unit * 0.88, -unit * 0.32);
    ctx.lineTo(unit * 0.82, -unit * 0.34);
    ctx.lineTo(unit * 0.66, unit * 0.05);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();

  // Speech / thought bubble
  if (opts.speech || opts.thought) {
    drawSpeechBubble(
      ctx,
      cx + dir * unit * 0.6,
      cy - unit * 1.25,
      opts.speech || opts.thought || '',
      jacket,
      Boolean(opts.thought && !opts.speech),
      isLight,
      scale,
      Math.max(0, (opts.progress - 0.3) / 0.7)
    );
  }

  if (opts.label) {
    ctx.font = `600 ${Math.max(11, Math.round(unit * 0.21))}px ${style?.bodyFont ?? '"Plus Jakarta Sans", sans-serif'}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = isLight ? '#334155' : '#CBD5E1';
    ctx.fillText(opts.label, cx, cy + unit * 1.42);
  }

  ctx.restore();
}

/**
 * Broadcast Lower-Third Title Bar (for presenters, speakers, chapter intros)
 */
export function drawLowerThird(rc: RenderContext, opts: LowerThirdOptions): void {
  if (opts.opacity <= 0.001) return;
  const { ctx, scale, style } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const isLight = Boolean(style?.isLightTheme || style?.renderStyle === 'whiteboard');
  const p = easeOutBack(Math.min(1, opts.progress));

  const w = scale * 5.2 * opts.scaleFactor;
  const h = scale * 1.05 * opts.scaleFactor;
  const left = cx - w / 2 - (1 - Math.min(1, opts.progress)) * scale * 1.6;
  const top = cy - h / 2;

  ctx.save();
  ctx.globalAlpha = opts.opacity * Math.min(1, opts.progress * 1.4);

  // Glass backing card
  ctx.shadowColor = isLight ? 'rgba(15,23,42,0.16)' : 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = isLight ? 'rgba(255,255,255,0.94)' : 'rgba(10, 15, 28, 0.9)';
  ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.14)' : hexToRgba(opts.color, 0.45);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(left, top, w, h, 10);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.stroke();

  // Animated Left Accent Ribbon
  const ribbonW = Math.max(6, h * 0.11);
  ctx.fillStyle = opts.color;
  ctx.beginPath();
  ctx.roundRect(left, top, ribbonW, h * Math.min(1, p), [10, 0, 0, 10]);
  ctx.fill();

  // Name
  const nameFont = Math.max(14, Math.round(h * 0.34));
  ctx.font = `700 ${nameFont}px ${style?.headingFont ?? '"Bricolage Grotesque", sans-serif'}`;
  ctx.fillStyle = isLight ? '#0F172A' : '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(opts.name, left + ribbonW + 16, top + h * 0.36, w - ribbonW - 28);

  // Role / Subtitle
  const roleFont = Math.max(11, Math.round(h * 0.22));
  ctx.font = `600 ${roleFont}px ${style?.bodyFont ?? '"Plus Jakarta Sans", sans-serif'}`;
  ctx.fillStyle = opts.color;
  ctx.fillText(opts.role, left + ribbonW + 16, top + h * 0.72, w - ribbonW - 28);

  ctx.restore();
}

/**
 * Stylized Whiteboard Marker & Hand drawn right at the active stroke tip
 */
export function drawSketchHand(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  inkColor: string,
  scale: number
): void {
  const s = Math.max(0.55, Math.min(1.3, scale / 88));
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.scale(s, s);

  // Soft shadow on paper
  ctx.shadowColor = 'rgba(15, 23, 42, 0.24)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetX = 6;
  ctx.shadowOffsetY = 10;

  // Marker nib
  ctx.fillStyle = inkColor;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(10, -4);
  ctx.lineTo(6, -12);
  ctx.closePath();
  ctx.fill();

  // Marker barrel angled up-right
  ctx.save();
  ctx.rotate(-0.62);
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(8, -7, 86, 15, 4);
  ctx.fill();

  // Accent color cap band
  ctx.fillStyle = inkColor;
  ctx.fillRect(14, -7, 14, 15);
  ctx.restore();

  // Clean illustrated hand gripping the marker
  ctx.fillStyle = '#F3C6A5';
  ctx.strokeStyle = '#C9936D';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(38, -10, 26, 18, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Thumb wrap
  ctx.beginPath();
  ctx.ellipse(26, -2, 13, 7, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Sleeve cuff
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(56, -24, 34, 34, 8);
  ctx.fill();

  ctx.restore();
}

/**
 * Live Presenter Picture-in-Picture Overlay (Webcam stream, uploaded Video, or Portrait Image)
 * Rendered directly into the 2D canvas so it exports into WebM videos!
 */
export function drawPresenterOverlay(rc: RenderContext, opts: PresenterOverlayOptions): void {
  const el = opts.mediaEl;
  if (!el) return;

  const isVideo = el instanceof HTMLVideoElement;
  if (isVideo && el.readyState < 2) return;
  if (!isVideo && (!el.complete || el.naturalWidth === 0)) return;

  const { ctx, width, height } = rc;
  const srcW = isVideo ? el.videoWidth || 640 : el.naturalWidth;
  const srcH = isVideo ? el.videoHeight || 480 : el.naturalHeight;

  const baseSize = Math.round(Math.min(width, height) * opts.sizeFraction);
  const boxW = opts.shape === 'card' ? Math.round(baseSize * 1.38) : baseSize;
  const boxH = baseSize;
  const margin = Math.round(Math.min(width, height) * 0.04);

  const x = opts.corner.includes('right') ? width - margin - boxW : margin;
  const y = opts.corner.includes('bottom') ? height - margin - boxH : margin;
  const radius = opts.shape === 'circle' ? Math.min(boxW, boxH) / 2 : 18;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;

  // Clip container shape
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, radius);
  ctx.fillStyle = '#090D16';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, radius);
  ctx.clip();

  // Center-crop cover draw
  const scaleCover = Math.max(boxW / srcW, boxH / srcH);
  const drawW = srcW * scaleCover;
  const drawH = srcH * scaleCover;
  const dx = x + (boxW - drawW) / 2;
  const dy = y + (boxH - drawH) / 2;

  if (opts.mirrored) {
    ctx.translate(x + boxW, y);
    ctx.scale(-1, 1);
    ctx.drawImage(el, (boxW - drawW) / 2, (boxH - drawH) / 2, drawW, drawH);
  } else {
    ctx.drawImage(el, dx, dy, drawW, drawH);
  }
  ctx.restore();

  // Crisp glowing ring border
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, radius);
  ctx.strokeStyle = opts.accentColor;
  ctx.lineWidth = Math.max(3, baseSize * 0.022);
  ctx.stroke();

  if (opts.label && opts.label.trim()) {
    const lblFont = Math.max(11, Math.round(baseSize * 0.085));
    ctx.font = `600 ${lblFont}px "Plus Jakarta Sans", system-ui, sans-serif`;
    const tw = ctx.measureText(opts.label).width;
    const pillW = tw + 18;
    const pillH = lblFont + 10;
    const px = x + (boxW - pillW) / 2;
    const py = y + boxH - pillH * 0.65;
    ctx.fillStyle = 'rgba(8, 12, 22, 0.88)';
    ctx.strokeStyle = hexToRgba(opts.accentColor, 0.65);
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.label, x + boxW / 2, py + pillH / 2);
  }

  ctx.restore();
}
