/**
 * Authentic Manim 2D coordinate math and vectorized geometry primitives.
 * Standard Manim frame: height = 8.0 units, width = 14.2222 units (16:9), origin at (0, 0).
 */

export interface Vec2 {
  x: number;
  y: number;
}

export const FRAME_HEIGHT = 8.0;
export const FRAME_WIDTH = (16 / 9) * FRAME_HEIGHT; // ~14.2222
export const PI = Math.PI;
export const TAU = 2 * Math.PI;
export const DEGREES = TAU / 360;

export const ORIGIN: Vec2 = { x: 0, y: 0 };
export const UP: Vec2 = { x: 0, y: 1 };
export const DOWN: Vec2 = { x: 0, y: -1 };
export const RIGHT: Vec2 = { x: 1, y: 0 };
export const LEFT: Vec2 = { x: -1, y: 0 };
export const UL: Vec2 = { x: -1, y: 1 };
export const UR: Vec2 = { x: 1, y: 1 };
export const DL: Vec2 = { x: -1, y: -1 };
export const DR: Vec2 = { x: 1, y: -1 };

export interface VMobjectStyle {
  strokeColor: string;
  strokeWidth: number;
  strokeOpacity: number;
  fillColor: string;
  fillOpacity: number;
  lineJoin?: CanvasLineJoin;
  lineCap?: CanvasLineCap;
}

export interface PolylineShape {
  id: string;
  points: Vec2[];
  closed: boolean;
  style: VMobjectStyle;
}

export interface TextElement {
  id: string;
  text: string;
  x: number;
  y: number;
  fontSize: number; // in Manim font_size units (48 = standard)
  color: string;
  opacity: number;
  italic?: boolean;
  isMath?: boolean;
  align?: CanvasTextAlign;
  revealProgress?: number; // 0..1 for Write animation
}

/**
 * Sample a regular polygon or closed path into N evenly-spaced points for smooth morphing (Transform).
 */
export function resamplePath(points: Vec2[], targetCount: number, closed: boolean): Vec2[] {
  if (points.length === 0) return [];
  if (points.length === 1) return Array.from({ length: targetCount }, () => ({ ...points[0] }));

  const path = closed ? [...points, points[0]] : [...points];
  const cumLen: number[] = [0];
  let total = 0;

  for (let i = 1; i < path.length; i++) {
    const dx = path[i].x - path[i - 1].x;
    const dy = path[i].y - path[i - 1].y;
    total += Math.hypot(dx, dy);
    cumLen.push(total);
  }

  if (total === 0) {
    return Array.from({ length: targetCount }, () => ({ ...points[0] }));
  }

  const out: Vec2[] = [];
  const denom = closed ? targetCount : Math.max(1, targetCount - 1);

  for (let i = 0; i < targetCount; i++) {
    const dist = (i / denom) * total;
    let seg = 0;
    while (seg < cumLen.length - 2 && cumLen[seg + 1] < dist) {
      seg++;
    }
    const segLen = cumLen[seg + 1] - cumLen[seg] || 1;
    const localT = (dist - cumLen[seg]) / segLen;
    out.push({
      x: path[seg].x + (path[seg + 1].x - path[seg].x) * localT,
      y: path[seg].y + (path[seg + 1].y - path[seg].y) * localT,
    });
  }
  return out;
}

export function createCirclePoints(radius = 1, samples = 96, startAngle = 0): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < samples; i++) {
    const theta = startAngle + (i / samples) * TAU;
    pts.push({ x: Math.cos(theta) * radius, y: Math.sin(theta) * radius });
  }
  return pts;
}

export function createEllipsePoints(rx = 1.5, ry = 1.0, samples = 96): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < samples; i++) {
    const theta = (i / samples) * TAU;
    pts.push({ x: Math.cos(theta) * rx, y: Math.sin(theta) * ry });
  }
  return pts;
}

export function createPolygonPoints(vertices: Vec2[], samples = 96): Vec2[] {
  return resamplePath(vertices, samples, true);
}

export function createSquarePoints(sideLength = 2, samples = 96): Vec2[] {
  const h = sideLength / 2;
  const corners: Vec2[] = [
    { x: h, y: h },
    { x: -h, y: h },
    { x: -h, y: -h },
    { x: h, y: -h },
  ];
  return resamplePath(corners, samples, true);
}

export function createRectanglePoints(width = 4, height = 2, samples = 96): Vec2[] {
  const hw = width / 2;
  const hh = height / 2;
  return resamplePath(
    [
      { x: hw, y: hh },
      { x: -hw, y: hh },
      { x: -hw, y: -hh },
      { x: hw, y: -hh },
    ],
    samples,
    true
  );
}

export function createRegularPolygonPoints(n = 5, radius = 1, samples = 96): Vec2[] {
  const verts: Vec2[] = [];
  const offset = n === 3 ? PI / 2 : PI / 2;
  for (let i = 0; i < n; i++) {
    const theta = offset + (i / n) * TAU;
    verts.push({ x: Math.cos(theta) * radius, y: Math.sin(theta) * radius });
  }
  return resamplePath(verts, samples, true);
}

