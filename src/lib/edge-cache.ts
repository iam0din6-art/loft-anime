export function getEdgeCacheStorage(): Cache | null {
  try {
    const cfCaches = (globalThis as unknown as { caches?: { default?: Cache } }).caches;
    return cfCaches?.default ?? null;
  } catch {
    return null;
  }
}

export async function edgeCacheGet<T>(key: string): Promise<T | null> {
  const cache = getEdgeCacheStorage();
  if (!cache) return null;
  try {
    const req = new Request(`https://cache.animeloft.internal/${encodeURIComponent(key)}`, { method: 'GET' });
    const matched = await cache.match(req);
    if (!matched) return null;
    return (await matched.json()) as T;
  } catch {
    return null;
  }
}

export async function edgeCachePut<T>(key: string, data: T, ttlSeconds: number): Promise<void> {
  const cache = getEdgeCacheStorage();
  if (!cache || ttlSeconds <= 0) return;
  try {
    const req = new Request(`https://cache.animeloft.internal/${encodeURIComponent(key)}`, { method: 'GET' });
    const res = new Response(JSON.stringify(data), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': `public, max-age=${Math.max(30, Math.floor(ttlSeconds))}, stale-while-revalidate=${Math.max(60, Math.floor(ttlSeconds * 2))}`
      }
    });
    await cache.put(req, res);
  } catch {
    // Ignore edge cache write errors in non-Worker environments
  }
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 5000,
  externalSignal?: AbortSignal
): Promise<Response> {
  if (externalSignal?.aborted) {
    throw new Error('Aborted');
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onExternalAbort = () => ctrl.abort();
  if (externalSignal) {
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}
