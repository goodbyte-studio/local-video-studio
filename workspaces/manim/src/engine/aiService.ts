/**
 * Unified AI & Audio client service for Manim Studio.
 * Supports:
 * 1. Local AI running on the user's PC (Ollama, LM Studio, llama.cpp, vLLM, Custom OpenAI-compat)
 * 2. Local OpenAI-compatible Audio/TTS servers (Kokoro-FastAPI, OpenedAI-Speech, LocalAI)
 * 3. Server-side Gemini API fallback / Cloud mode (/api/ai/*)
 * Includes <think> stripping, JSON recovery, single-line Manim normalization, and 1-pass compiler self-repair.
 */

import { TransitionType } from './stylePresets';
import { COMPACT_AI_ENGINE_SPEC } from './capabilitiesSpec';
import {
  DEFAULT_LOCAL_AI_CONFIG,
  isLoopbackUrl,
  loadLocalAiConfig,
  LocalAiConfig,
} from './localAiConfig';
import { boundedResponseBytes, boundedJson, directLocalFetch, localServiceRoot } from './localHttpBoundary';
import { compileManimScript } from './scriptRunner';

export interface StoryboardSceneDraft {
  id: string;
  title: string;
  visualMetaphor: string;
  narration: string;
  durationSec: number;
  transition: TransitionType;
  keyElements: string[];
}

export interface StoryboardResponse {
  projectTitle: string;
  narrativeArc: string;
  scenes: Omit<StoryboardSceneDraft, 'id'>[];
  engineUsed?: string;
}

export interface GeneratedScenePayload {
  title: string;
  code: string;
  narration: string;
  transition: string;
}

export interface AiCommandResponse {
  updatedCode: string;
  summary: string;
  changes: string[];
  engineUsed?: string;
}

export interface QualityCheckItem {
  category: string;
  status: 'strong' | 'warning' | 'issue';
  finding: string;
  recommendation: string;
}

export interface QualityAuditResponse {
  overallScore: number;
  headline: string;
  checks: QualityCheckItem[];
  makeoverSummary: string;
  makeoverCode: string;
  engineUsed?: string;
}

export interface VoiceoverResponse {
  mimeType: string;
  base64Audio: string;
  voiceName: string;
  engineUsed?: string;
}

export interface SceneNarrationItem {
  id: string;
  narration: string;
}

export interface LocalModelDiscoveryResult {
  ok: boolean;
  detectedKind: 'ollama' | 'openai';
  models: string[];
  via: 'direct' | 'proxy';
  message: string;
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function configuredLocalRoot(value: string): string {
  const ownPort = typeof window !== 'undefined' ? Number(window.location.port || (window.location.protocol === 'https:' ? 443 : 80)) : undefined;
  const root = localServiceRoot(value, ownPort);
  if (!root) throw new Error('Use a local HTTP(S) service URL with an optional simple path prefix and /v1.');
  return root;
}

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const payload = JSON.stringify(body);
  if (new TextEncoder().encode(payload).length > 6 * 1024 * 1024) throw new Error('Request exceeds size limit.');
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload,
    redirect: 'error',
    signal: AbortSignal.timeout(135_000),
  });
  const parsed = (await boundedJson(res, 24 * 1024 * 1024)) as Record<string, unknown> | null;
  if (!res.ok) {
    const serverMsg = parsed && typeof parsed.error === 'string' ? parsed.error : `Request failed (${res.status})`;
    throw new Error(serverMsg);
  }
  if (!parsed || typeof parsed !== 'object') throw new Error('The AI server returned an invalid response. Please try again.');
  return parsed as T;
}

/**
 * Strips reasoning tags (<think>...</think>), markdown code fences, and locates the outermost JSON object.
 */
export function extractJsonFromLlmText<T>(rawText: string, label = 'Local AI'): T {
  let cleaned = rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim();

  // Remove outer markdown fence if present
  const fencedMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch && fencedMatch[1]) {
    cleaned = fencedMatch[1].trim();
  }

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      const slice = cleaned.slice(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(slice) as T;
      } catch {
        // Attempt trailing comma cleanup before failing
        const noTrailingCommas = slice.replace(/,\s*([}\]])/g, '$1');
        return JSON.parse(noTrailingCommas) as T;
      }
    }
    throw new Error(`${label} did not return valid JSON. Try another model or lower temperature.`);
  }
}

