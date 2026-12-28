/**
 * High-precision interactive Mathematical Visualization Lab engine for Manim Studio X.
 * Supports 3D Parametric Surfaces, Fourier Epicycles, Vector Flow Fields,
 * Calculus (Tangent & Riemann Sums), 2D Matrix & Eigenvectors, and Complex Julia Fractals.
 */

import { GlobalStyleConfig } from './stylePresets';
import { clearStage, createRenderContext } from './renderer';

export type MathLabModuleId =
  | 'surface3d'
  | 'fourier'
  | 'vectorfield'
  | 'calculus'
  | 'matrix'
  | 'fractal';

export interface MathLabParams {
  p1: number;
  p2: number;
  p3: number;
  mode: number;
}

export interface MathLabModuleSpec {
  id: MathLabModuleId;
  name: string;
  formula: string;
  summary: string;
  p1: { label: string; min: number; max: number; step: number; default: number; unit?: string };
  p2: { label: string; min: number; max: number; step: number; default: number; unit?: string };
  p3: { label: string; min: number; max: number; step: number; default: number; unit?: string };
  modes?: string[];
  toManimScript: (params: MathLabParams) => string;
}

export const MATH_LAB_MODULES: MathLabModuleSpec[] = [
  {
    id: 'surface3d',
    name: '3D Parametric Surface',
    formula: 'z(x, y, t) = A · sin(k·r − ωt) / (1 + 0.14r²)',
    summary: 'Perspective-projected 3D mesh with depth-sorted elevation shading and orbital camera.',
    p1: { label: 'Wave Frequency (k)', min: 0.6, max: 3.0, step: 0.1, default: 1.5 },
    p2: { label: 'Amplitude (A)', min: 0.4, max: 2.2, step: 0.1, default: 1.3 },
    p3: { label: 'Camera Pitch (°)', min: 15, max: 75, step: 1, default: 36, unit: '°' },
    modes: ['Ripple Wave', 'Saddle Hyperboloid', 'Gaussian Peak'],
    toManimScript: (p) => `from manim import *

class ParametricWaveScene(Scene):
    def construct(self):
        title = Text("Harmonic Wave Surface", color=BLUE, font_size=40).to_edge(UP, buff=0.45)
        formula = MathTex("z(r) = ${p.p2.toFixed(1)} sin(${p.p1.toFixed(1)} r)", color=YELLOW, font_size=34).next_to(title, DOWN, buff=0.25)
        plane = NumberPlane(x_range=[-5, 5, 1], y_range=[-3, 3, 1], color=BLUE_E)
        wave1 = FunctionGraph(lambda x: ${p.p2.toFixed(1)} * np.sin(${p.p1.toFixed(1)} * x), x_range=[-5, 5], color=TEAL)
        wave2 = FunctionGraph(lambda x: ${p.p2.toFixed(1)} * np.cos(${p.p1.toFixed(1)} * x), x_range=[-5, 5], color=PURPLE_A)

        self.play(Create(plane), Write(title), run_time=1.0)
        self.play(Write(formula), Create(wave1), run_time=1.2)
        self.play(Transform(wave1, wave2), run_time=1.3)
        self.play(Indicate(formula, color=GOLD), run_time=0.9)
        self.wait(1.2)
`,
  },
  {
    id: 'fourier',
    name: 'Fourier Series Epicycles',
    formula: 'f(t) = Σ (4 / nπ) · sin(nωt)',
    summary: 'Rotating phasor circles summing harmonic frequencies to synthesize periodic waves.',
    p1: { label: 'Harmonics (N)', min: 1, max: 15, step: 1, default: 6 },
    p2: { label: 'Angular Speed', min: 0.4, max: 2.5, step: 0.1, default: 1.1, unit: 'x' },
    p3: { label: 'Base Radius', min: 0.6, max: 1.5, step: 0.05, default: 1.05 },
    modes: ['Square Wave', 'Sawtooth Wave', 'Triangle Wave'],
    toManimScript: (p) => `from manim import *

class FourierSeriesScene(Scene):
    def construct(self):
        title = Text("Fourier Series Synthesis", color=BLUE, font_size=40).to_edge(UP, buff=0.45)
        sub = Text("Summing ${Math.round(p.p1)} Harmonic Sine Waves", color=YELLOW, font_size=26).next_to(title, DOWN, buff=0.3)
        plane = NumberPlane(x_range=[-5, 5, 1], y_range=[-2, 2, 1], color=BLUE_E)
        base = FunctionGraph(lambda x: np.sin(x), x_range=[-4.8, 4.8], color=BLUE)
        harmonic = FunctionGraph(lambda x: np.sin(x) + 0.33 * np.sin(3 * x) + 0.2 * np.sin(5 * x), x_range=[-4.8, 4.8], color=YELLOW)

        self.play(Write(title), FadeIn(sub, shift=UP * 0.3), run_time=1.0)
        self.play(Create(plane), Create(base), run_time=1.1)
        self.play(Transform(base, harmonic), run_time=1.4)
        self.play(Indicate(base, color=TEAL), run_time=0.9)
        self.wait(1.2)
`,
  },
  {
    id: 'vectorfield',
    name: 'Vector & Flow Field',
    formula: 'F(x, y) = (P(x, y), Q(x, y))',
    summary: 'Live directional field arrows coupled with luminous particles advecting along streamlines.',
    p1: { label: 'Flow Speed', min: 0.3, max: 2.5, step: 0.1, default: 1.2, unit: 'x' },
    p2: { label: 'Swirl / Curl', min: -2.0, max: 2.0, step: 0.1, default: 1.0 },
    p3: { label: 'Grid Density', min: 8, max: 18, step: 2, default: 12 },
    modes: ['Vortex Swirl', 'Saddle Flow', 'Dipole Field'],
    toManimScript: () => `from manim import *

class VectorFieldScene(Scene):
    def construct(self):
        title = Text("Vector Field & Streamlines", color=TEAL, font_size=40).to_edge(UP, buff=0.45)
        plane = NumberPlane(x_range=[-5, 5, 1], y_range=[-3, 3, 1], color=BLUE_E)
        v1 = Vector(RIGHT * 2.2 + UP * 1.1, color=YELLOW)
        v2 = Vector(LEFT * 2.2 + UP * 1.1, color=BLUE)
        v3 = Vector(DOWN * 2.0 + RIGHT * 1.2, color=PURPLE_A)
        orbit = Circle(radius=2.1, color=TEAL)
        particle = Dot(color=YELLOW, radius=0.14)

        self.play(Create(plane), Write(title), run_time=1.0)
        self.play(GrowArrow(v1), GrowArrow(v2), GrowArrow(v3), Create(orbit), run_time=1.1)
        self.play(MoveAlongPath(particle, orbit), run_time=1.6)
        self.play(Flash(particle, color=YELLOW), run_time=0.7)
        self.wait(1.0)
`,
  },
  {
    id: 'calculus',
    name: 'Calculus: Tangent & Riemann',
    formula: '∫ₐᵇ f(x) dx ≈ Σ f(xᵢ) Δx',
    summary: 'Animated Riemann sum rectangles converging to the exact definite integral with moving tangent.',
    p1: { label: 'Rectangles (N)', min: 4, max: 48, step: 2, default: 16 },
    p2: { label: 'Tangent Position (x₀)', min: -3.2, max: 3.2, step: 0.1, default: 0.8 },
    p3: { label: 'Curve Frequency', min: 0.5, max: 2.0, step: 0.1, default: 1.0 },
    modes: ['Left Sum', 'Midpoint Sum', 'Right Sum'],
    toManimScript: (p) => `from manim import *

class CalculusIntegralScene(Scene):
    def construct(self):
        title = Text("Riemann Sums & Derivatives", color=BLUE, font_size=38).to_edge(UP, buff=0.45)
        plane = NumberPlane(x_range=[-5, 5, 1], y_range=[-2, 3, 1], color=BLUE_E)
        curve = FunctionGraph(lambda x: 0.8 * np.sin(${p.p3.toFixed(1)} * x) + 1.2, x_range=[-4.2, 4.2], color=YELLOW)
        lbl = MathTex("Area ≈ Σ f(x_i) Δx  (N = ${Math.round(p.p1)})", color=TEAL, font_size=30).to_edge(DOWN, buff=0.55)

        self.play(Write(title), Create(plane), run_time=1.0)
        self.play(Create(curve), run_time=1.2)
        self.play(Write(lbl), Indicate(curve, color=GOLD), run_time=1.1)
        self.wait(1.4)
`,
  },
  {
    id: 'matrix',
    name: '2D Matrix & Eigenvectors',
    formula: 'T(v) = A·v = λ·v',
    summary: 'Watch linear transformations warp the coordinate plane, basis vectors, and invariant eigenspaces.',
    p1: { label: 'Shear (b)', min: -1.5, max: 1.5, step: 0.1, default: 0.7 },
    p2: { label: 'Scale X (a)', min: 0.4, max: 2.0, step: 0.1, default: 1.3 },
    p3: { label: 'Scale Y (d)', min: 0.4, max: 2.0, step: 0.1, default: 0.8 },
    modes: ['Animate Morph', 'Hold Transformed'],
    toManimScript: (p) => `from manim import *

class MatrixTransformScene(Scene):
    def construct(self):
        title = Text("Linear Transformation & Basis", color=BLUE, font_size=38).to_edge(UP, buff=0.45)
        plane = NumberPlane(x_range=[-5, 5, 1], y_range=[-3, 3, 1], color=BLUE_E)
        i_hat = Vector(RIGHT * 2, color=GREEN)
        j_hat = Vector(UP * 2, color=RED)
        sq = Square(side_length=2.0, color=YELLOW, fill_opacity=0.25).shift(RIGHT + UP)
        eq = MathTex("det(A) = ${(p.p2 * p.p3).toFixed(2)}", color=YELLOW, font_size=34).to_edge(DOWN, buff=0.5)

        self.play(Create(plane), Write(title), run_time=1.0)
        self.play(GrowArrow(i_hat), GrowArrow(j_hat), Create(sq), run_time=1.0)
        self.play(sq.animate.scale(1.25).rotate(PI / 8), Write(eq), run_time=1.2)
        self.wait(1.3)
`,
  },
  {
    id: 'fractal',
    name: 'Complex Julia Fractal',
    formula: 'zₙ₊₁ = zₙ² + c  (c ∈ ℂ)',
    summary: 'Real-time escape-time fractal in the complex plane with interactive parameter c = a + bi.',
    p1: { label: 'Re(c)', min: -1.0, max: 0.5, step: 0.01, default: -0.72 },
    p2: { label: 'Im(c)', min: -0.8, max: 0.8, step: 0.01, default: 0.27 },
    p3: { label: 'Zoom', min: 0.7, max: 2.2, step: 0.05, default: 1.0, unit: 'x' },
    modes: ['Cyan-Violet', 'Solar Gold', 'Deep Emerald'],
    toManimScript: (p) => `from manim import *

class ComplexPlaneScene(Scene):
    def construct(self):
        title = Text("Complex Dynamics: z² + c", color=PURPLE_A, font_size=40).to_edge(UP, buff=0.45)
        formula = MathTex("c = ${p.p1.toFixed(2)} + ${p.p2.toFixed(2)}i", color=YELLOW, font_size=34).next_to(title, DOWN, buff=0.25)
        plane = NumberPlane(x_range=[-5, 5, 1], y_range=[-3, 3, 1], color=BLUE_E)
        ring1 = Circle(radius=1.8, color=BLUE, fill_opacity=0.12)
        ring2 = Star(n=7, outer_radius=2.2, inner_radius=1.1, color=PURPLE_A, fill_opacity=0.2)

        self.play(Create(plane), Write(title), Write(formula), run_time=1.1)
        self.play(Create(ring1), run_time=0.9)
        self.play(Transform(ring1, ring2), run_time=1.4)
        self.play(Rotate(ring1, angle=PI / 3), run_time=1.1)
        self.wait(1.0)
`,
  },
];

