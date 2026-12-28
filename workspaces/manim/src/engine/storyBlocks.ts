/**
 * High-Demand Broadcast Story & Explainer Visual Blocks + Stage Overlays:
 * - WorldMap (stylized continents + city nodes + animated parabolic flight/data arcs)
 * - MilestoneTimeline (animated horizontal roadmap progression with glowing nodes)
 * - CompareCard (Before vs. After high-contrast split comparison card)
 * - ChatBubble (modern iOS/Slack-style animated message / notification card)
 * - Brand Watermark, Video Progress Bar, and Retro CRT Post-Process overlays
 */

import { hexToRgba } from './colors';
import { Vec2 } from './geometry';
import { BrandKitConfig } from './project';
import { RenderContext, worldToCanvas } from './renderer';

function easeOutCubic(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(x: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const t = Math.max(0, Math.min(1, x));
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function getCardPalette(rc: RenderContext, accentColor: string) {
  const style = rc.style;
  const isLight = Boolean(style?.isLightTheme);
  const isComic = style?.renderStyle === 'comic';
  const isPaper = style?.renderStyle === 'paper-cutout';

  const bg = isComic
    ? '#FFFFFF'
    : isPaper
      ? '#FFFDF8'
      : isLight
        ? 'rgba(255, 255, 255, 0.92)'
        : 'rgba(12, 19, 34, 0.84)';
  const border = isComic
    ? '#111827'
    : isPaper
      ? '#FFFFFF'
      : isLight
        ? 'rgba(15, 23, 42, 0.14)'
        : hexToRgba(accentColor, 0.42);
  const titleText = isLight ? '#0F172A' : '#F8FAFC';
  const subText = isLight ? '#475569' : '#94A3B8';

  return { bg, border, titleText, subText, isLight, isComic, isPaper };
}

// Normalized [0..1] equirectangular-style stylized continent polygons
const CONTINENT_POLYGONS: Array<Array<[number, number]>> = [
  // North America
  [
    [0.08, 0.22],
    [0.18, 0.14],
    [0.31, 0.17],
    [0.34, 0.26],
    [0.27, 0.36],
    [0.25, 0.46],
    [0.21, 0.49],
    [0.17, 0.41],
    [0.12, 0.33],
  ],
  // Greenland
  [
    [0.35, 0.08],
    [0.42, 0.08],
    [0.44, 0.16],
    [0.38, 0.2],
    [0.34, 0.15],
  ],
  // South America
  [
    [0.25, 0.51],
    [0.32, 0.54],
    [0.36, 0.63],
    [0.33, 0.77],
    [0.28, 0.88],
    [0.25, 0.81],
    [0.24, 0.66],
    [0.22, 0.57],
  ],
  // Europe
  [
    [0.45, 0.18],
    [0.54, 0.15],
    [0.58, 0.23],
    [0.56, 0.34],
    [0.49, 0.36],
    [0.44, 0.32],
    [0.44, 0.25],
  ],
  // Africa
  [
    [0.45, 0.39],
    [0.56, 0.39],
    [0.61, 0.5],
    [0.58, 0.64],
    [0.53, 0.78],
    [0.48, 0.74],
    [0.46, 0.58],
    [0.42, 0.48],
  ],
  // Asia
  [
    [0.58, 0.16],
    [0.75, 0.14],
    [0.88, 0.21],
    [0.86, 0.35],
    [0.81, 0.46],
    [0.74, 0.53],
    [0.68, 0.48],
    [0.63, 0.44],
    [0.58, 0.36],
  ],
  // Australia / Oceania
  [
    [0.77, 0.65],
    [0.86, 0.64],
    [0.89, 0.74],
    [0.84, 0.82],
    [0.76, 0.79],
    [0.75, 0.71],
  ],
];

const WORLD_HUBS: Record<string, { label: string; u: number; v: number }> = {
  SFO: { label: 'SFO', u: 0.15, v: 0.35 },
  NYC: { label: 'NYC', u: 0.27, v: 0.34 },
  TOR: { label: 'TOR', u: 0.25, v: 0.30 },
  SAO: { label: 'SAO', u: 0.33, v: 0.70 },
  LON: { label: 'LON', u: 0.47, v: 0.27 },
  PAR: { label: 'PAR', u: 0.49, v: 0.30 },
  BER: { label: 'BER', u: 0.52, v: 0.26 },
  LAG: { label: 'LAG', u: 0.49, v: 0.55 },
  DXB: { label: 'DXB', u: 0.62, v: 0.43 },
  DEL: { label: 'DEL', u: 0.69, v: 0.42 },
  SIN: { label: 'SIN', u: 0.77, v: 0.56 },
  TYO: { label: 'TYO', u: 0.85, v: 0.36 },
  SYD: { label: 'SYD', u: 0.86, v: 0.77 },
};

export interface DrawWorldMapOptions {
  pos: Vec2;
  widthUnits?: number;
  heightUnits?: number;
  routes?: Array<[string, string]>;
  label?: string;
  color?: string;
  progress?: number;
  opacity?: number;
}

export function drawWorldMap(rc: RenderContext, opts: DrawWorldMapOptions): void {
  const opacity = opts.opacity ?? 1;
  const progress = Math.max(0, Math.min(1, opts.progress ?? 1));
  if (opacity <= 0.01 || progress <= 0.01) return;

  const { ctx, scale, timeSec, style } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const w = (opts.widthUnits ?? 8.2) * scale;
  const h = (opts.heightUnits ?? 4.2) * scale;
  const accent = opts.color ?? style?.accentPrimary ?? '#58C4DD';
  const accent2 = style?.accentSecondary ?? '#A78BFA';
  const pal = getCardPalette(rc, accent);

  const reveal = easeOutCubic(Math.min(1, progress * 1.3));
  const x0 = cx - w / 2;
  const y0 = cy - h / 2;

  ctx.save();
  ctx.globalAlpha = opacity * reveal;

  // Hard comic offset shadow or soft studio shadow
  if (pal.isComic) {
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.roundRect(x0 + 7, y0 + 7, w, h, 14);
    ctx.fill();
  } else {
    ctx.shadowColor = pal.isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
  }

  ctx.fillStyle = pal.bg;
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = pal.isComic ? 3 : 1.5;
  ctx.beginPath();
  ctx.roundRect(x0, y0, w, h, 14);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.stroke();

  // Subtle lat/lon graticule
  const mapPadX = w * 0.05;
  const mapPadTop = opts.label ? h * 0.16 : h * 0.08;
  const mapPadBot = h * 0.08;
  const mapX = x0 + mapPadX;
  const mapY = y0 + mapPadTop;
  const mapW = w - mapPadX * 2;
  const mapH = h - mapPadTop - mapPadBot;

  ctx.strokeStyle = pal.isLight ? 'rgba(15, 23, 42, 0.07)' : 'rgba(148, 163, 184, 0.1)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    const gx = mapX + (mapW * i) / 6;
    ctx.beginPath();
    ctx.moveTo(gx, mapY);
    ctx.lineTo(gx, mapY + mapH);
    ctx.stroke();
  }
  for (let j = 1; j < 4; j++) {
    const gy = mapY + (mapH * j) / 4;
    ctx.beginPath();
    ctx.moveTo(mapX, gy);
    ctx.lineTo(mapX + mapW, gy);
    ctx.stroke();
  }

  // Optional header label
  if (opts.label) {
    const fontPx = Math.max(11, Math.round(scale * 0.18));
    ctx.font = `700 ${fontPx}px ${style?.headingFont ?? '"Bricolage Grotesque", system-ui, sans-serif'}`;
    ctx.fillStyle = pal.titleText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.label, mapX, y0 + mapPadTop * 0.55);

    ctx.font = `600 ${Math.max(9, Math.round(fontPx * 0.72))}px "IBM Plex Mono", monospace`;
    ctx.fillStyle = accent;
    ctx.textAlign = 'right';
    ctx.fillText('LIVE NETWORK', mapX + mapW, y0 + mapPadTop * 0.55);
  }

  // Draw stylized continent silhouettes
  const landFill = pal.isLight ? hexToRgba(accent, 0.18) : hexToRgba(accent, 0.16);
  const landStroke = pal.isComic ? '#111827' : hexToRgba(accent, 0.45);
  ctx.fillStyle = landFill;
  ctx.strokeStyle = landStroke;
  ctx.lineWidth = pal.isComic ? 1.8 : 1.1;

  for (const poly of CONTINENT_POLYGONS) {
    ctx.beginPath();
    poly.forEach(([u, v], idx) => {
      const px = mapX + u * mapW;
      const py = mapY + v * mapH;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Draw animated parabolic routes
  const routes: Array<[string, string]> =
    opts.routes && opts.routes.length > 0
      ? opts.routes
      : [
          ['SFO', 'NYC'],
          ['NYC', 'LON'],
          ['LON', 'DXB'],
          ['DXB', 'SIN'],
          ['SIN', 'TYO'],
        ];

  const activeCities = new Set<string>();
  const arcReveal = Math.max(0, Math.min(1, (progress - 0.15) / 0.85));

  routes.forEach(([fromKey, toKey], idx) => {
    const from = WORLD_HUBS[fromKey.toUpperCase()] ?? WORLD_HUBS.NYC;
    const to = WORLD_HUBS[toKey.toUpperCase()] ?? WORLD_HUBS.LON;
    activeCities.add(from.label);
    activeCities.add(to.label);

    const x1 = mapX + from.u * mapW;
    const y1 = mapY + from.v * mapH;
    const x2 = mapX + to.u * mapW;
    const y2 = mapY + to.v * mapH;
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const ctrlX = (x1 + x2) * 0.5;
    const ctrlY = Math.min(y1, y2) - Math.min(mapH * 0.28, dist * 0.26);

    const routeP = Math.max(0, Math.min(1, arcReveal * routes.length - idx * 0.55));
    if (routeP <= 0.01) return;

    const steps = 28;
    const maxStep = Math.max(2, Math.floor(steps * routeP));
    const routeColor = idx % 2 === 0 ? accent : accent2;

    ctx.save();
    ctx.strokeStyle = routeColor;
    ctx.lineWidth = Math.max(1.8, scale * 0.024);
    ctx.shadowColor = hexToRgba(routeColor, 0.7);
    ctx.shadowBlur = pal.isLight ? 0 : 8;
    ctx.beginPath();
    for (let s = 0; s <= maxStep; s++) {
      const t = s / steps;
      const omt = 1 - t;
      const px = omt * omt * x1 + 2 * omt * t * ctrlX + t * t * x2;
      const py = omt * omt * y1 + 2 * omt * t * ctrlY + t * t * y2;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Animated traveling data comet along completed route
    if (routeP > 0.85) {
      const cometT = (timeSec * 0.52 + idx * 0.27) % 1;
      const omt = 1 - cometT;
      const px = omt * omt * x1 + 2 * omt * cometT * ctrlX + cometT * cometT * x2;
      const py = omt * omt * y1 + 2 * omt * cometT * ctrlY + cometT * cometT * y2;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(px, py, Math.max(3, scale * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });

  // Draw glowing hub pins
  const pinFont = Math.max(9, Math.round(scale * 0.13));
  ctx.font = `700 ${pinFont}px "IBM Plex Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  activeCities.forEach((code) => {
    const hub = WORLD_HUBS[code];
    if (!hub) return;
    const px = mapX + hub.u * mapW;
    const py = mapY + hub.v * mapH;
    const pulse = 1 + 0.45 * Math.sin(timeSec * 3.4 + hub.u * 10);

    ctx.fillStyle = hexToRgba(accent, 0.28);
    ctx.beginPath();
    ctx.arc(px, py, Math.max(5, scale * 0.09) * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(3.2, scale * 0.05), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.titleText;
    ctx.fillText(hub.label, px, py + Math.max(6, scale * 0.08));
  });

  ctx.restore();
}

export interface DrawMilestoneTimelineOptions {
  pos: Vec2;
  milestones: string[];
  widthUnits?: number;
  color?: string;
  progress?: number;
  opacity?: number;
}

export function drawMilestoneTimeline(rc: RenderContext, opts: DrawMilestoneTimelineOptions): void {
  const opacity = opts.opacity ?? 1;
  const progress = Math.max(0, Math.min(1, opts.progress ?? 1));
  if (opacity <= 0.01 || progress <= 0.01) return;

  const items =
    opts.milestones && opts.milestones.length > 0
      ? opts.milestones.slice(0, 6)
      : ['Q1 Launch', 'Q2 Growth', 'Q3 Global', 'Q4 Scale'];

  const { ctx, scale, style } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const w = (opts.widthUnits ?? 10.6) * scale;
  const accent = opts.color ?? style?.accentPrimary ?? '#58C4DD';
  const accent2 = style?.accentSecondary ?? '#A78BFA';
  const pal = getCardPalette(rc, accent);

  const leftX = cx - w / 2 + scale * 0.55;
  const rightX = cx + w / 2 - scale * 0.55;
  const spanW = Math.max(60, rightX - leftX);
  const railP = easeOutCubic(Math.min(1, progress * 1.15));

  ctx.save();
  ctx.globalAlpha = opacity;

  // Base track rail
  ctx.strokeStyle = pal.isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = Math.max(4, scale * 0.065);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(leftX, cy);
  ctx.lineTo(rightX, cy);
  ctx.stroke();

  // Animated glowing active progress rail
  const railGrad = ctx.createLinearGradient(leftX, cy, rightX, cy);
  railGrad.addColorStop(0, accent);
  railGrad.addColorStop(1, accent2);
  ctx.strokeStyle = railGrad;
  ctx.shadowColor = pal.isLight ? 'transparent' : hexToRgba(accent, 0.55);
  ctx.shadowBlur = pal.isLight ? 0 : 12;
  ctx.beginPath();
  ctx.moveTo(leftX, cy);
  ctx.lineTo(leftX + spanW * railP, cy);
  ctx.stroke();
  ctx.shadowBlur = 0;

  const cardW = Math.min(scale * 2.35, (spanW / Math.max(1, items.length - 1)) * 0.88);
  const cardH = Math.max(46, scale * 0.86);
  const offsetDist = Math.max(42, scale * 0.88);

  items.forEach((rawLabel, idx) => {
    const frac = items.length === 1 ? 0.5 : idx / (items.length - 1);
    const nx = leftX + frac * spanW;
    const itemP = easeOutBack(Math.max(0, Math.min(1, (progress - frac * 0.55) / 0.4)));
    if (itemP <= 0.02) return;

    const above = idx % 2 === 0;
    const dir = above ? -1 : 1;
    const nodeColor = idx % 2 === 0 ? accent : accent2;

    // Vertical stem
    ctx.strokeStyle = hexToRgba(nodeColor, 0.65);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(nx, cy);
    ctx.lineTo(nx, cy + dir * (offsetDist - cardH * 0.45) * Math.min(1, itemP));
    ctx.stroke();

    // Glowing milestone node
    const nodeR = Math.max(8, scale * 0.13) * Math.min(1.1, itemP);
    ctx.fillStyle = pal.isLight ? '#FFFFFF' : '#0B1224';
    ctx.strokeStyle = pal.isComic ? '#111827' : nodeColor;
    ctx.lineWidth = Math.max(2.5, scale * 0.045);
    ctx.beginPath();
    ctx.arc(nx, cy, nodeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = nodeColor;
    ctx.beginPath();
    ctx.arc(nx, cy, nodeR * 0.44, 0, Math.PI * 2);
    ctx.fill();

    // Split optional "2024: Launch" or "2024 Launch" into badge + title
    const parts = rawLabel.includes(':')
      ? rawLabel.split(':').map((s) => s.trim())
      : rawLabel.split(/\s+/).length > 1
        ? [rawLabel.split(/\s+/)[0], rawLabel.split(/\s+/).slice(1).join(' ')]
        : [`0${idx + 1}`, rawLabel];
    const topTag = parts[0];
    const mainTxt = parts[1] || rawLabel;

    const cardCy = cy + dir * offsetDist;
    const cw = Math.max(84, cardW) * Math.min(1, itemP);
    const ch = cardH * Math.min(1, itemP);

    ctx.save();
    if (pal.isComic) {
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.roundRect(nx - cw / 2 + 4, cardCy - ch / 2 + 4, cw, ch, 10);
      ctx.fill();
    } else {
      ctx.shadowColor = pal.isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(0, 0, 0, 0.42)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 6;
    }

    ctx.fillStyle = pal.bg;
    ctx.strokeStyle = pal.isComic ? '#111827' : hexToRgba(nodeColor, 0.55);
    ctx.lineWidth = pal.isComic ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.roundRect(nx - cw / 2, cardCy - ch / 2, cw, ch, 10);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.stroke();

    const tagPx = Math.max(9, Math.round(scale * 0.135));
    const titlePx = Math.max(11, Math.round(scale * 0.175));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = `700 ${tagPx}px "IBM Plex Mono", monospace`;
    ctx.fillStyle = nodeColor;
    ctx.fillText(topTag.toUpperCase(), nx, cardCy - ch * 0.19, cw - 12);

    ctx.font = `700 ${titlePx}px ${style?.bodyFont ?? '"Plus Jakarta Sans", system-ui, sans-serif'}`;
    ctx.fillStyle = pal.titleText;
    ctx.fillText(mainTxt, nx, cardCy + ch * 0.16, cw - 14);
    ctx.restore();
  });

  ctx.restore();
}

export interface DrawCompareCardOptions {
  pos: Vec2;
  leftTitle: string;
  leftBody: string;
  rightTitle: string;
  rightBody: string;
  widthUnits?: number;
  heightUnits?: number;
  color?: string;
  progress?: number;
  opacity?: number;
}

export function drawCompareCard(rc: RenderContext, opts: DrawCompareCardOptions): void {
  const opacity = opts.opacity ?? 1;
  const progress = Math.max(0, Math.min(1, opts.progress ?? 1));
  if (opacity <= 0.01 || progress <= 0.01) return;

  const { ctx, scale, style } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const w = (opts.widthUnits ?? 9.2) * scale;
  const h = (opts.heightUnits ?? 3.6) * scale;
  const accent = opts.color ?? style?.accentPrimary ?? '#34D399';
  const leftAccent = '#F87171';
  const pal = getCardPalette(rc, accent);

  const reveal = easeOutBack(Math.min(1, progress * 1.15));
  const dw = w * Math.min(1, reveal);
  const dh = h * Math.min(1, reveal);
  const x0 = cx - dw / 2;
  const y0 = cy - dh / 2;
  const halfW = dw / 2;

  ctx.save();
  ctx.globalAlpha = opacity * Math.min(1, progress * 1.6);

  if (pal.isComic) {
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.roundRect(x0 + 7, y0 + 7, dw, dh, 16);
    ctx.fill();
  } else {
    ctx.shadowColor = pal.isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(0, 0, 0, 0.52)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
  }

  // Container card
  ctx.fillStyle = pal.bg;
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = pal.isComic ? 3 : 1.5;
  ctx.beginPath();
  ctx.roundRect(x0, y0, dw, dh, 16);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Clip halves for subtle side tints
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x0, y0, dw, dh, 16);
  ctx.clip();

  ctx.fillStyle = hexToRgba(leftAccent, pal.isLight ? 0.08 : 0.1);
  ctx.fillRect(x0, y0, halfW, dh);

  const rightReveal = easeOutCubic(Math.max(0, Math.min(1, (progress - 0.25) / 0.65)));
  ctx.fillStyle = hexToRgba(accent, (pal.isLight ? 0.11 : 0.14) * rightReveal);
  ctx.fillRect(x0 + halfW, y0, halfW, dh);

  // Top accent bars
  ctx.fillStyle = leftAccent;
  ctx.fillRect(x0, y0, halfW, Math.max(4, scale * 0.07));
  ctx.fillStyle = accent;
  ctx.fillRect(x0 + halfW, y0, halfW * rightReveal, Math.max(4, scale * 0.07));
  ctx.restore();

  // Outer stroke & center divider
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = pal.isComic ? 3 : 1.5;
  ctx.beginPath();
  ctx.roundRect(x0, y0, dw, dh, 16);
  ctx.stroke();

  ctx.strokeStyle = pal.isComic ? '#111827' : 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, y0 + 12);
  ctx.lineTo(cx, y0 + dh - 12);
  ctx.stroke();

  // Center VS medallion
  const vsR = Math.max(16, scale * 0.28);
  ctx.fillStyle = pal.isLight ? '#0F172A' : '#1E293B';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, vsR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.max(10, Math.round(scale * 0.15))}px "IBM Plex Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VS', cx, cy + 0.5);

  // Left & Right copy
  const titleFont = Math.max(16, Math.round(scale * 0.34));
  const bodyFont = Math.max(12, Math.round(scale * 0.21));
  const labelFont = Math.max(10, Math.round(scale * 0.135));

  const drawSide = (
    sideCx: number,
    badge: string,
    title: string,
    body: string,
    sideColor: string,
    sideAlpha: number
  ) => {
    ctx.save();
    ctx.globalAlpha = opacity * sideAlpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = `700 ${labelFont}px "IBM Plex Mono", monospace`;
    ctx.fillStyle = sideColor;
    ctx.fillText(badge, sideCx, cy - dh * 0.26, halfW - 36);

    ctx.font = `800 ${titleFont}px ${style?.headingFont ?? '"Bricolage Grotesque", system-ui, sans-serif'}`;
    ctx.fillStyle = pal.titleText;
    ctx.fillText(title, sideCx, cy + dh * 0.01, halfW - 44);

    ctx.font = `500 ${bodyFont}px ${style?.bodyFont ?? '"Plus Jakarta Sans", system-ui, sans-serif'}`;
    ctx.fillStyle = pal.subText;
    ctx.fillText(body, sideCx, cy + dh * 0.25, halfW - 44);
    ctx.restore();
  };

  drawSide(x0 + halfW * 0.5, 'BEFORE', opts.leftTitle || 'Legacy', opts.leftBody || 'Slow manual flow', leftAccent, 1);
  drawSide(
    x0 + halfW * 1.5,
    'AFTER',
    opts.rightTitle || 'Modern',
    opts.rightBody || '10x faster pipeline',
    accent,
    Math.max(0.15, rightReveal)
  );

  ctx.restore();
}

export interface DrawChatBubbleOptions {
  pos: Vec2;
  message: string;
  sender?: string;
  align?: 'left' | 'right';
  widthUnits?: number;
  color?: string;
  progress?: number;
  opacity?: number;
}

export function drawChatBubble(rc: RenderContext, opts: DrawChatBubbleOptions): void {
  const opacity = opts.opacity ?? 1;
  const progress = Math.max(0, Math.min(1, opts.progress ?? 1));
  if (opacity <= 0.01 || progress <= 0.01) return;

  const { ctx, scale, timeSec, style } = rc;
  const { cx, cy } = worldToCanvas(rc, opts.pos);
  const w = (opts.widthUnits ?? 5.4) * scale;
  const h = Math.max(62, scale * 1.18);
  const isRight = opts.align === 'right';
  const accent = opts.color ?? (isRight ? style?.accentPrimary ?? '#3B82F6' : '#334155');
  const isComic = style?.renderStyle === 'comic';
  const isLight = Boolean(style?.isLightTheme);

  const pop = easeOutBack(Math.min(1, progress * 1.25));
  const dw = w * Math.min(1, pop);
  const dh = h * Math.min(1, pop);
  const avatarR = Math.max(16, scale * 0.26);
  const gap = Math.max(10, scale * 0.16);

  const bubbleW = Math.max(100, dw - avatarR * 2 - gap);
  const avatarCx = isRight ? cx + dw / 2 - avatarR : cx - dw / 2 + avatarR;
  const bubbleX = isRight ? cx - dw / 2 : cx - dw / 2 + avatarR * 2 + gap;
  const bubbleY = cy - dh / 2;

  ctx.save();
  ctx.globalAlpha = opacity * Math.min(1, progress * 1.7);

  // Avatar circle with initials
  ctx.fillStyle = accent;
  ctx.strokeStyle = isComic ? '#111827' : 'rgba(255,255,255,0.45)';
  ctx.lineWidth = isComic ? 2.4 : 1.5;
  ctx.beginPath();
  ctx.arc(avatarCx, cy, avatarR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const sender = (opts.sender || (isRight ? 'You' : 'Alex')).trim();
  const initials = sender
    .split(/\s+/)
    .map((p) => p[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${Math.max(10, Math.round(avatarR * 0.78))}px ${style?.bodyFont ?? '"Plus Jakarta Sans", system-ui, sans-serif'}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials || 'AI', avatarCx, cy + 0.5);

  // Bubble card
  if (isComic) {
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.roundRect(bubbleX + 5, bubbleY + 5, bubbleW, dh, 16);
    ctx.fill();
  } else {
    ctx.shadowColor = isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
  }

  const fillBg = isRight
    ? accent
    : isLight
      ? '#FFFFFF'
      : 'rgba(18, 28, 48, 0.92)';
  ctx.fillStyle = fillBg;
  ctx.strokeStyle = isComic ? '#111827' : isRight ? 'rgba(255,255,255,0.22)' : hexToRgba(accent, 0.45);
  ctx.lineWidth = isComic ? 2.6 : 1.3;
  ctx.beginPath();
  ctx.roundRect(bubbleX, bubbleY, bubbleW, dh, 16);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.stroke();

  // Sender label + typing dots or full message
  const senderPx = Math.max(9, Math.round(scale * 0.13));
  const msgPx = Math.max(12, Math.round(scale * 0.21));
  const textX = bubbleX + Math.max(14, scale * 0.24);
  const maxTextW = bubbleW - Math.max(28, scale * 0.48);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${senderPx}px "IBM Plex Mono", monospace`;
  ctx.fillStyle = isRight ? 'rgba(255,255,255,0.78)' : accent;
  ctx.fillText(sender.toUpperCase(), textX, bubbleY + dh * 0.28, maxTextW);

  if (progress < 0.34) {
    // Animated typing indicator dots
    for (let d = 0; d < 3; d++) {
      const bounce = Math.sin(timeSec * 8 - d * 0.9) * 3;
      ctx.fillStyle = isRight ? '#FFFFFF' : isLight ? '#334155' : '#CBD5E1';
      ctx.beginPath();
      ctx.arc(textX + 8 + d * 14, bubbleY + dh * 0.64 + bounce, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.font = `600 ${msgPx}px ${style?.bodyFont ?? '"Plus Jakarta Sans", system-ui, sans-serif'}`;
    ctx.fillStyle = isRight ? '#FFFFFF' : isLight ? '#0F172A' : '#F8FAFC';
    ctx.fillText(opts.message || 'Ready to launch!', textX, bubbleY + dh * 0.64, maxTextW);
  }

  ctx.restore();
}

/**
 * Draw persistent Brand Kit Logo / Watermark onto the stage canvas (live preview + WebM export).
 */
export function drawBrandWatermark(
  rc: RenderContext,
  watermarkImg: HTMLImageElement | null,
  brandKit?: BrandKitConfig
): void {
  if (!brandKit || !brandKit.watermarkDataUrl || !watermarkImg) return;
  if (!watermarkImg.complete || watermarkImg.naturalWidth <= 0) return;

  const { ctx, width, height } = rc;
  const maxW = width * Math.max(0.04, Math.min(0.28, brandKit.watermarkSize || 0.11));
  const aspect = watermarkImg.naturalWidth / Math.max(1, watermarkImg.naturalHeight);
  const drawW = maxW;
  const drawH = Math.min(height * 0.2, drawW / Math.max(0.25, aspect));
  const pad = Math.max(16, Math.round(Math.min(width, height) * 0.032));

  let x = width - drawW - pad;
  let y = pad;
  if (brandKit.watermarkCorner === 'top-left') {
    x = pad;
    y = pad;
  } else if (brandKit.watermarkCorner === 'bottom-left') {
    x = pad;
    y = height - drawH - pad - (brandKit.progressBarEnabled ? 12 : 0);
  } else if (brandKit.watermarkCorner === 'bottom-right') {
    x = width - drawW - pad;
    y = height - drawH - pad - (brandKit.progressBarEnabled ? 12 : 0);
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0.08, Math.min(1, brandKit.watermarkOpacity ?? 0.82));
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 10;
  ctx.drawImage(watermarkImg, x, y, drawW, drawH);
  ctx.restore();
}

/**
 * Draw sleek animated video progress bar overlay (for YouTube Shorts / Reels / LinkedIn).
 */
export function drawProgressBarOverlay(
  rc: RenderContext,
  progress01: number,
  brandKit?: BrandKitConfig
): void {
  if (!brandKit?.progressBarEnabled) return;
  const { ctx, width, height, style } = rc;
  const clamped = Math.max(0, Math.min(1, progress01));
  const barH = Math.max(5, Math.round(Math.min(width, height) * 0.009));
  const y = brandKit.progressBarPosition === 'top' ? 0 : height - barH;
  const accent = brandKit.progressBarColor || style?.accentPrimary || '#58C4DD';
  const accent2 = style?.accentSecondary || '#A78BFA';

  ctx.save();
  ctx.fillStyle = style?.isLightTheme ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(0, y, width, barH);

  const grad = ctx.createLinearGradient(0, y, width, y);
  grad.addColorStop(0, accent);
  grad.addColorStop(1, accent2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, y, width * clamped, barH);
  ctx.restore();
}

/**
 * Draw subtle authentic CRT scanlines & phosphor screen framing when Synthwave CRT style is active.
 */
export function drawRetroCrtPostProcess(rc: RenderContext): void {
  if (rc.style?.renderStyle !== 'synthwave') return;
  const { ctx, width, height } = rc;

  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  for (let y = 0; y < height; y += 4) {
    ctx.fillRect(0, y, width, 1.5);
  }
  ctx.restore();
}
