import { DEFAULT_SERVERS, buildEmbedUrl } from './servers';

export interface ResolvedSubtitleTrack {
  id: string;
  url: string;
  rawUrl: string;
  label: string;
  lang: string;
  source: string;
}

export interface SkipInterval {
  type: 'op' | 'ed';
  startTime: number;
  endTime: number;
}

export interface ResolvedServerInfo {
  id: string;
  label: string;
  url: string;
  healthy: boolean;
}

export interface HlsSourceItem {
  url: string;
  isM3U8: boolean;
}

export interface UnifiedEpisodeItem {
  episode: number;
  title: string | null;
  thumbnail: string | null;
  durationMinutes: number | null;
  overview: string | null;
}

export interface AniZipCrossIds {
  anilistId: number;
  malId: number | null;
  imdbId: string | null;
  tvdbId: number | null;
  kitsuId: number | null;
  anidbId: number | null;
  type: string | null;
}

interface AniZipFullResponse {
  mappings?: {
    anilist_id?: number;
    mal_id?: number | null;
    imdb_id?: string | null;
    thetvdb_id?: number | null;
    kitsu_id?: number | null;
    anidb_id?: number | null;
    type?: string | null;
  };
  episodes?: Record<
    string,
    {
      episode?: string | number;
      episodeNumber?: number;
      seasonNumber?: number;
      title?: Record<string, string>;
      image?: string;
      overview?: string;
      summary?: string;
      length?: number;
    }
  >;
}

const g = globalThis as typeof globalThis & {
  __loftV1ZipCache?: Map<number, { data: AniZipFullResponse | null; expiresAt: number }>;
  __loftV1SubCache?: Map<string, { imdbId: string | null; tracks: ResolvedSubtitleTrack[]; expiresAt: number }>;
  __loftV1SkipCache?: Map<string, { intervals: SkipInterval[]; expiresAt: number }>;
  __loftV1HealthCache?: Map<string, { ok: boolean; checkedAt: number }>;
  __loftV1KitsuCache?: Map<string, { items: UnifiedEpisodeItem[]; expiresAt: number }>;
};

const zipCache = g.__loftV1ZipCache ?? (g.__loftV1ZipCache = new Map());
const subCache = g.__loftV1SubCache ?? (g.__loftV1SubCache = new Map());
const skipCache = g.__loftV1SkipCache ?? (g.__loftV1SkipCache = new Map());
const healthCache = g.__loftV1HealthCache ?? (g.__loftV1HealthCache = new Map());
const kitsuCache = g.__loftV1KitsuCache ?? (g.__loftV1KitsuCache = new Map());

function capMap<K, V>(map: Map<K, V>, max = 250) {
  if (map.size > max) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

export function isSafeExternalHttpsUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^fc|^fd|^fe80/i.test(host)
    ) {
      return null;
    }
    return u;
  } catch {
    return null;
  }
}

