/**
 * High-DPI Broadcast Motion Graphics HTML5 Canvas Renderer for Manim Studio.
 * Supports full-fledged motion graphics: volumetric mesh & perspective studio backgrounds,
 * glassmorphic 3D-shaded cards & shapes, kinetic titles, animated bar charts, progress rings,
 * KPI stat cards, illustrated device mockups, server clusters, glowing energy data-flow beams,
 * physics particle bursts, shockwave ripples, live audio spectrum visualizers, comet trails,
 * dynamic camera drift, karaoke-highlighted captions, and cinematic scene transitions.
 */

import { hexToRgba, MANIM_COLORS } from './colors';
import {
  FRAME_HEIGHT,
  FRAME_WIDTH,
  partialPoints,
  PolylineShape,
  TextElement,
  Vec2,
} from './geometry';
import { GlobalStyleConfig, TransitionType } from './stylePresets';
import { drawSketchHand } from './characters';
import { Model3DAction, threeModelEngine } from './threeModelEngine';

export type AspectPreset = '16:9' | '9:16' | '1:1';

export interface AspectConfig {
  id: AspectPreset;
  label: string;
  previewWidth: number;
  previewHeight: number;
  hdWidth: number;
  hdHeight: number;
}

export const ASPECT_PRESETS: Record<AspectPreset, AspectConfig> = {
  '16:9': {
    id: '16:9',
    label: '16:9 Landscape',
    previewWidth: 1280,
    previewHeight: 720,
    hdWidth: 1920,
    hdHeight: 1080,
  },
  '9:16': {
    id: '9:16',
    label: '9:16 Vertical',
    previewWidth: 720,
    previewHeight: 1280,
    hdWidth: 1080,
    hdHeight: 1920,
  },
  '1:1': {
    id: '1:1',
    label: '1:1 Square',
    previewWidth: 960,
    previewHeight: 960,
    hdWidth: 1080,
    hdHeight: 1080,
  },
};

export interface RenderContext {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  scale: number;
  baseScale: number;
  panX: number;
  panY: number;
  style?: GlobalStyleConfig;
  timeSec: number;
}

export function createRenderContext(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  style?: GlobalStyleConfig,
  timeSec = 0
): RenderContext {
  const scaleByHeight = height / FRAME_HEIGHT;
  const scaleByWidth = width / FRAME_WIDTH;
  const baseScale = width >= height ? scaleByHeight : Math.min(scaleByHeight, scaleByWidth * 1.35);

  const effectiveTime =
    style?.renderStyle === 'paper-cutout' ? Math.floor(timeSec * 12) / 12 : timeSec;

  const zoom = style?.cameraZoom ?? 1;
  const driftZoom = style?.cameraDrift ? 1 + Math.sin(effectiveTime * 0.35) * 0.016 : 1;
  const driftX = style?.cameraDrift ? Math.sin(effectiveTime * 0.25) * 0.09 : 0;
  const driftY = style?.cameraDrift ? Math.cos(effectiveTime * 0.22) * 0.055 : 0;

  return {
    ctx,
    width,
    height,
    baseScale,
    scale: baseScale * zoom * driftZoom,
    panX: (style?.cameraPanX ?? 0) + driftX,
    panY: (style?.cameraPanY ?? 0) + driftY,
    style,
    timeSec: effectiveTime,
  };
}

export function worldToCanvas(rc: RenderContext, pt: Vec2): { cx: number; cy: number } {
  return {
    cx: rc.width / 2 + (pt.x - rc.panX) * rc.scale,
    cy: rc.height / 2 - (pt.y - rc.panY) * rc.scale,
  };
}

export function canvasPxToWorld(rc: RenderContext, cx: number, cy: number): Vec2 {
  return {
    x: (cx - rc.width / 2) / rc.scale + rc.panX,
    y: (rc.height / 2 - cy) / rc.scale + rc.panY,
  };
}

function adaptColorForTheme(color: string, style?: GlobalStyleConfig): string {
  if (!style?.isLightTheme) return color;
  const c = color.trim().toUpperCase();
  if (c === '#FFFFFF' || c === '#FFF' || c === 'WHITE' || c === '#ECECEC' || c === '#F1F5F9') {
    return '#0F172A';
  }
  if (c === '#FFFF00' || c === '#F7D96F' || c === '#FFF1B6') {
    return '#B45309';
  }
  if (c === '#9CDCEB' || c === '#C7E9F1') {
    return '#0369A1';
  }
  return color;
}

function easeOutBack(x: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const t = Math.max(0, Math.min(1, x));
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeOutCubic(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - t, 3);
}

