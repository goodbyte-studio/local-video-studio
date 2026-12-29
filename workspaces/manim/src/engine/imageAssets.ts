/**
 * Categorized visual asset library for Manim Studio X (ImageMobject & SVGMobject).
 * Includes 14 crisp built-in SVG illustrations + client-side automatic image optimizer for uploads.
 */

export type AssetCategory = 'Tech & Cloud' | 'Math & Science' | 'Devices & UI' | 'Uploaded';

export interface SceneImageAsset {
  name: string;
  url: string;
  img: HTMLImageElement;
  naturalWidth: number;
  naturalHeight: number;
  isBuiltin: boolean;
  category: AssetCategory;
  tags: string[];
}

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

interface BuiltinAssetSpec {
  name: string;
  category: Exclude<AssetCategory, 'Uploaded'>;
  tags: string[];
  svg: string;
}

const BUILTIN_SPECS: BuiltinAssetSpec[] = [
  {
    name: 'computer.png',
    category: 'Devices & UI',
    tags: ['monitor', 'desktop', 'player', 'screen', 'client'],
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 260" width="640" height="520">
        <rect x="28" y="20" width="264" height="164" rx="14" fill="#131B2E" stroke="#58C4DD" stroke-width="6"/>
        <rect x="44" y="36" width="232" height="132" rx="6" fill="#0B1324" stroke="#5CD0B3" stroke-width="2.5"/>
        <polygon points="145,82 145,122 184,102" fill="#58C4DD"/>
        <circle cx="160" cy="102" r="34" fill="none" stroke="#58C4DD" stroke-width="3" opacity="0.5"/>
        <rect x="64" y="148" width="192" height="6" rx="3" fill="#1E293B"/>
        <rect x="64" y="148" width="84" height="6" rx="3" fill="#F7D96F"/>
        <rect x="142" y="184" width="36" height="28" fill="#475569"/>
        <rect x="104" y="210" width="112" height="12" rx="6" fill="#64748B"/>
        <rect x="66" y="232" width="188" height="16" rx="6" fill="#1E293B" stroke="#58C4DD" stroke-width="2.5"/>
        <line x1="84" y1="240" x2="236" y2="240" stroke="#94A3B8" stroke-width="3" stroke-dasharray="10 6"/>
      </svg>
    `,
  },
  {
    name: 'server.png',
    category: 'Tech & Cloud',
    tags: ['rack', 'backend', 'api', 'hosting', 'ad server'],
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 280" width="480" height="560">
        <rect x="30" y="16" width="180" height="248" rx="14" fill="#161329" stroke="#9A72AC" stroke-width="6"/>
        <rect x="48" y="38" width="144" height="56" rx="8" fill="#1E293B" stroke="#58C4DD" stroke-width="3"/>
        <circle cx="72" cy="66" r="8" fill="#83C167"/>
        <rect x="94" y="59" width="78" height="14" rx="4" fill="#334155"/>
        <rect x="48" y="112" width="144" height="56" rx="8" fill="#1E293B" stroke="#58C4DD" stroke-width="3"/>
        <circle cx="72" cy="140" r="8" fill="#83C167"/>
        <rect x="94" y="133" width="78" height="14" rx="4" fill="#334155"/>
        <rect x="48" y="186" width="144" height="56" rx="8" fill="#1E293B" stroke="#58C4DD" stroke-width="3"/>
        <circle cx="72" cy="214" r="8" fill="#F7D96F"/>
        <rect x="94" y="207" width="78" height="14" rx="4" fill="#334155"/>
      </svg>
    `,
  },
  {
    name: 'cloud.png',
    category: 'Tech & Cloud',
    tags: ['aws', 'cdn', 'network', 'internet'],
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 220" width="640" height="440">
        <path d="M88 176h150c28 0 50-21 50-48 0-24-18-44-42-47-6-34-36-59-72-59-32 0-60 20-70 49-4-1-9-2-14-2-30 0-54 24-54 53 0 30 23 54 52 54z" fill="#132238" stroke="#58C4DD" stroke-width="7" stroke-linejoin="round"/>
        <circle cx="160" cy="116" r="22" fill="none" stroke="#5CD0B3" stroke-width="4"/>
        <path d="M160 102v28M146 116h28" stroke="#F7D96F" stroke-width="4" stroke-linecap="round"/>
      </svg>
    `,
  },
  {
    name: 'database.png',
    category: 'Tech & Cloud',
    tags: ['sql', 'storage', 'data', 'cylinder'],
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 260" width="480" height="520">
        <ellipse cx="120" cy="52" rx="82" ry="26" fill="#17253D" stroke="#5CD0B3" stroke-width="6"/>
        <path d="M38 52v156c0 14 37 26 82 26s82-12 82-26V52" fill="#101B2E" stroke="#5CD0B3" stroke-width="6"/>
        <path d="M38 104c0 14 37 26 82 26s82-12 82-26" fill="none" stroke="#58C4DD" stroke-width="4"/>
        <path d="M38 156c0 14 37 26 82 26s82-12 82-26" fill="none" stroke="#58C4DD" stroke-width="4"/>
      </svg>
    `,
  },
  {
    name: 'phone.png',
    category: 'Devices & UI',
    tags: ['mobile', 'smartphone', 'ios', 'android'],
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 300" width="360" height="600">
        <rect x="26" y="16" width="128" height="268" rx="22" fill="#111827" stroke="#58C4DD" stroke-width="6"/>
        <rect x="40" y="42" width="100" height="206" rx="6" fill="#0B1324" stroke="#334155" stroke-width="2"/>
        <rect x="70" y="26" width="40" height="6" rx="3" fill="#475569"/>
        <polygon points="80,126 80,162 112,144" fill="#F7D96F"/>
        <circle cx="90" cy="264" r="7" fill="#334155"/>
      </svg>
    `,
  },
  {
    name: 'video.png',
    category: 'Devices & UI',
    tags: ['player', 'stream', 'media', 'youtube'],
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 220" width="640" height="440">
        <rect x="20" y="24" width="280" height="172" rx="16" fill="#141824" stroke="#FC6255" stroke-width="6"/>
        <rect x="38" y="42" width="244" height="120" rx="8" fill="#0B0F19"/>
        <polygon points="142,80 142,124 184,102" fill="#FC6255"/>
        <rect x="44" y="174" width="232" height="8" rx="4" fill="#1E293B"/>
        <rect x="44" y="174" width="118" height="8" rx="4" fill="#FC6255"/>
      </svg>
    `,
  },
  {
    name: 'user.png',
    category: 'Devices & UI',
    tags: ['viewer', 'person', 'avatar', 'audience'],
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="480" height="480">
        <circle cx="120" cy="120" r="102" fill="#111827" stroke="#58C4DD" stroke-width="6"/>
        <circle cx="120" cy="92" r="34" fill="#1E293B" stroke="#F7D96F" stroke-width="5"/>
        <path d="M58 194c10-36 36-54 62-54s52 18 62 54" fill="#1E293B" stroke="#5CD0B3" stroke-width="5" stroke-linecap="round"/>
      </svg>
    `,
  },
  {
    name: 'globe.png',
    category: 'Tech & Cloud',
    tags: ['world', 'web', 'global', 'cdn'],
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="480" height="480">
        <circle cx="120" cy="120" r="94" fill="#0F1C33" stroke="#58C4DD" stroke-width="6"/>
        <ellipse cx="120" cy="120" rx="46" ry="94" fill="none" stroke="#5CD0B3" stroke-width="4"/>
        <line x1="26" y1="120" x2="214" y2="120" stroke="#58C4DD" stroke-width="4"/>
        <path d="M40 76h160M40 164h160" stroke="#58C4DD" stroke-width="3" opacity="0.7"/>
      </svg>
    `,
  },
  {
    name: 'neural_net.png',
    category: 'Math & Science',
    tags: ['ai', 'deep learning', 'neurons', 'graph', 'ml'],
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 220" width="640" height="440">
        <g stroke="#58C4DD" stroke-width="2.5" opacity="0.55">
          <line x1="56" y1="54" x2="160" y2="38"/><line x1="56" y1="54" x2="160" y2="110"/><line x1="56" y1="54" x2="160" y2="182"/>
          <line x1="56" y1="110" x2="160" y2="38"/><line x1="56" y1="110" x2="160" y2="110"/><line x1="56" y1="110" x2="160" y2="182"/>
          <line x1="56" y1="166" x2="160" y2="38"/><line x1="56" y1="166" x2="160" y2="110"/><line x1="56" y1="166" x2="160" y2="182"/>
          <line x1="160" y1="38" x2="264" y2="74"/><line x1="160" y1="38" x2="264" y2="146"/>
          <line x1="160" y1="110" x2="264" y2="74"/><line x1="160" y1="110" x2="264" y2="146"/>
          <line x1="160" y1="182" x2="264" y2="74"/><line x1="160" y1="182" x2="264" y2="146"/>
        </g>
        <g fill="#0F172A" stroke-width="4">
          <circle cx="56" cy="54" r="16" stroke="#58C4DD"/><circle cx="56" cy="110" r="16" stroke="#58C4DD"/><circle cx="56" cy="166" r="16" stroke="#58C4DD"/>
          <circle cx="160" cy="38" r="16" stroke="#A78BFA"/><circle cx="160" cy="110" r="16" stroke="#A78BFA"/><circle cx="160" cy="182" r="16" stroke="#A78BFA"/>
          <circle cx="264" cy="74" r="18" stroke="#F7D96F"/><circle cx="264" cy="146" r="18" stroke="#83C167"/>
        </g>
      </svg>
    `,
  },
  {
    name: 'atom.png',
    category: 'Math & Science',
    tags: ['physics', 'quantum', 'orbit', 'science'],
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 260" width="520" height="520">
        <g fill="none" stroke-width="5">
          <ellipse cx="130" cy="130" rx="102" ry="38" stroke="#58C4DD"/>
          <ellipse cx="130" cy="130" rx="102" ry="38" stroke="#A78BFA" transform="rotate(60 130 130)"/>
          <ellipse cx="130" cy="130" rx="102" ry="38" stroke="#5CD0B3" transform="rotate(120 130 130)"/>
        </g>
        <circle cx="130" cy="130" r="18" fill="#F7D96F"/>
        <circle cx="232" cy="130" r="8" fill="#58C4DD"/>
        <circle cx="78" cy="42" r="8" fill="#A78BFA"/>
      </svg>
    `,
  },
  {
    name: 'waveform.png',
    category: 'Math & Science',
    tags: ['fourier', 'signal', 'sine', 'audio', 'frequency'],
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" width="640" height="400">
        <line x1="20" y1="100" x2="300" y2="100" stroke="#334155" stroke-width="3"/>
        <path d="M24 100 Q58 20 92 100 T160 100 T228 100 T296 100" fill="none" stroke="#58C4DD" stroke-width="6" stroke-linecap="round"/>
        <path d="M24 100 Q41 56 58 100 T92 100 T126 100 T160 100 T194 100 T228 100 T262 100 T296 100" fill="none" stroke="#F7D96F" stroke-width="3.5" opacity="0.8"/>
      </svg>
    `,
  },
  {
    name: 'chip.png',
    category: 'Tech & Cloud',
    tags: ['cpu', 'gpu', 'processor', 'hardware', 'silicon'],
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="480" height="480">
        <g stroke="#58C4DD" stroke-width="6" stroke-linecap="round">
          <line x1="76" y1="24" x2="76" y2="52"/><line x1="120" y1="24" x2="120" y2="52"/><line x1="164" y1="24" x2="164" y2="52"/>
          <line x1="76" y1="188" x2="76" y2="216"/><line x1="120" y1="188" x2="120" y2="216"/><line x1="164" y1="188" x2="164" y2="216"/>
          <line x1="24" y1="76" x2="52" y2="76"/><line x1="24" y1="120" x2="52" y2="120"/><line x1="24" y1="164" x2="52" y2="164"/>
          <line x1="188" y1="76" x2="216" y2="76"/><line x1="188" y1="120" x2="216" y2="120"/><line x1="188" y1="164" x2="216" y2="164"/>
        </g>
        <rect x="52" y="52" width="136" height="136" rx="16" fill="#131B2E" stroke="#A78BFA" stroke-width="6"/>
        <rect x="82" y="82" width="76" height="76" rx="8" fill="#0B1324" stroke="#5CD0B3" stroke-width="4"/>
        <circle cx="120" cy="120" r="12" fill="#F7D96F"/>
      </svg>
    `,
  },
  {
    name: 'chart_bars.png',
    category: 'Math & Science',
    tags: ['analytics', 'data', 'histogram', 'statistics'],
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 220" width="560" height="440">
        <line x1="34" y1="188" x2="252" y2="188" stroke="#64748B" stroke-width="4"/>
        <line x1="34" y1="30" x2="34" y2="188" stroke="#64748B" stroke-width="4"/>
        <rect x="56" y="126" width="34" height="60" rx="6" fill="#58C4DD"/>
        <rect x="106" y="88" width="34" height="98" rx="6" fill="#A78BFA"/>
        <rect x="156" y="56" width="34" height="130" rx="6" fill="#5CD0B3"/>
        <rect x="206" y="38" width="34" height="148" rx="6" fill="#F7D96F"/>
      </svg>
    `,
  },
  {
    name: 'shield.png',
    category: 'Tech & Cloud',
    tags: ['security', 'encryption', 'auth', 'lock'],
    svg: `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 260" width="440" height="520">
        <path d="M110 22 L192 54 V126 C192 178 156 218 110 238 C64 218 28 178 28 126 V54 Z" fill="#101B2E" stroke="#5CD0B3" stroke-width="6" stroke-linejoin="round"/>
        <path d="M78 126 L102 150 L146 98" fill="none" stroke="#83C167" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `,
  },
];

export function normalizeAssetKey(pathOrName: string): string {
  const clean = pathOrName.trim().replace(/^["']|["']$/g, '').replace(/\\/g, '/');
  const parts = clean.split('/');
  return (parts[parts.length - 1] || clean).toLowerCase();
}

export function loadImageFromUrl(
  name: string,
  url: string,
  isBuiltin: boolean,
  category: AssetCategory = 'Uploaded',
  tags: string[] = []
): Promise<SceneImageAsset> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      resolve({
        name,
        url,
        img,
        naturalWidth: img.naturalWidth || 320,
        naturalHeight: img.naturalHeight || 240,
        isBuiltin,
        category,
        tags,
      });
    };
    img.onerror = () => reject(new Error(`Failed to load image "${name}"`));
    img.src = url;
  });
}

/**
 * Automatically optimize oversized raster uploads (max 1440px dimension) so canvas rendering stays 60fps.
 */
export async function optimizeUploadedImageFile(file: File): Promise<SceneImageAsset> {
  const rawUrl = URL.createObjectURL(file);
  if (file.type === 'image/svg+xml') {
    return loadImageFromUrl(file.name, rawUrl, false, 'Uploaded', ['svg', 'custom']);
  }

  try {
    const loaded = await loadImageFromUrl(file.name, rawUrl, false, 'Uploaded', ['custom']);
    const maxDim = 1440;
    if (loaded.naturalWidth <= maxDim && loaded.naturalHeight <= maxDim) {
      return loaded;
    }

    const ratio = Math.min(maxDim / loaded.naturalWidth, maxDim / loaded.naturalHeight);
    const targetW = Math.round(loaded.naturalWidth * ratio);
    const targetH = Math.round(loaded.naturalHeight * ratio);
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return loaded;

    ctx.drawImage(loaded.img, 0, 0, targetW, targetH);
    const dataUrl = canvas.toDataURL('image/png');
    URL.revokeObjectURL(rawUrl);
    return loadImageFromUrl(file.name, dataUrl, false, 'Uploaded', ['custom', 'optimized']);
  } catch (err) {
    URL.revokeObjectURL(rawUrl);
    throw err;
  }
}

export async function loadBuiltinAssets(): Promise<SceneImageAsset[]> {
  const results: SceneImageAsset[] = [];
  for (const spec of BUILTIN_SPECS) {
    try {
      const asset = await loadImageFromUrl(
        spec.name,
        svgToDataUri(spec.svg),
        true,
        spec.category,
        spec.tags
      );
      results.push(asset);
    } catch {
      // ignore fallback errors
    }
  }
  return results;
}

export function resolveImageAsset(
  requestedPath: string,
  assets: SceneImageAsset[]
): SceneImageAsset | undefined {
  const targetKey = normalizeAssetKey(requestedPath);
  const direct = assets.find(
    (a) => a.name.toLowerCase() === requestedPath.trim().toLowerCase()
  );
  if (direct) return direct;

  const byBasename = assets.find((a) => normalizeAssetKey(a.name) === targetKey);
  if (byBasename) return byBasename;

  const stripExt = (s: string) => s.replace(/\.[^.]+$/, '');
  return assets.find((a) => stripExt(normalizeAssetKey(a.name)) === stripExt(targetKey));
}
