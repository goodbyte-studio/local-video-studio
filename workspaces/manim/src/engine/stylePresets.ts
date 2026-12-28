/**
 * Global Design System, Motion Render Modes, Cinematic Presets, and Typography Presets
 * for Manim Studio.
 */

export type StylePresetId =
  | 'cinematic-science'
  | 'keynote-premium'
  | 'minimal-clean'
  | 'modern-explainer'
  | 'tech-documentary'
  | 'whiteboard-sketch'
  | 'chalkboard-studio'
  | 'isometric-25d'
  | 'comic-pop'
  | 'synthwave-crt'
  | 'paper-cutout';

export type BackgroundMode =
  | 'aurora'
  | 'mesh'
  | 'radial'
  | 'blueprint'
  | 'studio-grid'
  | 'paper'
  | 'chalkboard'
  | 'isometric-grid'
  | 'halftone'
  | 'synthwave-grid'
  | 'craft-paper'
  | 'solid';

export type RenderStyleMode =
  | 'motion-pro'
  | 'glass-3d'
  | 'neon-cinema'
  | 'whiteboard'
  | 'chalkboard'
  | 'isometric'
  | 'comic'
  | 'synthwave'
  | 'paper-cutout'
  | 'flat-vector';

export type TransitionType = 'fade' | 'zoom' | 'pan' | 'wipe' | 'blur';

export type SubtitleStyle = 'cinematic' | 'minimal' | 'boxed' | 'shorts-pop';

export interface TypographyPreset {
  id: string;
  label: string;
  description: string;
  headingFont: string;
  bodyFont: string;
  mathFont: string;
  fontWeight: number;
  letterSpacing: number;
}

export const TYPOGRAPHY_PRESETS: TypographyPreset[] = [
  {
    id: 'cinematic-science',
    label: 'Cinematic Science',
    description: 'Bold geometric display headings with serif mathematical formulas.',
    headingFont: '"Bricolage Grotesque", system-ui, sans-serif',
    bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    mathFont: '"Instrument Serif", Georgia, serif',
    fontWeight: 700,
    letterSpacing: -0.015,
  },
  {
    id: 'keynote-style',
    label: 'Keynote Clean',
    description: 'Ultra-crisp sans-serif clarity with restrained optical balance.',
    headingFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    mathFont: 'Georgia, serif',
    fontWeight: 700,
    letterSpacing: -0.02,
  },
  {
    id: 'minimal-academic',
    label: 'Minimal Academic',
    description: 'Classical editorial serif headings paired with technical precision.',
    headingFont: '"Instrument Serif", Georgia, serif',
    bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    mathFont: '"Instrument Serif", Georgia, serif',
    fontWeight: 500,
    letterSpacing: 0,
  },
  {
    id: 'premium-tech',
    label: 'Premium Tech',
    description: 'Monospace engineering headings with crisp technical readability.',
    headingFont: '"IBM Plex Mono", ui-monospace, monospace',
    bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    mathFont: '"IBM Plex Mono", ui-monospace, monospace',
    fontWeight: 600,
    letterSpacing: -0.01,
  },
  {
    id: 'editorial-magazine',
    label: 'Editorial Documentary',
    description: 'High-contrast documentary pairing built for visual essays.',
    headingFont: '"Bricolage Grotesque", system-ui, sans-serif',
    bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
    mathFont: '"Instrument Serif", Georgia, serif',
    fontWeight: 700,
    letterSpacing: -0.015,
  },
];

export interface GlobalStyleConfig {
  presetId: StylePresetId;
  presetName: string;
  renderStyle: RenderStyleMode;
  bgMode: BackgroundMode;
  bgPrimary: string;
  bgSecondary: string;
  accentPrimary: string;
  accentSecondary: string;
  isLightTheme: boolean;
  typographyId: string;
  headingFont: string;
  bodyFont: string;
  mathFont: string;
  glowIntensity: number; // 0 to 1
  shadowIntensity: number; // 0 to 1
  vignetteIntensity: number; // 0 to 1
  particlesEnabled: boolean;
  particleDensity: number; // 0 to 1
  cameraZoom: number; // 0.8 to 1.4
  cameraPanX: number; // -3 to 3
  cameraPanY: number; // -2 to 2
  cameraDrift: boolean;
  strokeScale: number; // 0.7 to 1.6
  subtitleStyle: SubtitleStyle;
  defaultTransition: TransitionType;
}

export interface StylePresetDefinition {
  id: StylePresetId;
  name: string;
  tagline: string;
  swatches: [string, string, string];
  config: GlobalStyleConfig;
}