export function clearStage(rc: RenderContext, backgroundColor: string): void {
  const { ctx, width, height, style, timeSec } = rc;
  ctx.save();

  const mode = style?.bgMode ?? 'mesh';
  const primary = style?.bgPrimary ?? backgroundColor;
  const secondary = style?.bgSecondary ?? '#151E3B';
  const accent1 = style?.accentPrimary ?? '#58C4DD';
  const accent2 = style?.accentSecondary ?? '#A78BFA';

  if (mode === 'solid') {
    ctx.fillStyle = backgroundColor || primary;
    ctx.fillRect(0, 0, width, height);
  } else if (mode === 'radial') {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      width * 0.05,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.78
    );
    grad.addColorStop(0, secondary);
    grad.addColorStop(1, primary);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (mode === 'aurora') {
    const base = ctx.createLinearGradient(0, 0, 0, height);
    base.addColorStop(0, primary);
    base.addColorStop(1, secondary);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);

    const shift1 = Math.sin(timeSec * 0.35) * width * 0.09;
    const shift2 = Math.cos(timeSec * 0.28) * height * 0.09;

    const g1 = ctx.createRadialGradient(
      width * 0.26 + shift1,
      height * 0.24 + shift2,
      10,
      width * 0.26 + shift1,
      height * 0.24 + shift2,
      width * 0.56
    );
    g1.addColorStop(0, hexToRgba(accent1, 0.22));
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, width, height);

    const g2 = ctx.createRadialGradient(
      width * 0.76 - shift1,
      height * 0.74 - shift2,
      10,
      width * 0.76 - shift1,
      height * 0.74 - shift2,
      width * 0.54
    );
    g2.addColorStop(0, hexToRgba(accent2, 0.2));
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, width, height);
  } else if (mode === 'mesh') {
    // Rich volumetric motion-graphics mesh with soft moving light ribbons & depth glow
    const base = ctx.createRadialGradient(
      width * 0.5,
      height * 0.35,
      width * 0.05,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.85
    );
    base.addColorStop(0, secondary);
    base.addColorStop(1, primary);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);

    const orbs = [
      {
        x: width * (0.22 + 0.07 * Math.sin(timeSec * 0.32)),
        y: height * (0.28 + 0.06 * Math.cos(timeSec * 0.27)),
        r: width * 0.44,
        col: accent1,
        a: 0.17,
      },
      {
        x: width * (0.78 + 0.06 * Math.cos(timeSec * 0.24)),
        y: height * (0.68 + 0.07 * Math.sin(timeSec * 0.31)),
        r: width * 0.46,
        col: accent2,
        a: 0.16,
      },
      {
        x: width * (0.52 + 0.08 * Math.sin(timeSec * 0.19 + 1.2)),
        y: height * (0.14 + 0.04 * Math.cos(timeSec * 0.25)),
        r: width * 0.34,
        col: '#38BDF8',
        a: 0.1,
      },
    ];

    for (const o of orbs) {
      const g = ctx.createRadialGradient(o.x, o.y, 4, o.x, o.y, o.r);
      g.addColorStop(0, hexToRgba(o.col, o.a));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    }

    // Subtle animated silk wave ribbon across stage
    ctx.strokeStyle = hexToRgba(accent1, 0.08);
    ctx.lineWidth = Math.max(1.5, rc.baseScale * 0.02);
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      for (let x = 0; x <= width; x += 24) {
        const nx = x / width;
        const y =
          height * (0.62 + r * 0.08) +
          Math.sin(nx * 5.2 + timeSec * (0.55 + r * 0.14) + r) * (height * 0.045) +
          Math.cos(nx * 2.8 - timeSec * 0.3) * (height * 0.02);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (mode === 'studio-grid') {
    // 3D perspective studio floor grid + horizon atmospheric glow
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, primary);
    grad.addColorStop(0.62, secondary);
    grad.addColorStop(1, primary);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const horizonY = height * 0.64;
    const glow = ctx.createRadialGradient(
      width * 0.5,
      horizonY,
      10,
      width * 0.5,
      horizonY,
      width * 0.58
    );
    glow.addColorStop(0, hexToRgba(accent1, 0.22));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // Perspective floor lines
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizonY, width, height - horizonY);
    ctx.clip();

    ctx.strokeStyle = hexToRgba(accent1, 0.16);
    ctx.lineWidth = 1;
    const cols = 16;
    for (let i = -cols; i <= cols; i++) {
      const topX = width * 0.5 + i * (width * 0.04);
      const botX = width * 0.5 + i * (width * 0.16);
      ctx.beginPath();
      ctx.moveTo(topX, horizonY);
      ctx.lineTo(botX, height);
      ctx.stroke();
    }

    const scroll = (timeSec * 0.45) % 1;
    for (let j = 0; j < 11; j++) {
      const frac = Math.pow((j + scroll) / 11, 2.1);
      const y = horizonY + frac * (height - horizonY);
      ctx.strokeStyle = hexToRgba(accent1, 0.06 + frac * 0.18);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();
  } else if (mode === 'blueprint') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, primary);
    grad.addColorStop(1, secondary);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const spacing = Math.max(28, Math.round(rc.baseScale * 0.6));
    ctx.strokeStyle = hexToRgba(accent1, 0.075);
    ctx.lineWidth = 1;
    for (let x = 0; x <= width; x += spacing) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += spacing) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  } else if (mode === 'paper') {
    // Warm whiteboard / drawing paper surface with ultra-subtle dot grid & grain
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      width * 0.08,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.85
    );
    grad.addColorStop(0, '#FFFDF9');
    grad.addColorStop(1, primary || '#F4F1EA');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Faint storyboard dot grid
    const spacing = Math.max(26, Math.round(rc.baseScale * 0.45));
    ctx.fillStyle = 'rgba(15, 23, 42, 0.07)';
    for (let x = spacing / 2; x < width; x += spacing) {
      for (let y = spacing / 2; y < height; y += spacing) {
        ctx.fillRect(x, y, 1.4, 1.4);
      }
    }

    // Subtle paper edge frame
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.06)';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, width - 28, height - 28);
  } else if (mode === 'chalkboard') {
    // Classic slate-green classroom chalkboard with dusty smudge clouds & wood tray
    const grad = ctx.createRadialGradient(
      width * 0.48,
      height * 0.44,
      width * 0.06,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.8
    );
    grad.addColorStop(0, secondary || '#214034');
    grad.addColorStop(1, primary || '#12261E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Soft eraser dust clouds
    for (let i = 0; i < 6; i++) {
      const cx = width * (0.14 + (i * 0.16) % 0.82);
      const cy = height * (0.2 + ((i * 29) % 60) / 100);
      const r = width * (0.14 + (i % 3) * 0.05);
      const dust = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      dust.addColorStop(0, 'rgba(241, 245, 249, 0.045)');
      dust.addColorStop(1, 'rgba(241, 245, 249, 0)');
      ctx.fillStyle = dust;
      ctx.fillRect(0, 0, width, height);
    }

    // Subtle wooden chalk tray ledge at bottom
    const ledgeH = Math.max(10, height * 0.02);
    const wood = ctx.createLinearGradient(0, height - ledgeH, 0, height);
    wood.addColorStop(0, '#6B4423');
    wood.addColorStop(1, '#3F2612');
    ctx.fillStyle = wood;
    ctx.fillRect(0, height - ledgeH, width, ledgeH);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(0, height - ledgeH, width, 1.5);
  } else if (mode === 'isometric-grid') {
    // Clean 2.5D studio isometric lattice
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.4,
      width * 0.06,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.82
    );
    grad.addColorStop(0, secondary || '#182442');
    grad.addColorStop(1, primary || '#0B1120');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const step = Math.max(42, Math.round(rc.baseScale * 0.72));
    const slope = Math.tan(Math.PI / 6); // 30 degrees
    ctx.strokeStyle = hexToRgba(accent1, 0.11);
    ctx.lineWidth = 1;
    const span = width + height * 2;
    for (let x = -span; x <= span; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + height / slope, height);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x - height / slope, height);
      ctx.stroke();
    }
  } else if (mode === 'halftone') {
    // Comic Book / Pop-Art radial sunburst + Ben-Day halftone dot screen + ink frame
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      width * 0.06,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.78
    );
    grad.addColorStop(0, primary || '#FFF6D1');
    grad.addColorStop(1, secondary || '#FFE38A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle diagonal action sunburst rays
    ctx.save();
    ctx.translate(width * 0.5, height * 0.5);
    const rays = 16;
    const maxR = Math.hypot(width, height);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    for (let i = 0; i < rays; i++) {
      const a0 = (i / rays) * Math.PI * 2 + timeSec * 0.04;
      const a1 = a0 + Math.PI / rays;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a0) * maxR, Math.sin(a0) * maxR);
      ctx.lineTo(Math.cos(a1) * maxR, Math.sin(a1) * maxR);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Ben-Day halftone dots around edges
    const dotStep = Math.max(18, Math.round(rc.baseScale * 0.26));
    ctx.fillStyle = hexToRgba(accent1 || '#EF4444', 0.14);
    for (let x = dotStep / 2; x < width; x += dotStep) {
      for (let y = dotStep / 2; y < height; y += dotStep) {
        const dx = (x - width * 0.5) / (width * 0.5);
        const dy = (y - height * 0.5) / (height * 0.5);
        const dist = Math.hypot(dx, dy);
        const r = Math.max(0.8, Math.min(3.8, dist * 3.1));
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Crisp comic ink panel border
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = Math.max(4, Math.round(rc.baseScale * 0.065));
    ctx.strokeRect(10, 10, width - 20, height - 20);
  } else if (mode === 'synthwave-grid') {
    // 1980s Retro Synthwave horizon with sliced sunset sun + scrolling magenta/cyan laser floor
    const horizonY = height * 0.56;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, primary || '#0E041D');
    skyGrad.addColorStop(0.55, secondary || '#2A0B4A');
    skyGrad.addColorStop(1, '#58115B');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, horizonY);

    // Subtle synthwave starfield in upper sky
    for (let i = 0; i < 42; i++) {
      const sx = ((Math.sin((i + 1) * 412.7) * 0.5 + 0.5) * width);
      const sy = ((Math.cos((i + 1) * 913.3) * 0.5 + 0.5) * (horizonY * 0.78));
      const twinkle = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(timeSec * 2.2 + i));
      ctx.fillStyle = `rgba(255, 255, 255, ${twinkle.toFixed(2)})`;
      ctx.fillRect(sx, sy, 1.8, 1.8);
    }

    // Glowing retro sliced sun sitting on the horizon
    const sunR = Math.min(width, height) * 0.19;
    const sunCx = width * 0.5;
    const sunCy = horizonY - sunR * 0.22;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, horizonY);
    ctx.clip();
    const sunGrad = ctx.createLinearGradient(sunCx, sunCy - sunR, sunCx, sunCy + sunR);
    sunGrad.addColorStop(0, '#FDE047');
    sunGrad.addColorStop(0.5, '#FB7185');
    sunGrad.addColorStop(1, '#C026D3');
    ctx.fillStyle = sunGrad;
    ctx.shadowColor = 'rgba(244, 63, 94, 0.7)';
    ctx.shadowBlur = 32;
    ctx.beginPath();
    ctx.arc(sunCx, sunCy, sunR, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Horizontal sun scan cutouts
    ctx.fillStyle = '#3B0A4B';
    for (let s = 0; s < 6; s++) {
      const sliceY = sunCy + sunR * (0.08 + s * 0.14);
      const sliceH = Math.max(2, (s + 1) * 2.4);
      ctx.fillRect(sunCx - sunR - 4, sliceY, sunR * 2 + 8, sliceH);
    }
    ctx.restore();

    // Lower cyber ground plane
    const groundGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    groundGrad.addColorStop(0, '#22063B');
    groundGrad.addColorStop(1, '#080212');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, horizonY, width, height - horizonY);

    // Glowing horizon laser line
    ctx.strokeStyle = hexToRgba(accent2 || '#F43F5E', 0.85);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(width, horizonY);
    ctx.stroke();

    // Scrolling perspective floor grid
    const floorH = height - horizonY;
    ctx.strokeStyle = hexToRgba(accent1 || '#22D3EE', 0.34);
    ctx.lineWidth = 1.25;
    const speed = (timeSec * 0.55) % 1;
    for (let i = 0; i < 12; i++) {
      const p = Math.pow((i + speed) / 12, 2.15);
      const gy = horizonY + p * floorH;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
      ctx.stroke();
    }
    for (let j = -10; j <= 10; j++) {
      ctx.beginPath();
      ctx.moveTo(width * 0.5 + j * (width * 0.042), horizonY);
      ctx.lineTo(width * 0.5 + j * (width * 0.24), height);
      ctx.stroke();
    }
  } else if (mode === 'craft-paper') {
    // Warm stop-motion layered craft paper & fiber grain
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      width * 0.08,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.85
    );
    grad.addColorStop(0, primary || '#EFE5D3');
    grad.addColorStop(1, secondary || '#DCC9A8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle layered paper corner cutouts for studio tabletop depth
    ctx.save();
    ctx.shadowColor = 'rgba(71, 45, 19, 0.22)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetX = 6;
    ctx.shadowOffsetY = 8;

    ctx.fillStyle = hexToRgba(accent2 || '#0F766E', 0.14);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width * 0.18, 0);
    ctx.lineTo(0, height * 0.24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = hexToRgba(accent1 || '#D97706', 0.15);
    ctx.beginPath();
    ctx.moveTo(width, height);
    ctx.lineTo(width * 0.8, height);
    ctx.lineTo(width, height * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Tactile paper fibers
    ctx.strokeStyle = 'rgba(92, 64, 38, 0.07)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 65; i++) {
      const fx = (Math.sin((i + 1) * 731.1) * 0.5 + 0.5) * width;
      const fy = (Math.cos((i + 1) * 419.7) * 0.5 + 0.5) * height;
      const len = 8 + (i % 5) * 4;
      const ang = (i * 1.9) % Math.PI;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
      ctx.stroke();
    }
  }

  // Soft bokeh + luminous floating micro-particles for continuous motion life
  if (style?.particlesEnabled && style.particleDensity > 0) {
    const count = Math.round(16 + style.particleDensity * 38);
    const tint1 = style.isLightTheme ? '#0F172A' : accent1;
    const tint2 = style.isLightTheme ? '#2563EB' : accent2;
    for (let i = 0; i < count; i++) {
      const seed = (i + 1) * 9301.17;
      const baseX = (Math.sin(seed) * 0.5 + 0.5) * width;
      const baseY = (Math.cos(seed * 1.37) * 0.5 + 0.5) * height;
      const speedX = ((i % 5) - 2) * 7.5;
      const speedY = -8 - (i % 4) * 4.5;
      const px = (((baseX + timeSec * speedX) % width) + width) % width;
      const py = (((baseY + timeSec * speedY) % height) + height) % height;
      const isBokeh = i % 7 === 0;
      const radius = isBokeh ? 6 + (i % 4) * 3.5 : 1.1 + (i % 3) * 0.7;
      const twinkle = isBokeh
        ? 0.045 + 0.03 * Math.sin(timeSec * 0.9 + i)
        : 0.14 + 0.2 * (0.5 + 0.5 * Math.sin(timeSec * 1.6 + i * 2.1));

      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(i % 2 === 0 ? tint1 : tint2, twinkle);
      ctx.fill();
    }
  }

  // Subtle cinematic studio vignette
  const vigAmt = style?.vignetteIntensity ?? 0.35;
  if (vigAmt > 0.02 && !style?.isLightTheme) {
    const vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      Math.min(width, height) * 0.32,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.76
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(2, 4, 10, ${(vigAmt * 0.75).toFixed(2)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.restore();
}

export interface Draw3DModelOptions {
  pos: Vec2;
  modelId: string;
  sizeUnits?: number;
  color?: string;
  orbitSpeed?: number;
  cameraTilt?: number;
  action?: string;
  label?: string;
  progress?: number;
  opacity?: number;
}

export function draw3DModel(rc: RenderContext, opts: Draw3DModelOptions): void {
  const opacity = opts.opacity ?? 1;
  const progress = Math.max(0, Math.min(1, opts.progress ?? 1));
  if (opacity <= 0.01 || progress <= 0.01) return;

  const { ctx, scale, style, timeSec } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const sizePx = Math.max(96, Math.round((opts.sizeUnits ?? 3.4) * scale));
  const renderPx = Math.min(768, Math.max(256, Math.round(sizePx * 1.15)));
  const accent = adaptColorForTheme(opts.color ?? style?.accentPrimary ?? '#58C4DD', style);

  const rawAct = (opts.action ?? 'spin').toLowerCase();
  const safeAction: Model3DAction =
    rawAct === 'float' ||
    rawAct === 'wave' ||
    rawAct === 'walk' ||
    rawAct === 'present' ||
    rawAct === 'celebrate'
      ? rawAct
      : 'spin';

  const webglCanvas = threeModelEngine.renderToCanvas({
    modelId: opts.modelId || 'robot',
    colorHex: accent,
    timeSec,
    progress,
    action: safeAction,
    orbitSpeed: opts.orbitSpeed ?? 0.68,
    cameraTilt: opts.cameraTilt ?? 0.22,
    pixelSize: renderPx,
  });

  const popScale = easeOutBack(Math.min(1, progress * 1.15));
  const drawW = sizePx * popScale;
  const drawH = sizePx * popScale;

  ctx.save();
  ctx.globalAlpha = opacity * Math.min(1, progress * 1.6);

  if (webglCanvas) {
    ctx.drawImage(webglCanvas, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
  } else {
    // Graceful vector cube fallback if WebGL context unavailable
    const r = drawW * 0.28;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - r, cy - r, r * 2, r * 2);
  }

  if (opts.label && progress > 0.35) {
    const labelAlpha = Math.min(1, (progress - 0.35) / 0.45);
    ctx.globalAlpha = opacity * labelAlpha;
    const fontPx = Math.max(12, Math.round(scale * 0.2));
    ctx.font = `600 ${fontPx}px ${style?.bodyFont ?? '"Plus Jakarta Sans", system-ui, sans-serif'}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textW = ctx.measureText(opts.label).width;
    const pillW = textW + fontPx * 1.4;
    const pillH = fontPx * 1.7;
    const ly = cy + drawH * 0.47;

    ctx.fillStyle = style?.isLightTheme ? 'rgba(255,255,255,0.9)' : 'rgba(10, 15, 28, 0.78)';
    ctx.strokeStyle = hexToRgba(accent, 0.55);
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(cx - pillW / 2, ly - pillH / 2, pillW, pillH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = style?.isLightTheme ? '#0F172A' : '#F8FAFC';
    ctx.fillText(opts.label, cx, ly + 0.5);
  }

  ctx.restore();
}


export function drawCoordinateOverlay(rc: RenderContext): void {
  const { ctx, width, height, scale, style } = rc;
  const origin = worldToCanvas(rc, { x: 0, y: 0 });
  const isLight = Boolean(style?.isLightTheme);

  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(148, 163, 184, 0.14)';

  for (let x = -8; x <= 8; x++) {
    const cx = origin.cx + x * scale;
    if (cx < -10 || cx > width + 10) continue;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, height);
    ctx.stroke();
  }

  for (let y = -6; y <= 6; y++) {
    const cy = origin.cy - y * scale;
    if (cy < -10 || cy > height + 10) continue;
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(width, cy);
    ctx.stroke();
  }

  ctx.strokeStyle = isLight ? 'rgba(37, 99, 235, 0.35)' : 'rgba(88, 196, 221, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, origin.cy);
  ctx.lineTo(width, origin.cy);
  ctx.moveTo(origin.cx, 0);
  ctx.lineTo(origin.cx, height);
  ctx.stroke();

  ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.45)' : 'rgba(148, 163, 184, 0.65)';
  ctx.font = `500 ${Math.max(10, Math.round(rc.baseScale * 0.14))}px "IBM Plex Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let x = -6; x <= 6; x += 2) {
    if (x === 0) continue;
    ctx.fillText(String(x), origin.cx + x * scale, origin.cy + 6);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let y = -3; y <= 3; y++) {
    if (y === 0) continue;
    ctx.fillText(String(y), origin.cx + 8, origin.cy - y * scale);
  }
  ctx.restore();
}

export function drawSafeAreaGuides(rc: RenderContext): void {
  const { ctx, width, height, style } = rc;
  const isLight = Boolean(style?.isLightTheme);
  ctx.save();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = isLight ? 'rgba(37, 99, 235, 0.35)' : 'rgba(247, 217, 111, 0.35)';
  ctx.lineWidth = 1.25;
  const mx = width * 0.05;
  const my = height * 0.05;
  ctx.strokeRect(mx, my, width - mx * 2, height - my * 2);

  ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(148, 163, 184, 0.18)';
  ctx.setLineDash([4, 8]);
  for (let i = 1; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo((width * i) / 3, 0);
    ctx.lineTo((width * i) / 3, height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, (height * i) / 3);
    ctx.lineTo(width, (height * i) / 3);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPolyline(
  rc: RenderContext,
  shape: PolylineShape,
  drawProportion = 1
): void {
  const { ctx, scale, style: globalStyle } = rc;
  const prop = Math.max(0, Math.min(1, drawProportion));
  if (prop <= 0.001 || shape.points.length < 2) return;

  const pts = prop < 0.999 ? partialPoints(shape.points, prop, shape.closed) : shape.points;
  if (pts.length < 2) return;

  const { style } = shape;
  const strokeColor = adaptColorForTheme(style.strokeColor, globalStyle);
  const fillColor = adaptColorForTheme(style.fillColor, globalStyle);
  const strokeMult = globalStyle?.strokeScale ?? 1;
  const renderStyle = globalStyle?.renderStyle ?? 'motion-pro';

  // Compute screen bounding box for directional gradient shading
  let minCx = Infinity;
  let maxCx = -Infinity;
  let minCy = Infinity;
  let maxCy = -Infinity;
  const canvasPts = pts.map((p) => {
    const c = worldToCanvas(rc, p);
    if (c.cx < minCx) minCx = c.cx;
    if (c.cx > maxCx) maxCx = c.cx;
    if (c.cy < minCy) minCy = c.cy;
    if (c.cy > maxCy) maxCy = c.cy;
    return c;
  });

  const isWhiteboard = renderStyle === 'whiteboard';
  const isChalkboard = renderStyle === 'chalkboard';
  const isIsometric = renderStyle === 'isometric';
  const isComic = renderStyle === 'comic';
  const isSynthwave = renderStyle === 'synthwave';
  const isPaperCutout = renderStyle === 'paper-cutout';

  // In Isometric 2.5D or Comic Pop-Art mode, render crisp offset depth/ink shadow behind closed shapes
  if ((isIsometric || isComic) && shape.closed && prop > 0.65 && canvasPts.length >= 3) {
    const extrudeX = Math.max(5, scale * (isComic ? 0.085 : 0.11));
    const extrudeY = Math.max(6, scale * (isComic ? 0.095 : 0.13));
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(canvasPts[0].cx + extrudeX, canvasPts[0].cy + extrudeY);
    for (let i = 1; i < canvasPts.length; i++) {
      ctx.lineTo(canvasPts[i].cx + extrudeX, canvasPts[i].cy + extrudeY);
    }
    ctx.closePath();
    if (isComic) {
      ctx.fillStyle = 'rgba(17, 24, 39, 0.92)';
      ctx.fill();
    } else {
      ctx.fillStyle = hexToRgba(fillColor, Math.min(0.45, Math.max(0.2, style.fillOpacity * 0.55)));
      ctx.fill();
      ctx.strokeStyle = hexToRgba(strokeColor, style.strokeOpacity * 0.45);
      ctx.lineWidth = Math.max(1.2, (style.strokeWidth / 2) * 0.85 * (scale / 90));
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.beginPath();
  if (isWhiteboard) {
    // Organic hand-drawn marker wobble (deterministic by vertex index)
    const wobbleAmp = Math.min(1.6, scale * 0.015);
    ctx.moveTo(canvasPts[0].cx, canvasPts[0].cy);
    for (let i = 1; i < canvasPts.length; i++) {
      const jx = Math.sin(i * 12.7 + canvasPts[i].cx * 0.05) * wobbleAmp;
      const jy = Math.cos(i * 19.3 + canvasPts[i].cy * 0.05) * wobbleAmp;
      ctx.lineTo(canvasPts[i].cx + jx, canvasPts[i].cy + jy);
    }
  } else {
    ctx.moveTo(canvasPts[0].cx, canvasPts[0].cy);
    for (let i = 1; i < canvasPts.length; i++) {
      ctx.lineTo(canvasPts[i].cx, canvasPts[i].cy);
    }
  }
  if (shape.closed && prop >= 0.999) {
    ctx.closePath();
  }

  // Auto-enhance closed shapes with rich depth fill
  const autoFill =
    shape.closed &&
    renderStyle !== 'flat-vector' &&
    !isWhiteboard &&
    !isChalkboard &&
    style.fillOpacity <= 0.01 &&
    style.strokeOpacity > 0.2
      ? isComic || isPaperCutout
        ? 0.88
        : renderStyle === 'glass-3d'
          ? 0.16
          : isIsometric
            ? 0.22
            : 0.11
      : isWhiteboard && shape.closed
        ? Math.min(0.22, style.fillOpacity > 0 ? style.fillOpacity * 0.45 : 0.07)
        : isPaperCutout && shape.closed
          ? Math.max(0.85, style.fillOpacity)
          : style.fillOpacity;

  if (isPaperCutout && shape.closed && prop > 0.45) {
    ctx.shadowColor = 'rgba(54, 34, 16, 0.36)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetX = 5;
    ctx.shadowOffsetY = 9;
  } else if ((globalStyle?.shadowIntensity ?? 0) > 0.02 && autoFill > 0.04 && !isWhiteboard && !isComic) {
    ctx.shadowColor = globalStyle?.isLightTheme
      ? `rgba(15, 23, 42, ${(globalStyle.shadowIntensity * 0.2).toFixed(2)})`
      : `rgba(0, 0, 0, ${(globalStyle!.shadowIntensity * 0.72).toFixed(2)})`;
    ctx.shadowBlur = 22 * (globalStyle?.shadowIntensity ?? 0);
    ctx.shadowOffsetY = 9 * (globalStyle?.shadowIntensity ?? 0);
  }

  if (autoFill > 0.001 && prop > 0.45) {
    const fillAlpha = autoFill * Math.min(1, (prop - 0.45) / 0.55);
    if (
      renderStyle !== 'flat-vector' &&
      !isWhiteboard &&
      !isChalkboard &&
      !isComic &&
      !isPaperCutout &&
      maxCy - minCy > 6
    ) {
      const grad = ctx.createLinearGradient(minCx, minCy, maxCx, maxCy);
      grad.addColorStop(0, hexToRgba(fillColor, Math.min(0.95, fillAlpha * 1.45)));
      grad.addColorStop(0.55, hexToRgba(fillColor, fillAlpha * 0.85));
      grad.addColorStop(1, hexToRgba(fillColor, fillAlpha * 0.35));
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = hexToRgba(fillColor, fillAlpha);
    }
    ctx.fill();

    // Subtle glassmorphic inner top sheen on closed shapes
    if (
      shape.closed &&
      (renderStyle === 'glass-3d' || renderStyle === 'motion-pro' || isIsometric) &&
      prop > 0.9
    ) {
      ctx.save();
      ctx.clip();
      const sheen = ctx.createLinearGradient(0, minCy, 0, minCy + (maxCy - minCy) * 0.42);
      sheen.addColorStop(0, globalStyle?.isLightTheme ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.16)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(minCx, minCy, maxCx - minCx, (maxCy - minCy) * 0.42);
      ctx.restore();
    }
  }

  // Luminous vector glow on strokes (suppressed in whiteboard, comic, paper-cutout modes)
  if (
    (globalStyle?.glowIntensity ?? 0) > 0.02 &&
    style.strokeOpacity > 0.05 &&
    !isWhiteboard &&
    !isComic &&
    !isPaperCutout
  ) {
    const glowMul =
      renderStyle === 'neon-cinema' || isSynthwave ? 1.85 : isChalkboard ? 0.55 : 1;
    ctx.shadowColor = hexToRgba(strokeColor, Math.min(1, (globalStyle!.glowIntensity ?? 0) * 0.85 * glowMul));
    ctx.shadowBlur = 16 * (globalStyle!.glowIntensity ?? 0) * glowMul * (scale / 90);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  } else {
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }

  if (style.strokeWidth > 0 && style.strokeOpacity > 0.001) {
    const pxWidth = Math.max(1.2, (style.strokeWidth / 2) * strokeMult * (scale / 90));
    ctx.lineWidth = pxWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (isChalkboard) {
      // Dusty chalk double-pass stroke
      ctx.strokeStyle = hexToRgba(strokeColor, style.strokeOpacity * 0.34);
      ctx.lineWidth = pxWidth * 1.9;
      ctx.stroke();

      ctx.setLineDash([Math.max(2, pxWidth * 1.4), Math.max(0.8, pxWidth * 0.35)]);
      ctx.lineWidth = pxWidth * 0.95;
      ctx.strokeStyle = hexToRgba(strokeColor, style.strokeOpacity * 0.92);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (isWhiteboard) {
      // Bold ink marker stroke with light secondary sketch pass
      ctx.strokeStyle = hexToRgba(strokeColor, style.strokeOpacity * 0.92);
      ctx.lineWidth = pxWidth * 1.15;
      ctx.stroke();
      ctx.save();
      ctx.translate(0.9, -0.7);
      ctx.strokeStyle = hexToRgba(strokeColor, style.strokeOpacity * 0.32);
      ctx.lineWidth = Math.max(1, pxWidth * 0.6);
      ctx.stroke();
      ctx.restore();
    } else if (isComic) {
      // Thick bold black comic ink outline
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = Math.max(3, pxWidth * 1.45);
      ctx.stroke();
    } else if (isPaperCutout) {
      // Crisp white die-cut craft paper trim border
      ctx.strokeStyle = 'rgba(255, 253, 246, 0.96)';
      ctx.lineWidth = Math.max(2.6, pxWidth * 1.55);
      ctx.stroke();
    } else if (isSynthwave) {
      // RGB chromatic aberration split + glowing neon core
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.translate(-2.2, 0);
      ctx.strokeStyle = hexToRgba('#F43F5E', style.strokeOpacity * 0.6);
      ctx.lineWidth = pxWidth;
      ctx.stroke();
      ctx.translate(4.4, 0);
      ctx.strokeStyle = hexToRgba('#22D3EE', style.strokeOpacity * 0.6);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = hexToRgba(strokeColor, style.strokeOpacity);
      ctx.stroke();
    } else {
      ctx.strokeStyle = hexToRgba(strokeColor, style.strokeOpacity);
      ctx.stroke();
    }

    // Crisp bright inner core in Neon Cinema & Synthwave modes
    if ((renderStyle === 'neon-cinema' || isSynthwave) && !globalStyle?.isLightTheme) {
      ctx.shadowBlur = 0;
      ctx.lineWidth = Math.max(1, pxWidth * 0.42);
      ctx.strokeStyle = hexToRgba('#FFFFFF', style.strokeOpacity * 0.7);
      ctx.stroke();
    }
  }

  ctx.restore();

  // Animated whiteboard marker hand following live stroke tip during draw-in
  if (isWhiteboard && prop > 0.03 && prop < 0.97 && canvasPts.length >= 2) {
    const tip = canvasPts[canvasPts.length - 1];
    drawSketchHand(ctx, tip.cx, tip.cy, strokeColor, scale);
  }
}

export function drawDot(
  rc: RenderContext,
  pos: Vec2,
  radiusUnits: number,
  color: string,
  opacity = 1
): void {
  if (opacity <= 0.001) return;
  const { ctx, scale, style } = rc;
  const resolved = adaptColorForTheme(color, style);
  const { cx, cy } = worldToCanvas(rc, pos);
  const r = Math.max(2.5, radiusUnits * scale);

  ctx.save();
  if ((style?.glowIntensity ?? 0) > 0.05) {
    ctx.shadowColor = hexToRgba(resolved, Math.min(1, style!.glowIntensity * 0.9));
    ctx.shadowBlur = 16 * style!.glowIntensity;
  }
  const grad = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r);
  grad.addColorStop(0, hexToRgba('#FFFFFF', opacity * 0.85));
  grad.addColorStop(0.45, hexToRgba(resolved, opacity));
  grad.addColorStop(1, hexToRgba(resolved, opacity * 0.85));
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
}

export function drawCometTrail(
  rc: RenderContext,
  points: Vec2[],
  color: string,
  opacity = 1
): void {
  if (points.length < 2 || opacity <= 0.01) return;
  const { ctx, scale } = rc;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 1; i < points.length; i++) {
    const frac = i / points.length;
    const p0 = worldToCanvas(rc, points[i - 1]);
    const p1 = worldToCanvas(rc, points[i]);
    ctx.strokeStyle = hexToRgba(color, frac * frac * 0.72 * opacity);
    ctx.lineWidth = Math.max(1.5, frac * scale * 0.15);
    ctx.beginPath();
    ctx.moveTo(p0.cx, p0.cy);
    ctx.lineTo(p1.cx, p1.cy);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawTextElement(rc: RenderContext, el: TextElement): void {
  if (el.opacity <= 0.001) return;
  const { ctx, scale, style } = rc;
  const { cx, cy } = worldToCanvas(rc, { x: el.x, y: el.y });
  const pxSize = Math.max(11, el.fontSize * (scale / 90) * 0.78);
  const resolvedColor = adaptColorForTheme(el.color, style);

  ctx.save();
  const isHeading = el.fontSize >= 32;
  const fontFamily = el.isMath
    ? style?.mathFont ?? 'Georgia, "Times New Roman", serif'
    : isHeading
      ? style?.headingFont ?? '"Bricolage Grotesque", "Plus Jakarta Sans", system-ui, sans-serif'
      : style?.bodyFont ?? '"Plus Jakarta Sans", system-ui, sans-serif';

  ctx.font = `${el.isMath ? 'italic ' : ''}${isHeading ? '700' : '500'} ${pxSize}px ${fontFamily}`;
  ctx.textAlign = el.align ?? 'center';
  ctx.textBaseline = 'middle';

  const lines = el.text.split('\n');
  const lineHeight = pxSize * 1.3;
  const totalHeight = lines.length * lineHeight;
  const maxWidth = Math.max(...lines.map((line) => ctx.measureText(line).width), 10);

  const reveal = el.revealProgress ?? 1;
  if (reveal < 0.999) {
    const clipX =
      el.align === 'left' ? cx : el.align === 'right' ? cx - maxWidth : cx - maxWidth / 2;
    ctx.beginPath();
    ctx.rect(
      clipX - 8,
      cy - totalHeight / 2 - pxSize * 0.4,
      (maxWidth + 16) * Math.max(0, reveal),
      totalHeight + pxSize * 0.8
    );
    ctx.clip();
  }

  if ((style?.glowIntensity ?? 0) > 0.08 && (isHeading || el.isMath)) {
    ctx.shadowColor = hexToRgba(resolvedColor, (style!.glowIntensity ?? 0) * 0.52);
    ctx.shadowBlur = 14 * (style!.glowIntensity ?? 0);
  } else if ((style?.shadowIntensity ?? 0) > 0.05 && !style?.isLightTheme) {
    ctx.shadowColor = `rgba(0, 0, 0, ${(style!.shadowIntensity * 0.65).toFixed(2)})`;
    ctx.shadowBlur = 10 * style!.shadowIntensity;
    ctx.shadowOffsetY = 3;
  }

  ctx.fillStyle = hexToRgba(resolvedColor, el.opacity);
  lines.forEach((line, idx) => {
    const yOffset = (idx - (lines.length - 1) / 2) * lineHeight;
    ctx.fillText(line, cx, cy + yOffset);
  });
  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/*  FULL-FLEDGED BROADCAST MOTION GRAPHICS COMPONENT RENDERERS                */
/* -------------------------------------------------------------------------- */

export interface KineticTitleOptions {
  title: string;
  subtitle?: string;
  pos: Vec2;
  color: string;
  opacity: number;
  progress: number;
  scaleFactor: number;
}

export function drawKineticTitle(rc: RenderContext, opts: KineticTitleOptions): void {
  if (opts.opacity <= 0.001) return;
  const { ctx, scale, style } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const col = adaptColorForTheme(opts.color, style);
  const isLight = Boolean(style?.isLightTheme);
  const p = Math.max(0, Math.min(1, opts.progress));
  const titleSize = Math.max(20, 46 * (scale / 90) * opts.scaleFactor);
  const subSize = Math.max(12, 20 * (scale / 90) * opts.scaleFactor);

  ctx.save();
  ctx.globalAlpha = opts.opacity;

  // Ambient halo behind kinetic title
  if (!isLight) {
    const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, titleSize * 5.2);
    halo.addColorStop(0, hexToRgba(col, 0.2 * p));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(cx - titleSize * 6, cy - titleSize * 3, titleSize * 12, titleSize * 6);
  }

  // Word-by-word staggered spring reveal
  const words = opts.title.split(/\s+/).filter(Boolean);
  ctx.font = `700 ${titleSize}px ${style?.headingFont ?? '"Bricolage Grotesque", sans-serif'}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const spaceW = ctx.measureText(' ').width;
  const wordWidths = words.map((w) => ctx.measureText(w).width);
  const totalW = wordWidths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, words.length - 1);

  let cursorX = cx - totalW / 2;
  const baseY = opts.subtitle ? cy - subSize * 0.72 : cy;

  words.forEach((word, i) => {
    const delay = words.length > 1 ? (i / words.length) * 0.42 : 0;
    const localP = Math.max(0, Math.min(1, (p - delay) / Math.max(0.25, 1 - delay)));
    const spring = easeOutBack(localP);
    const ySlide = (1 - spring) * (titleSize * 0.55);

    ctx.save();
    ctx.globalAlpha = opts.opacity * Math.min(1, localP * 1.6);
    const wordGrad = ctx.createLinearGradient(cursorX, baseY - titleSize * 0.5, cursorX, baseY + titleSize * 0.5);
    if (i === words.length - 1 && words.length > 1) {
      wordGrad.addColorStop(0, '#FFFFFF');
      wordGrad.addColorStop(1, col);
    } else if (isLight) {
      wordGrad.addColorStop(0, '#0F172A');
      wordGrad.addColorStop(1, '#334155');
    } else {
      wordGrad.addColorStop(0, '#FFFFFF');
      wordGrad.addColorStop(1, '#CBD5E1');
    }
    ctx.fillStyle = wordGrad;
    if (!isLight) {
      ctx.shadowColor = hexToRgba(col, 0.35);
      ctx.shadowBlur = 14;
    }
    ctx.fillText(word, cursorX, baseY + ySlide);
    ctx.restore();

    cursorX += wordWidths[i] + spaceW;
  });

  // Animated luminous accent rule
  const ruleW = Math.min(rc.width * 0.52, Math.max(totalW * 0.62, 160)) * easeOutCubic(p);
  const ruleY = baseY + titleSize * 0.72;
  const ruleGrad = ctx.createLinearGradient(cx - ruleW / 2, ruleY, cx + ruleW / 2, ruleY);
  ruleGrad.addColorStop(0, 'rgba(0,0,0,0)');
  ruleGrad.addColorStop(0.5, col);
  ruleGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ruleGrad;
  ctx.fillRect(cx - ruleW / 2, ruleY, ruleW, Math.max(2.5, scale * 0.032));

  // Subtitle reveal
  if (opts.subtitle) {
    const subP = Math.max(0, Math.min(1, (p - 0.3) / 0.7));
    ctx.save();
    ctx.globalAlpha = opts.opacity * easeOutCubic(subP);
    ctx.font = `500 ${subSize}px ${style?.bodyFont ?? '"Plus Jakarta Sans", sans-serif'}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = isLight ? '#475569' : '#CBD5E1';
    ctx.fillText(opts.subtitle, cx, ruleY + subSize * 1.15 + (1 - easeOutCubic(subP)) * 12);
    ctx.restore();
  }

  ctx.restore();
}

export interface StatCardOptions {
  valueText: string;
  label: string;
  pos: Vec2;
  widthUnits: number;
  heightUnits: number;
  color: string;
  opacity: number;
  progress: number;
  scaleFactor: number;
}

export function drawStatCard(rc: RenderContext, opts: StatCardOptions): void {
  if (opts.opacity <= 0.001) return;
  const { ctx, scale, style } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const col = adaptColorForTheme(opts.color, style);
  const isLight = Boolean(style?.isLightTheme);
  const p = Math.max(0, Math.min(1, opts.progress));

  const w = opts.widthUnits * scale * opts.scaleFactor;
  const h = opts.heightUnits * scale * opts.scaleFactor;
  const left = cx - w / 2;
  const top = cy - h / 2;
  const r = Math.min(18, h * 0.18);

  // Animate numeric prefix/suffix smoothly from 0 -> target
  const numMatch = opts.valueText.match(/^([^\d.-]*)([\d,.]+)(.*)$/);
  let displayVal = opts.valueText;
  if (numMatch) {
    const prefix = numMatch[1];
    const rawNum = parseFloat(numMatch[2].replace(/,/g, ''));
    const suffix = numMatch[3];
    const decimals = numMatch[2].includes('.') ? numMatch[2].split('.')[1].length : 0;
    const cur = rawNum * easeOutCubic(p);
    displayVal = `${prefix}${decimals > 0 ? cur.toFixed(decimals) : Math.round(cur).toLocaleString()}${suffix}`;
  }

  ctx.save();
  ctx.globalAlpha = opts.opacity;

  // Frosted glass card body with drop shadow
  ctx.shadowColor = isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;

  const bgGrad = ctx.createLinearGradient(left, top, left, top + h);
  if (isLight) {
    bgGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    bgGrad.addColorStop(1, 'rgba(241, 245, 249, 0.94)');
  } else {
    bgGrad.addColorStop(0, 'rgba(20, 29, 50, 0.92)');
    bgGrad.addColorStop(1, 'rgba(10, 15, 28, 0.94)');
  }

  ctx.fillStyle = bgGrad;
  ctx.beginPath();
  ctx.roundRect(left, top, w, h, r);
  ctx.fill();

  // Crisp subtle specular border
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = hexToRgba(col, isLight ? 0.35 : 0.45);
  ctx.lineWidth = Math.max(1.5, scale * 0.018);
  ctx.stroke();

  // Subtle top light highlight strip
  const topBarW = w * 0.56 * easeOutCubic(p);
  const topGrad = ctx.createLinearGradient(cx - topBarW / 2, top, cx + topBarW / 2, top);
  topGrad.addColorStop(0, 'rgba(0,0,0,0)');
  topGrad.addColorStop(0.5, col);
  topGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(cx - topBarW / 2, top + 1, topBarW, Math.max(2.5, h * 0.025));

  // Metric Value
  const valSize = Math.max(18, h * 0.36);
  ctx.font = `700 ${valSize}px ${style?.headingFont ?? '"Bricolage Grotesque", sans-serif'}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isLight ? '#0F172A' : '#FFFFFF';
  if (!isLight) {
    ctx.shadowColor = hexToRgba(col, 0.45);
    ctx.shadowBlur = 12;
  }
  ctx.fillText(displayVal, cx, cy - h * 0.11, w * 0.88);

  // Label
  ctx.shadowBlur = 0;
  const lblSize = Math.max(10, h * 0.14);
  ctx.font = `600 ${lblSize}px ${style?.bodyFont ?? '"Plus Jakarta Sans", sans-serif'}`;
  ctx.fillStyle = col;
  ctx.fillText(opts.label, cx, cy + h * 0.24, w * 0.88);

  ctx.restore();
}

export interface BarChartOptions {
  values: number[];
  labels: string[];
  pos: Vec2;
  widthUnits: number;
  heightUnits: number;
  color: string;
  opacity: number;
  progress: number;
  scaleFactor: number;
}

export function drawBarChart(rc: RenderContext, opts: BarChartOptions): void {
  if (opts.opacity <= 0.001 || opts.values.length === 0) return;
  const { ctx, scale, style } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const col = adaptColorForTheme(opts.color, style);
  const accent2 = style?.accentSecondary ?? '#A78BFA';
  const isLight = Boolean(style?.isLightTheme);
  const p = Math.max(0, Math.min(1, opts.progress));

  const w = opts.widthUnits * scale * opts.scaleFactor;
  const h = opts.heightUnits * scale * opts.scaleFactor;
  const left = cx - w / 2;
  const top = cy - h / 2;
  const padX = w * 0.08;
  const padTop = h * 0.14;
  const padBot = h * 0.18;
  const plotW = w - padX * 2;
  const plotH = h - padTop - padBot;

  ctx.save();
  ctx.globalAlpha = opts.opacity;

  // Frosted chart frame
  ctx.fillStyle = isLight ? 'rgba(255,255,255,0.9)' : 'rgba(13, 19, 34, 0.82)';
  ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.12)' : 'rgba(148, 163, 184, 0.2)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(left, top, w, h, 14);
  ctx.fill();
  ctx.stroke();

  // Subtle horizontal reference gridlines
  ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.08)' : 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const gy = top + padTop + (i / 4) * plotH;
    ctx.beginPath();
    ctx.moveTo(left + padX, gy);
    ctx.lineTo(left + w - padX, gy);
    ctx.stroke();
  }

  const maxVal = Math.max(1, ...opts.values);
  const count = opts.values.length;
  const slotW = plotW / count;
  const barW = Math.min(slotW * 0.58, w * 0.16);
  const palette = [col, accent2, '#34D399', '#FBBF24', '#38BDF8', '#F472B6'];

  opts.values.forEach((val, idx) => {
    const delay = (idx / Math.max(1, count)) * 0.35;
    const localP = Math.max(0, Math.min(1, (p - delay) / Math.max(0.25, 1 - delay)));
    const spring = easeOutBack(localP);
    const frac = (val / maxVal) * Math.max(0, Math.min(1.06, spring));
    const barH = Math.max(3, plotH * frac);
    const bx = left + padX + slotW * idx + (slotW - barW) / 2;
    const by = top + padTop + plotH - barH;
    const barColor = palette[idx % palette.length];

    const grad = ctx.createLinearGradient(bx, by, bx, top + padTop + plotH);
    grad.addColorStop(0, barColor);
    grad.addColorStop(1, hexToRgba(barColor, 0.28));

    ctx.save();
    if (!isLight) {
      ctx.shadowColor = hexToRgba(barColor, 0.4);
      ctx.shadowBlur = 14;
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(bx, by, barW, barH, [8, 8, 2, 2]);
    ctx.fill();

    // Top specular highlight
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(bx + 2, by, Math.max(2, barW - 4), 2.5);
    ctx.restore();

    // Counting value above bar
    const fontSize = Math.max(10, Math.round(scale * 0.17));
    ctx.font = `600 ${fontSize}px "IBM Plex Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = isLight ? '#0F172A' : '#F8FAFC';
    ctx.fillText(String(Math.round(val * easeOutCubic(localP))), bx + barW / 2, by - 6);

    // Label below bar
    const lbl = opts.labels[idx] ?? `Item ${idx + 1}`;
    ctx.font = `500 ${Math.max(10, Math.round(scale * 0.16))}px ${style?.bodyFont ?? '"Plus Jakarta Sans", sans-serif'}`;
    ctx.textBaseline = 'top';
    ctx.fillStyle = isLight ? '#475569' : '#94A3B8';
    ctx.fillText(lbl, bx + barW / 2, top + padTop + plotH + 8, slotW * 0.95);
  });

  ctx.restore();
}

export interface ProgressRingOptions {
  value01: number;
  label: string;
  pos: Vec2;
  radiusUnits: number;
  color: string;
  opacity: number;
  progress: number;
  scaleFactor: number;
}

export function drawProgressRing(rc: RenderContext, opts: ProgressRingOptions): void {
  if (opts.opacity <= 0.001) return;
  const { ctx, scale, style } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const col = adaptColorForTheme(opts.color, style);
  const isLight = Boolean(style?.isLightTheme);
  const p = easeOutCubic(Math.max(0, Math.min(1, opts.progress)));
  const r = opts.radiusUnits * scale * opts.scaleFactor;
  const thickness = Math.max(8, r * 0.17);
  const currentVal = Math.max(0, Math.min(1, opts.value01)) * p;

  ctx.save();
  ctx.globalAlpha = opts.opacity;

  // Inner frosted disc
  ctx.beginPath();
  ctx.arc(cx, cy, r - thickness * 0.55, 0, Math.PI * 2);
  ctx.fillStyle = isLight ? 'rgba(255,255,255,0.86)' : 'rgba(13, 19, 34, 0.78)';
  ctx.fill();

  // Background track ring
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = thickness;
  ctx.stroke();

  // Sweeping luminous progress arc
  const startA = -Math.PI / 2;
  const endA = startA + currentVal * Math.PI * 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, startA, endA);
  ctx.strokeStyle = col;
  ctx.lineWidth = thickness;
  ctx.lineCap = 'round';
  if (!isLight) {
    ctx.shadowColor = hexToRgba(col, 0.7);
    ctx.shadowBlur = 18;
  }
  ctx.stroke();

  // Glowing tip bead
  if (currentVal > 0.01) {
    const tx = cx + Math.cos(endA) * r;
    const ty = cy + Math.sin(endA) * r;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(tx, ty, thickness * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }

  // Center percentage readout
  ctx.shadowBlur = 0;
  ctx.font = `700 ${Math.max(16, r * 0.44)}px ${style?.headingFont ?? '"Bricolage Grotesque", sans-serif'}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isLight ? '#0F172A' : '#FFFFFF';
  ctx.fillText(`${Math.round(currentVal * 100)}%`, cx, cy - r * 0.08);

  ctx.font = `600 ${Math.max(10, r * 0.16)}px ${style?.bodyFont ?? '"Plus Jakarta Sans", sans-serif'}`;
  ctx.fillStyle = col;
  ctx.fillText(opts.label, cx, cy + r * 0.28, r * 1.5);

  ctx.restore();
}

export interface DeviceMockupOptions {
  variant: 'laptop' | 'phone' | 'browser';
  label: string;
  pos: Vec2;
  widthUnits: number;
  heightUnits: number;
  color: string;
  opacity: number;
  progress: number;
  scaleFactor: number;
}

export function drawDeviceMockup(rc: RenderContext, opts: DeviceMockupOptions): void {
  if (opts.opacity <= 0.001) return;
  const { ctx, scale, style, timeSec } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const col = adaptColorForTheme(opts.color, style);
  const isLight = Boolean(style?.isLightTheme);
  const p = Math.max(0, Math.min(1, opts.progress));

  const w = opts.widthUnits * scale * opts.scaleFactor;
  const h = opts.heightUnits * scale * opts.scaleFactor;
  const left = cx - w / 2;
  const top = cy - h / 2;

  ctx.save();
  ctx.globalAlpha = opts.opacity;
  ctx.shadowColor = isLight ? 'rgba(15,23,42,0.18)' : 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 12;

  // Outer hardware bezel
  const frameGrad = ctx.createLinearGradient(left, top, left + w, top + h);
  frameGrad.addColorStop(0, '#1E293B');
  frameGrad.addColorStop(1, '#0B101C');
  ctx.fillStyle = frameGrad;
  ctx.strokeStyle = hexToRgba(col, 0.55);
  ctx.lineWidth = Math.max(1.8, scale * 0.022);
  ctx.beginPath();
  ctx.roundRect(left, top, w, h, opts.variant === 'phone' ? 22 : 14);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.stroke();

  // Inner glowing screen
  const pad = Math.max(8, Math.min(w, h) * 0.075);
  const headerH = opts.variant === 'browser' ? Math.max(16, h * 0.13) : Math.max(8, h * 0.05);
  const sx = left + pad;
  const sy = top + pad + headerH;
  const sw = w - pad * 2;
  const sh = h - pad * 2 - headerH;

  const screenGrad = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
  screenGrad.addColorStop(0, '#071122');
  screenGrad.addColorStop(1, '#0F1C34');
  ctx.fillStyle = screenGrad;
  ctx.beginPath();
  ctx.roundRect(sx, sy, sw, sh, 8);
  ctx.fill();

  // Top bezel dots / notch
  if (opts.variant === 'browser') {
    ['#FB7185', '#FBBF24', '#34D399'].forEach((c, i) => {
      ctx.beginPath();
      ctx.arc(left + pad + 8 + i * 14, top + pad + headerH * 0.35, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
    });
  } else {
    ctx.beginPath();
    ctx.arc(cx, top + pad * 0.72, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#38BDF8';
    ctx.fill();
  }

  // Animated Live Video Player UI inside screen (play bars + pulsing wave + live scrubber!)
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(sx, sy, sw, sh, 8);
  ctx.clip();

  // Animated waveform bars inside screen
  const bars = 14;
  const bw = (sw * 0.76) / bars;
  const startBx = sx + sw * 0.12;
  const midBy = sy + sh * 0.44;
  for (let i = 0; i < bars; i++) {
    const wave = 0.25 + 0.75 * Math.abs(Math.sin(timeSec * 3.4 + i * 0.55));
    const bh = sh * 0.34 * wave * p;
    ctx.fillStyle = hexToRgba(col, 0.32 + wave * 0.52);
    ctx.beginPath();
    ctx.roundRect(startBx + i * bw + 2, midBy - bh / 2, Math.max(2, bw - 4), bh, 3);
    ctx.fill();
  }

  // Label badge centered on screen
  ctx.font = `700 ${Math.max(10, Math.round(sh * 0.14))}px ${style?.headingFont ?? '"Bricolage Grotesque", sans-serif'}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(opts.label, cx, sy + sh * 0.44, sw * 0.88);

  // Bottom player scrubber bar
  const barY = sy + sh - Math.max(12, sh * 0.14);
  const trackW = sw * 0.82;
  const trackX = cx - trackW / 2;
  ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.beginPath();
  ctx.roundRect(trackX, barY, trackW, 4, 2);
  ctx.fill();

  const playFrac = ((timeSec * 0.22) % 1) * p;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.roundRect(trackX, barY, trackW * playFrac, 4, 2);
  ctx.fill();

  ctx.restore();

  // Laptop base deck if laptop variant
  if (opts.variant === 'laptop') {
    const deckW = w * 1.18;
    const deckH = Math.max(8, h * 0.065);
    const deckGrad = ctx.createLinearGradient(cx - deckW / 2, top + h, cx + deckW / 2, top + h);
    deckGrad.addColorStop(0, '#334155');
    deckGrad.addColorStop(0.5, '#64748B');
    deckGrad.addColorStop(1, '#334155');
    ctx.fillStyle = deckGrad;
    ctx.beginPath();
    ctx.roundRect(cx - deckW / 2, top + h + 2, deckW, deckH, [2, 2, 10, 10]);
    ctx.fill();
  }

  ctx.restore();
}

export interface ServerClusterOptions {
  label: string;
  nodes: number;
  pos: Vec2;
  widthUnits: number;
  heightUnits: number;
  color: string;
  opacity: number;
  progress: number;
  scaleFactor: number;
}

export function drawServerCluster(rc: RenderContext, opts: ServerClusterOptions): void {
  if (opts.opacity <= 0.001) return;
  const { ctx, scale, style, timeSec } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const col = adaptColorForTheme(opts.color, style);
  const isLight = Boolean(style?.isLightTheme);
  const p = Math.max(0, Math.min(1, opts.progress));

  const w = opts.widthUnits * scale * opts.scaleFactor;
  const h = opts.heightUnits * scale * opts.scaleFactor;
  const left = cx - w / 2;
  const top = cy - h / 2;

  ctx.save();
  ctx.globalAlpha = opts.opacity;
  ctx.shadowColor = isLight ? 'rgba(15,23,42,0.16)' : 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;

  // Rack enclosure
  const rackGrad = ctx.createLinearGradient(left, top, left + w, top + h);
  rackGrad.addColorStop(0, '#1B2238');
  rackGrad.addColorStop(1, '#0A0F1D');
  ctx.fillStyle = rackGrad;
  ctx.strokeStyle = hexToRgba(col, 0.55);
  ctx.lineWidth = Math.max(1.5, scale * 0.02);
  ctx.beginPath();
  ctx.roundRect(left, top, w, h, 14);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.stroke();

  const nodes = Math.max(2, Math.min(5, opts.nodes));
  const pad = Math.max(10, w * 0.09);
  const gap = Math.max(6, h * 0.045);
  const footerH = Math.max(22, h * 0.16);
  const availH = h - pad * 2 - footerH - gap * (nodes - 1);
  const bladeH = availH / nodes;

  for (let i = 0; i < nodes; i++) {
    const by = top + pad + i * (bladeH + gap);
    const bladeGrad = ctx.createLinearGradient(left + pad, by, left + w - pad, by + bladeH);
    bladeGrad.addColorStop(0, 'rgba(30, 41, 59, 0.92)');
    bladeGrad.addColorStop(1, 'rgba(15, 23, 42, 0.92)');
    ctx.fillStyle = bladeGrad;
    ctx.strokeStyle = hexToRgba(col, 0.35);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(left + pad, by, w - pad * 2, bladeH, 6);
    ctx.fill();
    ctx.stroke();

    // Blinking activity LEDs
    const ledColors = ['#34D399', col, '#FBBF24'];
    ledColors.forEach((lc, li) => {
      const pulse = 0.45 + 0.55 * Math.sin(timeSec * (4.2 + i * 1.1) + li * 2.1);
      ctx.beginPath();
      ctx.arc(left + pad + 12 + li * 11, by + bladeH / 2, 3, 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(lc, pulse * p);
      ctx.fill();
    });

    // Animated throughput meter bar on right side of blade
    const meterW = (w - pad * 2) * 0.44;
    const meterX = left + w - pad - meterW - 8;
    const meterY = by + bladeH / 2 - 2.5;
    ctx.fillStyle = 'rgba(148,163,184,0.16)';
    ctx.beginPath();
    ctx.roundRect(meterX, meterY, meterW, 5, 2.5);
    ctx.fill();

    const load = (0.35 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 2.8 + i * 1.7))) * p;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(meterX, meterY, meterW * load, 5, 2.5);
    ctx.fill();
  }

  // Server cluster footer label
  ctx.font = `700 ${Math.max(10, Math.round(scale * 0.17))}px "IBM Plex Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = col;
  ctx.fillText(opts.label, cx, top + h - footerH * 0.58, w * 0.88);

  ctx.restore();
}

export interface DataFlowBeamOptions {
  start: Vec2;
  end: Vec2;
  label?: string;
  color: string;
  opacity: number;
  progress: number;
  curvature?: number;
}

export function drawDataFlowBeam(rc: RenderContext, opts: DataFlowBeamOptions): void {
  if (opts.opacity <= 0.001 || opts.progress <= 0.01) return;
  const { ctx, scale, style, timeSec } = rc;
  const col = adaptColorForTheme(opts.color, style);
  const p = Math.max(0, Math.min(1, opts.progress));

  const p0 = worldToCanvas(rc, opts.start);
  const p1 = worldToCanvas(rc, opts.end);
  const dx = p1.cx - p0.cx;
  const dy = p1.cy - p0.cy;
  const curve = opts.curvature ?? 0;
  const ctrlX = (p0.cx + p1.cx) / 2 - dy * curve;
  const ctrlY = (p0.cy + p1.cy) / 2 + dx * curve;

  const evalQuad = (t: number) => {
    const mt = 1 - t;
    return {
      x: mt * mt * p0.cx + 2 * mt * t * ctrlX + t * t * p1.cx,
      y: mt * mt * p0.cy + 2 * mt * t * ctrlY + t * t * p1.cy,
    };
  };

  ctx.save();
  ctx.globalAlpha = opts.opacity;

  // Outer energy glow beam
  const samples = 40;
  const maxStep = Math.max(2, Math.floor(samples * p));
  ctx.beginPath();
  for (let i = 0; i <= maxStep; i++) {
    const pt = evalQuad((i / samples) * p);
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.strokeStyle = hexToRgba(col, 0.25);
  ctx.lineWidth = Math.max(8, scale * 0.1);
  ctx.lineCap = 'round';
  ctx.stroke();

  // Animated flowing inner dashed pulse line
  ctx.setLineDash([12, 10]);
  ctx.lineDashOffset = -timeSec * 72;
  ctx.strokeStyle = col;
  ctx.lineWidth = Math.max(2.4, scale * 0.032);
  ctx.shadowColor = hexToRgba(col, 0.8);
  ctx.shadowBlur = 12;
  ctx.stroke();
  ctx.setLineDash([]);

  // Continuous glowing traveling data packets along the conduit
  if (p > 0.5) {
    const packetCount = 3;
    for (let k = 0; k < packetCount; k++) {
      const tPos = ((timeSec * 0.72 + k / packetCount) % 1) * p;
      const head = evalQuad(tPos);
      const tail = evalQuad(Math.max(0, tPos - 0.09));

      const tGrad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
      tGrad.addColorStop(0, hexToRgba(col, 0));
      tGrad.addColorStop(1, '#FFFFFF');
      ctx.strokeStyle = tGrad;
      ctx.lineWidth = Math.max(3.5, scale * 0.048);
      ctx.beginPath();
      ctx.moveTo(tail.x, tail.y);
      ctx.lineTo(head.x, head.y);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(head.x, head.y, Math.max(4, scale * 0.055), 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
    }
  }

  // Directional arrowhead at tip
  if (p > 0.75) {
    const tip = evalQuad(p);
    const prev = evalQuad(Math.max(0, p - 0.05));
    const ang = Math.atan2(tip.y - prev.y, tip.x - prev.x);
    const sz = Math.max(10, scale * 0.14);
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(tip.x - sz * Math.cos(ang - 0.45), tip.y - sz * Math.sin(ang - 0.45));
    ctx.lineTo(tip.x - sz * Math.cos(ang + 0.45), tip.y - sz * Math.sin(ang + 0.45));
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  }

  // Floating label pill along midpoint
  if (opts.label && p > 0.35) {
    const mid = evalQuad(0.5);
    const fontSize = Math.max(11, Math.round(scale * 0.17));
    ctx.shadowBlur = 0;
    ctx.font = `600 ${fontSize}px "IBM Plex Mono", monospace`;
    const tw = ctx.measureText(opts.label).width;
    const bx = mid.x - tw / 2 - 10;
    const by = mid.y - fontSize * 1.45;
    ctx.fillStyle = style?.isLightTheme ? 'rgba(255,255,255,0.94)' : 'rgba(8, 12, 24, 0.9)';
    ctx.strokeStyle = hexToRgba(col, 0.55);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw + 20, fontSize * 1.6, 6);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = col;
    ctx.fillText(opts.label, mid.x, by + fontSize * 0.8);
  }

  ctx.restore();
}

export function drawParticleBurst(
  rc: RenderContext,
  center: Vec2,
  color: string,
  progress: number,
  count = 36,
  confettiMode = false
): void {
  if (progress <= 0.001 || progress >= 1) return;
  const { ctx, scale } = rc;
  const { cx, cy } = worldToCanvas(rc, center);
  const colors = confettiMode
    ? ['#58C4DD', '#FBBF24', '#34D399', '#F472B6', '#A78BFA', '#FB923C']
    : [color, '#FFFFFF', '#9CDCEB'];

  ctx.save();
  for (let i = 0; i < count; i++) {
    const seed = i * 137.508;
    const angle = (seed * Math.PI) / 180 + (i % 3) * 0.18;
    const speed = (0.7 + ((i * 37) % 100) / 70) * scale * (confettiMode ? 3.2 : 2.1);
    const dist = speed * easeOutCubic(progress);
    const gravity = confettiMode ? progress * progress * scale * 2.2 : progress * progress * scale * 0.45;
    const px = cx + Math.cos(angle) * dist;
    const py = cy + Math.sin(angle) * dist + gravity;
    const alpha = Math.max(0, 1 - Math.pow(progress, 1.8));
    const size = Math.max(2.5, (confettiMode ? 6.5 : 4.5) * (1 - progress * 0.45));
    const col = colors[i % colors.length];

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(seed + progress * 6.5);
    ctx.fillStyle = hexToRgba(col, alpha);
    if (confettiMode) {
      ctx.fillRect(-size, -size * 0.48, size * 2, size * 0.96);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function drawRippleWave(
  rc: RenderContext,
  center: Vec2,
  color: string,
  progress: number,
  maxRadiusUnits = 2.8
): void {
  if (progress <= 0.001 || progress >= 1) return;
  const { ctx, scale } = rc;
  const { cx, cy } = worldToCanvas(rc, center);

  ctx.save();
  for (let ring = 0; ring < 3; ring++) {
    const localP = Math.max(0, Math.min(1, progress * 1.25 - ring * 0.16));
    if (localP <= 0 || localP >= 1) continue;
    const r = maxRadiusUnits * scale * easeOutCubic(localP);
    const alpha = (1 - localP) * 0.72;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba(color, alpha);
    ctx.lineWidth = Math.max(1.5, (1 - localP) * 4.5);
    ctx.shadowColor = hexToRgba(color, alpha * 0.8);
    ctx.shadowBlur = 12;
    ctx.stroke();
  }
  ctx.restore();
}

export interface WaveformVisOptions {
  pos: Vec2;
  widthUnits: number;
  heightUnits: number;
  bars: number;
  color: string;
  opacity: number;
  progress: number;
  scaleFactor: number;
}

export function drawWaveformVisualizer(rc: RenderContext, opts: WaveformVisOptions): void {
  if (opts.opacity <= 0.001) return;
  const { ctx, scale, style, timeSec } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const col = adaptColorForTheme(opts.color, style);
  const accent2 = style?.accentSecondary ?? '#A78BFA';
  const p = easeOutCubic(Math.max(0, Math.min(1, opts.progress)));

  const w = opts.widthUnits * scale * opts.scaleFactor;
  const h = opts.heightUnits * scale * opts.scaleFactor;
  const left = cx - w / 2;
  const bars = Math.max(8, Math.min(48, opts.bars));
  const gap = Math.max(3, w / (bars * 3.4));
  const bw = (w - gap * (bars - 1)) / bars;

  ctx.save();
  ctx.globalAlpha = opts.opacity;

  for (let i = 0; i < bars; i++) {
    const norm = i / (bars - 1);
    const envelope = Math.sin(norm * Math.PI);
    const wave =
      0.18 +
      0.82 *
        envelope *
        (0.5 + 0.5 * Math.sin(timeSec * 5.2 + i * 0.55) * Math.cos(timeSec * 2.4 - i * 0.25));
    const bh = Math.max(4, h * wave * p);
    const bx = left + i * (bw + gap);
    const by = cy - bh / 2;

    const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
    grad.addColorStop(0, accent2);
    grad.addColorStop(0.5, col);
    grad.addColorStop(1, accent2);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, bw / 2);
    ctx.fill();
  }

  ctx.restore();
}

export interface CalloutCardOptions {
  stepNumber: string;
  title: string;
  subtitle?: string;
  pos: Vec2;
  widthUnits: number;
  heightUnits: number;
  color: string;
  opacity: number;
  progress: number;
  scaleFactor: number;
}

export function drawCalloutCard(rc: RenderContext, opts: CalloutCardOptions): void {
  if (opts.opacity <= 0.001) return;
  const { ctx, scale, style } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const col = adaptColorForTheme(opts.color, style);
  const isLight = Boolean(style?.isLightTheme);

  const w = opts.widthUnits * scale * opts.scaleFactor;
  const h = opts.heightUnits * scale * opts.scaleFactor;
  const left = cx - w / 2;
  const top = cy - h / 2;

  ctx.save();
  ctx.globalAlpha = opts.opacity;
  ctx.shadowColor = isLight ? 'rgba(15,23,42,0.12)' : 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 8;

  ctx.fillStyle = isLight ? 'rgba(255,255,255,0.95)' : 'rgba(16, 23, 40, 0.92)';
  ctx.strokeStyle = hexToRgba(col, 0.45);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(left, top, w, h, 14);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.stroke();

  // Number disc on left
  const discR = Math.min(h * 0.28, 22);
  const discX = left + discR + 18;
  ctx.beginPath();
  ctx.arc(discX, cy, discR, 0, Math.PI * 2);
  ctx.fillStyle = hexToRgba(col, 0.2);
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.font = `700 ${Math.max(11, discR * 0.78)}px "IBM Plex Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = col;
  ctx.fillText(opts.stepNumber, discX, cy + 0.5);

  const textX = discX + discR + 14;
  const maxTW = left + w - textX - 16;
  ctx.textAlign = 'left';
  ctx.font = `700 ${Math.max(12, h * 0.22)}px ${style?.headingFont ?? '"Bricolage Grotesque", sans-serif'}`;
  ctx.fillStyle = isLight ? '#0F172A' : '#FFFFFF';
  ctx.fillText(opts.title, textX, opts.subtitle ? cy - h * 0.14 : cy, maxTW);

  if (opts.subtitle) {
    ctx.font = `400 ${Math.max(10, h * 0.15)}px ${style?.bodyFont ?? '"Plus Jakarta Sans", sans-serif'}`;
    ctx.fillStyle = isLight ? '#475569' : '#94A3B8';
    ctx.fillText(opts.subtitle, textX, cy + h * 0.18, maxTW);
  }

  ctx.restore();
}

export function drawCodeBlock(
  rc: RenderContext,
  codeText: string,
  pos: Vec2,
  fontSize: number,
  opacity: number,
  revealProgress = 1
): void {
  if (opacity <= 0.001) return;
  const { ctx, scale } = rc;
  const { cx, cy } = worldToCanvas(rc, pos);
  const lines = codeText.split('\n');
  const pxSize = Math.max(11, fontSize * (scale / 90) * 0.56);
  const lineH = pxSize * 1.45;

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.font = `500 ${pxSize}px "IBM Plex Mono", monospace`;
  const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width), 160);
  const padX = pxSize * 1.2;
  const padY = pxSize * 0.95;
  const boxW = maxW + padX * 2 + pxSize * 2.2;
  const boxH = lines.length * lineH + padY * 2 + pxSize * 0.9;
  const left = cx - boxW / 2;
  const top = cy - boxH / 2;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;

  ctx.fillStyle = 'rgba(13, 18, 30, 0.96)';
  ctx.strokeStyle = 'rgba(88, 196, 221, 0.45)';
  ctx.lineWidth = Math.max(1.5, scale / 65);
  ctx.beginPath();
  ctx.roundRect(left, top, boxW, boxH, 10);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.stroke();

  const dotY = top + padY * 0.72;
  ['#FC6255', '#F7D96F', '#83C167'].forEach((c, idx) => {
    ctx.beginPath();
    ctx.arc(left + padX * 0.8 + idx * (pxSize * 0.95), dotY, pxSize * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
  });

  const visibleChars = Math.floor(codeText.length * Math.max(0, Math.min(1, revealProgress)));
  let consumed = 0;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  lines.forEach((line, idx) => {
    const y = top + padY + pxSize * 0.9 + idx * lineH + lineH * 0.35;
    ctx.fillStyle = '#475569';
    ctx.fillText(String(idx + 1).padStart(2, ' '), left + padX * 0.65, y);

    const remaining = Math.max(0, visibleChars - consumed);
    const slice = line.slice(0, remaining);
    consumed += line.length + 1;

    ctx.fillStyle = /^\s*#/.test(line)
      ? '#64748B'
      : /\b(def|class|return|from|import|if|for|while|in)\b/.test(line)
        ? '#9CDCEB'
        : '#E2E8F0';
    ctx.fillText(slice, left + padX * 0.65 + pxSize * 2.2, y);
  });

  ctx.restore();
}

export function drawFlashBurst(
  rc: RenderContext,
  center: Vec2,
  color: string,
  progress: number,
  radiusUnits = 0.95
): void {
  if (progress <= 0 || progress >= 1) return;
  const { ctx, scale } = rc;
  const { cx, cy } = worldToCanvas(rc, center);
  const rays = 14;
  const inner = radiusUnits * scale * (0.25 + progress * 0.75);
  const outer = radiusUnits * scale * (0.5 + progress * 1.2);
  const alpha = Math.sin(progress * Math.PI);

  ctx.save();
  ctx.strokeStyle = hexToRgba(color, alpha);
  ctx.shadowColor = hexToRgba(color, alpha * 0.9);
  ctx.shadowBlur = 12;
  ctx.lineWidth = Math.max(2.2, scale / 38);
  ctx.lineCap = 'round';

  for (let i = 0; i < rays; i++) {
    const angle = (i / rays) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
    ctx.stroke();
  }
  ctx.restore();
}

export interface DrawImageOptions {
  img?: HTMLImageElement;
  label: string;
  pos: Vec2;
  widthUnits: number;
  heightUnits: number;
  rotation?: number;
  opacity: number;
  revealProgress?: number;
  flipX?: boolean;
  flipY?: boolean;
}

export function drawImageElement(rc: RenderContext, opts: DrawImageOptions): void {
  if (opts.opacity <= 0.001) return;
  const { ctx, scale, style } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const w = Math.max(8, opts.widthUnits * scale);
  const h = Math.max(8, opts.heightUnits * scale);
  const reveal = opts.revealProgress ?? 1;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, opts.opacity));
  ctx.translate(cx, cy);
  if (opts.rotation) {
    ctx.rotate(-opts.rotation);
  }
  if (opts.flipX || opts.flipY) {
    ctx.scale(opts.flipX ? -1 : 1, opts.flipY ? -1 : 1);
  }

  if (reveal < 0.999) {
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w * Math.max(0, reveal), h);
    ctx.clip();
  }

  if (opts.img && opts.img.complete && opts.img.naturalWidth > 0) {
    if ((style?.shadowIntensity ?? 0) > 0.05) {
      ctx.shadowColor = style?.isLightTheme ? 'rgba(15, 23, 42, 0.18)' : 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 20 * (style?.shadowIntensity ?? 0.4);
      ctx.shadowOffsetY = 8;
    }
    ctx.drawImage(opts.img, -w / 2, -h / 2, w, h);
  } else {
    ctx.fillStyle = 'rgba(17, 24, 39, 0.92)';
    ctx.strokeStyle = MANIM_COLORS.BLUE;
    ctx.lineWidth = Math.max(2, scale / 48);
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = MANIM_COLORS.BLUE_B;
    ctx.font = `600 ${Math.max(12, Math.round(scale * 0.22))}px "IBM Plex Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.label, 0, -scale * 0.14);

    ctx.fillStyle = '#94A3B8';
    ctx.font = `400 ${Math.max(10, Math.round(scale * 0.16))}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('Upload in Assets tab', 0, scale * 0.16);
  }

  ctx.restore();
}

