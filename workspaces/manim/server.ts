import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { localServiceRoot } from './src/engine/localHttpBoundary.ts';
import { COMPACT_AI_ENGINE_SPEC } from './src/engine/capabilitiesSpec.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) throw new Error('Invalid PORT');
const IS_PROD = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client for text & structured JSON generation
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    timeout: 120_000,
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta Gemini client for Text-to-Speech (required for speechConfig/speechMetadata in SDK 3.x)
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    timeout: 120_000,
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const MANIM_ENGINE_SPEC = COMPACT_AI_ENGINE_SPEC;

// Treat this studio as a single-user local application, not an internet API.
function validateLoopbackUrl(rawUrl: unknown): string | null {
  const root = localServiceRoot(rawUrl, PORT);
  if (!root) return null;
  // HTTP localhost is pinned to IPv4; keep HTTPS hostname for SAN verification.
  return root.replace(/^http:\/\/localhost(?=[:/]|$)/, 'http://127.0.0.1');
}

function localRequest(req: express.Request): boolean {
  const remote = req.socket.remoteAddress;
  if (remote !== '127.0.0.1' && remote !== '::ffff:127.0.0.1' && remote !== '::1') return false;
  const host = req.headers.host;
  const portSuffix = PORT === 80 ? '' : `:${PORT}`;
  const allowed = [`127.0.0.1${portSuffix}`, `localhost${portSuffix}`];
  if (!host || !allowed.includes(host.toLowerCase())) return false;
  const origin = req.headers.origin;
  if (origin !== undefined && origin !== `http://${host.toLowerCase()}`) return false;
  return req.headers['sec-fetch-site'] !== 'cross-site';
}

// Redirects may escape the loopback boundary. Bound decompressed upstream bytes too.
function localFetch(url: string, init: RequestInit = {}) {
  return fetch(url, { ...init, redirect: 'error' });
}

async function limitedBytes(response: Response, max: number): Promise<Buffer> {
  const size = response.headers.get('content-length');
  if (size && Number(size) > max) {
    await response.body?.cancel();
    throw new Error('Response exceeds size limit');
  }
  if (!response.body) return Buffer.alloc(0);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.length;
      if (bytes > max) {
        await reader.cancel();
        throw new Error('Response exceeds size limit');
      }
      chunks.push(next.value);
    }
    return Buffer.concat(chunks);
  } finally {
    reader.releaseLock();
  }
}

async function localJson(response: Response): Promise<unknown> {
  return JSON.parse((await limitedBytes(response, 4 * 1024 * 1024)).toString('utf8'));
}

function ensureApiKey(res: express.Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets to enable AI Director, Quality Audit, and Voiceover.',
    });
    return false;
  }
  return true;
}

function handleGeminiError(res: express.Response, err: unknown, fallbackMsg: string): void {
  const message = err instanceof Error ? err.message : fallbackMsg;
  console.error('[Gemini API Error] upstream request failed');
  const status =
    message.includes('403') || message.includes('PERMISSION_DENIED')
      ? 403
      : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
        ? 429
        : message.includes('400') || message.includes('API_KEY_INVALID')
          ? 400
          : 500;
  res.status(status).json({ error: fallbackMsg });
}