/**
 * Cleans markdown python fences and flattens unintended multi-line statements inside def construct(self):
 * so smaller local LLMs compile cleanly on the single-line Manim Studio compiler.
 */
export function normalizeManimScript(rawCode: string): string {
  let code = rawCode
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim();

  const pyMatch = code.match(/```(?:python|py)?\s*([\s\S]*?)```/i);
  if (pyMatch && pyMatch[1]) {
    code = pyMatch[1].trim();
  }

  if (!code.includes('\n') && code.includes('\\n')) {
    code = code.replace(/\\n/g, '\n');
  }

  const lines = code.split(/\r?\n/);
  const normalized: string[] = [];
  let buffer = '';
  let parenBalance = 0;

  const countBalance = (line: string): number => {
    let delta = 0;
    let quote: '"' | "'" | null = null;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '\\') {
        i++;
        continue;
      }
      if (quote) {
        if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        continue;
      }
      if (ch === '#') break;
      if (ch === '(' || ch === '[' || ch === '{') delta++;
      else if (ch === ')' || ch === ']' || ch === '}') delta--;
    }
    return delta;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (parenBalance > 0) {
      buffer = `${buffer} ${trimmed}`.replace(/\s+/g, ' ');
      parenBalance += countBalance(trimmed);
      if (parenBalance <= 0) {
        normalized.push(buffer);
        buffer = '';
        parenBalance = 0;
      }
      continue;
    }

    const balance = countBalance(rawLine);
    if (balance > 0) {
      buffer = rawLine.replace(/\s+$/, '');
      parenBalance = balance;
    } else {
      normalized.push(rawLine);
    }
  }
  if (buffer) normalized.push(buffer);

  return normalized.join('\n').trim();
}

function buildDirectChatEndpoint(cfg: LocalAiConfig): {
  url: string;
  headers: Record<string, string>;
  kind: 'ollama' | 'openai';
} {
  const baseUrl = configuredLocalRoot(cfg.baseUrl || DEFAULT_LOCAL_AI_CONFIG.baseUrl);
  if (cfg.preset === 'ollama') {
    return {
      url: `${baseUrl}/api/chat`,
      headers: { 'Content-Type': 'application/json' },
      kind: 'ollama',
    };
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (cfg.apiKey?.trim()) {
    headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;
  }
  return {
    url: `${baseUrl}/v1/chat/completions`,
    headers,
    kind: 'openai',
  };
}

async function callLocalChatDirect(
  cfg: LocalAiConfig,
  messages: ChatMessage[],
  jsonMode: boolean
): Promise<string> {
  const endpoint = buildDirectChatEndpoint(cfg);
  const body =
    endpoint.kind === 'ollama'
      ? {
          model: cfg.model,
          messages,
          stream: false,
          ...(jsonMode ? { format: 'json' } : {}),
          options: {
            temperature: cfg.temperature,
            num_predict: cfg.maxTokens,
          },
        }
      : {
          model: cfg.model,
          messages,
          temperature: cfg.temperature,
          max_tokens: cfg.maxTokens,
          stream: false,
        };

  const res = await directLocalFetch(endpoint.url, {
    method: 'POST',
    headers: endpoint.headers,
    body: JSON.stringify(body),
  }, 120_000);

  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`Local AI HTTP ${res.status}`);
  }

  const data = (await boundedJson(res)) as {
    message?: { content?: string };
    choices?: { message?: { content?: string } }[];
    error?: { message?: string } | string;
  };
  if (data.error) {
    throw new Error('Local AI returned an error. Check the service settings.');
  }
  return endpoint.kind === 'ollama'
    ? data.message?.content ?? ''
    : data.choices?.[0]?.message?.content ?? '';
}

async function callLocalChatProxy(
  cfg: LocalAiConfig,
  messages: ChatMessage[],
  jsonMode: boolean
): Promise<string> {
  const data = await postJson<{ content?: string }>('/api/local-ai/chat', {
    baseUrl: cfg.baseUrl,
    preset: cfg.preset,
    model: cfg.model,
    apiKey: cfg.apiKey,
    temperature: cfg.temperature,
    maxTokens: cfg.maxTokens,
    jsonMode,
    messages,
  });
  return data.content ?? '';
}