export function createStarPoints(n = 5, outerRadius = 1.4, innerRadius = 0.6, samples = 96): Vec2[] {
  const verts: Vec2[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const theta = PI / 2 + (i / (n * 2)) * TAU;
    verts.push({ x: Math.cos(theta) * r, y: Math.sin(theta) * r });
  }
  return resamplePath(verts, samples, true);
}

export function createLinePoints(start: Vec2, end: Vec2, samples = 48): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < samples; i++) {
    const t = i / (samples - 1);
    pts.push({
      x: start.x + (end.x - start.x) * t,
      y: start.y + (end.y - start.y) * t,
    });
  }
  return pts;
}

export function createFunctionGraphPoints(
  fn: (x: number) => number,
  xMin = -6,
  xMax = 6,
  samples = 160
): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < samples; i++) {
    const x = xMin + (i / (samples - 1)) * (xMax - xMin);
    const y = fn(x);
    if (Number.isFinite(y)) {
      pts.push({ x, y: Math.max(-12, Math.min(12, y)) });
    }
  }
  return pts;
}

export function createParametricPoints(
  fn: (t: number) => Vec2,
  tMin = 0,
  tMax = TAU,
  samples = 160
): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < samples; i++) {
    const t = tMin + (i / (samples - 1)) * (tMax - tMin);
    const pt = fn(t);
    if (Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
      pts.push(pt);
    }
  }
  return pts;
}

export function translatePoints(points: Vec2[], dx: number, dy: number): Vec2[] {
  return points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
}

export function scalePoints(points: Vec2[], factor: number, about?: Vec2): Vec2[] {
  const center = about ?? getPointsCenter(points);
  return points.map((p) => ({
    x: center.x + (p.x - center.x) * factor,
    y: center.y + (p.y - center.y) * factor,
  }));
}

export function rotatePoints(points: Vec2[], angle: number, about?: Vec2): Vec2[] {
  const center = about ?? getPointsCenter(points);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return points.map((p) => {
    const rx = p.x - center.x;
    const ry = p.y - center.y;
    return {
      x: center.x + rx * c - ry * s,
      y: center.y + rx * s + ry * c,
    };
  });
}

export function flipPoints(points: Vec2[], axis: Vec2 = RIGHT): Vec2[] {
  const center = getPointsCenter(points);
  const len = Math.hypot(axis.x, axis.y) || 1;
  const ux = axis.x / len;
  const uy = axis.y / len;
  return points.map((p) => {
    const rx = p.x - center.x;
    const ry = p.y - center.y;
    const dot = rx * ux + ry * uy;
    return {
      x: center.x + (2 * dot * ux - rx),
      y: center.y + (2 * dot * uy - ry),
    };
  });
}

export function getPointsCenter(points: Vec2[]): Vec2 {
  if (points.length === 0) return { x: 0, y: 0 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

export function interpolatePoints(a: Vec2[], b: Vec2[], alpha: number, closed = true): Vec2[] {
  const count = Math.max(a.length, b.length);
  const pa = a.length === count ? a : resamplePath(a, count, closed);
  const pb = b.length === count ? b : resamplePath(b, count, closed);
  return pa.map((pt, idx) => ({
    x: pt.x + (pb[idx].x - pt.x) * alpha,
    y: pt.y + (pb[idx].y - pt.y) * alpha,
  }));
}

export function applyPointwiseFunction(
  points: Vec2[],
  fn: (p: Vec2) => Vec2,
  alpha = 1
): Vec2[] {
  return points.map((p) => {
    const target = fn(p);
    return {
      x: p.x + (target.x - p.x) * alpha,
      y: p.y + (target.y - p.y) * alpha,
    };
  });
}

export function partialPoints(points: Vec2[], proportion: number, closed: boolean): Vec2[] {
  if (proportion <= 0 || points.length < 2) return [];
  if (proportion >= 1) return closed ? [...points, points[0]] : points;

  const full = closed ? [...points, points[0]] : points;
  const maxFloat = proportion * (full.length - 1);
  const idx = Math.floor(maxFloat);
  const frac = maxFloat - idx;

  const sliced = full.slice(0, idx + 1);
  if (idx + 1 < full.length && frac > 0) {
    const p0 = full[idx];
    const p1 = full[idx + 1];
    sliced.push({
      x: p0.x + (p1.x - p0.x) * frac,
      y: p0.y + (p1.y - p0.y) * frac,
    });
  }
  return sliced;
}

/**
 * Convert Manim world coordinates to HTML5 Canvas pixel coordinates.
 */
export function manimToCanvas(
  pt: Vec2,
  canvasWidth: number,
  canvasHeight: number
): { cx: number; cy: number } {
  const scale = canvasHeight / FRAME_HEIGHT;
  return {
    cx: canvasWidth / 2 + pt.x * scale,
    cy: canvasHeight / 2 - pt.y * scale,
  };
}

export function canvasToManim(
  cx: number,
  cy: number,
  canvasWidth: number,
  canvasHeight: number
): Vec2 {
  const scale = canvasHeight / FRAME_HEIGHT;
  return {
    x: (cx - canvasWidth / 2) / scale,
    y: (canvasHeight / 2 - cy) / scale,
  };
}