function parseGeminiJson<T>(rawText: string | undefined, contextLabel: string): T {
  const cleaned = (rawText ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) {
    throw new Error(`${contextLabel} returned an empty response.`);
  }
  return JSON.parse(cleaned) as T;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    if (!localRequest(req)) {
      res.status(403).json({ error: 'Manim Studio accepts local same-origin requests only.' });
      return;
    }
    next();
  });
  let active = 0;
  let recent: number[] = [];
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') { next(); return; }
    if (!req.is('application/json')) {
      res.status(415).json({ error: 'Use application/json.' });
      return;
    }
    // A slowly delivered body never occupies a handler slot or starts work
    // after the absolute upload deadline. Discard the incomplete connection.
    const timer = setTimeout(() => req.destroy(), 15_000);
    timer.unref();
    const clear = () => clearTimeout(timer);
    req.once('end', clear);
    req.once('close', clear);
    next();
  });
  app.use(express.json({ limit: '6mb', inflate: false }));
  app.use((err: { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = err.status === 413 ? 413 : err.status === 415 ? 415 : 400;
    res.status(status).json({ error: status === 413 ? 'Request exceeds size limit.' : status === 415 ? 'Compressed request bodies are not supported.' : 'Invalid JSON request.' });
  });
  function apiPost(route: string, handler: (req: express.Request, res: express.Response) => Promise<void>) {
    app.post(route, async (req, res, next) => {
      if (req.aborted || res.destroyed) return;
      const now = Date.now();
      recent = recent.filter(t => now - t < 60_000);
      if (active >= 8 || recent.length >= 60) {
        res.status(429).json({ error: 'Too many concurrent or recent requests. Try again shortly.' });
        return;
      }
      recent.push(now);
      active++;
      // The reservation is held by actual work, even if the caller disconnects.
      // Upstream deadlines remain active; only the handler's settlement releases it.
      try { await handler(req, res); }
      catch (err) { next(err); }
      finally { active--; }
    });
  }

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // 1. AI Video Director — Step 1: Generate an editable storyboard from a topic
  apiPost('/api/ai/storyboard', async (req, res) => {
    if (!ensureApiKey(res)) return;
    try {
      const topic = String(req.body?.topic ?? '').trim();
      const audience = String(req.body?.audience ?? 'Curious learners & engineers').trim();
      const durationSec = Math.max(15, Math.min(180, Number(req.body?.durationSec) || 45));
      const stylePreset = String(req.body?.stylePreset ?? 'Cinematic Science').trim();
      const sceneCount = Math.max(3, Math.min(6, Math.round(durationSec / 10)));

      if (!topic) {
        res.status(400).json({ error: 'Please provide a topic or video idea.' });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Create a ${sceneCount}-scene visual educational video storyboard for the topic: "${topic}".
Target audience: ${audience}.
Target total duration: ~${durationSec} seconds.
Visual aesthetic preset: ${stylePreset}.
Focus on clear visual storytelling: every scene should teach one crisp concept using concrete visual metaphors, diagrams, graphs, or geometric transformations rather than walls of text. Write concise, natural voiceover narration for each scene (15-28 words per scene).`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              projectTitle: { type: Type.STRING, description: 'Short cinematic video title (3-6 words).' },
              narrativeArc: { type: Type.STRING, description: 'One-sentence overview of the story arc.' },
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING, description: 'Short scene title (2-4 words).' },
                    visualMetaphor: {
                      type: Type.STRING,
                      description: 'Concrete visual composition and animation plan for the Manim canvas.',
                    },
                    narration: {
                      type: Type.STRING,
                      description: 'Clear spoken voiceover script for this scene (15-28 words).',
                    },
                    durationSec: { type: Type.NUMBER, description: 'Target scene duration in seconds (6-14).' },
                    transition: {
                      type: Type.STRING,
                      description: 'One of: fade, zoom, pan, wipe, blur',
                    },
                    keyElements: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: '3-5 visual objects used (e.g. FunctionGraph, Arrow, MathTex, computer.png).',
                    },
                  },
                  required: ['title', 'visualMetaphor', 'narration', 'durationSec', 'transition', 'keyElements'],
                },
              },
            },
            required: ['projectTitle', 'narrativeArc', 'scenes'],
          },
        },
      });

      const parsed = parseGeminiJson<Record<string, unknown>>(response.text, 'Storyboard generator');
      res.json({
        projectTitle: parsed.projectTitle ?? 'Untitled Explainer',
        narrativeArc: parsed.narrativeArc ?? '',
        scenes: Array.isArray(parsed.scenes) ? parsed.scenes : [],
      });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to generate storyboard.');
    }
  });

  // 2. AI Video Director — Step 2: Compile approved storyboard into runnable Manim scene scripts
  apiPost('/api/ai/generate-scenes', async (req, res) => {
    if (!ensureApiKey(res)) return;
    try {
      const projectTitle = String(req.body?.projectTitle ?? 'Explainer Video').trim();
      const stylePreset = String(req.body?.stylePreset ?? 'Cinematic Science').trim();
      const availableAssets: string[] = Array.isArray(req.body?.availableAssets)
        ? req.body.availableAssets.map(String)
        : ['computer.png', 'server.png', 'cloud.png', 'database.png', 'user.png'];
      const scenes = Array.isArray(req.body?.scenes) ? req.body.scenes : [];

      if (scenes.length === 0) {
        res.status(400).json({ error: 'Storyboard must include at least one scene.' });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate complete, polished, error-free Manim Python scripts for each scene in this approved storyboard.
Project: "${projectTitle}"
Style Preset: "${stylePreset}"
Available built-in image assets (use only these exact filenames if using ImageMobject): ${availableAssets.join(', ')}.

Storyboard Scenes:
${JSON.stringify(scenes, null, 2)}

Requirements:
- Every scene must be an independent runnable Manim script with class <CamelCaseName>(Scene): def construct(self):
- Every statement must be on a single line (no multi-line calls, no loops).
- Use strong visual composition: headline at top (.to_edge(UP, buff=0.45)), visual centerpiece in middle, concise takeaway below using .next_to(..., DOWN, buff=0.4).
- Use smooth motion cues: FadeIn(..., shift=UP * 0.4), GrowArrow, MoveAlongPath, Transform, Indicate, Flash, Circumscribe, .animate.shift(...).
- Match total run_time + self.wait() approximately to each scene's durationSec.`,
        config: {
          systemInstruction: MANIM_ENGINE_SPEC,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    code: { type: Type.STRING, description: 'Complete runnable Manim Python script.' },
                    narration: { type: Type.STRING },
                    transition: { type: Type.STRING },
                  },
                  required: ['title', 'code', 'narration', 'transition'],
                },
              },
            },
            required: ['scenes'],
          },
        },
      });

      const parsed = parseGeminiJson<Record<string, unknown>>(response.text, 'Scene generator');
      res.json({
        scenes: Array.isArray(parsed.scenes) ? parsed.scenes : [],
      });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to generate Manim scripts from storyboard.');
    }
  });

  // 3. AI Command Bar & Code Fixer
  apiPost('/api/ai/command', async (req, res) => {
    if (!ensureApiKey(res)) return;
    try {
      const command = String(req.body?.command ?? '').trim();
      const code = String(req.body?.code ?? '');
      const errors: string[] = Array.isArray(req.body?.errors) ? req.body.errors.map(String) : [];
      const stylePreset = String(req.body?.stylePreset ?? 'Cinematic Science').trim();
      const availableAssets: string[] = Array.isArray(req.body?.availableAssets)
        ? req.body.availableAssets.map(String)
        : [];

      if (!command) {
        res.status(400).json({ error: 'Please enter a creative direction or command.' });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `User Command: "${command}"
Active Style Preset: ${stylePreset}
Available Image Assets: ${availableAssets.join(', ')}
${errors.length > 0 ? `Current Script Diagnostics to fix:\n${errors.join('\n')}\n` : ''}
Current Scene Script:
\`\`\`python
${code}
\`\`\`

Apply the user's command cleanly while preserving the educational meaning and ensuring 100% compatibility with our Manim Studio X engine. Keep every Python statement on a single line.`,
        config: {
          systemInstruction: MANIM_ENGINE_SPEC,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              updatedCode: { type: Type.STRING, description: 'The complete updated runnable Manim script.' },
              summary: { type: Type.STRING, description: 'Short 1-sentence summary of what was upgraded.' },
              changes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-4 concise bullet changes made.',
              },
            },
            required: ['updatedCode', 'summary', 'changes'],
          },
        },
      });

      const parsed = parseGeminiJson<Record<string, unknown>>(response.text, 'AI Command');
      res.json({
        updatedCode: typeof parsed.updatedCode === 'string' ? parsed.updatedCode : code,
        summary: parsed.summary ?? 'Applied creative command.',
        changes: Array.isArray(parsed.changes) ? parsed.changes : [],
      });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to run AI command.');
    }
  });

  // 4. Cinematic Quality Engine & One-Click Video Makeover
  apiPost('/api/ai/quality-audit', async (req, res) => {
    if (!ensureApiKey(res)) return;
    try {
      const code = String(req.body?.code ?? '');
      const sceneTitle = String(req.body?.sceneTitle ?? 'Scene').trim();
      const stylePreset = String(req.body?.stylePreset ?? 'Cinematic Science').trim();
      const duration = Number(req.body?.duration) || 0;
      const focusArea = String(req.body?.focusArea ?? 'full').trim();

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Audit this Manim scene as a senior motion graphics director and produce BOTH a structured quality scorecard AND an upgraded "One-Click Cinematic Makeover" version of the script.
Scene Title: "${sceneTitle}"
Duration: ${duration.toFixed(1)}s
Style Preset: ${stylePreset}
Focus Area: ${focusArea}

Current Script:
\`\`\`python
${code}
\`\`\`

Inspect for:
1. Composition & Spacing (overlapping coordinates, margins near frame edge, balanced layout)
2. Typography & Hierarchy (readable font sizes, clear title vs subtitle contrast)
3. Pacing & Timing (abrupt runs, missing breathing waits)
4. Visual Storytelling & Motion (static shapes vs dynamic directional FadeIn, GrowArrow, Indicate, Circumscribe, Transform, .animate)
5. Color Harmony (cohesive palette matching ${stylePreset})

CRITICAL: In makeoverCode, preserve the exact mathematical/educational concept while significantly upgrading layout, hierarchy, pacing, and motion polish. Keep every Python statement on a single line and strictly within the supported Manim Studio X syntax.`,
        config: {
          systemInstruction: MANIM_ENGINE_SPEC,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallScore: { type: Type.INTEGER, description: 'Quality score from 0 to 100.' },
              headline: { type: Type.STRING, description: 'Concise 1-sentence director assessment.' },
              checks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: {
                      type: Type.STRING,
                      description: 'Composition | Typography | Pacing | Motion | Color | Storytelling',
                    },
                    status: { type: Type.STRING, description: 'strong | warning | issue' },
                    finding: { type: Type.STRING, description: 'Specific observation from the actual script.' },
                    recommendation: { type: Type.STRING, description: 'Concrete fix applied in makeover.' },
                  },
                  required: ['category', 'status', 'finding', 'recommendation'],
                },
              },
              makeoverSummary: { type: Type.STRING, description: 'Short summary of the cinematic makeover.' },
              makeoverCode: { type: Type.STRING, description: 'Upgraded runnable Manim Python script.' },
            },
            required: ['overallScore', 'headline', 'checks', 'makeoverSummary', 'makeoverCode'],
          },
        },
      });

      const parsed = parseGeminiJson<Record<string, unknown>>(response.text, 'Quality Audit');
      res.json({
        overallScore: typeof parsed.overallScore === 'number' ? parsed.overallScore : 78,
        headline: parsed.headline ?? 'Scene quality audit completed.',
        checks: Array.isArray(parsed.checks) ? parsed.checks : [],
        makeoverSummary:
          parsed.makeoverSummary ?? 'Refined composition, typography, spacing, and motion polish.',
        makeoverCode: typeof parsed.makeoverCode === 'string' ? parsed.makeoverCode : code,
      });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to complete Cinematic Quality Audit.');
    }
  });

  // 5. Audio Studio — Real Gemini Text-to-Speech Narration (WAV audio)
  apiPost('/api/ai/voiceover', async (req, res) => {
    if (!ensureApiKey(res)) return;
    try {
      const text = String(req.body?.text ?? '').trim();
      const allowedVoices = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
      const requestedVoice = String(req.body?.voiceName ?? 'Kore');
      const voiceName = allowedVoices.has(requestedVoice) ? requestedVoice : 'Kore';
      const style = String(
        req.body?.style ?? 'Warm, clear documentary narrator with crisp pacing'
      ).trim();

      if (!text) {
        res.status(400).json({ error: 'Please enter narration text to synthesize.' });
        return;
      }
      if (text.length > 2000) {
        res.status(400).json({ error: 'Narration text must be under 2000 characters per scene.' });
        return;
      }

      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: {
                  style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'TTS model returned no audio payload.' });
        return;
      }

      res.json({
        mimeType: 'audio/wav',
        base64Audio,
        voiceName,
      });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to synthesize voiceover.');
    }
  });

  // 6. AI Scene Narration Writer (for existing scenes)
  apiPost('/api/ai/narrate', async (req, res) => {
    if (!ensureApiKey(res)) return;
    try {
      const stylePreset = String(req.body?.stylePreset ?? 'Cinematic Science').trim();
      const tone = String(req.body?.tone ?? 'Clear, engaging documentary explainer').trim();
      const scenes = Array.isArray(req.body?.scenes) ? req.body.scenes : [];
      if (scenes.length === 0) {
        res.status(400).json({ error: 'Provide at least one scene to narrate.' });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Write crisp, natural spoken voiceover narration scripts for each Manim Studio scene below.
Tone: ${tone}. Style Preset: ${stylePreset}.
Match word count to each scene's duration (~2.4 spoken words per second, with natural pauses).

Scenes:
${JSON.stringify(scenes, null, 2)}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              narrations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    narration: { type: Type.STRING },
                  },
                  required: ['id', 'narration'],
                },
              },
            },
            required: ['narrations'],
          },
        },
      });

      const parsed = parseGeminiJson<Record<string, unknown>>(response.text, 'Narration writer');
      res.json({
        narrations: Array.isArray(parsed.narrations) ? parsed.narrations : [],
      });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to generate scene narrations.');
    }
  });

  // 7. Loopback-Restricted Local AI Proxy Routes (Ollama / LM Studio / llama.cpp / Local TTS)
  // Only allows connections to localhost / 127.0.0.1 / ::1 to prevent outbound network abuse.
  apiPost('/api/local-ai/models', async (req, res) => {
    const baseUrl = validateLoopbackUrl(req.body?.baseUrl);
    if (!baseUrl) {
      res.status(400).json({
        error: 'Local AI proxy only accepts loopback URLs (http://127.0.0.1:... or http://localhost:...).',
      });
      return;
    }

    const apiKey = String(req.body?.apiKey ?? 'local').trim();
    const models = new Set<string>();
    let detectedKind: 'ollama' | 'openai' | null = null;


    // Probe Ollama /api/tags
    try {
      const r = await localFetch(`${baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(4500),
      });
      if (r.ok) {
        const data = (await localJson(r)) as { models?: { name?: string; model?: string }[] };
        if (Array.isArray(data.models)) {
          detectedKind = 'ollama';
          for (const m of data.models) {
            if (m.name) models.add(m.name);
            else if (m.model) models.add(m.model);
          }
        }
      }
    } catch (e) {
      // The direct probe may be unavailable; continue to the other protocol.
    }

    // Probe OpenAI-compatible /v1/models (LM Studio, llama.cpp, vLLM, Ollama v1)
    try {
      const headers: Record<string, string> = {};
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      const r = await localFetch(`${baseUrl}/v1/models`, {
        headers,
        signal: AbortSignal.timeout(4500),
      });
      if (r.ok) {
        const data = (await localJson(r)) as { data?: { id?: string }[] };
        if (Array.isArray(data.data)) {
          if (!detectedKind) detectedKind = 'openai';
          for (const m of data.data) {
            if (m.id) models.add(m.id);
          }
        }
      }
    } catch (e) {
      // Report a bounded, generic connection failure below.
    }

    if (!detectedKind) {
      res.status(502).json({
        error: 'Could not reach a compatible local AI server. Check the service URL and credentials.'
      });
      return;
    }

    res.json({
      ok: true,
      detectedKind,
      models: Array.from(models),
    });
  });

  apiPost('/api/local-ai/chat', async (req, res) => {
    const baseUrl = validateLoopbackUrl(req.body?.baseUrl);
    if (!baseUrl) {
      res.status(400).json({
        error: 'Local AI proxy only accepts loopback URLs (http://127.0.0.1:... or http://localhost:...).',
      });
      return;
    }

    const preset = String(req.body?.preset ?? 'ollama');
    const model = String(req.body?.model ?? '').trim();
    const apiKey = String(req.body?.apiKey ?? 'local').trim();
    const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];
    const temperature = Math.max(0, Math.min(1.5, Number(req.body?.temperature ?? 0.25)));
    const maxTokens = Math.max(256, Math.min(16384, Number(req.body?.maxTokens ?? 4096)));
    const jsonMode = Boolean(req.body?.jsonMode);

    if (!model || messages.length === 0) {
      res.status(400).json({ error: 'Model and messages are required.' });
      return;
    }

    try {
      if (preset === 'ollama') {
        const r = await localFetch(`${baseUrl}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            messages,
            stream: false,
            ...(jsonMode ? { format: 'json' } : {}),
            options: {
              temperature,
              num_predict: maxTokens,
            },
          }),
          signal: AbortSignal.timeout(120_000),
        });
        const data = (await localJson(r)) as {
          message?: { content?: string };
          error?: string;
        };
        if (!r.ok || data.error) {
          res.status(502).json({ error: `Local Ollama request failed (${r.status})` });
          return;
        }
        res.json({ content: data.message?.content ?? '', model });
        return;
      }

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

      const r = await localFetch(`${baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages,
          temperature,
          max_tokens: maxTokens,
          stream: false,
        }),
        signal: AbortSignal.timeout(120_000),
      });
      const data = (await localJson(r)) as {
        choices?: { message?: { content?: string } }[];
        error?: { message?: string } | string;
      };
      if (!r.ok || data.error) {
        const msg = `Local AI server request failed (${r.status})`;
        res.status(502).json({ error: msg });
        return;
      }
      res.json({
        content: data.choices?.[0]?.message?.content ?? '',
        model,
      });
    } catch (err) {
      res.status(502).json({ error: 'Local AI proxy request failed.' });
    }
  });

  apiPost('/api/local-ai/audio/speech', async (req, res) => {
    const ttsBaseUrl = validateLoopbackUrl(req.body?.ttsBaseUrl);
    if (!ttsBaseUrl) {
      res.status(400).json({
        error: 'Local TTS proxy only accepts loopback URLs (http://127.0.0.1:... or http://localhost:...).',
      });
      return;
    }

    const input = String(req.body?.text ?? '').trim();
    const model = String(req.body?.model ?? 'kokoro').trim();
    const voice = String(req.body?.voice ?? 'af_bella').trim();
    if (!input) {
      res.status(400).json({ error: 'Text is required for Local TTS.' });
      return;
    }
    if (input.length > 2500) {
      res.status(400).json({ error: 'Narration text must be under 2500 characters.' });
      return;
    }

    try {
      const r = await localFetch(`${ttsBaseUrl}/v1/audio/speech`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          input,
          voice,
          response_format: 'mp3',
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!r.ok) {
        await r.body?.cancel();
        res.status(502).json({ error: `Local TTS failed (${r.status})` });
        return;
      }
      const mimeType = (r.headers.get('content-type') || 'audio/mpeg').split(';')[0];
      if (!['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'application/octet-stream'].includes(mimeType)) {
        await r.body?.cancel();
        res.status(502).json({ error: 'Local TTS returned an unsupported content type.' });
        return;
      }
      const buf = await limitedBytes(r, 16 * 1024 * 1024);
      res.json({
        mimeType,
        base64Audio: buf.toString('base64'),
        voiceName: voice,
      });
    } catch (err) {
      res.status(502).json({ error: 'Local TTS proxy request failed.' });
    }
  });

  app.use((_: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) { next(new Error('Request failed')); return; }
    res.status(500).json({ error: 'Local request failed.' });
  });
  // Ensure unmatched /api/* endpoints always return JSON rather than SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, '127.0.0.1', () => {
    console.log(`Manim Studio server listening on http://127.0.0.1:${PORT}`);
  });
  server.headersTimeout = 15_000;
  server.requestTimeout = 20_000;
  server.maxConnections = 64;
}

startServer().catch((err) => {
  console.error('Failed to start Manim Studio server:', err);
  process.exit(1);
});