async function callLocalChat(
  cfg: LocalAiConfig,
  messages: ChatMessage[],
  jsonMode = true
): Promise<string> {
  if (!cfg.model?.trim()) {
    throw new Error('No Local AI model selected. Click Local AI in the top bar and pick a loaded model.');
  }

  const route = cfg.connectionRoute;
  if (route === 'proxy') {
    return callLocalChatProxy(cfg, messages, jsonMode);
  }

  if (route === 'direct') {
    return callLocalChatDirect(cfg, messages, jsonMode);
  }

  // 'auto': try browser direct first, then proxy if running on loopback host
  try {
    return await callLocalChatDirect(cfg, messages, jsonMode);
  } catch {
    const canTryProxy =
      isLoopbackUrl(cfg.baseUrl) &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    if (canTryProxy) {
      try {
        return await callLocalChatProxy(cfg, messages, jsonMode);
      } catch {
        // fall through with clear guidance
      }
    }
    throw new Error('Could not reach Local AI. Use Local PC Server Proxy or allow only this studio exact origin in your local service CORS settings.');
  }
}

/**
 * Probes a local AI server (Ollama or OpenAI-compatible LM Studio / llama.cpp) for loaded models.
 */
export async function discoverLocalModels(overrideConfig?: LocalAiConfig): Promise<LocalModelDiscoveryResult> {
  const cfg = overrideConfig ?? loadLocalAiConfig();
  const baseUrl = configuredLocalRoot(cfg.baseUrl || DEFAULT_LOCAL_AI_CONFIG.baseUrl);
  const headers: Record<string, string> = {};
  if (cfg.apiKey?.trim()) headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;

  const tryDirect = async (): Promise<LocalModelDiscoveryResult | null> => {
    const found = new Set<string>();
    let detectedKind: 'ollama' | 'openai' | null = null;

    if (cfg.preset === 'ollama') {
      try {
        const r = await directLocalFetch(`${baseUrl}/api/tags`, {}, 4000);
        if (r.ok) {
          const d = (await boundedJson(r)) as { models?: { name?: string; model?: string }[] };
          if (Array.isArray(d.models)) {
            detectedKind = 'ollama';
            d.models.forEach((m) => {
              if (m.name) found.add(m.name);
              else if (m.model) found.add(m.model);
            });
          }
        }
      } catch {
        // continue to OpenAI probe
      }
    }

    try {
      const r = await directLocalFetch(`${baseUrl}/v1/models`, { headers }, 4000);
      if (r.ok) {
        const d = (await boundedJson(r)) as { data?: { id?: string }[] };
        if (Array.isArray(d.data)) {
          if (!detectedKind) detectedKind = 'openai';
          d.data.forEach((m) => {
            if (m.id) found.add(m.id);
          });
        }
      }
    } catch {
      // ignore
    }

    if (!detectedKind && cfg.preset !== 'ollama') {
      try {
        const r = await directLocalFetch(`${baseUrl}/api/tags`, {}, 4000);
        if (r.ok) {
          const d = (await boundedJson(r)) as { models?: { name?: string; model?: string }[] };
          if (Array.isArray(d.models)) {
            detectedKind = 'ollama';
            d.models.forEach((m) => {
              if (m.name) found.add(m.name);
              else if (m.model) found.add(m.model);
            });
          }
        }
      } catch {
        // ignore
      }
    }

    if (!detectedKind) return null;
    const models = Array.from(found);
    return {
      ok: true,
      detectedKind,
      models,
      via: 'direct',
      message:
        models.length > 0
          ? `Connected directly (${detectedKind.toUpperCase()}) · ${models.length} model${models.length === 1 ? '' : 's'} ready.`
          : `Connected directly to ${baseUrl}, but no models are currently loaded.`,
    };
  };

  if (cfg.connectionRoute !== 'proxy') {
    const directRes = await tryDirect();
    if (directRes) return directRes;
    if (cfg.connectionRoute === 'direct') {
      throw new Error(
        'Direct browser probe failed. Use Local PC Server Proxy or authorize only this studio exact origin in local service CORS settings.'
      );
    }
  }

  // Try Express backend loopback proxy
  const proxyData = await postJson<{ ok: boolean; detectedKind: 'ollama' | 'openai'; models: string[] }>(
    '/api/local-ai/models',
    { baseUrl, apiKey: cfg.apiKey }
  );
  return {
    ok: true,
    detectedKind: proxyData.detectedKind,
    models: proxyData.models || [],
    via: 'proxy',
    message:
      proxyData.models?.length > 0
        ? `Connected via PC proxy (${proxyData.detectedKind.toUpperCase()}) · ${proxyData.models.length} model${proxyData.models.length === 1 ? '' : 's'} ready.`
        : `Connected via PC proxy, but no models are loaded yet.`,
  };
}

