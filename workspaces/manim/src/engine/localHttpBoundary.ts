// Shared local service address policy. No arbitrary hosts, credentials, query,
// fragment, traversal, encoded separators, or ambiguous URL representations.
export function localServiceRoot(raw: unknown, studioPort?: number): string | null {
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  const value = raw.trim();
  if (!/^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?(?:\/[A-Za-z0-9_-]+)*\/?$/i.test(value)) return null;
  try {
    const url = new URL(value);
    const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
    if (port < 1 || port > 65535 || port === studioPort) return null;
    const prefix = url.pathname.replace(/\/+$/, '').replace(/\/v1$/i, '');
    return url.origin + prefix;
  } catch {
    return null;
  }
}

export async function boundedResponseBytes(response: Response, max: number): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(response.headers.get('content-length') || '0') > max) {
    await response.body?.cancel();
    throw new Error('Response exceeds size limit.');
  }
  if (!response.body) return new Uint8Array(0);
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
        throw new Error('Response exceeds size limit.');
      }
      chunks.push(next.value);
    }
    const buffer = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.length; }
    return buffer;
  } finally { reader.releaseLock(); }
}

export async function boundedJson(response: Response, max = 4 * 1024 * 1024): Promise<unknown> {
  try { return JSON.parse(new TextDecoder().decode(await boundedResponseBytes(response, max))); }
  catch { throw new Error('Local service returned an invalid or oversized response.'); }
}

export async function directLocalFetch(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  // Validate again at the send boundary. Endpoint suffixes are fixed application routes.
  const suffix = ['/api/tags', '/api/chat', '/v1/models', '/v1/chat/completions', '/v1/audio/speech'].find(path => url.endsWith(path));
  if (!suffix || !localServiceRoot(url.slice(0, -suffix.length))) throw new Error('Invalid local service endpoint.');
  if (typeof init.body === 'string' && new TextEncoder().encode(init.body).length > 6 * 1024 * 1024) throw new Error('Request exceeds size limit.');
  try {
    return await fetch(url, { ...init, redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    throw new Error('Local service connection failed. Verify its address and exact-origin CORS settings.');
  }
}