export function renderMathLabFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  moduleId: MathLabModuleId,
  params: MathLabParams,
  timeSec: number,
  style: GlobalStyleConfig
): void {
  const rc = createRenderContext(ctx, width, height, { ...style, cameraDrift: false }, timeSec);
  clearStage(rc, style.bgPrimary);

  if (moduleId === 'surface3d') {
    draw3DSurface(ctx, width, height, params, timeSec);
  } else if (moduleId === 'fourier') {
    drawFourierEpicycles(ctx, width, height, params, timeSec);
  } else if (moduleId === 'vectorfield') {
    drawVectorField(ctx, width, height, params, timeSec);
  } else if (moduleId === 'calculus') {
    drawCalculusScene(ctx, width, height, params, timeSec);
  } else if (moduleId === 'matrix') {
    drawMatrixTransform(ctx, width, height, params, timeSec);
  } else if (moduleId === 'fractal') {
    drawJuliaFractal(ctx, width, height, params, timeSec);
  }
}

function draw3DSurface(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: MathLabParams,
  t: number
): void {
  const N = 26;
  const extent = 3.6;
  const yaw = t * 0.42;
  const pitch = (p.p3 * Math.PI) / 180;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);

  const project = (x: number, y: number, z: number) => {
    const rx = x * cosY - y * sinY;
    const ry = x * sinY + y * cosY;
    const py = ry * cosP - z * sinP;
    const pz = ry * sinP + z * cosP;
    const fov = 7.5;
    const persp = fov / (fov + pz + 4.8);
    const s = Math.min(w, h) * 0.165;
    return {
      sx: w / 2 + rx * s * persp,
      sy: h * 0.54 - py * s * persp,
      depth: pz,
    };
  };

  const evalZ = (x: number, y: number) => {
    const r = Math.hypot(x, y);
    if (p.mode === 1) {
      return p.p2 * 0.24 * (x * x - y * y) * Math.cos(t * 0.7);
    }
    if (p.mode === 2) {
      return p.p2 * 1.4 * Math.exp(-(r * r) / (3.2 / Math.max(0.5, p.p1 * 0.5)));
    }
    return (p.p2 * Math.sin(p.p1 * r - t * 2.2)) / (1 + 0.14 * r * r);
  };

  const grid: { sx: number; sy: number; depth: number; z: number }[][] = [];
  for (let i = 0; i <= N; i++) {
    const row: { sx: number; sy: number; depth: number; z: number }[] = [];
    const x = -extent + (i / N) * extent * 2;
    for (let j = 0; j <= N; j++) {
      const y = -extent + (j / N) * extent * 2;
      const z = evalZ(x, y);
      const pr = project(x, y, z);
      row.push({ ...pr, z });
    }
    grid.push(row);
  }

  interface Quad {
    pts: [
      { sx: number; sy: number },
      { sx: number; sy: number },
      { sx: number; sy: number },
      { sx: number; sy: number },
    ];
    depth: number;
    zAvg: number;
  }

  const quads: Quad[] = [];
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const a = grid[i][j];
      const b = grid[i + 1][j];
      const c = grid[i + 1][j + 1];
      const d = grid[i][j + 1];
      quads.push({
        pts: [a, b, c, d],
        depth: (a.depth + b.depth + c.depth + d.depth) / 4,
        zAvg: (a.z + b.z + c.z + d.z) / 4,
      });
    }
  }
  quads.sort((q1, q2) => q2.depth - q1.depth);

  ctx.save();
  for (const q of quads) {
    const norm = Math.max(0, Math.min(1, (q.zAvg + 1.8) / 3.6));
    const hue = 250 - norm * 165; // violet -> cyan -> gold
    ctx.beginPath();
    ctx.moveTo(q.pts[0].sx, q.pts[0].sy);
    ctx.lineTo(q.pts[1].sx, q.pts[1].sy);
    ctx.lineTo(q.pts[2].sx, q.pts[2].sy);
    ctx.lineTo(q.pts[3].sx, q.pts[3].sy);
    ctx.closePath();
    ctx.fillStyle = `hsla(${hue.toFixed(0)}, 82%, 56%, 0.42)`;
    ctx.strokeStyle = `hsla(${hue.toFixed(0)}, 90%, 72%, 0.72)`;
    ctx.lineWidth = 1;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawFourierEpicycles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: MathLabParams,
  t: number
): void {
  const harmonics = Math.round(p.p1);
  const cx0 = w * 0.27;
  const cy0 = h * 0.52;
  const baseR = Math.min(w, h) * 0.2 * p.p3;
  const omega = t * p.p2 * 1.45;

  const evalHarmonics = (phase: number) => {
    let x = cx0;
    let y = cy0;
    const circles: { x: number; y: number; r: number; nx: number; ny: number }[] = [];
    for (let k = 0; k < harmonics; k++) {
      let n = k * 2 + 1;
      let coeff = 4 / (n * Math.PI);
      if (p.mode === 1) {
        n = k + 1;
        coeff = (2 * (k % 2 === 0 ? 1 : -1)) / (n * Math.PI);
      } else if (p.mode === 2) {
        n = k * 2 + 1;
        coeff = ((8 / (Math.PI * Math.PI)) * (k % 2 === 0 ? 1 : -1)) / (n * n);
      }
      const r = Math.abs(baseR * coeff);
      const nx = x + baseR * coeff * Math.cos(n * phase);
      const ny = y - baseR * coeff * Math.sin(n * phase);
      circles.push({ x, y, r, nx, ny });
      x = nx;
      y = ny;
    }
    return { x, y, circles };
  };

  const current = evalHarmonics(omega);

  ctx.save();
  // Draw epicycle rings and arms
  for (let i = 0; i < current.circles.length; i++) {
    const c = current.circles[i];
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.strokeStyle = i === 0 ? 'rgba(88, 196, 221, 0.55)' : 'rgba(167, 139, 250, 0.42)';
    ctx.lineWidth = i === 0 ? 2 : 1.3;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(c.nx, c.ny);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(c.nx, c.ny, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#58C4DD';
    ctx.fill();
  }

  // Connector beam to waveform plot
  const waveStartX = w * 0.5;
  const waveWidth = w * 0.44;
  ctx.setLineDash([5, 5]);
  ctx.strokeStyle = 'rgba(247, 217, 111, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(current.x, current.y);
  ctx.lineTo(waveStartX, current.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Axis line for waveform
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(waveStartX, cy0);
  ctx.lineTo(waveStartX + waveWidth, cy0);
  ctx.stroke();

  // Trace synthesized wave
  ctx.beginPath();
  const samples = 260;
  for (let i = 0; i <= samples; i++) {
    const frac = i / samples;
    const phase = omega - frac * Math.PI * 4;
    const pt = evalHarmonics(phase);
    const wx = waveStartX + frac * waveWidth;
    if (i === 0) ctx.moveTo(wx, pt.y);
    else ctx.lineTo(wx, pt.y);
  }
  ctx.shadowColor = 'rgba(247, 217, 111, 0.6)';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = '#F7D96F';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Pen tip dot
  ctx.beginPath();
  ctx.arc(waveStartX, current.y, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = '#F7D96F';
  ctx.fill();
  ctx.restore();
}

function drawVectorField(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: MathLabParams,
  t: number
): void {
  const cols = Math.round(p.p3);
  const rows = Math.round((cols * h) / w);

  const field = (x: number, y: number): { vx: number; vy: number } => {
    if (p.mode === 1) {
      return { vx: x * p.p2, vy: -y * p.p2 };
    }
    if (p.mode === 2) {
      const r2 = x * x + y * y + 0.35;
      return { vx: (x * x - y * y) / r2, vy: (2 * x * y) / r2 };
    }
    return {
      vx: -y * p.p2 + Math.sin(y * 1.4) * 0.45,
      vy: x * p.p2 + Math.cos(x * 1.4) * 0.45,
    };
  };

  ctx.save();
  // Vector grid arrows
  for (let i = 0; i <= cols; i++) {
    for (let j = 0; j <= rows; j++) {
      const sx = (i + 0.5) * (w / (cols + 1));
      const sy = (j + 0.5) * (h / (rows + 1));
      const wx = ((sx - w / 2) / (w / 2)) * 3.5;
      const wy = ((h / 2 - sy) / (h / 2)) * 2.2;
      const { vx, vy } = field(wx, wy);
      const mag = Math.hypot(vx, vy) || 0.001;
      const normLen = Math.min(26, 10 + mag * 6.5);
      const dx = (vx / mag) * normLen;
      const dy = (-vy / mag) * normLen;

      const hue = Math.min(300, 185 + mag * 28);
      ctx.strokeStyle = `hsla(${hue.toFixed(0)}, 85%, 64%, 0.58)`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx - dx * 0.4, sy - dy * 0.4);
      ctx.lineTo(sx + dx * 0.6, sy + dy * 0.6);
      ctx.stroke();

      // Tiny arrow head
      const ang = Math.atan2(dy, dx);
      ctx.beginPath();
      ctx.moveTo(sx + dx * 0.6, sy + dy * 0.6);
      ctx.lineTo(
        sx + dx * 0.6 - Math.cos(ang - 0.5) * 5,
        sy + dy * 0.6 - Math.sin(ang - 0.5) * 5
      );
      ctx.moveTo(sx + dx * 0.6, sy + dy * 0.6);
      ctx.lineTo(
        sx + dx * 0.6 - Math.cos(ang + 0.5) * 5,
        sy + dy * 0.6 - Math.sin(ang + 0.5) * 5
      );
      ctx.stroke();
    }
  }

  // Advected streamline particles
  const particleCount = 120;
  for (let i = 0; i < particleCount; i++) {
    const seed = i * 17.31;
    let px = Math.sin(seed) * 3.2;
    let py = Math.cos(seed * 1.9) * 2.0;
    const steps = 16;
    const dt = 0.035 * p.p1;
    const phaseOffset = (t * p.p1 + (i % 10) * 0.25) % 2.4;

    // Advance particle forward by phaseOffset
    const advSteps = Math.floor(phaseOffset * 12);
    for (let s = 0; s < advSteps; s++) {
      const f = field(px, py);
      px += f.vx * dt;
      py += f.vy * dt;
    }

    ctx.beginPath();
    for (let s = 0; s < steps; s++) {
      const sx = w / 2 + (px / 3.5) * (w / 2);
      const sy = h / 2 - (py / 2.2) * (h / 2);
      if (s === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
      const f = field(px, py);
      px += f.vx * dt;
      py += f.vy * dt;
    }
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(88, 196, 221, 0.72)' : 'rgba(247, 217, 111, 0.62)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

function drawCalculusScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: MathLabParams,
  t: number
): void {
  const scaleX = w / 10;
  const scaleY = h / 5.4;
  const ox = w * 0.5;
  const oy = h * 0.66;

  const toCanvas = (x: number, y: number) => ({
    cx: ox + x * scaleX,
    cy: oy - y * scaleY,
  });

  const f = (x: number) => 0.75 * Math.sin(p.p3 * x) + 0.08 * x * x + 1.15;
  const df = (x: number) => 0.75 * p.p3 * Math.cos(p.p3 * x) + 0.16 * x;

  ctx.save();
  // Axes
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(40, oy);
  ctx.lineTo(w - 40, oy);
  ctx.moveTo(ox, 40);
  ctx.lineTo(ox, h - 40);
  ctx.stroke();

  // Riemann rectangles from a=-3.2 to b=3.2
  const a = -3.2;
  const b = 3.2;
  const n = Math.round(p.p1);
  const dx = (b - a) / n;
  let riemannSum = 0;

  for (let i = 0; i < n; i++) {
    const xLeft = a + i * dx;
    const sampleX = p.mode === 0 ? xLeft : p.mode === 1 ? xLeft + dx / 2 : xLeft + dx;
    const yVal = f(sampleX);
    riemannSum += yVal * dx;

    const tl = toCanvas(xLeft, yVal);
    const br = toCanvas(xLeft + dx, 0);
    ctx.fillStyle = 'rgba(88, 196, 221, 0.24)';
    ctx.strokeStyle = 'rgba(88, 196, 221, 0.78)';
    ctx.lineWidth = 1.2;
    ctx.fillRect(tl.cx, tl.cy, br.cx - tl.cx, br.cy - tl.cy);
    ctx.strokeRect(tl.cx, tl.cy, br.cx - tl.cx, br.cy - tl.cy);
  }

  // Function curve
  ctx.beginPath();
  for (let px = -4.5; px <= 4.5; px += 0.04) {
    const pt = toCanvas(px, f(px));
    if (px === -4.5) ctx.moveTo(pt.cx, pt.cy);
    else ctx.lineTo(pt.cx, pt.cy);
  }
  ctx.strokeStyle = '#F7D96F';
  ctx.lineWidth = 3.2;
  ctx.shadowColor = 'rgba(247, 217, 111, 0.55)';
  ctx.shadowBlur = 10;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Live animated tangent line oscillating gently around p.p2
  const x0 = Math.max(-3.2, Math.min(3.2, p.p2 + Math.sin(t * 0.9) * 0.35));
  const y0 = f(x0);
  const slope = df(x0);
  const t1 = toCanvas(x0 - 1.4, y0 - slope * 1.4);
  const t2 = toCanvas(x0 + 1.4, y0 + slope * 1.4);
  const p0 = toCanvas(x0, y0);

  ctx.strokeStyle = '#A78BFA';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(t1.cx, t1.cy);
  ctx.lineTo(t2.cx, t2.cy);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(p0.cx, p0.cy, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // HUD readout inside top-right corner
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.strokeStyle = 'rgba(88, 196, 221, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(w - 265, 20, 245, 72, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#9CDCEB';
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText(`Riemann Sum (N=${n}): ${riemannSum.toFixed(3)}`, w - 248, 46);
  ctx.fillStyle = '#C4B5FD';
  ctx.fillText(`Slope f'(${x0.toFixed(2)}): ${slope.toFixed(3)}`, w - 248, 72);
  ctx.restore();
}

function drawMatrixTransform(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: MathLabParams,
  t: number
): void {
  const alpha = p.mode === 1 ? 1 : 0.5 - 0.5 * Math.cos(t * 1.2);
  const a = 1 + (p.p2 - 1) * alpha;
  const b = p.p1 * alpha;
  const c = 0.25 * p.p1 * alpha;
  const d = 1 + (p.p3 - 1) * alpha;

  const scale = Math.min(w, h) * 0.11;
  const ox = w / 2;
  const oy = h / 2;
  const mapPt = (x: number, y: number) => ({
    sx: ox + (a * x + b * y) * scale,
    sy: oy - (c * x + d * y) * scale,
  });

  ctx.save();
  // Reference static grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath();
    ctx.moveTo(ox + i * scale, 0);
    ctx.lineTo(ox + i * scale, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, oy - i * scale);
    ctx.lineTo(w, oy - i * scale);
    ctx.stroke();
  }

  // Transformed grid
  for (let i = -5; i <= 5; i++) {
    ctx.strokeStyle = i === 0 ? 'rgba(248, 250, 252, 0.65)' : 'rgba(88, 196, 221, 0.35)';
    ctx.lineWidth = i === 0 ? 2 : 1.2;
    const pStart = mapPt(i, -5);
    const pEnd = mapPt(i, 5);
    ctx.beginPath();
    ctx.moveTo(pStart.sx, pStart.sy);
    ctx.lineTo(pEnd.sx, pEnd.sy);
    ctx.stroke();

    const hStart = mapPt(-5, i);
    const hEnd = mapPt(5, i);
    ctx.beginPath();
    ctx.moveTo(hStart.sx, hStart.sy);
    ctx.lineTo(hEnd.sx, hEnd.sy);
    ctx.stroke();
  }

  // Unit square area highlight (determinant)
  const u0 = mapPt(0, 0);
  const u1 = mapPt(1, 0);
  const u2 = mapPt(1, 1);
  const u3 = mapPt(0, 1);
  ctx.fillStyle = 'rgba(247, 217, 111, 0.24)';
  ctx.strokeStyle = '#F7D96F';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(u0.sx, u0.sy);
  ctx.lineTo(u1.sx, u1.sy);
  ctx.lineTo(u2.sx, u2.sy);
  ctx.lineTo(u3.sx, u3.sy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Basis vectors i-hat (green) and j-hat (coral)
  const drawVec = (to: { sx: number; sy: number }, color: string, label: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(to.sx, to.sy);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(to.sx, to.sy, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    ctx.font = '600 14px "IBM Plex Mono", monospace';
    ctx.fillText(label, to.sx + 10, to.sy - 8);
  };

  drawVec(u1, '#83C167', 'î');
  drawVec(u3, '#FC6255', 'ĵ');

  // Compute determinant & real eigenvalues
  const det = a * d - b * c;
  const tr = a + d;
  const disc = tr * tr - 4 * det;

  if (disc >= 0) {
    const l1 = (tr + Math.sqrt(disc)) / 2;
    const l2 = (tr - Math.sqrt(disc)) / 2;
    [l1, l2].forEach((lam) => {
      const vx = Math.abs(b) > 0.001 ? b : lam - d;
      const vy = Math.abs(b) > 0.001 ? lam - a : c;
      const len = Math.hypot(vx, vy);
      if (len > 0.001) {
        const nx = (vx / len) * 5;
        const ny = (vy / len) * 5;
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ox - nx * scale, oy + ny * scale);
        ctx.lineTo(ox + nx * scale, oy - ny * scale);
        ctx.stroke();
        ctx.restore();
      }
    });
  }

  // Matrix HUD
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.strokeStyle = 'rgba(88, 196, 221, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(w - 230, 20, 210, 74, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText(`[ ${a.toFixed(2)}   ${b.toFixed(2)} ]`, w - 210, 44);
  ctx.fillText(`[ ${c.toFixed(2)}   ${d.toFixed(2)} ]`, w - 210, 64);
  ctx.fillStyle = '#F7D96F';
  ctx.fillText(`det(A) = ${det.toFixed(2)}`, w - 210, 84);
  ctx.restore();
}

function drawJuliaFractal(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: MathLabParams,
  t: number
): void {
  // Fast offscreen resolution scaled cleanly for buttery 60fps interaction
  const fw = 320;
  const fh = 180;
  const off = document.createElement('canvas');
  off.width = fw;
  off.height = fh;
  const octx = off.getContext('2d');
  if (!octx) return;

  const img = octx.createImageData(fw, fh);
  const data = img.data;
  const cr = p.p1 + Math.sin(t * 0.45) * 0.03;
  const ci = p.p2 + Math.cos(t * 0.45) * 0.03;
  const zoom = p.p3;
  const maxIter = 46;

  for (let py = 0; py < fh; py++) {
    for (let px = 0; px < fw; px++) {
      let zr = ((px - fw / 2) / (0.32 * fw * zoom));
      let zi = ((py - fh / 2) / (0.32 * fw * zoom));
      let iter = 0;
      while (zr * zr + zi * zi <= 4 && iter < maxIter) {
        const tmp = zr * zr - zi * zi + cr;
        zi = 2 * zr * zi + ci;
        zr = tmp;
        iter++;
      }

      const idx = (py * fw + px) * 4;
      if (iter === maxIter) {
        data[idx] = 6;
        data[idx + 1] = 10;
        data[idx + 2] = 20;
        data[idx + 3] = 255;
      } else {
        const u = iter / maxIter;
        if (p.mode === 1) {
          data[idx] = Math.round(255 * Math.min(1, u * 2.2));
          data[idx + 1] = Math.round(195 * Math.pow(u, 0.85));
          data[idx + 2] = Math.round(70 * (1 - u));
        } else if (p.mode === 2) {
          data[idx] = Math.round(30 + 90 * u);
          data[idx + 1] = Math.round(230 * Math.pow(u, 0.65));
          data[idx + 2] = Math.round(180 * Math.pow(u, 0.9));
        } else {
          data[idx] = Math.round(80 + 145 * Math.pow(u, 1.3));
          data[idx + 1] = Math.round(195 * Math.pow(u, 0.75));
          data[idx + 2] = Math.round(245 * Math.pow(u, 0.55));
        }
        data[idx + 3] = 255;
      }
    }
  }

  octx.putImageData(img, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, 0, 0, w, h);

  ctx.fillStyle = 'rgba(10, 14, 24, 0.78)';
  ctx.beginPath();
  ctx.roundRect(w - 235, 20, 215, 42, 8);
  ctx.fill();
  ctx.fillStyle = '#9CDCEB';
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText(`c = ${cr.toFixed(3)} + ${ci.toFixed(3)}i`, w - 220, 45);
  ctx.restore();
}
