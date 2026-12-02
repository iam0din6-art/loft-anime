import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export interface ResolvedSubtitleTrack {
  id: string;
  url: string;
  rawUrl: string;
  label: string;
  lang: string;
  source: string;
}

const LANG_META: Record<string, { iso: string; label: string; priority: number }> = {
  pob: { iso: 'pt', label: 'Português (BR)', priority: 1 },
  por: { iso: 'pt', label: 'Português', priority: 2 },
  pt: { iso: 'pt', label: 'Português', priority: 2 },
  eng: { iso: 'en', label: 'English', priority: 3 },
  en: { iso: 'en', label: 'English', priority: 3 },
  ben: { iso: 'bn', label: 'বাংলা (Bengali)', priority: 4 },
  bn: { iso: 'bn', label: 'বাংলা (Bengali)', priority: 4 },
  hin: { iso: 'hi', label: 'हिन्दी (Hindi)', priority: 5 },
  hi: { iso: 'hi', label: 'हिन्दी (Hindi)', priority: 5 },
  spa: { iso: 'es', label: 'Español', priority: 6 },
  es: { iso: 'es', label: 'Español', priority: 6 },
  fre: { iso: 'fr', label: 'Français', priority: 7 },
  fra: { iso: 'fr', label: 'Français', priority: 7 },
  fr: { iso: 'fr', label: 'Français', priority: 7 },
  ger: { iso: 'de', label: 'Deutsch', priority: 8 },
  deu: { iso: 'de', label: 'Deutsch', priority: 8 },
  de: { iso: 'de', label: 'Deutsch', priority: 8 },
  jpn: { iso: 'ja', label: '日本語', priority: 9 },
  ja: { iso: 'ja', label: '日本語', priority: 9 },
  kor: { iso: 'ko', label: '한국어', priority: 10 },
  ko: { iso: 'ko', label: '한국어', priority: 10 },
  rus: { iso: 'ru', label: 'Русский', priority: 11 },
  ru: { iso: 'ru', label: 'Русский', priority: 11 },
  zho: { iso: 'zh', label: '中文', priority: 12 },
  zht: { iso: 'zh', label: '中文 (繁)', priority: 13 },
  chi: { iso: 'zh', label: '中文', priority: 12 },
  zh: { iso: 'zh', label: '中文', priority: 12 },
  ara: { iso: 'ar', label: 'العربية', priority: 14 },
  ar: { iso: 'ar', label: 'العربية', priority: 14 }
};

interface AniZipMappingsResponse {
  mappings?: {
    imdb_id?: string | null;
    type?: string | null;
  };
  episodes?: Record<
    string,
    {
      seasonNumber?: number;
      episodeNumber?: number;
    }
  >;
}

const g = globalThis as typeof globalThis & {
  __loftSubCache?: Map<string, { tracks: ResolvedSubtitleTrack[]; imdbId: string | null; expiresAt: number }>;
};
const subCache = g.__loftSubCache ?? (g.__loftSubCache = new Map());

export async function GET(req: NextRequest) {
  const anilistId = Number(req.nextUrl.searchParams.get('anilistId'));
  const ep = Math.max(1, Number(req.nextUrl.searchParams.get('ep')) || 1);
  const format = (req.nextUrl.searchParams.get('format') || '').toUpperCase();

  if (!Number.isInteger(anilistId) || anilistId <= 0) {
    return NextResponse.json({ imdbId: null, tracks: [] });
  }

  const cacheKey = `${anilistId}:${ep}:${format}`;
  const cached = subCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return NextResponse.json({ imdbId: cached.imdbId, tracks: cached.tracks });
  }

  try {
    const mapRes = await fetch(`https://api.ani.zip/mappings?anilist_id=${anilistId}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(4500)
    });
    if (!mapRes.ok) {
      return NextResponse.json({ imdbId: null, tracks: [] });
    }

    const mapData = (await mapRes.json()) as AniZipMappingsResponse;
    const imdbId = mapData.mappings?.imdb_id?.trim() || null;
    if (!imdbId || !/^tt\d+$/i.test(imdbId)) {
      return NextResponse.json({ imdbId: null, tracks: [] });
    }

    const epEntry = mapData.episodes?.[String(ep)];
    const season = typeof epEntry?.seasonNumber === 'number' && epEntry.seasonNumber > 0 ? epEntry.seasonNumber : 1;
    const mappedEp =
      typeof epEntry?.episodeNumber === 'number' && epEntry.episodeNumber > 0 ? epEntry.episodeNumber : ep;
    const isMovie = format === 'MOVIE' || mapData.mappings?.type?.toUpperCase() === 'MOVIE';

    const stremioUrl = isMovie
      ? `https://opensubtitles-v3.strem.io/subtitles/movie/${encodeURIComponent(imdbId)}.json`
      : `https://opensubtitles-v3.strem.io/subtitles/series/${encodeURIComponent(imdbId)}:${season}:${mappedEp}.json`;

    const subRes = await fetch(stremioUrl, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000)
    });

    const tracks: ResolvedSubtitleTrack[] = [];
    if (subRes.ok) {
      const subJson = (await subRes.json()) as {
        subtitles?: Array<{ id?: string; url?: string; lang?: string; subtitleFileName?: string }>;
      };

      const seenIso = new Map<string, number>();
      const rawSubs = Array.isArray(subJson.subtitles) ? subJson.subtitles : [];

      const ranked = rawSubs
        .filter((s) => typeof s.url === 'string' && s.url.startsWith('https://'))
        .map((s) => {
          const code = (s.lang || '').toLowerCase().trim();
          const meta = LANG_META[code];
          return {
            id: s.id || `${code}-${tracks.length}`,
            rawUrl: s.url as string,
            code,
            iso: meta?.iso || code.slice(0, 2) || 'und',
            label: meta?.label || (code ? code.toUpperCase() : 'Subtitles'),
            priority: meta?.priority ?? 50
          };
        })
        .sort((a, b) => a.priority - b.priority);

      for (const item of ranked) {
        const count = seenIso.get(item.iso) || 0;
        if (count >= 2) continue;
        seenIso.set(item.iso, count + 1);

        tracks.push({
          id: item.id,
          url: `/api/player/subtitles/vtt?url=${encodeURIComponent(item.rawUrl)}`,
          rawUrl: item.rawUrl,
          label: count === 0 ? item.label : `${item.label} (${count + 1})`,
          lang: item.iso,
          source: 'OpenSubtitles'
        });

        if (tracks.length >= 24) break;
      }
    }

    if (subCache.size > 250) {
      const first = subCache.keys().next().value;
      if (first) subCache.delete(first);
    }
    subCache.set(cacheKey, { tracks, imdbId, expiresAt: Date.now() + 30 * 60 * 1000 });

    return NextResponse.json({ imdbId, tracks });
  } catch {
    return NextResponse.json({ imdbId: null, tracks: [] });
  }
}