export const SUBTITLE_LANG_META: Record<string, { iso: string; label: string; priority: number }> = {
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

export async function fetchAniZipRaw(anilistId: number): Promise<AniZipFullResponse | null> {
  if (!Number.isInteger(anilistId) || anilistId <= 0) return null;
  const hit = zipCache.get(anilistId);
  if (hit && Date.now() < hit.expiresAt) return hit.data;

  try {
    const res = await fetch(`https://api.ani.zip/mappings?anilist_id=${anilistId}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(4500)
    });
    const data = res.ok ? ((await res.json()) as AniZipFullResponse) : null;
    capMap(zipCache);
    zipCache.set(anilistId, { data, expiresAt: Date.now() + 30 * 60 * 1000 });
    return data;
  } catch {
    return null;
  }
}

export function extractCrossIds(anilistId: number, raw: AniZipFullResponse | null): AniZipCrossIds {
  return {
    anilistId,
    malId: typeof raw?.mappings?.mal_id === 'number' ? raw.mappings.mal_id : null,
    imdbId: raw?.mappings?.imdb_id?.trim() || null,
    tvdbId: typeof raw?.mappings?.thetvdb_id === 'number' ? raw.mappings.thetvdb_id : null,
    kitsuId: typeof raw?.mappings?.kitsu_id === 'number' ? raw.mappings.kitsu_id : null,
    anidbId: typeof raw?.mappings?.anidb_id === 'number' ? raw.mappings.anidb_id : null,
    type: raw?.mappings?.type || null
  };
}

export async function fetchKitsuEpisodesFallback(kitsuId: number | null, titleQuery?: string): Promise<UnifiedEpisodeItem[]> {
  const key = kitsuId ? `id:${kitsuId}` : `q:${(titleQuery || '').toLowerCase().trim()}`;
  if (!kitsuId && !titleQuery) return [];

  const cached = kitsuCache.get(key);
  if (cached && Date.now() < cached.expiresAt) return cached.items;

  try {
    let resolvedKitsuId = kitsuId;
    if (!resolvedKitsuId && titleQuery) {
      const searchRes = await fetch(
        `https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(titleQuery)}&page[limit]=1`,
        { headers: { Accept: 'application/vnd.api+json' }, signal: AbortSignal.timeout(4000) }
      );
      if (searchRes.ok) {
        const sj = (await searchRes.json()) as { data?: Array<{ id?: string }> };
        const parsed = Number(sj.data?.[0]?.id);
        if (Number.isInteger(parsed) && parsed > 0) resolvedKitsuId = parsed;
      }
    }

    if (!resolvedKitsuId) return [];

    const epRes = await fetch(
      `https://kitsu.io/api/edge/anime/${resolvedKitsuId}/episodes?page[limit]=20&sort=number`,
      { headers: { Accept: 'application/vnd.api+json' }, signal: AbortSignal.timeout(4500) }
    );
    if (!epRes.ok) return [];

    const epJson = (await epRes.json()) as {
      data?: Array<{
        attributes?: {
          number?: number;
          canonicalTitle?: string | null;
          titles?: Record<string, string>;
          synopsis?: string | null;
          length?: number | null;
          thumbnail?: { original?: string | null } | null;
        };
      }>;
    };

    const items: UnifiedEpisodeItem[] = (epJson.data || [])
      .map((row) => {
        const attr = row.attributes;
        const epNum = Number(attr?.number);
        if (!Number.isInteger(epNum) || epNum <= 0) return null;
        return {
          episode: epNum,
          title: attr?.canonicalTitle || attr?.titles?.en_us || attr?.titles?.en_jp || null,
          thumbnail: attr?.thumbnail?.original || null,
          durationMinutes: typeof attr?.length === 'number' && attr.length > 0 ? attr.length : null,
          overview: attr?.synopsis?.trim() || null
        };
      })
      .filter((x): x is UnifiedEpisodeItem => Boolean(x));

    capMap(kitsuCache);
    kitsuCache.set(key, { items, expiresAt: Date.now() + 30 * 60 * 1000 });
    return items;
  } catch {
    return [];
  }
}

