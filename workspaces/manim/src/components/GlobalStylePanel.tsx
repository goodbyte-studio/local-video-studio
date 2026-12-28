import React, { useRef } from 'react';
import { ImagePlus, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { BrandKitConfig, WatermarkCorner } from '../engine/project';
import {
  BackgroundMode,
  GlobalStyleConfig,
  RenderStyleMode,
  STYLE_PRESETS,
  StylePresetId,
  SubtitleStyle,
  TYPOGRAPHY_PRESETS,
} from '../engine/stylePresets';

interface GlobalStylePanelProps {
  style: GlobalStyleConfig;
  onChangeStyle: (next: GlobalStyleConfig) => void;
  onSelectPreset: (presetId: StylePresetId) => void;
  brandKit?: BrandKitConfig;
  onChangeBrandKit?: (next: BrandKitConfig) => void;
  onInsertIntroScene?: () => void;
  onInsertOutroScene?: () => void;
}

const RENDER_STYLES: { id: RenderStyleMode; label: string }[] = [
  { id: 'motion-pro', label: 'Motion Pro' },
  { id: 'glass-3d', label: 'Glass 3D' },
  { id: 'whiteboard', label: 'Whiteboard' },
  { id: 'chalkboard', label: 'Chalkboard' },
  { id: 'isometric', label: 'Isometric 2.5D' },
  { id: 'comic', label: 'Comic Pop-Art' },
  { id: 'synthwave', label: 'Synthwave CRT' },
  { id: 'paper-cutout', label: 'Paper Cutout' },
  { id: 'neon-cinema', label: 'Neon Cinema' },
  { id: 'flat-vector', label: 'Flat Vector' },
];

const BG_MODES: { id: BackgroundMode; label: string }[] = [
  { id: 'mesh', label: 'Volumetric Mesh' },
  { id: 'studio-grid', label: '3D Studio Grid' },
  { id: 'paper', label: 'Whiteboard Paper' },
  { id: 'chalkboard', label: 'Chalkboard' },
  { id: 'isometric-grid', label: 'Isometric Grid' },
  { id: 'halftone', label: 'Comic Halftone' },
  { id: 'synthwave-grid', label: 'Synthwave Grid' },
  { id: 'craft-paper', label: 'Craft Paper' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'radial', label: 'Studio Radial' },
  { id: 'blueprint', label: 'Blueprint' },
  { id: 'solid', label: 'Solid Matte' },
];

const SUBTITLE_STYLES: { id: SubtitleStyle; label: string }[] = [
  { id: 'cinematic', label: 'Karaoke' },
  { id: 'shorts-pop', label: 'Viral Pop' },
  { id: 'boxed', label: 'Boxed' },
  { id: 'minimal', label: 'Minimal' },
];

const WATERMARK_CORNERS: { id: WatermarkCorner; label: string }[] = [
  { id: 'top-left', label: 'Top L' },
  { id: 'top-right', label: 'Top R' },
  { id: 'bottom-left', label: 'Bot L' },
  { id: 'bottom-right', label: 'Bot R' },
];

export const GlobalStylePanel: React.FC<GlobalStylePanelProps> = ({
  style,
  onChangeStyle,
  onSelectPreset,
  brandKit,
  onChangeBrandKit,
  onInsertIntroScene,
  onInsertOutroScene,
}) => {
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const patch = (partial: Partial<GlobalStyleConfig>) => {
    onChangeStyle({ ...style, ...partial });
  };

  const patchBrand = (partial: Partial<BrandKitConfig>) => {
    if (!brandKit || !onChangeBrandKit) return;
    onChangeBrandKit({ ...brandKit, ...partial });
  };

  const handleUploadWatermark = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !brandKit || !onChangeBrandKit) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        patchBrand({ watermarkDataUrl: reader.result, watermarkName: file.name });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col gap-4 overflow-y-auto p-3.5">
      {/* Quality Presets */}
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-slate-100">Global Visual Identity</span>
        <div className="flex flex-col gap-1.5">
          {STYLE_PRESETS.map((preset) => {
            const active = style.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                  active
                    ? 'border-[#58C4DD] bg-[#58C4DD]/12 text-white'
                    : 'border-slate-800/90 bg-[#0A0F1A] text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium">{preset.name}</div>
                  <div className="truncate text-[10px] text-slate-400">{preset.tagline}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {preset.swatches.map((hex, i) => (
                    <span
                      key={i}
                      className="h-3 w-3 rounded-sm border border-white/20"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Render Engine Surface Mode */}
      <div className="flex flex-col gap-2 border-t border-slate-800/80 pt-3">
        <span className="text-xs font-semibold text-slate-200">Render Engine</span>
        <div className="grid grid-cols-2 gap-1.5">
          {RENDER_STYLES.map((rs) => (
            <button
              key={rs.id}
              type="button"
              onClick={() => patch({ renderStyle: rs.id })}
              className={`rounded-md border py-1.5 text-[11px] font-medium transition-colors ${
                style.renderStyle === rs.id
                  ? 'border-[#58C4DD] bg-[#58C4DD]/15 text-white'
                  : 'border-slate-800 bg-[#0A0F1A] text-slate-400 hover:text-slate-200'
              }`}
            >
              {rs.label}
            </button>
          ))}
        </div>
      </div>

      {/* Typography System */}
      <div className="flex flex-col gap-1.5 border-t border-slate-800/80 pt-3">
        <label htmlFor="typography-preset" className="text-xs font-semibold text-slate-200">
          Typography System
        </label>
        <select
          id="typography-preset"
          value={style.typographyId}
          onChange={(e) => {
            const tp =
              TYPOGRAPHY_PRESETS.find((t) => t.id === e.target.value) ?? TYPOGRAPHY_PRESETS[0];
            patch({
              typographyId: tp.id,
              headingFont: tp.headingFont,
              bodyFont: tp.bodyFont,
              mathFont: tp.mathFont,
            });
          }}
          className="h-8 rounded-lg border border-slate-800 bg-[#070A12] px-2.5 text-xs text-slate-100 focus:border-[#58C4DD] focus:outline-none"
        >
          {TYPOGRAPHY_PRESETS.map((tp) => (
            <option key={tp.id} value={tp.id}>
              {tp.label}
            </option>
          ))}
        </select>
      </div>

      {/* Procedural Background & Atmosphere */}
      <div className="flex flex-col gap-2 border-t border-slate-800/80 pt-3">
        <span className="text-xs font-semibold text-slate-200">Stage Atmosphere</span>
        <div className="grid grid-cols-2 gap-1.5">
          {BG_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => patch({ bgMode: m.id })}
              className={`rounded-md border py-1.5 text-[11px] font-medium transition-colors ${
                style.bgMode === m.id
                  ? 'border-[#58C4DD] bg-[#58C4DD]/15 text-white'
                  : 'border-slate-800 bg-[#0A0F1A] text-slate-400 hover:text-slate-200'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <label className="mt-1 flex cursor-pointer items-center justify-between text-xs text-slate-300">
          <span>Ambient floating particles &amp; bokeh</span>
          <input
            type="checkbox"
            checked={style.particlesEnabled}
            onChange={(e) =>
              patch({
                particlesEnabled: e.target.checked,
                particleDensity: e.target.checked ? Math.max(0.35, style.particleDensity) : 0,
              })
            }
            className="h-3.5 w-3.5 rounded accent-[#58C4DD]"
          />
        </label>
      </div>

      {/* Glow, Shadow, Vignette & Stroke */}
      <div className="flex flex-col gap-3 border-t border-slate-800/80 pt-3">
        <span className="text-xs font-semibold text-slate-200">Lighting &amp; Surface Polish</span>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px] text-slate-400">
            <span>Luminous Glow</span>
            <span className="font-mono tabular-nums text-[#58C4DD]">
              {Math.round(style.glowIntensity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={style.glowIntensity}
            onChange={(e) => patch({ glowIntensity: parseFloat(e.target.value) })}
            className="manim-slider w-full"
          />
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px] text-slate-400">
            <span>Elevation Shadow</span>
            <span className="font-mono tabular-nums text-[#58C4DD]">
              {Math.round(style.shadowIntensity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={style.shadowIntensity}
            onChange={(e) => patch({ shadowIntensity: parseFloat(e.target.value) })}
            className="manim-slider w-full"
          />
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px] text-slate-400">
            <span>Cinematic Vignette</span>
            <span className="font-mono tabular-nums text-[#58C4DD]">
              {Math.round((style.vignetteIntensity ?? 0.35) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={0.8}
            step={0.05}
            value={style.vignetteIntensity ?? 0.35}
            onChange={(e) => patch({ vignetteIntensity: parseFloat(e.target.value) })}
            className="manim-slider w-full"
          />
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px] text-slate-400">
            <span>Stroke Weight Scale</span>
            <span className="font-mono tabular-nums text-[#58C4DD]">
              {style.strokeScale.toFixed(2)}x
            </span>
          </div>
          <input
            type="range"
            min={0.7}
            max={1.5}
            step={0.05}
            value={style.strokeScale}
            onChange={(e) => patch({ strokeScale: parseFloat(e.target.value) })}
            className="manim-slider w-full"
          />
        </div>
      </div>

      {/* Dynamic Camera Rig */}
      <div className="flex flex-col gap-2.5 border-t border-slate-800/80 pt-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">Camera Framing</span>
          <button
            type="button"
            onClick={() => patch({ cameraZoom: 1, cameraPanX: 0, cameraPanY: 0 })}
            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset</span>
          </button>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px] text-slate-400">
            <span>Camera Zoom</span>
            <span className="font-mono tabular-nums text-[#58C4DD]">
              {style.cameraZoom.toFixed(2)}x
            </span>
          </div>
          <input
            type="range"
            min={0.8}
            max={1.4}
            step={0.02}
            value={style.cameraZoom}
            onChange={(e) => patch({ cameraZoom: parseFloat(e.target.value) })}
            className="manim-slider w-full"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Pan X</span>
              <span className="font-mono tabular-nums">{style.cameraPanX.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={-2.5}
              max={2.5}
              step={0.1}
              value={style.cameraPanX}
              onChange={(e) => patch({ cameraPanX: parseFloat(e.target.value) })}
              className="manim-slider w-full"
            />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Pan Y</span>
              <span className="font-mono tabular-nums">{style.cameraPanY.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={-1.8}
              max={1.8}
              step={0.1}
              value={style.cameraPanY}
              onChange={(e) => patch({ cameraPanY: parseFloat(e.target.value) })}
              className="manim-slider w-full"
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between text-xs text-slate-300">
          <span>Subtle cinematic drift</span>
          <input
            type="checkbox"
            checked={style.cameraDrift}
            onChange={(e) => patch({ cameraDrift: e.target.checked })}
            className="h-3.5 w-3.5 rounded accent-[#58C4DD]"
          />
        </label>
      </div>

      {/* Subtitle Styling */}
      <div className="flex flex-col gap-1.5 border-t border-slate-800/80 pt-3">
        <span className="text-xs font-semibold text-slate-200">Caption Style</span>
        <div className="grid grid-cols-2 gap-1.5">
          {SUBTITLE_STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => patch({ subtitleStyle: st.id })}
              className={`rounded-md border py-1.5 text-[11px] font-medium transition-colors ${
                style.subtitleStyle === st.id
                  ? 'border-[#58C4DD] bg-[#58C4DD]/15 text-white'
                  : 'border-slate-800 bg-[#0A0F1A] text-slate-400 hover:text-slate-200'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Brand Kit & Viral Shorts Overlay */}
      {brandKit && onChangeBrandKit && (
        <div className="flex flex-col gap-2.5 border-t border-slate-800/80 pt-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-100">Brand Kit &amp; Shorts Bar</span>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadWatermark}
              className="hidden"
            />
          </div>

          {/* Brand Name & Handle */}
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              value={brandKit.brandName}
              onChange={(e) => patchBrand({ brandName: e.target.value })}
              placeholder="Brand Name"
              className="h-7 rounded-md border border-slate-800 bg-[#070A12] px-2 text-[11px] text-slate-100 focus:border-[#58C4DD] focus:outline-none"
            />
            <input
              type="text"
              value={brandKit.ctaHandle}
              onChange={(e) => patchBrand({ ctaHandle: e.target.value })}
              placeholder="@handle"
              className="h-7 rounded-md border border-slate-800 bg-[#070A12] px-2 text-[11px] text-slate-100 focus:border-[#58C4DD] focus:outline-none"
            />
          </div>

          {/* Watermark Logo Upload */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-[#0A0F1A] px-2.5 text-[11px] font-medium text-slate-200 hover:border-[#58C4DD] hover:text-white"
            >
              <ImagePlus className="h-3.5 w-3.5 text-[#58C4DD]" />
              <span className="truncate">
                {brandKit.watermarkDataUrl
                  ? brandKit.watermarkName || 'Change Logo Watermark'
                  : 'Upload Logo Watermark'}
              </span>
            </button>
            {brandKit.watermarkDataUrl && (
              <button
                type="button"
                onClick={() =>
                  patchBrand({ watermarkDataUrl: undefined, watermarkName: undefined })
                }
                title="Remove watermark"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-800 bg-slate-950 text-slate-400 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {brandKit.watermarkDataUrl && (
            <div className="flex flex-col gap-2 rounded-lg border border-slate-800/80 bg-[#070B14] p-2">
              <div className="grid grid-cols-4 gap-1">
                {WATERMARK_CORNERS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => patchBrand({ watermarkCorner: c.id })}
                    className={`rounded py-1 text-[10px] font-medium ${
                      brandKit.watermarkCorner === c.id
                        ? 'bg-[#58C4DD]/20 text-[#9CDCEB]'
                        : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-0.5">
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Size</span>
                    <span className="font-mono tabular-nums">
                      {Math.round((brandKit.watermarkSize || 0.11) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={0.22}
                    step={0.01}
                    value={brandKit.watermarkSize || 0.11}
                    onChange={(e) => patchBrand({ watermarkSize: parseFloat(e.target.value) })}
                    className="manim-slider w-full"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Opacity</span>
                    <span className="font-mono tabular-nums">
                      {Math.round((brandKit.watermarkOpacity ?? 0.82) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.15}
                    max={1}
                    step={0.05}
                    value={brandKit.watermarkOpacity ?? 0.82}
                    onChange={(e) => patchBrand({ watermarkOpacity: parseFloat(e.target.value) })}
                    className="manim-slider w-full"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Video Progress Bar Toggle */}
          <div className="flex items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={brandKit.progressBarEnabled}
                onChange={(e) => patchBrand({ progressBarEnabled: e.target.checked })}
                className="h-3.5 w-3.5 rounded accent-[#58C4DD]"
              />
              <span>Retention progress bar</span>
            </label>
            {brandKit.progressBarEnabled && (
              <div className="flex items-center rounded border border-slate-800 bg-slate-950 p-0.5">
                {(['top', 'bottom'] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => patchBrand({ progressBarPosition: pos })}
                    className={`rounded px-2 py-0.5 text-[10px] font-medium capitalize ${
                      brandKit.progressBarPosition === pos
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400'
                    }`}
                  >
                    {pos}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 1-Click Branded Intro & Outro CTA Scenes */}
          {(onInsertIntroScene || onInsertOutroScene) && (
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              {onInsertIntroScene && (
                <button
                  type="button"
                  onClick={onInsertIntroScene}
                  className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-[#58C4DD]/40 bg-[#58C4DD]/10 text-[11px] font-medium text-[#9CDCEB] hover:bg-[#58C4DD]/20"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>+ Intro Card</span>
                </button>
              )}
              {onInsertOutroScene && (
                <button
                  type="button"
                  onClick={onInsertOutroScene}
                  className="inline-flex h-8 items-center justify-center gap-1 rounded-md border border-purple-500/40 bg-purple-500/10 text-[11px] font-medium text-purple-200 hover:bg-purple-500/20"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>+ Outro CTA</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
