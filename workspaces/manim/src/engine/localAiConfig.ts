/**
 * Persistent configuration for Local AI (Ollama, LM Studio, llama.cpp, OpenAI-compatible)
 * and Local Audio / TTS servers running on the user's PC.
 */

export type AiProviderMode = 'auto' | 'local' | 'gemini';
export type LocalServerPreset = 'ollama' | 'lmstudio' | 'llamacpp' | 'custom';
export type ConnectionRoute = 'auto' | 'direct' | 'proxy';
export type LocalAudioMode = 'auto' | 'local-tts' | 'gemini' | 'browser-free';

export interface LocalAiConfig {
  providerMode: AiProviderMode;
  preset: LocalServerPreset;
  baseUrl: string;
  model: string;
  apiKey: string;
  connectionRoute: ConnectionRoute;
  temperature: number;
  maxTokens: number;
  attachCapabilitiesContext: boolean;
  // Local Audio / TTS endpoint (Kokoro-FastAPI, OpenedAI-Speech, LocalAI, AllTalk, etc.)
  audioMode: LocalAudioMode;
  ttsBaseUrl: string;
  ttsModel: string;
  ttsVoice: string;
}

export const LOCAL_AI_PRESETS: Record<
  LocalServerPreset,
  {
    label: string;
    defaultUrl: string;
    defaultModel: string;
    corsHint: string;
  }
> = {
  ollama: {
    label: 'Ollama',
    defaultUrl: 'http://127.0.0.1:11434',
    defaultModel: 'qwen2.5-coder:7b',
    corsHint: 'Use Local PC Server Proxy, or set OLLAMA_ORIGINS to the exact studio origin only (e.g. http://127.0.0.1:3000).',
  },
  lmstudio: {
    label: 'LM Studio',
    defaultUrl: 'http://127.0.0.1:1234',
    defaultModel: 'local-model',
    corsHint: 'Use Local PC Server Proxy with LM Studio bound to loopback. Direct Browser needs an exact-origin CORS allowlist.',
  },
  llamacpp: {
    label: 'llama.cpp / vLLM',
    defaultUrl: 'http://127.0.0.1:8080',
    defaultModel: 'local-model',
    corsHint: 'Run llama-server bound to loopback on port 8080. Prefer Local PC Server Proxy.',
  },
  custom: {
    label: 'Custom OpenAI-Compat',
    defaultUrl: 'http://127.0.0.1:8000',
    defaultModel: 'local-model',
    corsHint: 'Any OpenAI /v1/chat/completions compatible local server works.',
  },
};

export const LOCAL_TTS_PRESETS: {
  id: string;
  label: string;
  url: string;
  model: string;
  voice: string;
}[] = [
  {
    id: 'kokoro',
    label: 'Kokoro-FastAPI (:8880)',
    url: 'http://127.0.0.1:8880',
    model: 'kokoro',
    voice: 'af_bella',
  },
  {
    id: 'openedai',
    label: 'OpenedAI-Speech (:8000)',
    url: 'http://127.0.0.1:8000',
    model: 'tts-1',
    voice: 'alloy',
  },
  {
    id: 'localai',
    label: 'LocalAI Audio (:8080)',
    url: 'http://127.0.0.1:8080',
    model: 'tts-1',
    voice: 'alloy',
  },
];

export const DEFAULT_LOCAL_AI_CONFIG: LocalAiConfig = {
  providerMode: 'auto',
  preset: 'ollama',
  baseUrl: 'http://127.0.0.1:11434',
  model: 'qwen2.5-coder:7b',
  apiKey: 'local',
  connectionRoute: 'auto',
  temperature: 0.25,
  maxTokens: 4096,
  attachCapabilitiesContext: true,
  audioMode: 'auto',
  ttsBaseUrl: 'http://127.0.0.1:8880',
  ttsModel: 'kokoro',
  ttsVoice: 'af_bella',
};

const STORAGE_KEY = 'manim_studio_local_ai_v1';

type Listener = (cfg: LocalAiConfig) => void;
const listeners = new Set<Listener>();

export function normalizeLocalBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '').replace(/\/v1$/i, '');
}

export function isLoopbackUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
  } catch {
    return false;
  }
}

export function loadLocalAiConfig(): LocalAiConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOCAL_AI_CONFIG };
    const parsed = JSON.parse(raw) as Partial<LocalAiConfig>;
    return {
      ...DEFAULT_LOCAL_AI_CONFIG,
      ...parsed,
      baseUrl: normalizeLocalBaseUrl(parsed.baseUrl || DEFAULT_LOCAL_AI_CONFIG.baseUrl),
      ttsBaseUrl: normalizeLocalBaseUrl(parsed.ttsBaseUrl || DEFAULT_LOCAL_AI_CONFIG.ttsBaseUrl),
      temperature:
        typeof parsed.temperature === 'number'
          ? Math.max(0, Math.min(1.5, parsed.temperature))
          : DEFAULT_LOCAL_AI_CONFIG.temperature,
      maxTokens:
        typeof parsed.maxTokens === 'number'
          ? Math.max(512, Math.min(16384, parsed.maxTokens))
          : DEFAULT_LOCAL_AI_CONFIG.maxTokens,
    };
  } catch {
    return { ...DEFAULT_LOCAL_AI_CONFIG };
  }
}

export function saveLocalAiConfig(next: LocalAiConfig): void {
  const normalized: LocalAiConfig = {
    ...next,
    baseUrl: normalizeLocalBaseUrl(next.baseUrl || DEFAULT_LOCAL_AI_CONFIG.baseUrl),
    ttsBaseUrl: normalizeLocalBaseUrl(next.ttsBaseUrl || DEFAULT_LOCAL_AI_CONFIG.ttsBaseUrl),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore private storage issues
  }
  listeners.forEach((fn) => fn(normalized));
}

export function subscribeLocalAiConfig(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function formatActiveAiLabel(cfg: LocalAiConfig): string {
  if (cfg.providerMode === 'gemini') return 'Cloud Gemini';
  const presetLabel = LOCAL_AI_PRESETS[cfg.preset]?.label ?? 'Local AI';
  const shortModel = cfg.model ? cfg.model.split('/').pop()?.slice(0, 20) : presetLabel;
  return cfg.providerMode === 'local' ? `Local · ${shortModel}` : `Auto · ${shortModel}`;
}
