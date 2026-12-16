import { fetchWithTimeout } from './edge-cache';

export interface AnimeThemesData {
  openings: string[];
  endings: string[];
}

const g = globalThis as typeof globalThis & {
  __loftThemesCache?: Map<number, { data: AnimeThemesData; expiresAt: number }>;
};
const themesCache = g.__loftThemesCache ?? (g.__loftThemesCache = new Map());

function cleanThemeEntry(raw: string): string {
  return raw
    .replace(/^\d+:\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function getAnimeThemes(malId: number | null | undefined): Promise<AnimeThemesData> {
  if (!malId || !Number.isInteger(malId) || malId <= 0) {
    return { openings: [], endings: [] };
  }

  const hit = themesCache.get(malId);
  if (hit && Date.now() < hit.expiresAt) {
    return hit.data;
  }

  try {
    const res = await fetchWithTimeout(
      `https://api.jikan.moe/v4/anime/${malId}/themes`,
      { headers: { Accept: 'application/json' } },
      4000
    );
    if (!res.ok) {
      return { openings: [], endings: [] };
    }
    const json = (await res.json()) as {
      data?: {
        openings?: unknown[];
        endings?: unknown[];
      };
    };

    const openings = Array.isArray(json.data?.openings)
      ? json.data.openings
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .map(cleanThemeEntry)
          .slice(0, 12)
      : [];

    const endings = Array.isArray(json.data?.endings)
      ? json.data.endings
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .map(cleanThemeEntry)
          .slice(0, 12)
      : [];

    const result: AnimeThemesData = { openings, endings };
    if (themesCache.size > 200) {
      const first = themesCache.keys().next().value;
      if (first !== undefined) themesCache.delete(first);
    }
    themesCache.set(malId, { data: result, expiresAt: Date.now() + 60 * 60 * 1000 });
    return result;
  } catch {
    return { openings: [], endings: [] };
  }
}