/**
 * Compiler-backed self-repair for scripts returned by smaller local models.
 */
async function ensureValidManimScriptLocal(
  rawCode: string,
  cfg: LocalAiConfig,
  availableAssets: string[]
): Promise<string> {
  let code = normalizeManimScript(rawCode);
  const firstCheck = compileManimScript(code, []);
  if (firstCheck.errors.length === 0) return code;

  // Attempt 1 quick repair call to Local AI with exact error lines
  try {
    const repairMessages: ChatMessage[] = [
      {
        role: 'system',
        content: cfg.attachCapabilitiesContext
          ? COMPACT_AI_ENGINE_SPEC
          : 'Fix Manim Python syntax for Manim Studio. Keep every statement on a single line.',
      },
      {
        role: 'user',
        content: `Fix the syntax errors below in this Manim scene script and return JSON {"fixedCode": "..."}.
Available Image Assets: ${availableAssets.join(', ')}
Compiler Errors:
${firstCheck.errors.slice(0, 8).join('\n')}

Script to fix:
\`\`\`python
${code}
\`\`\`

Rules:
- Keep every Python statement on ONE line.
- No loops, no list comprehensions, no def helpers.
- Return valid JSON with key "fixedCode".`,
      },
    ];
    const repairedRaw = await callLocalChat(cfg, repairMessages, true);
    const repairedJson = extractJsonFromLlmText<{ fixedCode?: string; updatedCode?: string; code?: string }>(
      repairedRaw,
      'Local AI auto-fix'
    );
    const candidate = normalizeManimScript(
      repairedJson.fixedCode || repairedJson.updatedCode || repairedJson.code || ''
    );
    if (candidate) {
      const secondCheck = compileManimScript(candidate, []);
      if (secondCheck.errors.length <= firstCheck.errors.length) {
        code = candidate;
      }
    }
  } catch {
    // Keep original normalized code if auto-repair parse failed
  }

  return code;
}

async function runWithProvider<T>(
  localFn: (cfg: LocalAiConfig) => Promise<T>,
  geminiFn: () => Promise<T>
): Promise<T> {
  const cfg = loadLocalAiConfig();
  if (cfg.providerMode === 'gemini') {
    return geminiFn();
  }
  if (cfg.providerMode === 'local') {
    return localFn(cfg);
  }

  // 'auto': prefer Local AI on PC, fall back cleanly to Gemini when Local AI is not running
  try {
    return await localFn(cfg);
  } catch (localErr) {
    try {
      return await geminiFn();
    } catch {
      throw localErr;
    }
  }
}

