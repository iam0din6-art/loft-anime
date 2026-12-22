'use client';

const EXPIRED = 'max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT';

export function readExplicitNsfwPreferenceBrowser(): boolean | null {
  if (typeof window === 'undefined') return null;
  try {
    const ls = window.localStorage.getItem('loft_nsfw');
    if (ls === '0') return false;
    if (ls === '1') return true;
  } catch {
    /* ignore storage restrictions */
  }
  return null;
}

export function readNsfwPreferenceBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  const explicit = readExplicitNsfwPreferenceBrowser();
  if (explicit !== null) return explicit;
  const raw = document.cookie || '';
  if (/(?:^|;\s*)loft_nsfw=0(?:;|$)/.test(raw)) return false;
  return /(?:^|;\s*)loft_nsfw=1(?:;|$)/.test(raw);
}

export function buildNsfwCookieString(enabled: boolean): string {
  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const maxAge = enabled ? '31536000' : '0';
  if (isHttps) {
    return `loft_nsfw=${enabled ? '1' : '0'}; path=/; max-age=${maxAge}; SameSite=None; Secure; Partitioned`;
  }
  return `loft_nsfw=${enabled ? '1' : '0'}; path=/; max-age=${maxAge}; SameSite=Lax`;
}

function expireAllNsfwCookieVariants(includePartitioned: boolean): void {
  if (typeof document === 'undefined') return;
  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const variants = [
    `loft_nsfw=; path=/; ${EXPIRED}`,
    `loft_nsfw=; path=/; ${EXPIRED}; SameSite=Lax`
  ];
  if (isHttps) {
    variants.push(`loft_nsfw=; path=/; ${EXPIRED}; SameSite=None; Secure`);
    if (includePartitioned) {
      variants.push(`loft_nsfw=; path=/; ${EXPIRED}; SameSite=None; Secure; Partitioned`);
    }
  }
  for (const v of variants) {
    try {
      document.cookie = v;
    } catch {
      /* ignore */
    }
  }
}

export function applyNsfwCookieClient(enabled: boolean): void {
  if (typeof document === 'undefined') return;
  try {
    // Always clear legacy/non-partitioned cookie variants so old loft_nsfw=1 cookies
    // cannot linger after the user disables +18 content (or conflict when enabling).
    expireAllNsfwCookieVariants(!enabled);
    if (enabled) {
      document.cookie = buildNsfwCookieString(true);
    }
  } catch {
    /* ignore */
  }
  try {
    window.localStorage.setItem('loft_nsfw', enabled ? '1' : '0');
  } catch {
    /* ignore */
  }
  try {
    window.dispatchEvent(new CustomEvent('loft:nsfw-changed', { detail: { enabled } }));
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
      cache: 'no-store',
      body: JSON.stringify({ enabled })
    });
  } catch {
    /* keep client cookie + localStorage even if offline */
  }
}