export async function resolveSubtitlesForEpisode(
  anilistId: number,
  ep: number,
  format?: string | null
): Promise<{ imdbId: string | null; tracks: ResolvedSubtitleTrack[] }> {
  const cleanFormat = (format || '').toUpperCase();
  const cacheKey = `${anilistId}:${ep}:${cleanFormat}`;
  const cached = subCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return { imdbId: cached.imdbId, tracks: cached.tracks };
  }

  try {
    const mapData = await fetchAniZipRaw(anilistId);
    const imdbId = mapData?.mappings?.imdb_id?.trim() || null;
    if (!imdbId || !/^tt\d+$/i.test(imdbId)) {
      return { imdbId: null, tracks: [] };
    }

    const epEntry = mapData?.episodes?.[String(ep)];
    const season = typeof epEntry?.seasonNumber === 'number' && epEntry.seasonNumber > 0 ? epEntry.seasonNumber : 1;
    const mappedEp =
      typeof epEntry?.episodeNumber === 'number' && epEntry.episodeNumber > 0 ? epEntry.episodeNumber : ep;
    const isMovie = cleanFormat === 'MOVIE' || mapData?.mappings?.type?.toUpperCase() === 'MOVIE';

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
        subtitles?: Array<{ id?: string; url?: string; lang?: string }>;
      };
      const seenIso = new Map<string, number>();
      const rawSubs = Array.isArray(subJson.subtitles) ? subJson.subtitles : [];

      const ranked = rawSubs
        .filter((s) => typeof s.url === 'string' && s.url.startsWith('https://'))
        .map((s, idx) => {
          const code = (s.lang || '').toLowerCase().trim();
          const meta = SUBTITLE_LANG_META[code];
          return {
            id: s.id || `${code}-${idx}`,
            rawUrl: s.url as string,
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

    capMap(subCache);
    subCache.set(cacheKey, { imdbId, tracks, expiresAt: Date.now() + 30 * 60 * 1000 });
    return { imdbId, tracks };
  } catch {
    return { imdbId: null, tracks: [] };
  }
}

export async function resolveSkipIntervals(malId: number | null, ep: number): Promise<SkipInterval[]> {
  if (!malId || !Number.isInteger(malId) || malId <= 0) return [];
  const key = `${malId}:${ep}`;
  const hit = skipCache.get(key);
  if (hit && Date.now() < hit.expiresAt) return hit.intervals;

  try {
    const res = await fetch(
      `https://api.aniskip.com/v2/skip-times/${malId}/${ep}?types=op&types=ed&episodeLength=0`,
      {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(3000)
      }
    );

    const intervals: SkipInterval[] = [];
    if (res.ok) {
      const json = (await res.json()) as {
        found?: boolean;
        results?: { skipType?: string; interval?: { startTime?: number; endTime?: number } }[];
      };
      if (json.found && Array.isArray(json.results)) {
        for (const r of json.results) {
          if (
            (r.skipType === 'op' || r.skipType === 'ed') &&
            typeof r.interval?.startTime === 'number' &&
            typeof r.interval?.endTime === 'number'
          ) {
            intervals.push({
              type: r.skipType,
              startTime: r.interval.startTime,
              endTime: r.interval.endTime
            });
          }
        }
      }
    }

    capMap(skipCache);
    skipCache.set(key, { intervals, expiresAt: Date.now() + 60 * 60 * 1000 });
    return intervals;
  } catch {
    return [];
  }
}

async function probeSingleEmbed(url: string): Promise<boolean> {
  const now = Date.now();
  const cached = healthCache.get(url);
  if (cached && now - cached.checkedAt < 3 * 60 * 1000) {
    return cached.ok;
  }

  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(3000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });

    if (!res.ok || res.url.includes('suspendedpage') || res.url.includes('cgi-sys')) {
      capMap(healthCache, 300);
      healthCache.set(url, { ok: false, checkedAt: now });
      return false;
    }

    const snippet = (await res.text()).slice(0, 2048).toLowerCase();
    const broken =
      snippet.includes('<title>error - megaplay</title>') ||
      snippet.includes('account suspended') ||
      snippet.includes('404: this page could not be found');

    const ok = !broken;
    capMap(healthCache, 300);
    healthCache.set(url, { ok, checkedAt: now });
    return ok;
  } catch {
    capMap(healthCache, 300);
    healthCache.set(url, { ok: false, checkedAt: now });
    return false;
  }
}

export async function resolveEmbedServers(opts: {
  anilistId: number;
  malId: number | null;
  ep: number;
  audio: 'sub' | 'dub';
}): Promise<ResolvedServerInfo[]> {
  const candidates = DEFAULT_SERVERS.map((s) => ({
    id: s.id,
    label: s.label,
    url: buildEmbedUrl(s, opts)
  })).filter((c): c is { id: string; label: string; url: string } => Boolean(c.url));

  return Promise.all(
    candidates.map(async (c) => ({
      ...c,
      healthy: await probeSingleEmbed(c.url)
    }))
  );
}