export const STYLE_PRESETS: StylePresetDefinition[] = [
  {
    id: 'cinematic-science',
    name: 'Cinematic Motion',
    tagline: 'Volumetric mesh atmosphere, frosted glass depth, and luminous motion.',
    swatches: ['#070B16', '#38BDF8', '#A78BFA'],
    config: {
      presetId: 'cinematic-science',
      presetName: 'Cinematic Motion',
      renderStyle: 'motion-pro',
      bgMode: 'mesh',
      bgPrimary: '#060A15',
      bgSecondary: '#151E3B',
      accentPrimary: '#58C4DD',
      accentSecondary: '#A78BFA',
      isLightTheme: false,
      typographyId: 'cinematic-science',
      headingFont: '"Bricolage Grotesque", system-ui, sans-serif',
      bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      mathFont: '"Instrument Serif", Georgia, serif',
      glowIntensity: 0.55,
      shadowIntensity: 0.55,
      vignetteIntensity: 0.45,
      particlesEnabled: true,
      particleDensity: 0.48,
      cameraZoom: 1,
      cameraPanX: 0,
      cameraPanY: 0,
      cameraDrift: true,
      strokeScale: 1.05,
      subtitleStyle: 'cinematic',
      defaultTransition: 'zoom',
    },
  },
  {
    id: 'keynote-premium',
    name: 'Keynote Glass 3D',
    tagline: 'Obsidian stage, layered translucent glass cards, and crisp reflections.',
    swatches: ['#080A10', '#38BDF8', '#F8FAFC'],
    config: {
      presetId: 'keynote-premium',
      presetName: 'Keynote Glass 3D',
      renderStyle: 'glass-3d',
      bgMode: 'radial',
      bgPrimary: '#07090F',
      bgSecondary: '#171E30',
      accentPrimary: '#38BDF8',
      accentSecondary: '#818CF8',
      isLightTheme: false,
      typographyId: 'keynote-style',
      headingFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      mathFont: 'Georgia, serif',
      glowIntensity: 0.3,
      shadowIntensity: 0.65,
      vignetteIntensity: 0.4,
      particlesEnabled: true,
      particleDensity: 0.22,
      cameraZoom: 1,
      cameraPanX: 0,
      cameraPanY: 0,
      cameraDrift: true,
      strokeScale: 1,
      subtitleStyle: 'minimal',
      defaultTransition: 'fade',
    },
  },
  {
    id: 'modern-explainer',
    name: 'Studio Infographic',
    tagline: 'Vibrant Kurzgesagt-inspired motion depth with warm gold & emerald contrast.',
    swatches: ['#0E1426', '#FBBF24', '#34D399'],
    config: {
      presetId: 'modern-explainer',
      presetName: 'Studio Infographic',
      renderStyle: 'motion-pro',
      bgMode: 'aurora',
      bgPrimary: '#0B1224',
      bgSecondary: '#1E2A4A',
      accentPrimary: '#FBBF24',
      accentSecondary: '#34D399',
      isLightTheme: false,
      typographyId: 'editorial-magazine',
      headingFont: '"Bricolage Grotesque", system-ui, sans-serif',
      bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      mathFont: '"Instrument Serif", Georgia, serif',
      glowIntensity: 0.42,
      shadowIntensity: 0.55,
      vignetteIntensity: 0.35,
      particlesEnabled: true,
      particleDensity: 0.32,
      cameraZoom: 1,
      cameraPanX: 0,
      cameraPanY: 0,
      cameraDrift: false,
      strokeScale: 1.1,
      subtitleStyle: 'cinematic',
      defaultTransition: 'pan',
    },
  },
  {
    id: 'tech-documentary',
    name: 'Neon Cinema Grid',
    tagline: 'Perspective horizon grid with luminous beams for architecture & AI.',
    swatches: ['#050F16', '#2DD4BF', '#F59E0B'],
    config: {
      presetId: 'tech-documentary',
      presetName: 'Neon Cinema Grid',
      renderStyle: 'neon-cinema',
      bgMode: 'studio-grid',
      bgPrimary: '#050D14',
      bgSecondary: '#0E2430',
      accentPrimary: '#2DD4BF',
      accentSecondary: '#F59E0B',
      isLightTheme: false,
      typographyId: 'premium-tech',
      headingFont: '"IBM Plex Mono", ui-monospace, monospace',
      bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      mathFont: '"IBM Plex Mono", ui-monospace, monospace',
      glowIntensity: 0.72,
      shadowIntensity: 0.4,
      vignetteIntensity: 0.5,
      particlesEnabled: true,
      particleDensity: 0.35,
      cameraZoom: 1,
      cameraPanX: 0,
      cameraPanY: 0,
      cameraDrift: true,
      strokeScale: 1.08,
      subtitleStyle: 'boxed',
      defaultTransition: 'wipe',
    },
  },
  {
    id: 'minimal-clean',
    name: 'Editorial Light',
    tagline: 'Clean gallery paper canvas, crisp ink typography, and refined elevation.',
    swatches: ['#F8FAFC', '#0F172A', '#2563EB'],
    config: {
      presetId: 'minimal-clean',
      presetName: 'Editorial Light',
      renderStyle: 'glass-3d',
      bgMode: 'radial',
      bgPrimary: '#F4F7FB',
      bgSecondary: '#FFFFFF',
      accentPrimary: '#2563EB',
      accentSecondary: '#0D9488',
      isLightTheme: true,
      typographyId: 'minimal-academic',
      headingFont: '"Instrument Serif", Georgia, serif',
      bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      mathFont: '"Instrument Serif", Georgia, serif',
      glowIntensity: 0,
      shadowIntensity: 0.25,
      vignetteIntensity: 0.08,
      particlesEnabled: false,
      particleDensity: 0,
      cameraZoom: 1,
      cameraPanX: 0,
      cameraPanY: 0,
      cameraDrift: false,
      strokeScale: 0.98,
      subtitleStyle: 'boxed',
      defaultTransition: 'fade',
    },
  },
  {
    id: 'whiteboard-sketch',
    name: 'Whiteboard Sketch',
    tagline: 'Paper whiteboard canvas with organic ink strokes and animated drawing hand.',
    swatches: ['#FAF8F3', '#1E293B', '#2563EB'],
    config: {
      presetId: 'whiteboard-sketch',
      presetName: 'Whiteboard Sketch',
      renderStyle: 'whiteboard',
      bgMode: 'paper',
      bgPrimary: '#FAF8F3',
      bgSecondary: '#F1EFE8',
      accentPrimary: '#2563EB',
      accentSecondary: '#E11D48',
      isLightTheme: true,
      typographyId: 'keynote-style',
      headingFont: '"Bricolage Grotesque", system-ui, sans-serif',
      bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      mathFont: '"Instrument Serif", Georgia, serif',
      glowIntensity: 0,
      shadowIntensity: 0.14,
      vignetteIntensity: 0.05,
      particlesEnabled: false,
      particleDensity: 0,
      cameraZoom: 1,
      cameraPanX: 0,
      cameraPanY: 0,
      cameraDrift: false,
      strokeScale: 1.15,
      subtitleStyle: 'boxed',
      defaultTransition: 'wipe',
    },
  },
  {
    id: 'chalkboard-studio',
    name: 'Chalkboard Studio',
    tagline: 'Classic textured green chalkboard with dusty pastel chalk strokes.',
    swatches: ['#183128', '#F8FAFC', '#FDE047'],
    config: {
      presetId: 'chalkboard-studio',
      presetName: 'Chalkboard Studio',
      renderStyle: 'chalkboard',
      bgMode: 'chalkboard',
      bgPrimary: '#162C24',
      bgSecondary: '#203E33',
      accentPrimary: '#FDE047',
      accentSecondary: '#7DD3FC',
      isLightTheme: false,
      typographyId: 'minimal-academic',
      headingFont: '"Instrument Serif", Georgia, serif',
      bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      mathFont: '"Instrument Serif", Georgia, serif',
      glowIntensity: 0.12,
      shadowIntensity: 0.25,
      vignetteIntensity: 0.48,
      particlesEnabled: true,
      particleDensity: 0.18,
      cameraZoom: 1,
      cameraPanX: 0,
      cameraPanY: 0,
      cameraDrift: false,
      strokeScale: 1.18,
      subtitleStyle: 'minimal',
      defaultTransition: 'fade',
    },
  },
  {
    id: 'isometric-25d',
    name: 'Isometric 2.5D',
    tagline: 'Extruded 2.5D geometric shapes floating over a precision isometric studio grid.',
    swatches: ['#0C1222', '#38BDF8', '#F472B6'],
    config: {
      presetId: 'isometric-25d',
      presetName: 'Isometric 2.5D',
      renderStyle: 'isometric',
      bgMode: 'isometric-grid',
      bgPrimary: '#0B1120',
      bgSecondary: '#16223C',
      accentPrimary: '#38BDF8',
      accentSecondary: '#F472B6',
      isLightTheme: false,
      typographyId: 'premium-tech',
      headingFont: '"Bricolage Grotesque", system-ui, sans-serif',
      bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      mathFont: '"IBM Plex Mono", ui-monospace, monospace',
      glowIntensity: 0.34,
      shadowIntensity: 0.62,
      vignetteIntensity: 0.35,
      particlesEnabled: true,
      particleDensity: 0.26,
      cameraZoom: 1,
      cameraPanX: 0,
      cameraPanY: 0,
      cameraDrift: true,
      strokeScale: 1.05,
      subtitleStyle: 'cinematic',
      defaultTransition: 'zoom',
    },
  },
  {
    id: 'comic-pop',
    name: 'Comic Pop-Art',
    tagline: 'Bold ink outlines, hard comic drop shadows, and Ben-Day halftone paper.',
    swatches: ['#FFF7D6', '#111827', '#EF4444'],
    config: {
      presetId: 'comic-pop',
      presetName: 'Comic Pop-Art',
      renderStyle: 'comic',
      bgMode: 'halftone',
      bgPrimary: '#FFF6D1',
      bgSecondary: '#FFE38A',
      accentPrimary: '#EF4444',
      accentSecondary: '#2563EB',
      isLightTheme: true,
      typographyId: 'cinematic-science',
      headingFont: '"Bricolage Grotesque", system-ui, sans-serif',
      bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      mathFont: '"Bricolage Grotesque", system-ui, sans-serif',
      glowIntensity: 0,
      shadowIntensity: 0.45,
      vignetteIntensity: 0.08,
      particlesEnabled: false,
      particleDensity: 0,
      cameraZoom: 1,
      cameraPanX: 0,
      cameraPanY: 0,
      cameraDrift: false,
      strokeScale: 1.32,
      subtitleStyle: 'shorts-pop',
      defaultTransition: 'wipe',
    },
  },
  {
    id: 'synthwave-crt',
    name: 'Synthwave CRT',
    tagline: 'Retro sunset horizon, neon laser grid, RGB chromatic glow, and CRT scanlines.',
    swatches: ['#130624', '#F43F5E', '#22D3EE'],
    config: {
      presetId: 'synthwave-crt',
      presetName: 'Synthwave CRT',
      renderStyle: 'synthwave',
      bgMode: 'synthwave-grid',
      bgPrimary: '#0E041D',
      bgSecondary: '#2A0B4A',
      accentPrimary: '#22D3EE',
      accentSecondary: '#F43F5E',
      isLightTheme: false,
      typographyId: 'premium-tech',
      headingFont: '"Bricolage Grotesque", system-ui, sans-serif',
      bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      mathFont: '"IBM Plex Mono", ui-monospace, monospace',
      glowIntensity: 0.85,
      shadowIntensity: 0.5,
      vignetteIntensity: 0.55,
      particlesEnabled: true,
      particleDensity: 0.4,
      cameraZoom: 1,
      cameraPanX: 0,
      cameraPanY: 0,
      cameraDrift: true,
      strokeScale: 1.12,
      subtitleStyle: 'cinematic',
      defaultTransition: 'zoom',
    },
  },
  {
    id: 'paper-cutout',
    name: 'Paper Cutout',
    tagline: 'Layered craft-paper shapes with crisp die-cut borders and 12fps stop-motion feel.',
    swatches: ['#EFE6D5', '#D97706', '#0F766E'],
    config: {
      presetId: 'paper-cutout',
      presetName: 'Paper Cutout',
      renderStyle: 'paper-cutout',
      bgMode: 'craft-paper',
      bgPrimary: '#EFE5D3',
      bgSecondary: '#DFCFAF',
      accentPrimary: '#D97706',
      accentSecondary: '#0F766E',
      isLightTheme: true,
      typographyId: 'editorial-magazine',
      headingFont: '"Bricolage Grotesque", system-ui, sans-serif',
      bodyFont: '"Plus Jakarta Sans", system-ui, sans-serif',
      mathFont: '"Instrument Serif", Georgia, serif',
      glowIntensity: 0,
      shadowIntensity: 0.58,
      vignetteIntensity: 0.14,
      particlesEnabled: false,
      particleDensity: 0,
      cameraZoom: 1,
      cameraPanX: 0,
      cameraPanY: 0,
      cameraDrift: false,
      strokeScale: 1.15,
      subtitleStyle: 'boxed',
      defaultTransition: 'pan',
    },
  },
];

export const DEFAULT_GLOBAL_STYLE: GlobalStyleConfig = {
  ...STYLE_PRESETS[0].config,
};

export function getStylePresetById(id: StylePresetId): StylePresetDefinition {
  return STYLE_PRESETS.find((p) => p.id === id) ?? STYLE_PRESETS[0];
}
