/**
 * Authentic Manim Community color space ported from manim/utils/color/manim_colors.py.
 */

export const MANIM_COLORS = {
  WHITE: '#FFFFFF',
  GRAY_A: '#DDDDDD',
  GRAY_B: '#BBBBBB',
  GRAY_C: '#888888',
  GRAY_D: '#444444',
  GRAY_E: '#222222',
  BLACK: '#000000',
  LIGHTER_GRAY: '#DDDDDD',
  LIGHT_GRAY: '#BBBBBB',
  GRAY: '#888888',
  DARK_GRAY: '#444444',
  DARKER_GRAY: '#222222',

  PURE_RED: '#FF0000',
  PURE_GREEN: '#00FF00',
  PURE_BLUE: '#0000FF',
  PURE_CYAN: '#00FFFF',
  PURE_MAGENTA: '#FF00FF',
  PURE_YELLOW: '#FFFF00',

  BLUE_A: '#C7E9F1',
  BLUE_B: '#9CDCEB',
  BLUE_C: '#58C4DD',
  BLUE_D: '#29ABCA',
  BLUE_E: '#236B8E',
  BLUE: '#58C4DD',
  DARK_BLUE: '#236B8E',

  TEAL_A: '#ACEAD7',
  TEAL_B: '#76DDC0',
  TEAL_C: '#5CD0B3',
  TEAL_D: '#55C1A7',
  TEAL_E: '#49A88F',
  TEAL: '#5CD0B3',

  GREEN_A: '#C9E2AE',
  GREEN_B: '#A6CF8C',
  GREEN_C: '#83C167',
  GREEN_D: '#77B05D',
  GREEN_E: '#699C52',
  GREEN: '#83C167',

  YELLOW_A: '#FFF1B6',
  YELLOW_B: '#FFEA94',
  YELLOW_C: '#F7D96F',
  YELLOW_D: '#F4D345',
  YELLOW_E: '#E8C11C',
  YELLOW: '#F7D96F',

  GOLD_A: '#F7C797',
  GOLD_B: '#F9B775',
  GOLD_C: '#F0AC5F',
  GOLD_D: '#E1A158',
  GOLD_E: '#C78D46',
  GOLD: '#F0AC5F',

  RED_A: '#F7A1A3',
  RED_B: '#FF8080',
  RED_C: '#FC6255',
  RED_D: '#E65A4C',
  RED_E: '#CF5044',
  RED: '#FC6255',

  MAROON_A: '#ECABC1',
  MAROON_B: '#EC92AB',
  MAROON_C: '#C55F73',
  MAROON_D: '#A24D61',
  MAROON_E: '#94424F',
  MAROON: '#C55F73',

  PURPLE_A: '#CAA3E8',
  PURPLE_B: '#B189C6',
  PURPLE_C: '#9A72AC',
  PURPLE_D: '#715582',
  PURPLE_E: '#644172',
  PURPLE: '#9A72AC',

  PINK: '#D147BD',
  LIGHT_PINK: '#DC75CD',
  ORANGE: '#FF862F',
  LIGHT_BROWN: '#CD853F',
  DARK_BROWN: '#8B4513',
  GRAY_BROWN: '#736357',

  LOGO_WHITE: '#ECE7E2',
  LOGO_GREEN: '#87C2A5',
  LOGO_BLUE: '#525893',
  LOGO_RED: '#E07A5F',
  LOGO_BLACK: '#343434',
} as const;

export type ManimColorName = keyof typeof MANIM_COLORS;

export interface ColorFamily {
  family: string;
  shades: { name: ManimColorName; hex: string }[];
}