export async function resolveHlsFromEndpoints(opts: {
  title: string;
  ep: number;
  audio: 'sub' | 'dub';
  customEndpoint?: string;
}): Promise<{
  configured: boolean;
  sources: HlsSourceItem[];
  tracks: Array<{ url: string; label: string; lang: string; kind: string }>;
  intro: { start: number; end: number } | null;
  outro: { start: number; end: number } | null;
}> {
  const candidates = [opts.customEndpoint, process.env.ANIWATCH_API_URL]
    .map((x) => (x || '').trim())
    .filter(Boolean);

  if (!candidates.length || !opts.title.trim()) {
    return { configured: false, sources: [], tracks: [], intro: null, outro: null };
  }

  for (const rawBase of candidates) {
    const safeBase = isSafeExternalHttpsUrl(rawBase);
    if (!safeBase) continue;
    const base = safeBase.origin + safeBase.pathname.replace(/\/+$/, '');

    try {
      const searchRes = await fetch(`${base}/api/v2/hianime/search?q=${encodeURIComponent(opts.title)}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4500)
      });
      if (!searchRes.ok) continue;

      const searchJson = (await searchRes.json()) as {
        data?: { animes?: Array<{ id?: string }> };
      };
      const firstAnimeId = searchJson?.data?.animes?.[0]?.id;
      if (!firstAnimeId) continue;

      const epsRes = await fetch(`${base}/api/v2/hianime/anime/${encodeURIComponent(firstAnimeId)}/episodes`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4500)
      });
      if (!epsRes.ok) continue;

      const epsJson = (await epsRes.json()) as {
        data?: { episodes?: Array<{ number?: number; episodeId?: string }> };
      };
      const matchedEp =
        epsJson?.data?.episodes?.find((item) => item.number === opts.ep) ||
        epsJson?.data?.episodes?.[opts.ep - 1];
      if (!matchedEp?.episodeId) continue;

      const srcRes = await fetch(
        `${base}/api/v2/hianime/episode/sources?animeEpisodeId=${encodeURIComponent(matchedEp.episodeId)}&category=${opts.audio}`,
        { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000) }
      );
      if (!srcRes.ok) continue;

      const srcJson = (await srcRes.json()) as {
        data?: {
          sources?: Array<{ url?: string; type?: string; isM3U8?: boolean }>;
          tracks?: Array<{ url?: string; file?: string; lang?: string; label?: string; kind?: string }>;
          intro?: { start?: number; end?: number };
          outro?: { start?: number; end?: number };
        };
      };

      const sources: HlsSourceItem[] = (srcJson?.data?.sources || [])
        .filter((s) => typeof s.url === 'string' && isSafeExternalHttpsUrl(s.url) !== null)
        .map((s) => ({
          url: s.url as string,
          isM3U8: Boolean(s.isM3U8 || s.type === 'hls' || (s.url && s.url.includes('.m3u8')))
        }));

      const tracks = (srcJson?.data?.tracks || [])
        .map((tr) => ({
          url: tr.url || tr.file || '',
          label: tr.label || tr.lang || 'Subtitles',
          lang: tr.lang || '',
          kind: tr.kind || 'captions'
        }))
        .filter((tr) => isSafeExternalHttpsUrl(tr.url) !== null);

      const intro =
        typeof srcJson?.data?.intro?.start === 'number' && typeof srcJson?.data?.intro?.end === 'number'
          ? { start: srcJson.data.intro.start, end: srcJson.data.intro.end }
          : null;
      const outro =
        typeof srcJson?.data?.outro?.start === 'number' && typeof srcJson?.data?.outro?.end === 'number'
          ? { start: srcJson.data.outro.start, end: srcJson.data.outro.end }
          : null;

      if (sources.length > 0) {
        return { configured: true, sources, tracks, intro, outro };
      }
    } catch {
      continue;
    }
  }

  return { configured: true, sources: [], tracks: [], intro: null, outro: null };
}