export async function generateStoryboard(params: {
  topic: string;
  audience: string;
  durationSec: number;
  stylePreset: string;
}): Promise<StoryboardResponse> {
  return runWithProvider(
    async (cfg) => {
      const sceneCount = Math.max(3, Math.min(6, Math.round((params.durationSec || 45) / 10)));
      const systemPrompt = `${
        cfg.attachCapabilitiesContext ? `${COMPACT_AI_ENGINE_SPEC}\n\n` : ''
      }You are a senior motion graphics director for Manim Studio. Output ONLY strict JSON with no markdown or commentary.`;

      const userPrompt = `Create a ${sceneCount}-scene visual explainer video storyboard for: "${params.topic}".
Target audience: ${params.audience}.
Total duration: ~${params.durationSec} seconds.
Visual aesthetic preset: ${params.stylePreset}.

Return ONLY valid JSON matching this exact shape:
{
  "projectTitle": "3-6 word title",
  "narrativeArc": "One sentence story arc",
  "scenes": [
    {
      "title": "Short scene title",
      "visualMetaphor": "Concrete layout using Manim Studio objects like StickFigure, CharacterAvatar, Model3D, StatCard, BarChart, WorldMap, DataFlow, ProgressRing, FunctionGraph",
      "narration": "15-28 word crisp voiceover script",
      "durationSec": 8,
      "transition": "fade",
      "keyElements": ["KineticTitle", "Model3D", "StatCard"]
    }
  ]
}
Supported transitions: "fade", "zoom", "pan", "wipe", "blur".`;

      const raw = await callLocalChat(
        cfg,
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        true
      );
      const parsed = extractJsonFromLlmText<Partial<StoryboardResponse>>(raw, 'Local Storyboard');
      if (!Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
        throw new Error('Local AI returned no storyboard scenes.');
      }
      return {
        projectTitle: String(parsed.projectTitle ?? 'Untitled Explainer'),
        narrativeArc: String(parsed.narrativeArc ?? ''),
        scenes: parsed.scenes,
        engineUsed: `Local (${cfg.model})`,
      };
    },
    async () => {
      const data = await postJson<Partial<StoryboardResponse>>('/api/ai/storyboard', params);
      if (!Array.isArray(data.scenes) || data.scenes.length === 0) {
        throw new Error('Storyboard response did not include any scenes. Please try again.');
      }
      return {
        projectTitle: String(data.projectTitle ?? 'Untitled Explainer'),
        narrativeArc: String(data.narrativeArc ?? ''),
        scenes: data.scenes,
        engineUsed: 'Cloud Gemini',
      };
    }
  );
}

export async function generateScenesFromStoryboard(params: {
  projectTitle: string;
  stylePreset: string;
  availableAssets: string[];
  scenes: StoryboardSceneDraft[];
}): Promise<{ scenes: GeneratedScenePayload[]; engineUsed?: string }> {
  return runWithProvider(
    async (cfg) => {
      const results: GeneratedScenePayload[] = [];
      // Generate scene-by-scene so local LLMs stay well within context & never truncate long multi-scene JSON
      for (let i = 0; i < params.scenes.length; i++) {
        const sc = params.scenes[i];
        const classBase =
          sc.title
            .replace(/[^a-zA-Z0-9]+/g, ' ')
            .trim()
            .split(/\s+/)
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join('') || `Scene${i + 1}`;

        const raw = await callLocalChat(
          cfg,
          [
            {
              role: 'system',
              content: cfg.attachCapabilitiesContext
                ? COMPACT_AI_ENGINE_SPEC
                : 'Write valid single-line Manim Studio Python scripts.',
            },
            {
              role: 'user',
              content: `Write ONE complete Manim Studio scene script for Scene ${i + 1} of "${params.projectTitle}".
Scene Title: "${sc.title}"
Visual Plan: ${sc.visualMetaphor}
Target Duration: ${sc.durationSec}s
Style Preset: ${params.stylePreset}
Key Elements: ${sc.keyElements.join(', ')}
Available Image Assets: ${params.availableAssets.join(', ')}

Requirements:
- Class name: class ${classBase}(Scene):
- Keep EVERY statement on a SINGLE line (no multi-line calls, no for loops).
- Keep all coordinates cleanly inside x in [-6.0, 6.0], y in [-3.2, 3.2] with zero text overlap.
- Prefer modern visual cards (KineticTitle, StatCard, BarChart, Model3D, StickFigure, CharacterAvatar, WorldMap, DataFlow, ProgressRing, ParticleBurst) where fitting.

Return ONLY valid JSON:
{
  "title": "${sc.title}",
  "code": "from manim import *\\n\\nclass ${classBase}(Scene):\\n    def construct(self):\\n        ...",
  "narration": ${JSON.stringify(sc.narration)},
  "transition": ${JSON.stringify(sc.transition)}
}`,
            },
          ],
          true
        );

        const parsed = extractJsonFromLlmText<Partial<GeneratedScenePayload>>(
          raw,
          `Local Scene ${i + 1}`
        );
        const verifiedCode = await ensureValidManimScriptLocal(
          String(parsed.code ?? ''),
          cfg,
          params.availableAssets
        );
        results.push({
          title: String(parsed.title ?? sc.title),
          code: verifiedCode,
          narration: String(parsed.narration ?? sc.narration),
          transition: String(parsed.transition ?? sc.transition),
        });
      }
      return { scenes: results, engineUsed: `Local (${cfg.model})` };
    },
    async () => {
      const data = await postJson<{ scenes?: GeneratedScenePayload[] }>(
        '/api/ai/generate-scenes',
        params
      );
      if (!Array.isArray(data.scenes) || data.scenes.length === 0) {
        throw new Error('Scene generator did not return any scripts. Please try again.');
      }
      return { scenes: data.scenes, engineUsed: 'Cloud Gemini' };
    }
  );
}