export const MANIM_COLOR_FAMILIES: ColorFamily[] = [
  {
    family: 'Blue',
    shades: [
      { name: 'BLUE_A', hex: MANIM_COLORS.BLUE_A },
      { name: 'BLUE_B', hex: MANIM_COLORS.BLUE_B },
      { name: 'BLUE_C', hex: MANIM_COLORS.BLUE_C },
      { name: 'BLUE_D', hex: MANIM_COLORS.BLUE_D },
      { name: 'BLUE_E', hex: MANIM_COLORS.BLUE_E },
    ],
  },
  {
    family: 'Teal',
    shades: [
      { name: 'TEAL_A', hex: MANIM_COLORS.TEAL_A },
      { name: 'TEAL_B', hex: MANIM_COLORS.TEAL_B },
      { name: 'TEAL_C', hex: MANIM_COLORS.TEAL_C },
      { name: 'TEAL_D', hex: MANIM_COLORS.TEAL_D },
      { name: 'TEAL_E', hex: MANIM_COLORS.TEAL_E },
    ],
  },
  {
    family: 'Green',
    shades: [
      { name: 'GREEN_A', hex: MANIM_COLORS.GREEN_A },
      { name: 'GREEN_B', hex: MANIM_COLORS.GREEN_B },
      { name: 'GREEN_C', hex: MANIM_COLORS.GREEN_C },
      { name: 'GREEN_D', hex: MANIM_COLORS.GREEN_D },
      { name: 'GREEN_E', hex: MANIM_COLORS.GREEN_E },
    ],
  },
  {
    family: 'Yellow',
    shades: [
      { name: 'YELLOW_A', hex: MANIM_COLORS.YELLOW_A },
      { name: 'YELLOW_B', hex: MANIM_COLORS.YELLOW_B },
      { name: 'YELLOW_C', hex: MANIM_COLORS.YELLOW_C },
      { name: 'YELLOW_D', hex: MANIM_COLORS.YELLOW_D },
      { name: 'YELLOW_E', hex: MANIM_COLORS.YELLOW_E },
    ],
  },
  {
    family: 'Gold',
    shades: [
      { name: 'GOLD_A', hex: MANIM_COLORS.GOLD_A },
      { name: 'GOLD_B', hex: MANIM_COLORS.GOLD_B },
      { name: 'GOLD_C', hex: MANIM_COLORS.GOLD_C },
      { name: 'GOLD_D', hex: MANIM_COLORS.GOLD_D },
      { name: 'GOLD_E', hex: MANIM_COLORS.GOLD_E },
    ],
  },
  {
    family: 'Red',
    shades: [
      { name: 'RED_A', hex: MANIM_COLORS.RED_A },
      { name: 'RED_B', hex: MANIM_COLORS.RED_B },
      { name: 'RED_C', hex: MANIM_COLORS.RED_C },
      { name: 'RED_D', hex: MANIM_COLORS.RED_D },
      { name: 'RED_E', hex: MANIM_COLORS.RED_E },
    ],
  },
  {
    family: 'Maroon',
    shades: [
      { name: 'MAROON_A', hex: MANIM_COLORS.MAROON_A },
      { name: 'MAROON_B', hex: MANIM_COLORS.MAROON_B },
      { name: 'MAROON_C', hex: MANIM_COLORS.MAROON_C },
      { name: 'MAROON_D', hex: MANIM_COLORS.MAROON_D },
      { name: 'MAROON_E', hex: MANIM_COLORS.MAROON_E },
    ],
  },
  {
    family: 'Purple',
    shades: [
      { name: 'PURPLE_A', hex: MANIM_COLORS.PURPLE_A },
      { name: 'PURPLE_B', hex: MANIM_COLORS.PURPLE_B },
      { name: 'PURPLE_C', hex: MANIM_COLORS.PURPLE_C },
      { name: 'PURPLE_D', hex: MANIM_COLORS.PURPLE_D },
      { name: 'PURPLE_E', hex: MANIM_COLORS.PURPLE_E },
    ],
  },
];

export const MANIM_SPECIAL_COLORS: { name: ManimColorName; hex: string }[] = [
  { name: 'PINK', hex: MANIM_COLORS.PINK },
  { name: 'LIGHT_PINK', hex: MANIM_COLORS.LIGHT_PINK },
  { name: 'ORANGE', hex: MANIM_COLORS.ORANGE },
  { name: 'LIGHT_BROWN', hex: MANIM_COLORS.LIGHT_BROWN },
  { name: 'DARK_BROWN', hex: MANIM_COLORS.DARK_BROWN },
  { name: 'LOGO_WHITE', hex: MANIM_COLORS.LOGO_WHITE },
  { name: 'LOGO_GREEN', hex: MANIM_COLORS.LOGO_GREEN },
  { name: 'LOGO_BLUE', hex: MANIM_COLORS.LOGO_BLUE },
  { name: 'LOGO_RED', hex: MANIM_COLORS.LOGO_RED },
  { name: 'WHITE', hex: MANIM_COLORS.WHITE },
  { name: 'GRAY_B', hex: MANIM_COLORS.GRAY_B },
  { name: 'GRAY_D', hex: MANIM_COLORS.GRAY_D },
];

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function interpolateColor(hexA: string, hexB: string, alpha: number): string {
  const t = Math.max(0, Math.min(1, alpha));
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

/**
 * Bezier color interpolation across an array of colors, matching benchmarks/bench_lissajous.py.
 */
export function colorMap(
  value: number,
  minValue: number,
  maxValue: number,
  colors: string[]
): string {
  if (colors.length === 0) return MANIM_COLORS.WHITE;
  if (colors.length === 1) return colors[0];
  const t = Math.max(0, Math.min(1, (value - minValue) / (maxValue - minValue || 1)));
  // De Casteljau's algorithm on RGB channels
  let pts = colors.map(hexToRgb);
  while (pts.length > 1) {
    const next: [number, number, number][] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      next.push([
        pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t,
        pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t,
        pts[i][2] + (pts[i + 1][2] - pts[i][2]) * t,
      ]);
    }
    pts = next;
  }
  return rgbToHex(pts[0][0], pts[0][1], pts[0][2]);
}

export function resolveManimColor(token: string): string {
  const trimmed = token.trim().replace(/^['"]|['"]$/g, '');
  if (trimmed.startsWith('#')) return trimmed;
  const upper = trimmed.toUpperCase() as ManimColorName;
  if (upper in MANIM_COLORS) {
    return MANIM_COLORS[upper];
  }
  return MANIM_COLORS.BLUE;
}
