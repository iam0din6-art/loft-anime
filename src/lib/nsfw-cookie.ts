'use client';

export function readNsfwPreferenceBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const ls = window.localStorage.getItem('loft_nsfw');
    if (ls === '0') return false;
    if (ls === '1') return true;
  } catch {
    /* ignore storage restrictions */
  }
  return /(?:^|;\s*)loft_nsfw=1(?:;|$)/.test(document.cookie);
}

export function buildNsfwCookieString(enabled: boolean): string {
  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const maxAge = enabled ? '31536000' : '0';
  if (isHttps) {
    return `loft_nsfw=${enabled ? '1' : '0'}; path=/; max-age=${maxAge}; SameSite=None; Secure; Partitioned`;
  }
  return `loft_nsfw=${enabled ? '1' : '0'}; path=/; max-age=${maxAge}; SameSite=Lax`;
}

export function applyNsfwCookieClient(enabled: boolean): void {
  if (typeof document === 'undefined') return;
  try {
    document.cookie = buildNsfwCookieString(enabled);
  } catch {
    /* ignore */
  }
  try {
    window.localStorage.setItem('loft_nsfw', enabled ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export async function persistNsfwPreference(enabled: boolean): Promise<void> {
  applyNsfwCookieClient(enabled);
  try {
    await fetch('/api/v1/nsfw', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ enabled })
    });
  } catch {
    /* keep client cookie + localStorage even if offline */
  }
}