export async function runAiCommand(params: {
  command: string;
  code: string;
  errors: string[];
  stylePreset: string;
  availableAssets: string[];
}): Promise<AiCommandResponse> {
  return runWithProvider(
    async (cfg) => {
      const raw = await callLocalChat(
        cfg,
        [
          {
            role: 'system',
            content: cfg.attachCapabilitiesContext
              ? COMPACT_AI_ENGINE_SPEC
              : 'Modify Manim Studio Python scripts cleanly using single-line statements only.',
          },
          {
            role: 'user',
            content: `User Command: "${params.command}"
Active Style Preset: ${params.stylePreset}
Available Image Assets: ${params.availableAssets.join(', ')}
${params.errors.length > 0 ? `Compiler Errors to fix:\n${params.errors.join('\n')}\n` : ''}
Current Script:
\`\`\`python
${params.code}
\`\`\`

Apply the user's request and keep every statement on a single line.
Return ONLY valid JSON:
{
  "updatedCode": "complete runnable script string",
  "summary": "short 1-sentence summary of change",
  "changes": ["bullet 1", "bullet 2"]
}`,
          },
        ],
        true
      );
      const parsed = extractJsonFromLlmText<Partial<AiCommandResponse>>(raw, 'Local AI Command');
      if (typeof parsed.updatedCode !== 'string' || !parsed.updatedCode.trim()) {
        throw new Error('Local AI did not return updated scene code.');
      }
      const verifiedCode = await ensureValidManimScriptLocal(
        parsed.updatedCode,
        cfg,
        params.availableAssets
      );
      return {
        updatedCode: verifiedCode,
        summary: String(parsed.summary ?? 'Updated scene script with Local AI'),
        changes: Array.isArray(parsed.changes) ? parsed.changes.map(String) : [],
        engineUsed: `Local (${cfg.model})`,
      };
    },
    async () => {
      const data = await postJson<Partial<AiCommandResponse>>('/api/ai/command', params);
      if (typeof data.updatedCode !== 'string' || !data.updatedCode.trim()) {
        throw new Error('AI command did not return updated scene code. Please try again.');
      }
      return {
        updatedCode: data.updatedCode,
        summary: String(data.summary ?? 'Updated scene script'),
        changes: Array.isArray(data.changes) ? data.changes.map(String) : [],
        engineUsed: 'Cloud Gemini',
      };
    }
  );
}

