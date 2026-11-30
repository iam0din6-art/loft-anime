import type { StreamingEpisodeInfo } from './anilist';

export interface EpisodeMetaItem {
  episode: number;
  title: string | null;
  thumbnail: string | null;
  overview: string | null;
  length: number | null;
}

interface AniZipEpisode {
  episode?: string | number;
  episodeNumber?: number;
  title?: Record<string, string>;
  image?: string;
  overview?: string;
  summary?: string;
  length?: number;
}

interface AniZipResponse {
  episodes?: Record<string, AniZipEpisode>;
}

const g = globalThis as typeof globalThis & {
  __loftEpCache?: Map<string, { items: Record<number, EpisodeMetaItem>; expiresAt: number }>;
};
const epCache = g.__loftEpCache ?? (g.__loftEpCache = new Map());

function pickTitle(titles: Record<string, string> | undefined, locale: string): string | null {
  if (!titles) return null;
  const candidates = [locale, locale.split('-')[0], 'en', 'x-jat', 'ja'];
  for (const key of candidates) {
    if (titles[key]?.trim()) return titles[key].trim();
  }
  const first = Object.values(titles).find((v) => typeof v === 'string' && v.trim());
  return first?.trim() || null;
}

export async function getEpisodeMetadataMap(
  anilistId: number,
  locale: string,
  fallbackStreaming?: StreamingEpisodeInfo[] | null
): Promise<Record<number, EpisodeMetaItem>> {
  const cacheKey = `${anilistId}:${locale}`;
  const hit = epCache.get(cacheKey);
  if (hit && Date.now() < hit.expiresAt) {
    return hit.items;
  }

  const result: Record<number, EpisodeMetaItem> = {};

  // Populate AniList streamingEpisodes as baseline fallback
  if (Array.isArray(fallbackStreaming)) {
    fallbackStreaming.forEach((ep, idx) => {
      const epNum = idx + 1;
      result[epNum] = {
        episode: epNum,
        title: ep.title?.replace(/^Episode\s+\d+\s*[-–:]\s*/i, '').trim() || ep.title || null,
        thumbnail: ep.thumbnail || null,
        overview: null,
        length: null
      };
    });
  }

  try {
    const res = await fetch(`https://api.ani.zip/mappings?anilist_id=${anilistId}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(3500)
    });
    if (res.ok) {
      const json = (await res.json()) as AniZipResponse;
      if (json?.episodes && typeof json.episodes === 'object') {
        for (const [k, raw] of Object.entries(json.episodes)) {
          const num = Number(raw.episodeNumber ?? raw.episode ?? k);
          if (!Number.isInteger(num) || num <= 0) continue;
          const prev = result[num];
          result[num] = {
            episode: num,
            title: pickTitle(raw.title, locale) || prev?.title || null,
            thumbnail: raw.image || prev?.thumbnail || null,
            overview: (raw.overview || raw.summary)?.trim() || prev?.overview || null,
            length: typeof raw.length === 'number' && raw.length > 0 ? raw.length : prev?.length || null
          };
        }
      }
    }
  } catch {
    /* keep fallback */
  }

  if (epCache.size > 150) {
    const first = epCache.keys().next().value;
    if (first) epCache.delete(first);
  }
  epCache.set(cacheKey, { items: result, expiresAt: Date.now() + 30 * 60 * 1000 });
  return result;
}