/**
 * Draw crisp broadcast-style subtitles with word-by-word kinetic highlight in Cinematic mode.
 */
export function drawSubtitleOverlay(
  rc: RenderContext,
  narration: string,
  progress01: number
): void {
  const trimmed = narration.trim();
  if (!trimmed) return;
  const { ctx, width, height, baseScale, style } = rc;
  const subStyle = style?.subtitleStyle ?? 'cinematic';
  const accent = style?.accentPrimary ?? '#58C4DD';

  const words = trimmed.split(/\s+/);
  const chunkSize = subStyle === 'shorts-pop' ? 3 : 9;
  const chunks: string[][] = [];
  for (let i = 0; i < words.length; i += chunkSize) {
    chunks.push(words.slice(i, i + chunkSize));
  }
  const clampedP = Math.max(0, Math.min(0.9999, progress01));
  const activeChunkIdx = Math.min(chunks.length - 1, Math.floor(clampedP * chunks.length));
  const chunkWords = chunks[activeChunkIdx];
  if (!chunkWords || chunkWords.length === 0) return;

  const chunkProgress = clampedP * chunks.length - activeChunkIdx;
  const activeWordIdx = Math.min(chunkWords.length - 1, Math.floor(chunkProgress * chunkWords.length));
  const wordLocalP = chunkProgress * chunkWords.length - activeWordIdx;

  // Viral Shorts / Hormozi-style bold uppercase pop captions
  if (subStyle === 'shorts-pop') {
    const popFontSize = Math.max(22, Math.round(baseScale * (height > width ? 0.48 : 0.42)));
    const yCenter = height > width ? height * 0.74 : height - Math.max(54, height * 0.13);
    const upperWords = chunkWords.map((w) => w.toUpperCase());

    ctx.save();
    ctx.font = `900 ${popFontSize}px ${style?.headingFont ?? '"Bricolage Grotesque", system-ui, sans-serif'}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    const spaceW = ctx.measureText(' ').width * 1.15;
    const widths = upperWords.map((w) => ctx.measureText(w).width);
    const totalW = widths.reduce((a, b) => a + b, 0) + spaceW * (upperWords.length - 1);
    const fitScale = Math.min(1, (width * 0.88) / Math.max(1, totalW));

    let cursorX = width / 2 - (totalW * fitScale) / 2;
    upperWords.forEach((word, idx) => {
      const wScaled = widths[idx] * fitScale;
      const wordCx = cursorX + wScaled / 2;
      const isActive = idx === activeWordIdx;
      const bounce = isActive ? 1 + Math.sin(Math.min(1, wordLocalP * 2.4) * Math.PI) * 0.14 : 1;

      ctx.save();
      ctx.translate(wordCx, yCenter);
      ctx.scale(fitScale * bounce, fitScale * bounce);

      if (isActive) {
        const padX = popFontSize * 0.28;
        const padY = popFontSize * 0.16;
        ctx.fillStyle = style?.isLightTheme ? '#111827' : '#FACC15';
        ctx.beginPath();
        ctx.roundRect(
          -widths[idx] / 2 - padX,
          -popFontSize * 0.56 - padY / 2,
          widths[idx] + padX * 2,
          popFontSize * 1.12 + padY,
          10
        );
        ctx.fill();
      }

      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(5, popFontSize * 0.22);
      ctx.strokeStyle = '#090D16';
      ctx.strokeText(word, 0, 0);

      ctx.fillStyle = isActive
        ? style?.isLightTheme
          ? '#FACC15'
          : '#090D16'
        : '#FFFFFF';
      if (isActive && !style?.isLightTheme) {
        ctx.fillText(word, 0, 0);
      } else {
        ctx.fillText(word, 0, 0);
      }
      ctx.restore();
      cursorX += wScaled + spaceW * fitScale;
    });

    ctx.restore();
    return;
  }

  const fullLine = chunkWords.join(' ');
  const fontSize = Math.max(14, Math.round(baseScale * 0.26));
  const yCenter = height - Math.max(38, height * 0.085);

  ctx.save();
  ctx.font = `600 ${fontSize}px ${style?.bodyFont ?? '"Plus Jakarta Sans", system-ui, sans-serif'}`;
  ctx.textBaseline = 'middle';

  const fullMetrics = ctx.measureText(fullLine);
  const maxBoxW = width * 0.84;
  const textW = Math.min(maxBoxW, fullMetrics.width);

  if (subStyle === 'boxed' || subStyle === 'cinematic') {
    const padX = fontSize * 0.95;
    const padY = fontSize * 0.48;
    const boxW = textW + padX * 2;
    const boxH = fontSize * 1.48 + padY;
    ctx.fillStyle = subStyle === 'boxed' ? 'rgba(8, 12, 22, 0.9)' : 'rgba(6, 10, 18, 0.72)';
    ctx.beginPath();
    ctx.roundRect(width / 2 - boxW / 2, yCenter - boxH / 2, boxW, boxH, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  if (subStyle === 'cinematic' && fullMetrics.width <= maxBoxW) {
    // Word-by-word karaoke highlight
    const spaceW = ctx.measureText(' ').width;
    let cursorX = width / 2 - fullMetrics.width / 2;
    ctx.textAlign = 'left';
    chunkWords.forEach((word, idx) => {
      const wWidth = ctx.measureText(word).width;
      if (idx === activeWordIdx) {
        ctx.fillStyle = accent;
        ctx.shadowColor = hexToRgba(accent, 0.55);
        ctx.shadowBlur = 10;
      } else if (idx < activeWordIdx) {
        ctx.fillStyle = '#F8FAFC';
        ctx.shadowBlur = 0;
      } else {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
        ctx.shadowBlur = 0;
      }
      ctx.fillText(word, cursorX, yCenter);
      cursorX += wWidth + spaceW;
    });
  } else {
    ctx.textAlign = 'center';
    if (subStyle === 'minimal') {
      ctx.shadowColor = style?.isLightTheme ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = style?.isLightTheme ? '#0F172A' : '#F8FAFC';
    } else {
      ctx.fillStyle = '#F8FAFC';
    }
    ctx.fillText(fullLine, width / 2, yCenter, maxBoxW);
  }

  ctx.restore();
}

export function compositeSceneTransition(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fromCanvas: HTMLCanvasElement,
  toCanvas: HTMLCanvasElement,
  transition: TransitionType,
  alpha: number
): void {
  const t = Math.max(0, Math.min(1, alpha));
  const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  if (transition === 'fade') {
    ctx.globalAlpha = 1 - ease;
    ctx.drawImage(fromCanvas, 0, 0, width, height);
    ctx.globalAlpha = ease;
    ctx.drawImage(toCanvas, 0, 0, width, height);
  } else if (transition === 'zoom') {
    const outScale = 1 + ease * 0.16;
    ctx.save();
    ctx.globalAlpha = 1 - ease;
    ctx.translate(width / 2, height / 2);
    ctx.scale(outScale, outScale);
    ctx.drawImage(fromCanvas, -width / 2, -height / 2, width, height);
    ctx.restore();

    const inScale = 0.88 + ease * 0.12;
    ctx.save();
    ctx.globalAlpha = ease;
    ctx.translate(width / 2, height / 2);
    ctx.scale(inScale, inScale);
    ctx.drawImage(toCanvas, -width / 2, -height / 2, width, height);
    ctx.restore();
  } else if (transition === 'pan') {
    const offset = ease * width;
    ctx.drawImage(fromCanvas, -offset, 0, width, height);
    ctx.drawImage(toCanvas, width - offset, 0, width, height);
  } else if (transition === 'wipe') {
    ctx.drawImage(fromCanvas, 0, 0, width, height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width * ease, height);
    ctx.clip();
    ctx.drawImage(toCanvas, 0, 0, width, height);
    ctx.restore();
  } else if (transition === 'blur') {
    const blurAmt = Math.sin(ease * Math.PI) * 14;
    ctx.filter = `blur(${blurAmt.toFixed(1)}px)`;
    ctx.globalAlpha = 1 - ease;
    ctx.drawImage(fromCanvas, 0, 0, width, height);
    ctx.globalAlpha = ease;
    ctx.drawImage(toCanvas, 0, 0, width, height);
    ctx.filter = 'none';
  }

  ctx.restore();
}