export async function runQualityAudit(params: {
  code: string;
  sceneTitle: string;
  duration: number;
  stylePreset: string;
  focusArea?: string;
}): Promise<QualityAuditResponse> {
  return runWithProvider(
    async (cfg) => {
      const raw = await callLocalChat(
        cfg,
        [
          {
            role: 'system',
            content: cfg.attachCapabilitiesContext
              ? COMPACT_AI_ENGINE_SPEC
              : 'Audit Manim Studio scenes and produce a polished single-line makeover script.',
          },
          {
            role: 'user',
            content: `Audit this Manim Studio scene and produce a structured scorecard plus a cinematic makeover script.
Scene Title: "${params.sceneTitle}"
Duration: ${params.duration.toFixed(1)}s
Style Preset: ${params.stylePreset}
Focus Area: ${params.focusArea || 'full'}

Current Script:
\`\`\`python
${params.code}
\`\`\`

Return ONLY valid JSON:
{
  "overallScore": 78,
  "headline": "One-sentence assessment",
  "checks": [
    {
      "category": "Composition",
      "status": "strong",
      "finding": "Observation",
      "recommendation": "Action applied"
    }
  ],
  "makeoverSummary": "Summary of improvements",
  "makeoverCode": "Complete upgraded single-line Manim Python script"
}
Status must be one of "strong", "warning", "issue".`,
          },
        ],
        true
      );
      const parsed = extractJsonFromLlmText<Partial<QualityAuditResponse>>(raw, 'Local Quality Audit');
      const rawMakeover =
        typeof parsed.makeoverCode === 'string' && parsed.makeoverCode.trim()
          ? parsed.makeoverCode
          : params.code;
      const verifiedCode = await ensureValidManimScriptLocal(rawMakeover, cfg, []);
      return {
        overallScore: typeof parsed.overallScore === 'number' ? parsed.overallScore : 80,
        headline: String(parsed.headline ?? 'Scene quality audit completed by Local AI.'),
        checks: Array.isArray(parsed.checks) ? parsed.checks : [],
        makeoverSummary: String(
          parsed.makeoverSummary ?? 'Refined composition, hierarchy, and motion polish.'
        ),
        makeoverCode: verifiedCode,
        engineUsed: `Local (${cfg.model})`,
      };
    },
    async () => {
      const data = await postJson<Partial<QualityAuditResponse>>('/api/ai/quality-audit', params);
      const checks = Array.isArray(data.checks) ? data.checks : [];
      if (checks.length === 0 && typeof data.makeoverCode !== 'string') {
        throw new Error('Quality audit returned an incomplete report. Please try again.');
      }
      return {
        overallScore: typeof data.overallScore === 'number' ? data.overallScore : 75,
        headline: String(data.headline ?? 'Scene quality audit completed.'),
        checks,
        makeoverSummary: String(
          data.makeoverSummary ?? 'Refined composition, typography, and motion pacing.'
        ),
        makeoverCode: typeof data.makeoverCode === 'string' ? data.makeoverCode : params.code,
        engineUsed: 'Cloud Gemini',
      };
    }
  );
}

/**
 * Writes natural spoken voiceover narration scripts synced to each scene's Manim script and duration.
 */
export async function generateSceneNarrations(params: {
  stylePreset: string;
  tone?: string;
  scenes: { id: string; title: string; durationSec: number; code: string }[];
}): Promise<{ narrations: SceneNarrationItem[]; engineUsed?: string }> {
  return runWithProvider(
    async (cfg) => {
      const raw = await callLocalChat(
        cfg,
        [
          {
            role: 'system',
            content:
              'You are a documentary scriptwriter. Write concise, engaging spoken voiceover lines synced to scene visuals. Output ONLY valid JSON.',
          },
          {
            role: 'user',
            content: `Write spoken voiceover scripts for these Manim Studio scenes (~2.3 words per second of duration).
Tone: ${params.tone || 'Warm, confident explainer'}.
Style Preset: ${params.stylePreset}.

Scenes:
${JSON.stringify(
  params.scenes.map((s) => ({
    id: s.id,
    title: s.title,
    durationSec: s.durationSec,
    codeSnippet: s.code.slice(0, 750),
  })),
  null,
  2
)}

Return ONLY valid JSON:
{
  "narrations": [
    { "id": "scene-id", "narration": "Crisp spoken script..." }
  ]
}`,
          },
        ],
        true
      );
      const parsed = extractJsonFromLlmText<{ narrations?: SceneNarrationItem[] }>(
        raw,
        'Local Narration Writer'
      );
      if (!Array.isArray(parsed.narrations) || parsed.narrations.length === 0) {
        throw new Error('Local AI did not return narration lines.');
      }
      return {
        narrations: parsed.narrations.map((n) => ({
          id: String(n.id),
          narration: String(n.narration ?? '').trim(),
        })),
        engineUsed: `Local (${cfg.model})`,
      };
    },
    async () => {
      const data = await postJson<{ narrations?: SceneNarrationItem[] }>('/api/ai/narrate', params);
      if (!Array.isArray(data.narrations) || data.narrations.length === 0) {
        throw new Error('Narration writer did not return any scripts.');
      }
      return { narrations: data.narrations, engineUsed: 'Cloud Gemini' };
    }
  );
}

async function callLocalTtsDirect(
  cfg: LocalAiConfig,
  text: string,
  voiceOverride?: string
): Promise<VoiceoverResponse> {
  const ttsBaseUrl = configuredLocalRoot(cfg.ttsBaseUrl || DEFAULT_LOCAL_AI_CONFIG.ttsBaseUrl);
  const voice = voiceOverride || cfg.ttsVoice || 'af_bella';
  if (!text.trim() || text.length > 2500) throw new Error('Narration text must contain 1–2500 characters.');
  const r = await directLocalFetch(`${ttsBaseUrl}/v1/audio/speech`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: cfg.ttsModel || 'kokoro',
      input: text,
      voice,
      response_format: 'mp3',
    }),
  }, 60_000);
  if (!r.ok) {
    await r.body?.cancel();
    throw new Error(`Local TTS failed (${r.status})`);
  }
  const mimeType = (r.headers.get('content-type') || 'audio/mpeg').split(';')[0];
  if (!['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'application/octet-stream'].includes(mimeType)) {
    await r.body?.cancel(); throw new Error('Local TTS returned an unsupported content type.');
  }
  const buf = (await boundedResponseBytes(r, 16 * 1024 * 1024)).buffer;
  return {
    mimeType,
    base64Audio: arrayBufferToBase64(buf),
    voiceName: voice,
    engineUsed: `Local TTS (${cfg.ttsModel})`,
  };
}

async function callLocalTts(cfg: LocalAiConfig, text: string, voiceOverride?: string): Promise<VoiceoverResponse> {
  const voice = voiceOverride || cfg.ttsVoice || 'af_bella';
  if (cfg.connectionRoute === 'proxy') {
    const data = await postJson<VoiceoverResponse>('/api/local-ai/audio/speech', {
      ttsBaseUrl: cfg.ttsBaseUrl,
      model: cfg.ttsModel,
      voice,
      text,
    });
    return { ...data, engineUsed: `Local TTS (${cfg.ttsModel})` };
  }

  try {
    return await callLocalTtsDirect(cfg, text, voice);
  } catch (err) {
    const canTryProxy =
      isLoopbackUrl(cfg.ttsBaseUrl) &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    if (canTryProxy && cfg.connectionRoute === 'auto') {
      const data = await postJson<VoiceoverResponse>('/api/local-ai/audio/speech', {
        ttsBaseUrl: cfg.ttsBaseUrl,
        model: cfg.ttsModel,
        voice,
        text,
      });
      return { ...data, engineUsed: `Local TTS (${cfg.ttsModel})` };
    }
    throw err;
  }
}

export async function synthesizeVoiceover(params: {
  text: string;
  voiceName: string;
  style: string;
}): Promise<VoiceoverResponse> {
  const cfg = loadLocalAiConfig();

  if (cfg.audioMode === 'browser-free') {
    throw new Error(
      'Audio mode is set to Browser Free Only. Use Free Browser Narrator, or switch Audio Mode in Local AI settings.'
    );
  }

  if (cfg.audioMode === 'local-tts') {
    return callLocalTts(cfg, params.text);
  }

  if (cfg.audioMode === 'auto' && cfg.ttsBaseUrl) {
    try {
      return await callLocalTts(cfg, params.text);
    } catch (localErr) {
      try {
        const data = await postJson<Partial<VoiceoverResponse>>('/api/ai/voiceover', params);
        if (typeof data.base64Audio === 'string' && data.base64Audio) {
          return {
            mimeType: String(data.mimeType ?? 'audio/wav'),
            base64Audio: data.base64Audio,
            voiceName: String(data.voiceName ?? params.voiceName),
            engineUsed: 'Cloud Gemini TTS',
          };
        }
      } catch {
        // throw original local TTS error if Gemini is also unconfigured
      }
      throw localErr;
    }
  }

  const data = await postJson<Partial<VoiceoverResponse>>('/api/ai/voiceover', params);
  if (typeof data.base64Audio !== 'string' || !data.base64Audio) {
    throw new Error('Voiceover service returned no audio data.');
  }
  return {
    mimeType: String(data.mimeType ?? 'audio/wav'),
    base64Audio: data.base64Audio,
    voiceName: String(data.voiceName ?? params.voiceName),
    engineUsed: 'Cloud Gemini TTS',
  };
}

export async function testLocalTtsConnection(cfg: LocalAiConfig): Promise<VoiceoverResponse> {
  return callLocalTts(cfg, 'Local audio engine connected cleanly to Manim Studio.', cfg.ttsVoice);
}
