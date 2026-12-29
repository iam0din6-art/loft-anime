import { DEFAULT_SERVERS, buildEmbedUrl } from './servers';
import { edgeCacheGet, edgeCachePut, fetchWithTimeout } from './edge-cache';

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
  provider?:
    | 'hianime'
    | 'animetsu'
    | 'animehub'
    | 'aniwave'
    | 'allanime'
    | 'animesdigital'
    | 'animesonline'
    | 'meusanimes'
    | 'animeav1'
    | 'animeworld'
    | 'aniliberty'
    | 'animegg'
    | 'hentaimama'
    | 'hentaiplay'
    | 'watchhentai'
    | 'hentaigasm'
    | 'custom';
  cleanRaw?: boolean;
  quality?: string;
  audioLang?: string;
  audioLangs?: string[];
  hasMultiAudio?: boolean;
}

export function getSourceQualityRank(item: Pick<HlsSourceItem, 'isM3U8' | 'quality' | 'url'>): number {
  const q = (item.quality || '').toLowerCase();
  let dec = item.url;
  try {
    dec = decodeURIComponent(item.url).toLowerCase();
  } catch {
    dec = item.url.toLowerCase();
  }
  if (q.includes('1080') || /[?&]itag=37\b|\b1080p\b/.test(dec)) return 0;
  if (item.isM3U8 && !q.includes('480') && !q.includes('360') && !/\b(?:480|360)p\b/.test(dec)) return 1;
  if (q.includes('720') || /[?&]itag=22\b|\b720p\b/.test(dec)) return 2;
  if (q.includes('480') || /[?&]itag=59\b|\b480p\b/.test(dec)) return 4;
  if (q.includes('360') || /[?&]itag=18\b|\b360p\b/.test(dec)) return 5;
  return 3;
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

export interface AniZipFullResponse {
  mappings?: {
    anilist_id?: number;
    mal_id?: number | null;
    imdb_id?: string | null;
    thetvdb_id?: number | null;
    kitsu_id?: number | null;
    anidb_id?: number | null;
    type?: string | null;
  };
  images?: Array<{ coverType?: string; url?: string }>;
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

export interface AudioAvailability {
  sub: boolean;
  dub: boolean;
  dubLangs: string[];
}

const g = globalThis as typeof globalThis & {
  __loftV1ZipCache?: Map<number, { data: AniZipFullResponse | null; expiresAt: number }>;
  __loftV1ZipInflight?: Map<number, Promise<AniZipFullResponse | null>>;
  __loftV1SubCache?: Map<string, { imdbId: string | null; tracks: ResolvedSubtitleTrack[]; expiresAt: number }>;
  __loftV1SubInflight?: Map<string, Promise<{ imdbId: string | null; tracks: ResolvedSubtitleTrack[] }>>;
  __loftV1SkipCache?: Map<string, { intervals: SkipInterval[]; expiresAt: number }>;
  __loftV1HealthCache?: Map<string, { ok: boolean; checkedAt: number }>;
  __loftV1KitsuCache?: Map<string, { items: UnifiedEpisodeItem[]; expiresAt: number }>;
  __loftV1AudioAvailCache?: Map<string, { data: AudioAvailability; expiresAt: number }>;
  __loftV1ImdbLookupCache?: Map<string, { imdbId: string | null; expiresAt: number }>;
  __loftV1HlsCache?: Map<string, { data: ResolvedHlsPayload; expiresAt: number }>;
  __loftV1HlsInflight?: Map<string, Promise<ResolvedHlsPayload>>;
};

export interface ResolvedHlsPayload {
  configured: boolean;
  sources: HlsSourceItem[];
  tracks: Array<{ url: string; label: string; lang: string; kind: string }>;
  intro: { start: number; end: number } | null;
  outro: { start: number; end: number } | null;
  vidnestEmpty?: boolean;
}

const zipCache = g.__loftV1ZipCache ?? (g.__loftV1ZipCache = new Map());
const zipInflight = g.__loftV1ZipInflight ?? (g.__loftV1ZipInflight = new Map());
const subCache = g.__loftV1SubCache ?? (g.__loftV1SubCache = new Map());
const subInflight = g.__loftV1SubInflight ?? (g.__loftV1SubInflight = new Map());
const skipCache = g.__loftV1SkipCache ?? (g.__loftV1SkipCache = new Map());
const healthCache = g.__loftV1HealthCache ?? (g.__loftV1HealthCache = new Map());
const kitsuCache = g.__loftV1KitsuCache ?? (g.__loftV1KitsuCache = new Map());
const audioAvailCache = g.__loftV1AudioAvailCache ?? (g.__loftV1AudioAvailCache = new Map());
const imdbLookupCache = g.__loftV1ImdbLookupCache ?? (g.__loftV1ImdbLookupCache = new Map());
const hlsCache = g.__loftV1HlsCache ?? (g.__loftV1HlsCache = new Map());
const hlsInflight = g.__loftV1HlsInflight ?? (g.__loftV1HlsInflight = new Map());

export function clearAnimeApiCaches() {
  zipCache.clear();
  subCache.clear();
  skipCache.clear();
  healthCache.clear();
  audioAvailCache.clear();
  hlsCache.clear();
}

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
  pb: { iso: 'pt', label: 'Português (BR)', priority: 1 },
  'pt-br': { iso: 'pt', label: 'Português (BR)', priority: 1 },
  por: { iso: 'pt', label: 'Português', priority: 2 },
  'pt-pt': { iso: 'pt', label: 'Português (PT)', priority: 2 },
  pt: { iso: 'pt', label: 'Português', priority: 2 },
  eng: { iso: 'en', label: 'English', priority: 3 },
  en: { iso: 'en', label: 'English', priority: 3 },
  spa: { iso: 'es', label: 'Español', priority: 4 },
  es: { iso: 'es', label: 'Español', priority: 4 },
  'es-la': { iso: 'es', label: 'Español (Latam)', priority: 4 },
  fre: { iso: 'fr', label: 'Français', priority: 5 },
  fra: { iso: 'fr', label: 'Français', priority: 5 },
  fr: { iso: 'fr', label: 'Français', priority: 5 },
  ger: { iso: 'de', label: 'Deutsch', priority: 6 },
  deu: { iso: 'de', label: 'Deutsch', priority: 6 },
  de: { iso: 'de', label: 'Deutsch', priority: 6 },
  ita: { iso: 'it', label: 'Italiano', priority: 7 },
  it: { iso: 'it', label: 'Italiano', priority: 7 },
  jpn: { iso: 'ja', label: '日本語', priority: 8 },
  ja: { iso: 'ja', label: '日本語', priority: 8 },
  kor: { iso: 'ko', label: '한국어', priority: 9 },
  ko: { iso: 'ko', label: '한국어', priority: 9 },
  hin: { iso: 'hi', label: 'हिन्दी (Hindi)', priority: 10 },
  hi: { iso: 'hi', label: 'हिन्दी (Hindi)', priority: 10 },
  ben: { iso: 'bn', label: 'বাংলা (Bengali)', priority: 11 },
  bn: { iso: 'bn', label: 'বাংলা (Bengali)', priority: 11 },
  ara: { iso: 'ar', label: 'العربية', priority: 12 },
  ar: { iso: 'ar', label: 'العربية', priority: 12 },
  rus: { iso: 'ru', label: 'Русский', priority: 13 },
  ru: { iso: 'ru', label: 'Русский', priority: 13 },
  zho: { iso: 'zh', label: '中文', priority: 14 },
  zht: { iso: 'zh', label: '中文 (繁)', priority: 15 },
  chi: { iso: 'zh', label: '中文', priority: 14 },
  zh: { iso: 'zh', label: '中文', priority: 14 },
  pol: { iso: 'pl', label: 'Polski', priority: 16 },
  pl: { iso: 'pl', label: 'Polski', priority: 16 },
  tur: { iso: 'tr', label: 'Türkçe', priority: 17 },
  tr: { iso: 'tr', label: 'Türkçe', priority: 17 },
  ind: { iso: 'id', label: 'Bahasa Indonesia', priority: 18 },
  id: { iso: 'id', label: 'Bahasa Indonesia', priority: 18 },
  tha: { iso: 'th', label: 'ไทย', priority: 19 },
  th: { iso: 'th', label: 'ไทย', priority: 19 },
  vie: { iso: 'vi', label: 'Tiếng Việt', priority: 20 },
  vi: { iso: 'vi', label: 'Tiếng Việt', priority: 20 },
  nld: { iso: 'nl', label: 'Nederlands', priority: 21 },
  nl: { iso: 'nl', label: 'Nederlands', priority: 21 },
  swe: { iso: 'sv', label: 'Svenska', priority: 22 },
  sv: { iso: 'sv', label: 'Svenska', priority: 22 },
  ces: { iso: 'cs', label: 'Čeština', priority: 23 },
  cs: { iso: 'cs', label: 'Čeština', priority: 23 },
  hun: { iso: 'hu', label: 'Magyar', priority: 24 },
  hu: { iso: 'hu', label: 'Magyar', priority: 24 },
  ron: { iso: 'ro', label: 'Română', priority: 25 },
  ro: { iso: 'ro', label: 'Română', priority: 25 },
  ell: { iso: 'el', label: 'Ελληνικά', priority: 26 },
  el: { iso: 'el', label: 'Ελληνικά', priority: 26 },
  heb: { iso: 'he', label: 'עברית', priority: 27 },
  he: { iso: 'he', label: 'עברית', priority: 27 },
  ukr: { iso: 'uk', label: 'Українська', priority: 28 },
  uk: { iso: 'uk', label: 'Українська', priority: 28 },
  fas: { iso: 'fa', label: 'فارسی', priority: 29 },
  fa: { iso: 'fa', label: 'فارسی', priority: 29 },
  fil: { iso: 'tl', label: 'Filipino', priority: 30 },
  tl: { iso: 'tl', label: 'Filipino', priority: 30 },
  cat: { iso: 'ca', label: 'Català', priority: 31 },
  ca: { iso: 'ca', label: 'Català', priority: 31 },
  srp: { iso: 'sr', label: 'Srpski', priority: 32 },
  sr: { iso: 'sr', label: 'Srpski', priority: 32 },
  tel: { iso: 'te', label: 'తెలుగు', priority: 33 },
  te: { iso: 'te', label: 'తెలుగు', priority: 33 }
};

export async function fetchAniZipRaw(anilistId: number): Promise<AniZipFullResponse | null> {
  if (!Number.isInteger(anilistId) || anilistId <= 0) return null;
  const hit = zipCache.get(anilistId);
  if (hit && Date.now() < hit.expiresAt) return hit.data;

  const inflight = zipInflight.get(anilistId);
  if (inflight) return inflight;

  const task = (async (): Promise<AniZipFullResponse | null> => {
    const edgeHit = await edgeCacheGet<AniZipFullResponse>(`anizip-v1:${anilistId}`);
    if (edgeHit) {
      capMap(zipCache);
      zipCache.set(anilistId, { data: edgeHit, expiresAt: Date.now() + 30 * 60 * 1000 });
      zipInflight.delete(anilistId);
      return edgeHit;
    }
    try {
      const res = await fetchWithTimeout(
        `https://api.ani.zip/mappings?anilist_id=${anilistId}`,
        { headers: { Accept: 'application/json' } },
        6500
      );
      const text = res.ok ? await res.text() : '';
      const data = text ? (JSON.parse(text) as AniZipFullResponse) : null;
      capMap(zipCache);
      zipCache.set(anilistId, {
        data,
        expiresAt: Date.now() + (data ? 30 * 60 * 1000 : 2 * 60 * 1000)
      });
      if (data) {
        await edgeCachePut(`anizip-v1:${anilistId}`, data, 30 * 60);
      }
      return data;
    } catch {
      capMap(zipCache);
      zipCache.set(anilistId, { data: null, expiresAt: Date.now() + 2 * 60 * 1000 });
      return null;
    } finally {
      zipInflight.delete(anilistId);
    }
  })();

  zipInflight.set(anilistId, task);
  return task;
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

function normMatchText(s: string): string {
  return s
    .toLowerCase()
    .replace(/['’]s\b/g, 's')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

async function resolveImdbViaCinemeta(
  title: string,
  isMovie: boolean,
  altTitles?: string[]
): Promise<string | null> {
  const cleanTitle = title.trim();
  if (!cleanTitle && !altTitles?.length) return null;
  const key = `${isMovie ? 'movie' : 'series'}:${normMatchText(cleanTitle || altTitles?.[0] || '')}`;
  const hit = imdbLookupCache.get(key);
  if (hit && Date.now() < hit.expiresAt) return hit.imdbId;

  const catalogType = isMovie ? 'movie' : 'series';
  const aliasQueries = cleanExternalSearchQueries(cleanTitle, altTitles).slice(0, 5);
  const strippedStems = aliasQueries
    .map((q) =>
      q
        .replace(/\b(?:season\s*\d+|\d+(?:st|nd|rd|th)\s+season|part\s*\d+|cour\s*\d+|final\s+season|ova|specials?|movie)\b.*$/i, '')
        .replace(/[:\-–—]\s*$/, '')
        .trim()
    )
    .filter(Boolean);
  const candidates = Array.from(new Set([...aliasQueries, ...strippedStems].filter(Boolean))).slice(0, 6);
  try {
    let imdbId: string | null = null;
    for (const candidate of candidates) {
      const res = await fetchWithTimeout(
        `https://v3-cinemeta.strem.io/catalog/${catalogType}/top/search=${encodeURIComponent(candidate)}.json`,
        { headers: { Accept: 'application/json' } },
        4000
      );
      if (!res.ok) continue;
      const json = (await res.json()) as {
        metas?: Array<{ id?: string; imdb_id?: string; name?: string }>;
      };
      const target = normMatchText(candidate);
      const metas = Array.isArray(json.metas) ? json.metas : [];
      const exact = metas.find((m) => normMatchText(m.name || '') === target && /^tt\d+$/i.test(m.imdb_id || m.id || ''));
      const prefix = metas.find((m) => {
        const mn = normMatchText(m.name || '');
        return mn.length >= 3 && target.length >= 3 && (mn.startsWith(target) || target.startsWith(mn)) && /^tt\d+$/i.test(m.imdb_id || m.id || '');
      });
      const chosen = exact || prefix;
      const rawId = (chosen?.imdb_id || chosen?.id || '').trim();
      if (/^tt\d+$/i.test(rawId)) {
        imdbId = rawId;
        break;
      }
    }
    capMap(imdbLookupCache);
    imdbLookupCache.set(key, { imdbId, expiresAt: Date.now() + 24 * 60 * 60 * 1000 });
    return imdbId;
  } catch {
    return null;
  }
}

export async function fetchKitsuEpisodesFallback(kitsuId: number | null, titleQuery?: string): Promise<UnifiedEpisodeItem[]> {
  const key = kitsuId ? `id:${kitsuId}` : `q:${(titleQuery || '').toLowerCase().trim()}`;
  if (!kitsuId && !titleQuery) return [];

  const cached = kitsuCache.get(key);
  if (cached && Date.now() < cached.expiresAt) return cached.items;

  try {
    let resolvedKitsuId = kitsuId;
    if (!resolvedKitsuId && titleQuery) {
      const searchRes = await fetchWithTimeout(
        `https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(titleQuery)}&page[limit]=1`,
        { headers: { Accept: 'application/vnd.api+json' } },
        4000
      );
      if (searchRes.ok) {
        const sj = (await searchRes.json()) as { data?: Array<{ id?: string }> };
        const parsed = Number(sj.data?.[0]?.id);
        if (Number.isInteger(parsed) && parsed > 0) resolvedKitsuId = parsed;
      }
    }

    if (!resolvedKitsuId) return [];

    const epRes = await fetchWithTimeout(
      `https://kitsu.io/api/edge/anime/${resolvedKitsuId}/episodes?page[limit]=20&sort=number`,
      { headers: { Accept: 'application/vnd.api+json' } },
      4500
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
  format?: string | null,
  preferredLang?: string | null,
  fallbackTitle?: string | null,
  adultMedia = false,
  altTitles?: string[]
): Promise<{ imdbId: string | null; tracks: ResolvedSubtitleTrack[] }> {
  const cleanFormat = (format || '').toUpperCase();
  const prefIso = (preferredLang || '').toLowerCase().trim().slice(0, 2);
  const cacheKey = `${anilistId}:${ep}:${cleanFormat}:${prefIso || 'default'}:${adultMedia ? '18' : 'sfw'}`;
  const cached = subCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return { imdbId: cached.imdbId, tracks: cached.tracks };
  }

  const inflight = subInflight.get(cacheKey);
  if (inflight) return inflight;

  const task = (async () => {
    try {
    const edgeSubs = await edgeCacheGet<{ imdbId: string | null; tracks: ResolvedSubtitleTrack[] }>(`sub-v8:${cacheKey}`);
    if (edgeSubs) {
      capMap(subCache);
      subCache.set(cacheKey, { ...edgeSubs, expiresAt: Date.now() + 30 * 60 * 1000 });
      return edgeSubs;
    }

    const mapData = await fetchAniZipRaw(anilistId);
    const isMovie = cleanFormat === 'MOVIE' || mapData?.mappings?.type?.toUpperCase() === 'MOVIE';
    let imdbId = mapData?.mappings?.imdb_id?.trim() || null;

    if (!imdbId || !/^tt\d+$/i.test(imdbId)) {
      imdbId =
        fallbackTitle || altTitles?.length
          ? await resolveImdbViaCinemeta(fallbackTitle || '', isMovie, altTitles)
          : null;
    }

    if (!imdbId || !/^tt\d+$/i.test(imdbId)) {
      return { imdbId: null, tracks: [] };
    }

    const epEntry = mapData?.episodes?.[String(ep)];
    const season = typeof epEntry?.seasonNumber === 'number' && epEntry.seasonNumber > 0 ? epEntry.seasonNumber : 1;
    const mappedEp =
      typeof epEntry?.episodeNumber === 'number' && epEntry.episodeNumber > 0 ? epEntry.episodeNumber : ep;

    const queryUrls = isMovie
      ? [`https://opensubtitles-v3.strem.io/subtitles/movie/${encodeURIComponent(imdbId)}.json`]
      : Array.from(
          new Set([
            `https://opensubtitles-v3.strem.io/subtitles/series/${encodeURIComponent(imdbId)}:${season}:${mappedEp}.json`,
            `https://opensubtitles-v3.strem.io/subtitles/series/${encodeURIComponent(imdbId)}:1:${ep}.json`
          ])
        );

    const rawSubs: Array<{ id?: string; url?: string; lang?: string; subtitleFileName?: string }> = [];
    const seenRawUrls = new Set<string>();
    const seenFileIds = new Set<string>();
    const pushRawSub = (item: { id?: string; url?: string; lang?: string; subtitleFileName?: string }) => {
      if (typeof item.url !== 'string' || !item.url.startsWith('https://')) return;
      if (seenRawUrls.has(item.url)) return;
      const fidMatch = item.url.match(/\/file\/(\d+)(?:$|[/?#])/);
      if (fidMatch) {
        if (seenFileIds.has(fidMatch[1])) return;
        seenFileIds.add(fidMatch[1]);
      }
      seenRawUrls.add(item.url);
      rawSubs.push(item);
    };

    const queryResults = await Promise.allSettled(
      queryUrls.slice(0, 3).map(async (stremioUrl) => {
        const subRes = await fetchWithTimeout(
          stremioUrl,
          { headers: { Accept: 'application/json' } },
          3200
        );
        if (!subRes.ok) return [];
        const subJson = (await subRes.json()) as {
          subtitles?: Array<{ id?: string; url?: string; lang?: string; subtitleFileName?: string }>;
        };
        return Array.isArray(subJson.subtitles) ? subJson.subtitles : [];
      })
    );
    for (const r of queryResults) {
      if (r.status === 'fulfilled') {
        for (const item of r.value) pushRawSub(item);
      }
    }

    // Backfill preferred locale + core languages across all 12 supported site languages (capped to stay fast & under Worker subrequest limits)
    const presentIsos = new Set(
      rawSubs.map((s) => {
        const c = (s.lang || '').toLowerCase().trim();
        return SUBTITLE_LANG_META[c]?.iso || c.slice(0, 2);
      })
    );
    const coreTargets: Array<{ iso: string; codes: string[] }> = [
      { iso: 'pt', codes: ['pob', 'por'] },
      { iso: 'en', codes: ['eng'] },
      { iso: 'es', codes: ['spa'] },
      { iso: 'fr', codes: ['fre', 'fra'] },
      { iso: 'de', codes: ['ger', 'deu'] },
      { iso: 'ja', codes: ['jpn'] },
      { iso: 'ko', codes: ['kor'] },
      { iso: 'ru', codes: ['rus'] },
      { iso: 'zh', codes: ['chi', 'zho'] },
      { iso: 'ar', codes: ['ara'] },
      { iso: 'hi', codes: ['hin'] },
      { iso: 'bn', codes: ['ben'] },
      { iso: 'it', codes: ['ita'] }
    ];
    const priorityOrder = [
      ...(prefIso ? [prefIso] : []),
      'pt',
      'en',
      'es',
      'fr',
      'de',
      'ko',
      'ru',
      'ar',
      'hi',
      'bn',
      'zh',
      'ja',
      'it'
    ];
    const missingTargets = coreTargets
      .filter((t) => !presentIsos.has(t.iso))
      .sort((a, b) => {
        const ia = priorityOrder.indexOf(a.iso);
        const ib = priorityOrder.indexOf(b.iso);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      })
      .slice(0, 13);
    const imdbNum = imdbId.replace(/^tt/i, '');

    if (missingTargets.length > 0 && /^\d+$/.test(imdbNum)) {
      const fetchOsLang = async (langCode: string, useSeason: number, useEp: number) => {
        const restUrl = isMovie
          ? `https://rest.opensubtitles.org/search/imdbid-${imdbNum}/sublanguageid-${langCode}`
          : `https://rest.opensubtitles.org/search/episode-${useEp}/imdbid-${imdbNum}/season-${useSeason}/sublanguageid-${langCode}`;
        const res = await fetchWithTimeout(
          restUrl,
          { headers: { 'User-Agent': 'TemporaryUserAgent', Accept: 'application/json' } },
          2500
        );
        if (!res.ok) return [];
        const txt = await res.text();
        if (!txt.trim().startsWith('[')) return [];
        const json = JSON.parse(txt) as Array<{
          IDSubtitleFile?: string;
          SubLanguageID?: string;
          SubFileName?: string;
          SubDownloadsCnt?: string | number;
        }>;
        return Array.isArray(json) ? json : [];
      };

      await Promise.all(
        missingTargets.map(async (target) => {
          try {
            for (const code of target.codes) {
              let items = await fetchOsLang(code, season, mappedEp);
              if (!items.length && !isMovie && (season !== 1 || mappedEp !== ep)) {
                items = await fetchOsLang(code, 1, ep);
              }
              if (!items.length) continue;
              const sorted = items
                .filter((x) => x.IDSubtitleFile && /^\d+$/.test(String(x.IDSubtitleFile)))
                .sort((a, b) => Number(b.SubDownloadsCnt || 0) - Number(a.SubDownloadsCnt || 0))
                .slice(0, 2);
              for (const x of sorted) {
                const fid = String(x.IDSubtitleFile);
                pushRawSub({
                  id: fid,
                  url: `https://subs5.strem.io/en/download/subencoding-stremio-utf8/src-api/file/${fid}`,
                  lang: (x.SubLanguageID || code).toLowerCase(),
                  subtitleFileName: x.SubFileName || ''
                });
              }
              break;
            }
          } catch {
            // Skip failed language backfill cleanly
          }
        })
      );
    }

    const tracks: ResolvedSubtitleTrack[] = [];
    const buildVttUrl = (rawUrl: string, langIso?: string) => {
      const params = new URLSearchParams({ url: rawUrl, anilistId: String(anilistId) });
      if (langIso && langIso !== 'und') params.set('lang', langIso);
      if (adultMedia) params.set('adult', '1');
      return `/api/player/subtitles/vtt?${params.toString()}`;
    };
    if (rawSubs.length > 0) {
      const seenIso = new Map<string, number>();

      const ranked = rawSubs
        .filter((s) => typeof s.url === 'string' && s.url.startsWith('https://'))
        .map((s, idx) => {
          const code = (s.lang || '').toLowerCase().trim();
          const fileName = (s.subtitleFileName || '').toLowerCase();
          const meta = SUBTITLE_LANG_META[code];
          const iso = meta?.iso || code.slice(0, 2) || 'und';
          const basePriority = meta?.priority ?? 50;
          const isBrazil = code === 'pob' || /pt-?br|brasil|brazil|legendado/i.test(fileName);
          const isForcedOrSigns = /forced|signs?\s*(&|and)?\s*songs/i.test(fileName);
          let score = prefIso && iso === prefIso ? 0 : basePriority + 10;
          if (iso === 'pt' && isBrazil) score -= 2;
          if (isForcedOrSigns) score += 25;
          return {
            id: s.id || `${code}-${idx}`,
            rawUrl: s.url as string,
            iso,
            label: meta?.label || (code ? code.toUpperCase() : 'Subtitles'),
            priority: score
          };
        })
        .sort((a, b) => a.priority - b.priority);

      // Pass 1: guarantee the best track for each distinct language first (all 12+ languages)
      const leftover: typeof ranked = [];
      for (const item of ranked) {
        const count = seenIso.get(item.iso) || 0;
        if (count === 0) {
          seenIso.set(item.iso, 1);
          tracks.push({
            id: item.id,
            url: buildVttUrl(item.rawUrl, item.iso),
            rawUrl: item.rawUrl,
            label: item.label,
            lang: item.iso,
            source: 'OpenSubtitles'
          });
        } else {
          leftover.push(item);
        }
      }

      // Pass 2: append up to 2 extra mirrors per language
      for (const item of leftover) {
        if (tracks.length >= 72) break;
        const count = seenIso.get(item.iso) || 0;
        if (count >= 3) continue;
        seenIso.set(item.iso, count + 1);
        tracks.push({
          id: item.id,
          url: buildVttUrl(item.rawUrl, item.iso),
          rawUrl: item.rawUrl,
          label: `${item.label} (${count + 1})`,
          lang: item.iso,
          source: 'OpenSubtitles'
        });
      }
    }

    capMap(subCache);
    const ttlMs = tracks.length > 0 ? 30 * 60 * 1000 : 2 * 60 * 1000;
    subCache.set(cacheKey, { imdbId, tracks, expiresAt: Date.now() + ttlMs });
    if (tracks.length > 0) {
      await edgeCachePut(`sub-v8:${cacheKey}`, { imdbId, tracks }, 30 * 60);
    } else {
      await edgeCachePut(`sub-v8:${cacheKey}`, { imdbId, tracks }, 120);
    }
    return { imdbId, tracks };
    } catch {
      return { imdbId: null, tracks: [] };
    } finally {
      subInflight.delete(cacheKey);
    }
  })();

  subInflight.set(cacheKey, task);
  return task;
}

export async function resolveSkipIntervals(malId: number | null, ep: number): Promise<SkipInterval[]> {
  if (!malId || !Number.isInteger(malId) || malId <= 0) return [];
  const key = `${malId}:${ep}`;
  const hit = skipCache.get(key);
  if (hit && Date.now() < hit.expiresAt) return hit.intervals;

  const edgeHit = await edgeCacheGet<SkipInterval[]>(`skip-v2:${key}`);
  if (edgeHit) {
    capMap(skipCache);
    skipCache.set(key, { intervals: edgeHit, expiresAt: Date.now() + 60 * 60 * 1000 });
    return edgeHit;
  }

  try {
    const res = await fetchWithTimeout(
      `https://api.aniskip.com/v2/skip-times/${malId}/${ep}?types=op&types=ed&episodeLength=0`,
      { headers: { Accept: 'application/json' } },
      3000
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
            const startTime = r.interval.startTime;
            const endTime = r.interval.endTime;
            const span = endTime - startTime;
            if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || span < 15) continue;
            if (r.skipType === 'op' && (startTime > 260 || span > 125)) continue;
            if (r.skipType === 'ed' && (startTime < 540 || span > 150)) continue;
            intervals.push({
              type: r.skipType,
              startTime,
              endTime
            });
          }
        }
      }
    }

    capMap(skipCache);
    skipCache.set(key, { intervals, expiresAt: Date.now() + 60 * 60 * 1000 });
    await edgeCachePut(`skip-v2:${key}`, intervals, 60 * 60);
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
    const res = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      },
      2200
    );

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

function decodeAllAnimeSourceUrl(raw: string): string {
  if (!raw) return '';
  if (!raw.startsWith('--')) return raw;
  const hex = raw.slice(2);
  let out = '';
  for (let i = 0; i + 1 < hex.length; i += 2) {
    const code = parseInt(hex.slice(i, i + 2), 16);
    if (!Number.isNaN(code)) {
      out += String.fromCharCode(code ^ 56);
    }
  }
  return out;
}

function scoreAllAnimeEdge(
  edge: { name?: string; englishName?: string | null; availableEpisodesDetail?: { sub?: string[]; dub?: string[] } },
  targetTitle: string,
  ep: number,
  audio: 'sub' | 'dub'
): number {
  const avail = edge.availableEpisodesDetail?.[audio] || [];
  if (!avail.includes(String(ep))) return -1000;

  const target = normMatchText(targetTitle);
  const candidates = [edge.englishName, edge.name].filter((x): x is string => Boolean(x && x.trim())).map(normMatchText);
  if (!candidates.length || !target) return -1000;

  let best = -500;
  for (const cand of candidates) {
    let score = -200;
    if (cand === target) score = 1000;
    else if (cand.startsWith(`${target} `) || target.startsWith(`${cand} `)) {
      score = 450 - Math.abs(cand.length - target.length) * 3;
    }

    const noiseWords = ['mini anime', 'mahou part', 'road of', 'boruto', 'movie', 'special', 'recap', 'picture drama', 'ova'];
    for (const nw of noiseWords) {
      if (cand.includes(nw) && !target.includes(nw)) {
        score -= 700;
      }
    }
    if (score > best) best = score;
  }

  return best + Math.min(avail.length, 60);
}

async function resolveFromAllAnime(opts: {
  anilistId?: number;
  title: string;
  ep: number;
  audio: 'sub' | 'dub';
  allowAdult?: boolean;
}): Promise<{ sources: HlsSourceItem[]; tracks: Array<{ url: string; label: string; lang: string; kind: string }> }> {
  const endpoint = 'https://api.allanime.day/api';
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Referer: 'https://allanime.to',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  };

  try {
    const searchQuery = `query($search: SearchInput, $limit: Int, $translationType: VaildTranslationTypeEnumType) {
      shows(search: $search, limit: $limit, page: 1, translationType: $translationType, countryOrigin: ALL) {
        edges { _id name englishName aniListId availableEpisodesDetail }
      }
    }`;
    const sRes = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          query: searchQuery,
          variables: {
            search: { allowAdult: Boolean(opts.allowAdult), allowUnknown: false, query: opts.title },
            limit: 12,
            translationType: opts.audio
          }
        })
      },
      4000
    );
    if (!sRes.ok) return { sources: [], tracks: [] };
    const sJson = (await sRes.json()) as {
      data?: {
        shows?: {
          edges?: Array<{
            _id?: string;
            name?: string;
            englishName?: string | null;
            aniListId?: string | null;
            availableEpisodesDetail?: { sub?: string[]; dub?: string[] };
          }>;
        };
      };
    };

    const edges = sJson.data?.shows?.edges || [];
    const exactIdMatch = opts.anilistId
      ? edges.find(
          (e) =>
            Number(e.aniListId) === opts.anilistId &&
            (e.availableEpisodesDetail?.[opts.audio] || []).includes(String(opts.ep))
        )
      : undefined;
    const ranked = exactIdMatch
      ? [{ edge: exactIdMatch, score: 2000 }]
      : edges
          .map((e) => ({ edge: e, score: scoreAllAnimeEdge(e, opts.title, opts.ep, opts.audio) }))
          .filter((x) => x.score >= 300 && x.edge._id)
          .sort((a, b) => b.score - a.score);

    const show = ranked[0]?.edge;
    if (!show?._id) return { sources: [], tracks: [] };

    const epQuery = `query($showId: String!, $translationType: VaildTranslationTypeEnumType!, $episodeString: String!) {
      episode(showId: $showId, translationType: $translationType, episodeString: $episodeString) {
        sourceUrls
      }
    }`;
    const epRes = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          query: epQuery,
          variables: {
            showId: show._id,
            translationType: opts.audio,
            episodeString: String(opts.ep)
          }
        })
      },
      4500
    );
    if (!epRes.ok) return { sources: [], tracks: [] };

    const epJson = (await epRes.json()) as {
      data?: { episode?: { sourceUrls?: Array<{ sourceUrl?: string; priority?: number; sourceName?: string }> } };
    };
    const rawSources = (epJson.data?.episode?.sourceUrls || [])
      .map((s) => ({
        decoded: decodeAllAnimeSourceUrl(s.sourceUrl || ''),
        priority: Number(s.priority || 0),
        name: s.sourceName || ''
      }))
      .filter((s) => s.decoded.includes('/apivtwo/clock') || isSafeExternalHttpsUrl(s.decoded))
      .sort((a, b) => b.priority - a.priority);

    const collected: Array<{ url: string; isM3U8: boolean; qualityScore: number }> = [];

    for (const item of rawSources.slice(0, 2)) {
      if (item.decoded.startsWith('/apivtwo/clock')) {
        const clockPath = item.decoded
          .replace('/apivtwo/clock?', '/apivtwo/clock.json?')
          .replace('/apivtwo/clock.json.json', '/apivtwo/clock.json');
        const clockUrl = `https://allanime.day${clockPath.startsWith('/') ? '' : '/'}${clockPath}`;
        if (!isSafeExternalHttpsUrl(clockUrl)) continue;
        try {
          const cRes = await fetchWithTimeout(
            clockUrl,
            {
              headers: { Accept: 'application/json', Referer: 'https://allanime.to', 'User-Agent': headers['User-Agent'] }
            },
            3500
          );
          if (!cRes.ok) continue;
          const cJson = (await cRes.json()) as {
            links?: Array<{ link?: string; hls?: boolean; resolutionStr?: string }>;
          };
          for (const lk of cJson.links || []) {
            if (!lk.link || !isSafeExternalHttpsUrl(lk.link)) continue;
            const resNum = Number((lk.resolutionStr || '').replace(/\D/g, '')) || 0;
            const isM3U8 = Boolean(lk.hls || lk.link.includes('.m3u8'));
            collected.push({
              url: lk.link,
              isM3U8,
              qualityScore: (resNum > 0 ? resNum : isM3U8 ? 1080 : 720) + (lk.link.includes('.mp4') ? 50 : 0)
            });
          }
        } catch {
          continue;
        }
      } else if (isSafeExternalHttpsUrl(item.decoded) && /\.(m3u8|mp4)(\?|$)/i.test(item.decoded)) {
        collected.push({
          url: item.decoded,
          isM3U8: item.decoded.includes('.m3u8'),
          qualityScore: 900
        });
      }
      if (collected.length >= 2) break;
    }

    collected.sort((a, b) => b.qualityScore - a.qualityScore);
    const seen = new Set<string>();
    const sources: HlsSourceItem[] = [];
    for (const c of collected) {
      if (seen.has(c.url)) continue;
      seen.add(c.url);
      sources.push({
        url: buildStreamProxyUrl(c.url),
        isM3U8: c.isM3U8,
        provider: 'allanime',
        cleanRaw: true,
        audioLang: opts.audio === 'dub' ? 'en' : 'ja',
        audioLangs: [opts.audio === 'dub' ? 'en' : 'ja']
      });
    }
    return { sources, tracks: [] };
  } catch {
    return { sources: [], tracks: [] };
  }
}

function mapSubtitleLabelToIso(label: string, rawLang?: string): string {
  const src = `${rawLang || ''} ${label}`.toLowerCase();
  if (/portugu|brazil|brasil|\bpt\b|\bpt-br\b|\bpob\b/.test(src)) return 'pt';
  if (/english|\beng\b|\ben\b/.test(src)) return 'en';
  if (/span|espa|\bspa\b|\bes\b/.test(src)) return 'es';
  if (/fren|fran|\bfre\b|\bfr\b/.test(src)) return 'fr';
  if (/germ|deut|\bger\b|\bdeu\b|\bde\b/.test(src)) return 'de';
  if (/beng|bang|\bben\b|\bbn\b/.test(src)) return 'bn';
  if (/hind|\bhin\b|\bhi\b/.test(src)) return 'hi';
  if (/arab|\bara\b|\bar\b/.test(src)) return 'ar';
  if (/japan|nihon|\bjpn\b|\bja\b/.test(src)) return 'ja';
  if (/kore|\bkor\b|\bko\b/.test(src)) return 'ko';
  if (/russ|\brus\b|\bru\b/.test(src)) return 'ru';
  if (/chin|mand|\bchi\b|\bzho\b|\bzh\b/.test(src)) return 'zh';
  return (rawLang || label || 'und').slice(0, 2).toLowerCase();
}

function buildStreamProxyUrl(targetUrl: string, referer?: string | null, extHint?: string): string {
  const qs = new URLSearchParams({ url: targetUrl });
  if (referer) qs.set('referer', referer);
  if (extHint) qs.set('ext', extHint);
  return `/api/v1/stream-proxy?${qs.toString()}`;
}

const gExtraDub = globalThis as typeof globalThis & {
  __loftExtraDubCache?: Map<string, { sources: HlsSourceItem[]; expiresAt: number }>;
  __loftExtraDubInflight?: Map<string, Promise<HlsSourceItem[]>>;
};
const extraDubCache = gExtraDub.__loftExtraDubCache ?? (gExtraDub.__loftExtraDubCache = new Map());
const extraDubInflight = gExtraDub.__loftExtraDubInflight ?? (gExtraDub.__loftExtraDubInflight = new Map());

function decodeBasicHtmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function cleanExternalSearchQueries(primary: string, altTitles?: string[]): string[] {
  const rawList = [primary, ...(altTitles || [])]
    .map((t) => (t || '').replace(/[–—−]/g, '-').trim())
    .filter((t) => t.length >= 2);
  const out: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (val: string) => {
    const clean = val
      .replace(/\s*\(\d{4}\)\s*$/g, '')
      .replace(/[:\-–—]\s*season\s*\d+.*$/i, '')
      .replace(/\s+part\s*\d+.*$/i, '')
      .replace(/[^\p{L}\p{N}\s'-]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const k = normMatchText(clean);
    if (k && k.length >= 2 && !seen.has(k)) {
      seen.add(k);
      out.push(clean.slice(0, 70));
    }
  };

  const pushSeasonShorthand = (val: string) => {
    const m =
      val.match(/^(.*?)\s+(?:season|temporada)\s*(\d+)\b/i) ||
      val.match(/^(.*?)\s+(\d+)(?:st|nd|rd|th)\s+season\b/i);
    if (m?.[1] && (m[2] || m[3])) {
      const stem = m[1].replace(/[:\-–—]+\s*$/, '').trim();
      const num = m[2] || m[3];
      if (stem.length >= 2) pushUnique(`${stem} ${num}`);
    }
  };

  // Pass 1: emit every distinct full alias (English, Romaji, synonyms) first so
  // regional providers always receive both Romaji & English titles before stems.
  for (const t of rawList) {
    pushUnique(t);
  }
  // Pass 2: emit concise season shorthands & colon/dash/punctuation stems for tricky WordPress ?s= searches.
  for (const t of rawList) {
    pushSeasonShorthand(t);
    if (t.includes(':')) {
      const colonStem = t.split(':')[0];
      pushSeasonShorthand(colonStem);
      pushUnique(colonStem);
    }
    const dashStem = t.split(/\s-\s|\s-|-\s/)[0];
    if (dashStem && dashStem.length >= 4 && dashStem !== t) pushUnique(dashStem);
    const punctStem = t.split(/[!?]/)[0];
    if (punctStem && punctStem.length >= 4 && punctStem !== t) pushUnique(punctStem);
  }
  return out.slice(0, 8);
}

function cleanMatchTargets(primary: string, altTitles?: string[]): string[] {
  const rawList = [primary, ...(altTitles || [])]
    .map((t) => (t || '').replace(/[–—−]/g, '-').trim())
    .filter((t) => t.length >= 2);
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (v: string) => {
    const k = normMatchText(v);
    if (k && !seen.has(k)) {
      seen.add(k);
      out.push(v.trim());
    }
  };
  for (const t of rawList) {
    push(t);
    const sm =
      t.match(/^(.*?)\s+(?:season|temporada)\s*(\d+)\b/i) ||
      t.match(/^(.*?)\s+(\d+)(?:st|nd|rd|th)\s+season\b/i);
    if (sm?.[1] && sm[2]) {
      push(`${sm[1].replace(/[:\-–—]+\s*$/, '').trim()} ${sm[2]}`);
    }
    if (t.includes(':')) push(t.split(':')[0]);
    const dashStem = t.split(/\s-\s|\s-|-\s/)[0];
    if (dashStem && dashStem.length >= 4) push(dashStem);
    const punct = t.split(/[!?]/)[0];
    if (punct && punct.length >= 5) push(punct);
  }
  return out;
}

function scoreExternalAnimeTitle(candidateRaw: string, targets: string[], slugUrl = ''): number {
  const cleanedCand = decodeBasicHtmlEntities(candidateRaw)
    .replace(/\b(animes?\s*online|assistir\s*online|online\s*em\s*hd|online\s*dublado|online\s*legendado|online\s*gr[aá]tis|assistir|em\s*hd|todos\s*os?\s*epis[oó]dios|dublado|legendado|sub\s*ita|ita|uncensored|subbed)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const candNorm = normMatchText(cleanedCand);
  if (!candNorm) return -1000;

  // Preserve sequel tokens from full original titles so stripped stem queries never falsely penalize matching sequels (e.g. Joshiochi 2-kai)
  const anyTargetTokenSet = new Set(targets.flatMap((t) => normMatchText(t).split(' ')));

  let best = -500;
  for (const tgtRaw of targets) {
    const tgtNorm = normMatchText(tgtRaw);
    if (!tgtNorm) continue;
    let score = -300;
    if (candNorm === tgtNorm) {
      score = 1000;
    } else if (
      candNorm.startsWith(`${tgtNorm} `) ||
      tgtNorm.startsWith(`${candNorm} `) ||
      candNorm.includes(tgtNorm) ||
      tgtNorm.includes(candNorm)
    ) {
      score = 520 - Math.abs(candNorm.length - tgtNorm.length) * 4;
    } else {
      const tgtWords = tgtNorm.split(' ').filter((w) => w.length > 2);
      const candWords = new Set(candNorm.split(' '));
      const overlap = tgtWords.filter((w) => candWords.has(w)).length;
      if (tgtWords.length > 0 && overlap / tgtWords.length >= 0.7) {
        score = Math.round((overlap / tgtWords.length) * 450) - Math.abs(candNorm.length - tgtNorm.length) * 3;
      }
    }

    // Penalize mismatched sequel numbers or movies/OVAs unless present in target
    const candTokens = candNorm.split(' ');
    const targetTokens = new Set(tgtNorm.split(' '));
    for (const seg of ['2', '3', '4', '0', 'movie', 'filme', 'ova', 'special', 'recap', 'chibi']) {
      if (candTokens.includes(seg) && !anyTargetTokenSet.has(seg)) {
        score -= 750;
      }
      if (targetTokens.has(seg) && !candTokens.includes(seg) && tgtRaw === targets[0]) {
        score -= 450;
      }
    }

    if (score > best) best = score;
  }

  if (/dublado/i.test(slugUrl) || /dublado/i.test(candidateRaw)) best += 40;
  return best;
}

async function resolveAnimesDigitalStreams(opts: {
  title: string;
  altTitles?: string[];
  ep: number;
  mode: 'dub' | 'sub';
}): Promise<HlsSourceItem[]> {
  const ua = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml'
  };
  const targetList = cleanExternalSearchQueries(opts.title, opts.altTitles);
  const matchTargets = cleanMatchTargets(opts.title, opts.altTitles);
  if (!targetList.length) return [];

  try {
    let bestShow: { url: string; score: number } | null = null;
    for (const q of targetList.slice(0, 3)) {
      const res = await fetchWithTimeout(`https://animesdigital.org/?s=${encodeURIComponent(q)}`, { headers: ua }, 4200);
      if (!res.ok) continue;
      const html = await res.text();
      const candidates: Array<{ url: string; rawTitle: string }> = [];
      const seenUrls = new Set<string>();
      for (const m of html.matchAll(/<a[^>]+href=["'](https:\/\/animesdigital\.org\/anime\/[^"']+)["'][^>]*>([\s\S]{0,2000}?)<\/a>/gi)) {
        const showUrl = m[1];
        if (seenUrls.has(showUrl)) continue;
        const openTag = m[0].slice(0, m[0].indexOf('>') + 1);
        const titleAttr = openTag.match(/\btitle=["']([^"']+)["']/i)?.[1] || '';
        const altAttr = m[2].match(/\balt=["']([^"']+)["']/i)?.[1] || '';
        const innerText = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        const rawTitle = (titleAttr || altAttr || innerText).trim();
        if (!rawTitle) continue;
        seenUrls.add(showUrl);
        candidates.push({ url: showUrl, rawTitle });
      }
      for (const c of candidates) {
        const showUrl = c.url;
        const rawTitle = c.rawTitle;
        const isDubEntry = /dublado/i.test(showUrl) || /dublado/i.test(rawTitle);
        if (opts.mode === 'dub' && !isDubEntry) continue;
        if (opts.mode === 'sub' && isDubEntry) continue;
        const sc = scoreExternalAnimeTitle(rawTitle, matchTargets, showUrl);
        if (sc >= 320 && (!bestShow || sc > bestShow.score)) {
          bestShow = { url: showUrl, score: sc };
        }
      }
      if (bestShow && bestShow.score >= 850) break;
    }

    if (!bestShow || !isSafeExternalHttpsUrl(bestShow.url)) return [];

    const showRes = await fetchWithTimeout(bestShow.url, { headers: ua }, 4500);
    if (!showRes.ok) return [];
    const showHtml = await showRes.text();

    // Extract all episode anchors in order along with any episode number mentioned in alt/title/body
    const epBlocks = Array.from(
      showHtml.matchAll(/<a[^>]+href=["'](https:\/\/animesdigital\.org\/video\/a\/[^"']+)["'][^>]*>([\s\S]{0,1800}?)<\/a>/gi)
    );
    const parsedEps: Array<{ epNum: number | null; url: string }> = [];
    for (const b of epBlocks) {
      const epUrl = b[1];
      const inner = b[2];
      const epNumMatch =
        inner.match(/epis[oó]dio[\s_-]*0*(\d{1,4})\b/i) ||
        inner.match(/\bep\.?[\s_-]*0*(\d{1,4})\b/i) ||
        epUrl.match(/episodio[\s_-]*0*(\d{1,4})\b/i);
      const num = epNumMatch ? Number(epNumMatch[1]) : null;
      parsedEps.push({ epNum: Number.isFinite(num) ? num : null, url: epUrl });
    }
    if (!parsedEps.length) return [];

    let targetEpUrl = parsedEps.find((item) => item.epNum === opts.ep)?.url;
    if (!targetEpUrl) {
      const firstNum = parsedEps[0]?.epNum;
      const lastNum = parsedEps[parsedEps.length - 1]?.epNum;
      const isDescending =
        firstNum !== null && lastNum !== null ? firstNum > lastNum : true;
      const fallbackIdx = isDescending ? parsedEps.length - opts.ep : opts.ep - 1;
      if (fallbackIdx >= 0 && fallbackIdx < parsedEps.length) {
        targetEpUrl = parsedEps[fallbackIdx].url;
      }
    }
    if (!targetEpUrl || !isSafeExternalHttpsUrl(targetEpUrl)) return [];

    const epRes = await fetchWithTimeout(targetEpUrl, { headers: ua }, 4500);
    if (!epRes.ok) return [];
    const epHtml = await epRes.text();

    const itagQualityLabel = (itag: string): string | undefined => {
      if (itag === '37') return '1080p';
      if (itag === '22') return '720p';
      if (itag === '59') return '480p';
      if (itag === '18') return '360p';
      return undefined;
    };
    const itagPriority = (itag: string): number => {
      if (itag === '37') return 0;
      if (itag === '22') return 1;
      if (itag === '59') return 2;
      if (itag === '18') return 3;
      return 4;
    };

    const byItag = new Map<string, { url: string; quality?: string; prio: number }>();

    const extractFromAnivideoPlayer = async (): Promise<HlsSourceItem[]> => {
      const iframeMatch = epHtml.match(/https:\/\/api\.anivideo\.net\/cdn\/[^"'\s<>\\]+/i);
      if (!iframeMatch?.[0]) return [];
      const iframeUrl = decodeBasicHtmlEntities(iframeMatch[0]);
      if (!isSafeExternalHttpsUrl(iframeUrl)) return [];

      try {
        const aRes = await fetchWithTimeout(
          iframeUrl,
          {
            headers: {
              'User-Agent': ua['User-Agent'],
              Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
              Referer: 'https://animesdigital.org/',
              'Sec-Fetch-Dest': 'iframe',
              'Sec-Fetch-Mode': 'navigate',
              'Sec-Fetch-Site': 'cross-site'
            }
          },
          5500
        );
        if (!aRes.ok) return [];
        const aHtml = decodeBasicHtmlEntities(await aRes.text()).replace(/\\\//g, '/');
        const m3u8Matches = Array.from(
          new Set(
            Array.from(aHtml.matchAll(/https?:\/\/[^"'\s<>\\]+?\.m3u8[^"'\s<>\\]*/gi), (m) => m[0])
          )
        );
        if (!m3u8Matches.length) return [];

        const found: HlsSourceItem[] = [];
        for (const rawM3u8 of m3u8Matches.slice(0, 2)) {
          if (!isSafeExternalHttpsUrl(rawM3u8)) continue;
          let finalM3u8 = rawM3u8;
          let quality: string | undefined;

          // Probe master.m3u8 when player gives index.m3u8 to unlock real native 1080p/720p metadata
          const candidateMaster = /\/index\.m3u8(\?|$)/i.test(rawM3u8)
            ? rawM3u8.replace(/\/index\.m3u8(\?|$)/i, '/master.m3u8$1')
            : '';

          if (candidateMaster && isSafeExternalHttpsUrl(candidateMaster)) {
            try {
              const masterRes = await fetchWithTimeout(
                candidateMaster,
                { headers: { 'User-Agent': ua['User-Agent'], Referer: 'https://api.anivideo.net/' } },
                3500
              );
              if (masterRes.ok) {
                const masterText = await masterRes.text();
                if (masterText.includes('#EXT-X-STREAM-INF')) {
                  finalM3u8 = candidateMaster;
                  const resMatches = Array.from(masterText.matchAll(/RESOLUTION=(\d+)x(\d+)/gi));
                  let maxEff = 0;
                  for (const rm of resMatches) {
                    const w = Number(rm[1] || 0);
                    const h = Number(rm[2] || 0);
                    const eff = h >= 900 || w >= 1700 ? 1080 : h >= 650 || w >= 1150 ? 720 : h;
                    if (eff > maxEff) maxEff = eff;
                  }
                  if (maxEff >= 1080) quality = '1080p';
                  else if (maxEff >= 720) quality = '720p';
                }
              }
            } catch {
              // fall back to index.m3u8
            }
          }

          if (!quality && finalM3u8 === rawM3u8) {
            try {
              const idxRes = await fetchWithTimeout(
                rawM3u8,
                { headers: { 'User-Agent': ua['User-Agent'], Referer: 'https://api.anivideo.net/' } },
                3500
              );
              if (!idxRes.ok) continue;
              const idxText = await idxRes.text();
              if (!idxText.includes('#EXTM3U')) continue;
              if (/1920x1080|1080p/i.test(idxText)) quality = '1080p';
              else if (/1280x720|720p/i.test(idxText)) quality = '720p';
            } catch {
              continue;
            }
          }

          found.push({
            url: buildStreamProxyUrl(finalM3u8, 'https://api.anivideo.net/'),
            isM3U8: true,
            provider: 'animesdigital' as const,
            cleanRaw: opts.mode === 'dub',
            quality,
            audioLang: opts.mode === 'dub' ? 'pt' : 'ja',
            audioLangs: [opts.mode === 'dub' ? 'pt' : 'ja'],
            hasMultiAudio: false
          });
        }
        return found;
      } catch {
        return [];
      }
    };

    const extractFromBloggerPlayer = async (bloggerUrl: string, referer: string) => {
      if (!isSafeExternalHttpsUrl(bloggerUrl)) return;
      const vidRes = await fetchWithTimeout(bloggerUrl, { headers: { ...ua, Referer: referer } }, 4500);
      if (!vidRes.ok) return;
      const vidHtml = decodeBasicHtmlEntities(await vidRes.text())
        .replace(/\\u0026/g, '&')
        .replace(/\\u003d/g, '=')
        .replace(/\\\//g, '/');
      const rawMatches = Array.from(
        vidHtml.matchAll(/https:\/\/[a-z0-9.-]+\.googlevideo\.com\/videoplayback[^"'\s<>\\]+/g),
        (m) => m[0]
      );
      for (const candidate of rawMatches) {
        const parsed = isSafeExternalHttpsUrl(candidate);
        if (!parsed || !parsed.hostname.endsWith('.googlevideo.com')) continue;
        const itag = parsed.searchParams.get('itag') || '';
        const mime = (parsed.searchParams.get('mime') || '').toLowerCase();
        if (!itag || (mime && !mime.startsWith('video/'))) continue;
        if (!byItag.has(itag)) {
          byItag.set(itag, {
            url: parsed.toString(),
            quality: itagQualityLabel(itag),
            prio: itagPriority(itag)
          });
        }
      }
    };

    const extractBloggerAll = async (): Promise<void> => {
      const bgMatch = epHtml.match(/animesdigital\.org\/([A-Za-z0-9+/_=-]{20,})\/(?:\d+\/)?(\d+)\/bg\.mp4/);
      if (bgMatch?.[1]) {
        let blogUrl = '';
        try {
          blogUrl = Buffer.from(bgMatch[1], 'base64').toString('utf8').trim();
        } catch {
          blogUrl = '';
        }
        const tokenIdx = Number(bgMatch[2] || 0);
        if (blogUrl && isSafeExternalHttpsUrl(blogUrl)) {
          const blogRes = await fetchWithTimeout(blogUrl, { headers: ua }, 4500);
          if (blogRes.ok) {
            const blogHtml = await blogRes.text();
            const bloggerLinks = Array.from(
              new Set(
                Array.from(
                  blogHtml.matchAll(/https:\/\/www\.blogger\.com\/video\.g\?token=[^"'\s<>\\]+/g),
                  (m) => decodeBasicHtmlEntities(m[0])
                )
              )
            );
            // Inspect strictly the matching tokenIdx for this episode so we never cross-load a sibling episode from the same Blogger post
            const candidateLinks: string[] = bloggerLinks[tokenIdx]
              ? [bloggerLinks[tokenIdx]]
              : bloggerLinks.length === 1
                ? [bloggerLinks[0]]
                : [];
            for (const lk of candidateLinks) {
              await extractFromBloggerPlayer(lk, blogUrl);
            }
          }
        }
      }

      if (byItag.size === 0) {
        const directBlogger = epHtml.match(/https:\/\/www\.blogger\.com\/video\.g\?token=[^"'\s<>\\]+/);
        if (directBlogger?.[0]) {
          await extractFromBloggerPlayer(decodeBasicHtmlEntities(directBlogger[0]), targetEpUrl);
        }
      }
    };

    const [anivideoSources] = await Promise.all([extractFromAnivideoPlayer(), extractBloggerAll()]);

    // Enforce max 2 qualities: prefer 1080p (itag=37) and 720p (itag=22); drop 480p/360p whenever HD is available
    const allBlogger = Array.from(byItag.values()).sort((a, b) => a.prio - b.prio);
    const hdBlogger = allBlogger.filter((item) => item.quality === '1080p' || item.quality === '720p');
    const selectedBlogger = (hdBlogger.length > 0 ? hdBlogger : allBlogger).slice(0, 2);

    const bloggerSources: HlsSourceItem[] = selectedBlogger.map((item) => ({
      url: buildStreamProxyUrl(item.url, null, 'mp4'),
      isM3U8: false,
      provider: 'animesdigital' as const,
      cleanRaw: opts.mode === 'dub',
      quality: item.quality,
      audioLang: opts.mode === 'dub' ? 'pt' : 'ja',
      audioLangs: [opts.mode === 'dub' ? 'pt' : 'ja'],
      hasMultiAudio: false
    }));

    return [...anivideoSources, ...bloggerSources];
  } catch {
    return [];
  }
}

async function resolveAnimesDigitalPtDub(opts: {
  title: string;
  altTitles?: string[];
  ep: number;
}): Promise<HlsSourceItem[]> {
  return resolveAnimesDigitalStreams({ ...opts, mode: 'dub' });
}

export async function resolveHentaiMamaStreams(opts: {
  title: string;
  altTitles?: string[];
  ep: number;
}): Promise<HlsSourceItem[]> {
  const ua = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml'
  };
  const searchQueries = cleanExternalSearchQueries(opts.title, opts.altTitles);
  const matchTargets = cleanMatchTargets(opts.title, opts.altTitles);
  if (!searchQueries.length || !matchTargets.length) return [];

  try {
    let bestUrl: string | null = null;
    let bestScore = 0;

    for (const q of searchQueries.slice(0, 2)) {
      const sRes = await fetchWithTimeout(`https://hentaimama.io/?s=${encodeURIComponent(q)}`, { headers: ua }, 4500);
      if (!sRes.ok) continue;
      const html = await sRes.text();
      const cards = Array.from(
        html.matchAll(/href=["'](https:\/\/hentaimama\.io\/(?:tvshows|episodes)\/[^"']+)["'][^>]*>([\s\S]{0,220}?)<\/a>/gi)
      );
      for (const m of cards) {
        const href = m[1];
        const slugPart = href
          .replace(/^https:\/\/hentaimama\.io\/(?:tvshows|episodes)\//i, '')
          .replace(/\/+$/, '')
          .replace(/-episode-\d+$/i, '');
        const label = decodeBasicHtmlEntities(m[2].replace(/<[^>]+>/g, ' ')).trim() || slugPart.replace(/-/g, ' ');
        const sc = Math.max(
          scoreExternalAnimeTitle(label, matchTargets, href),
          scoreExternalAnimeTitle(slugPart.replace(/-/g, ' '), matchTargets, href)
        );
        const typeBonus = href.includes('/tvshows/') ? 60 : 0;
        if (sc >= 340 && sc + typeBonus > bestScore) {
          bestScore = sc + typeBonus;
          bestUrl = href;
        }
      }
      if (bestScore >= 900) break;
    }

    if (!bestUrl || !isSafeExternalHttpsUrl(bestUrl)) return [];

    let epPageUrl = bestUrl;
    if (bestUrl.includes('/tvshows/')) {
      const showRes = await fetchWithTimeout(bestUrl, { headers: ua }, 4500);
      if (!showRes.ok) return [];
      const showHtml = await showRes.text();
      const epLinks = Array.from(
        new Set(
          Array.from(
            showHtml.matchAll(/href=["'](https:\/\/hentaimama\.io\/episodes\/[^"']+)["']/gi),
            (m) => m[1]
          )
        )
      );
      if (!epLinks.length) return [];
      const exactRe = new RegExp(`(?:-episode-|[-/]ep(?:isode)?-?)0*${opts.ep}(?:[^0-9]|$)`, 'i');
      const matched = epLinks.find((u) => exactRe.test(u));
      if (matched) {
        epPageUrl = matched;
      } else if (opts.ep >= 1 && opts.ep <= epLinks.length) {
        epPageUrl = epLinks[opts.ep - 1];
      } else {
        return [];
      }
    } else if (bestUrl.includes('/episodes/')) {
      const epSlugMatch = bestUrl.match(/(?:-episode-|[-/]ep(?:isode)?-?)0*(\d+)(?:[^0-9]|$)/i);
      if (epSlugMatch && Number(epSlugMatch[1]) !== opts.ep) {
        const candidateUrl = bestUrl.replace(
          /((?:-episode-|[-/]ep(?:isode)?-?))0*\d+/i,
          `$1${opts.ep}`
        );
        if (candidateUrl !== bestUrl) epPageUrl = candidateUrl;
      }
    }

    const epRes = await fetchWithTimeout(epPageUrl, { headers: ua }, 4500);
    if (!epRes.ok) return [];
    const epHtml = await epRes.text();
    const postMatch = epHtml.match(/data-post=["'](\d+)["']/i) || epHtml.match(/a:\s*['"](\d+)['"]/);
    if (!postMatch?.[1]) return [];

    const ajaxRes = await fetchWithTimeout(
      'https://hentaimama.io/wp-admin/admin-ajax.php',
      {
        method: 'POST',
        headers: {
          ...ua,
          'Content-Type': 'application/x-www-form-urlencoded',
          Referer: epPageUrl
        },
        body: `action=get_player_contents&a=${encodeURIComponent(postMatch[1])}`
      },
      4500
    );
    if (!ajaxRes.ok) return [];

    const ajaxJson = (await ajaxRes.json().catch(() => null)) as string[] | null;
    if (!Array.isArray(ajaxJson)) return [];

    const playerUrls: string[] = [];
    for (const frag of ajaxJson) {
      if (typeof frag !== 'string') continue;
      const srcMatch = frag.match(/src=["']([^"']+)["']/i);
      if (!srcMatch?.[1]) continue;
      const cleanUrl = decodeBasicHtmlEntities(srcMatch[1]).replace(/\\\//g, '/');
      if (
        cleanUrl.includes('dt_embed=hls') ||
        cleanUrl.includes('dt_embed=r2-mp4') ||
        cleanUrl.includes('dt_embed=rtmp') ||
        cleanUrl.includes('newjav.php')
      ) {
        if (isSafeExternalHttpsUrl(cleanUrl)) playerUrls.push(cleanUrl);
      }
    }

    if (!playerUrls.length) return [];

    const resolvedStreams = await Promise.all(
      playerUrls.slice(0, 3).map(async (pUrl): Promise<HlsSourceItem[]> => {
        try {
          const pRes = await fetchWithTimeout(pUrl, { headers: { ...ua, Referer: 'https://hentaimama.io/' } }, 4500);
          if (!pRes.ok) return [];
          const pHtml = decodeBasicHtmlEntities(await pRes.text())
            .replace(/\\u0026/g, '&')
            .replace(/\\u003d/g, '=')
            .replace(/\\\//g, '/');
          const rawVids = Array.from(
            new Set(
              Array.from(
                pHtml.matchAll(/https?:\/\/[^"'\s<>\\]+?\.(?:m3u8|mp4)(?:\?[^"'\s<>\\]*)?/gi),
                (m) => m[0]
              )
            )
          ).filter((u) => isSafeExternalHttpsUrl(u) !== null);

          const out: HlsSourceItem[] = [];
          for (const v of rawVids.slice(0, 3)) {
            const isM3U8 = /\.m3u8(\?|$)/i.test(v);
            out.push({
              url: buildStreamProxyUrl(v, 'https://hentaimama.io/', isM3U8 ? undefined : 'mp4'),
              isM3U8,
              provider: 'hentaimama' as const,
              cleanRaw: true,
              audioLang: 'ja',
              audioLangs: ['ja'],
              hasMultiAudio: false
            });
          }
          return out;
        } catch {
          return [];
        }
      })
    );

    const flat = resolvedStreams.flat();
    flat.sort((a, b) => Number(b.isM3U8) - Number(a.isM3U8));
    return flat;
  } catch {
    return [];
  }
}

async function resolveWatchHentaiStreams(opts: {
  title: string;
  altTitles?: string[];
  ep: number;
}): Promise<HlsSourceItem[]> {
  const ua = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml'
  };
  const searchQueries = cleanExternalSearchQueries(opts.title, opts.altTitles);
  const matchTargets = cleanMatchTargets(opts.title, opts.altTitles);
  if (!searchQueries.length || !matchTargets.length) return [];

  try {
    let bestUrl: string | null = null;
    let bestScore = 0;

    for (const q of searchQueries.slice(0, 2)) {
      const sRes = await fetchWithTimeout(`https://watchhentai.net/?s=${encodeURIComponent(q)}`, { headers: ua }, 4500);
      if (!sRes.ok) continue;
      const html = await sRes.text();
      const articles = Array.from(html.matchAll(/<article\b[\s\S]{0,1800}?<\/article>/gi), (m) => m[0]);
      for (const art of articles) {
        const hrefMatch = art.match(/href=["'](https:\/\/watchhentai\.net\/(?:series|videos)\/[^"']+)["']/i);
        if (!hrefMatch?.[1]) continue;
        const href = hrefMatch[1];
        const altMatch = art.match(/alt=["']([^"']+)["']/i) || art.match(/<div class=["']title["'][^>]*>\s*<a[^>]*>([^<]+)</i);
        const slugClean = href
          .replace(/^https:\/\/watchhentai\.net\/(?:series|videos)\//i, '')
          .replace(/\/+$/, '')
          .replace(/-id-\d+$/i, '')
          .replace(/-episode-\d+.*$/i, '')
          .replace(/-/g, ' ');
        const label = decodeBasicHtmlEntities(altMatch?.[1] || slugClean)
          .replace(/\s*-\s*episode\s*\d+.*$/i, '')
          .trim();
        const sc = Math.max(
          scoreExternalAnimeTitle(label, matchTargets, href),
          scoreExternalAnimeTitle(slugClean, matchTargets, href)
        );
        const typeBonus = href.includes('/series/') ? 50 : 0;
        if (sc >= 360 && sc + typeBonus > bestScore) {
          bestScore = sc + typeBonus;
          bestUrl = href;
        }
      }
      if (bestScore >= 900) break;
    }

    if (!bestUrl || !isSafeExternalHttpsUrl(bestUrl)) return [];

    let videoPageUrl = bestUrl;
    if (bestUrl.includes('/series/')) {
      const showRes = await fetchWithTimeout(bestUrl, { headers: ua }, 4500);
      if (!showRes.ok) return [];
      const showHtml = await showRes.text();
      const epLinks = Array.from(
        new Set(
          Array.from(
            showHtml.matchAll(/href=["'](https:\/\/watchhentai\.net\/videos\/[^"']+)["']/gi),
            (m) => m[1]
          )
        )
      );
      if (!epLinks.length) return [];
      const exactRe = new RegExp(`(?:-episode-|[-/]ep(?:isode)?-?)0*${opts.ep}(?:[^0-9]|$)`, 'i');
      const matched = epLinks.find((u) => exactRe.test(u));
      if (matched) {
        videoPageUrl = matched;
      } else if (opts.ep === 1 && epLinks.length === 1) {
        videoPageUrl = epLinks[0];
      } else {
        return [];
      }
    }

    const vRes = await fetchWithTimeout(videoPageUrl, { headers: ua }, 4500);
    if (!vRes.ok) return [];
    const vHtml = await vRes.text();

    const optMatches = Array.from(
      vHtml.matchAll(/data-type=["']([^"']+)["'][^>]*data-post=["'](\d+)["'][^>]*data-nume=["']([^"']+)["']/gi)
    );
    const fallbackPost = vHtml.match(/data-post=["'](\d+)["']/i)?.[1];
    const players =
      optMatches.length > 0
        ? optMatches.slice(0, 2).map((m) => ({ type: m[1], post: m[2], nume: m[3] }))
        : fallbackPost
          ? [{ type: 'tv', post: fallbackPost, nume: '1' }]
          : [];

    if (!players.length) return [];

    const out: HlsSourceItem[] = [];
    const seen = new Set<string>();

    for (const p of players) {
      try {
        const dpRes = await fetchWithTimeout(
          'https://watchhentai.net/wp-admin/admin-ajax.php',
          {
            method: 'POST',
            headers: {
              ...ua,
              'Content-Type': 'application/x-www-form-urlencoded',
              Referer: videoPageUrl
            },
            body: `action=doo_player_ajax&post=${encodeURIComponent(p.post)}&nume=${encodeURIComponent(p.nume)}&type=${encodeURIComponent(p.type)}`
          },
          4500
        );
        if (!dpRes.ok) continue;
        const dpJson = (await dpRes.json().catch(() => null)) as { embed_url?: string } | null;
        let embedUrl = (dpJson?.embed_url || '').replace(/\\\//g, '/').trim();
        if (!embedUrl) continue;
        if (embedUrl.startsWith('//')) embedUrl = `https:${embedUrl}`;
        const safeEmbed = isSafeExternalHttpsUrl(embedUrl);
        if (!safeEmbed) continue;

        if (/\.(?:mp4|m3u8)(\?|$)/i.test(embedUrl)) {
          const isM3U8 = /\.m3u8(\?|$)/i.test(embedUrl);
          if (!seen.has(embedUrl)) {
            seen.add(embedUrl);
            out.push({
              url: buildStreamProxyUrl(embedUrl, 'https://watchhentai.net/', isM3U8 ? undefined : 'mp4'),
              isM3U8,
              provider: 'watchhentai',
              cleanRaw: true,
              audioLang: 'ja',
              audioLangs: ['ja'],
              hasMultiAudio: false
            });
          }
        } else {
          const embRes = await fetchWithTimeout(
            embedUrl,
            { headers: { ...ua, Referer: 'https://watchhentai.net/' } },
            4500
          );
          if (!embRes.ok) continue;
          const embHtml = decodeBasicHtmlEntities(await embRes.text()).replace(/\\\//g, '/');
          const rawVids = Array.from(
            new Set(
              Array.from(
                embHtml.matchAll(/https?:\/\/[^"'\s<>\\]+?\.(?:m3u8|mp4)(?:\?[^"'\s<>\\]*)?/gi),
                (m) => m[0]
              )
            )
          ).filter((u) => isSafeExternalHttpsUrl(u) !== null);
          for (const v of rawVids.slice(0, 2)) {
            if (seen.has(v)) continue;
            seen.add(v);
            const isM3U8 = /\.m3u8(\?|$)/i.test(v);
            out.push({
              url: buildStreamProxyUrl(v, embedUrl, isM3U8 ? undefined : 'mp4'),
              isM3U8,
              provider: 'watchhentai',
              cleanRaw: true,
              audioLang: 'ja',
              audioLangs: ['ja'],
              hasMultiAudio: false
            });
          }
        }
      } catch {
        continue;
      }
      if (out.length >= 2) break;
    }

    out.sort((a, b) => Number(b.isM3U8) - Number(a.isM3U8));
    return out;
  } catch {
    return [];
  }
}

async function resolveHentaiGasmStreams(opts: {
  title: string;
  altTitles?: string[];
  ep: number;
}): Promise<HlsSourceItem[]> {
  const ua = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml'
  };
  const searchQueries = cleanExternalSearchQueries(opts.title, opts.altTitles);
  const matchTargets = cleanMatchTargets(opts.title, opts.altTitles);
  if (!searchQueries.length || !matchTargets.length) return [];

  try {
    let bestEpUrl: string | null = null;
    let bestScore = 0;

    for (const q of searchQueries.slice(0, 2)) {
      const sRes = await fetchWithTimeout(`https://hentaigasm.com/?s=${encodeURIComponent(q)}`, { headers: ua }, 4500);
      if (!sRes.ok) continue;
      const html = await sRes.text();
      const cards = Array.from(
        html.matchAll(/<h2[^>]*class=["'][^"']*title[^"']*["'][^>]*>[\s\S]{0,250}?href=["'](https:\/\/hentaigasm\.com\/[^"']+)["'][^>]*>([^<]+)<\/a>/gi)
      );
      for (const m of cards) {
        const href = m[1];
        const rawLabel = decodeBasicHtmlEntities(m[2]).trim();
        const epNumMatch =
          rawLabel.match(/(?:\s|-)0*(\d{1,3})\s*(?:subbed|raw|dubbed|$)/i) ||
          href.match(/-0*(\d{1,3})-(?:subbed|raw|dubbed)/i);
        const epNum = epNumMatch ? Number(epNumMatch[1]) : 1;
        if (epNum !== opts.ep) continue;

        const cleanedSeries = rawLabel
          .replace(/\b(?:uncensored|subbed|dubbed|raw)\b/gi, ' ')
          .replace(/\s+\d{1,3}\s*$/i, '')
          .trim();
        const sc = scoreExternalAnimeTitle(cleanedSeries, matchTargets, href);
        if (sc >= 360 && sc > bestScore) {
          bestScore = sc;
          bestEpUrl = href;
        }
      }
      if (bestScore >= 900) break;
    }

    if (!bestEpUrl || !isSafeExternalHttpsUrl(bestEpUrl)) return [];

    const epRes = await fetchWithTimeout(bestEpUrl, { headers: ua }, 4500);
    if (!epRes.ok) return [];
    const epHtml = decodeBasicHtmlEntities(await epRes.text()).replace(/\\\//g, '/');

    const rawMatches = Array.from(
      epHtml.matchAll(/file\s*:\s*["'](https?:\/\/[^"']+\.(?:mp4|m3u8)[^"']*)["']/gi),
      (m) => m[1].trim()
    );
    const out: HlsSourceItem[] = [];
    const seen = new Set<string>();
    for (const rawUrl of rawMatches) {
      const encoded = rawUrl.includes(' ') ? encodeURI(rawUrl) : rawUrl;
      if (!isSafeExternalHttpsUrl(encoded) || seen.has(encoded)) continue;
      seen.add(encoded);
      const isM3U8 = /\.m3u8(\?|$)/i.test(encoded);
      out.push({
        url: buildStreamProxyUrl(encoded, 'https://hentaigasm.com/', isM3U8 ? undefined : 'mp4'),
        isM3U8,
        provider: 'hentaigasm',
        cleanRaw: true,
        audioLang: 'ja',
        audioLangs: ['ja'],
        hasMultiAudio: false
      });
    }
    return out;
  } catch {
    return [];
  }
}

const gAdultEpCache = globalThis as typeof globalThis & {
  __loftAdultEpCountCache?: Map<string, { count: number; expiresAt: number }>;
};
const adultEpCountCache =
  gAdultEpCache.__loftAdultEpCountCache ?? (gAdultEpCache.__loftAdultEpCountCache = new Map());

export async function discoverAdultEpisodeCount(
  title: string,
  altTitles?: string[]
): Promise<number> {
  const cacheKey = normMatchText(title);
  if (!cacheKey) return 0;
  const hit = adultEpCountCache.get(cacheKey);
  if (hit && Date.now() < hit.expiresAt) return hit.count;

  const ua = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml'
  };
  const searchQueries = cleanExternalSearchQueries(title, altTitles);
  const matchTargets = cleanMatchTargets(title, altTitles);
  let foundCount = 0;

  try {
    // 1. Check HentaiMama TV show episodes
    for (const q of searchQueries.slice(0, 2)) {
      const sRes = await fetchWithTimeout(`https://hentaimama.io/?s=${encodeURIComponent(q)}`, { headers: ua }, 3500);
      if (!sRes.ok) continue;
      const html = await sRes.text();
      const cards = Array.from(
        html.matchAll(/href=["'](https:\/\/hentaimama\.io\/tvshows\/[^"']+)["'][^>]*>([\s\S]{0,220}?)<\/a>/gi)
      );
      let bestShow: string | null = null;
      let bestScore = 0;
      for (const m of cards) {
        const href = m[1];
        const slugPart = href.replace(/^https:\/\/hentaimama\.io\/tvshows\//i, '').replace(/\/+$/, '');
        const label = decodeBasicHtmlEntities(m[2].replace(/<[^>]+>/g, ' ')).trim() || slugPart.replace(/-/g, ' ');
        const sc = Math.max(
          scoreExternalAnimeTitle(label, matchTargets, href),
          scoreExternalAnimeTitle(slugPart.replace(/-/g, ' '), matchTargets, href)
        );
        if (sc >= 360 && sc > bestScore) {
          bestScore = sc;
          bestShow = href;
        }
      }
      if (bestShow && isSafeExternalHttpsUrl(bestShow)) {
        const showRes = await fetchWithTimeout(bestShow, { headers: ua }, 3500);
        if (showRes.ok) {
          const showHtml = await showRes.text();
          const epLinks = new Set(
            Array.from(
              showHtml.matchAll(/href=["'](https:\/\/hentaimama\.io\/episodes\/[^"']+)["']/gi),
              (m) => m[1]
            )
          );
          let maxNum = epLinks.size;
          for (const u of epLinks) {
            const em = u.match(/(?:-episode-|[-/]ep(?:isode)?-?)0*(\d+)/i);
            if (em) maxNum = Math.max(maxNum, Number(em[1]));
          }
          if (maxNum > 0) {
            foundCount = maxNum;
            break;
          }
        }
      }
    }

    // 2. Fallback to WatchHentai series page
    if (foundCount === 0) {
      for (const q of searchQueries.slice(0, 2)) {
        const sRes = await fetchWithTimeout(`https://watchhentai.net/?s=${encodeURIComponent(q)}`, { headers: ua }, 3500);
        if (!sRes.ok) continue;
        const html = await sRes.text();
        const articles = Array.from(html.matchAll(/<article\b[\s\S]{0,1800}?<\/article>/gi), (m) => m[0]);
        let bestShow: string | null = null;
        let bestScore = 0;
        for (const art of articles) {
          const hrefMatch = art.match(/href=["'](https:\/\/watchhentai\.net\/series\/[^"']+)["']/i);
          if (!hrefMatch?.[1]) continue;
          const href = hrefMatch[1];
          const altMatch = art.match(/alt=["']([^"']+)["']/i);
          const slugClean = href
            .replace(/^https:\/\/watchhentai\.net\/series\//i, '')
            .replace(/\/+$/, '')
            .replace(/-id-\d+$/i, '')
            .replace(/-/g, ' ');
          const label = decodeBasicHtmlEntities(altMatch?.[1] || slugClean).trim();
          const sc = Math.max(
            scoreExternalAnimeTitle(label, matchTargets, href),
            scoreExternalAnimeTitle(slugClean, matchTargets, href)
          );
          if (sc >= 360 && sc > bestScore) {
            bestScore = sc;
            bestShow = href;
          }
        }
        if (bestShow && isSafeExternalHttpsUrl(bestShow)) {
          const showRes = await fetchWithTimeout(bestShow, { headers: ua }, 3500);
          if (showRes.ok) {
            const showHtml = await showRes.text();
            const epLinks = new Set(
              Array.from(
                showHtml.matchAll(/href=["'](https:\/\/watchhentai\.net\/videos\/[^"']+)["']/gi),
                (m) => m[1]
              )
            );
            let maxNum = epLinks.size;
            for (const u of epLinks) {
              const em = u.match(/(?:-episode-|[-/]ep(?:isode)?-?)0*(\d+)/i);
              if (em) maxNum = Math.max(maxNum, Number(em[1]));
            }
            if (maxNum > 0) {
              foundCount = maxNum;
              break;
            }
          }
        }
      }
    }
  } catch {
    // ignore discovery error
  }

  capMap(adultEpCountCache, 200);
  adultEpCountCache.set(cacheKey, { count: foundCount, expiresAt: Date.now() + 30 * 60 * 1000 });
  return foundCount;
}

async function resolveHentaiPlayStreams(opts: {
  title: string;
  altTitles?: string[];
  ep: number;
}): Promise<HlsSourceItem[]> {
  const ua = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml'
  };
  const searchQueries = cleanExternalSearchQueries(opts.title, opts.altTitles);
  const matchTargets = cleanMatchTargets(opts.title, opts.altTitles);
  if (!searchQueries.length || !matchTargets.length) return [];

  try {
    let bestEpUrl: string | null = null;
    let bestScore = 0;

    for (const q of searchQueries.slice(0, 2)) {
      const res = await fetchWithTimeout(`https://hentaiplay.net/?s=${encodeURIComponent(q)}`, { headers: ua }, 4500);
      if (!res.ok) continue;
      const html = await res.text();
      const anchors = Array.from(
        html.matchAll(/href=["'](https:\/\/hentaiplay\.net\/(?!search\/|category\/|tag\/|page\/)[^"']+\/)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi)
      );
      for (const m of anchors) {
        const href = m[1];
        const slug = href.replace(/^https:\/\/hentaiplay\.net\//i, '').replace(/\/+$/, '');
        if (!slug || slug.includes('/')) continue;
        const label = decodeBasicHtmlEntities(m[2].replace(/<[^>]+>/g, ' ')).trim() || slug.replace(/-/g, ' ');
        const epMatch = slug.match(/episode-0*(\d+)/i) || label.match(/episode\s*0*(\d+)/i);
        const epNum = epMatch ? Number(epMatch[1]) : 1;
        if (epNum !== opts.ep) continue;
        const cleanCand = slug.replace(/-?episode-\d+.*$/i, '').replace(/-/g, ' ');
        const sc = Math.max(
          scoreExternalAnimeTitle(cleanCand, matchTargets, href),
          scoreExternalAnimeTitle(label, matchTargets, href)
        );
        if (sc >= 340 && sc > bestScore) {
          bestScore = sc;
          bestEpUrl = href;
        }
      }
      if (bestScore >= 850) break;
    }

    if (!bestEpUrl || !isSafeExternalHttpsUrl(bestEpUrl)) return [];

    const epRes = await fetchWithTimeout(bestEpUrl, { headers: ua }, 4500);
    if (!epRes.ok) return [];
    const epHtml = decodeBasicHtmlEntities(await epRes.text()).replace(/\\\//g, '/');

    const videoBlock = epHtml.match(/<video[\s\S]{0,1200}?<\/video>/i)?.[0] || '';
    const candidates = Array.from(
      new Set(
        Array.from(
          videoBlock.matchAll(/https?:\/\/[^"'\s<>\\]+?\.(?:m3u8|mp4)(?:\?[^"'\s<>\\]*)?/gi),
          (m) => m[0]
        )
      )
    ).filter((u) => isSafeExternalHttpsUrl(u) !== null);

    return candidates.slice(0, 2).map((v) => {
      const isM3U8 = /\.m3u8(\?|$)/i.test(v);
      return {
        url: buildStreamProxyUrl(v, 'https://hentaiplay.net/', isM3U8 ? undefined : 'mp4'),
        isM3U8,
        provider: 'hentaiplay' as const,
        cleanRaw: true,
        audioLang: 'ja',
        audioLangs: ['ja'],
        hasMultiAudio: false
      };
    });
  } catch {
    return [];
  }
}

async function resolveAnimeWorldItDub(opts: {
  title: string;
  altTitles?: string[];
  ep: number;
}): Promise<HlsSourceItem[]> {
  const ua = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml'
  };
  const targetList = cleanExternalSearchQueries(opts.title, opts.altTitles);
  const matchTargets = cleanMatchTargets(opts.title, opts.altTitles);
  if (!targetList.length) return [];

  try {
    let bestShow: { path: string; score: number } | null = null;
    for (const q of targetList.slice(0, 3)) {
      const sRes = await fetchWithTimeout(`https://www.animeworld.so/search?keyword=${encodeURIComponent(q)}`, { headers: ua }, 4200);
      if (!sRes.ok) continue;
      const html = await sRes.text();
      const items = Array.from(
        html.matchAll(/<a[^>]+href=["'](\/play\/[^"']+)["'][^>]*class=["']name["'][^>]*>([^<]+)<\/a>/gi)
      );
      for (const m of items) {
        const playPath = m[1];
        const rawTitle = m[2];
        if (!/\(ita\)/i.test(rawTitle) && !/-ita\./i.test(playPath)) continue;
        const sc = scoreExternalAnimeTitle(rawTitle, matchTargets, playPath);
        if (sc >= 350 && (!bestShow || sc > bestShow.score)) {
          bestShow = { path: playPath, score: sc };
        }
      }
      if (bestShow && bestShow.score >= 850) break;
    }

    if (!bestShow) return [];
    const showUrl = `https://www.animeworld.so${bestShow.path}`;
    if (!isSafeExternalHttpsUrl(showUrl)) return [];

    const pageRes = await fetchWithTimeout(showUrl, { headers: ua }, 4500);
    if (!pageRes.ok) return [];
    const pageHtml = await pageRes.text();

    const epTokenMatch = pageHtml.match(
      new RegExp(
        `data-episode-num=["']0*${opts.ep}["'][^>]*data-id=["']([A-Za-z0-9_-]+)["']|data-id=["']([A-Za-z0-9_-]+)["'][^>]*data-episode-num=["']0*${opts.ep}["']`,
        'i'
      )
    );
    const epHash = epTokenMatch?.[1] || epTokenMatch?.[2];
    if (!epHash) return [];

    const playerRes = await fetchWithTimeout(
      `https://www.animeworld.so/api/episode/serverPlayerAnimeWorld?id=${encodeURIComponent(epHash)}`,
      {
        headers: { ...ua, 'X-Requested-With': 'XMLHttpRequest', Referer: showUrl }
      },
      4800
    );
    if (!playerRes.ok) return [];
    const playerHtml = await playerRes.text();
    const mp4Match = playerHtml.match(/https:\/\/[^"'\s<>]+\.mp4(?:\?[^"'\s<>]*)?/i);
    if (!mp4Match?.[0] || !isSafeExternalHttpsUrl(mp4Match[0])) return [];

    return [
      {
        url: buildStreamProxyUrl(mp4Match[0], 'https://www.animeworld.so/', 'mp4'),
        isM3U8: false,
        provider: 'animeworld' as const,
        cleanRaw: true,
        audioLang: 'it',
        audioLangs: ['it'],
        hasMultiAudio: false
      }
    ];
  } catch {
    return [];
  }
}

function isKnownBlockedCdn(url: string): boolean {
  let dec = url;
  try {
    dec = decodeURIComponent(url);
  } catch {
    dec = url;
  }
  return /nexabloom\.top/i.test(dec);
}

const gAv1Sub = globalThis as typeof globalThis & {
  __loftAv1SubCache?: Map<string, { sources: HlsSourceItem[]; expiresAt: number }>;
  __loftAv1SubInflight?: Map<string, Promise<HlsSourceItem[]>>;
};
const av1SubCache = gAv1Sub.__loftAv1SubCache ?? (gAv1Sub.__loftAv1SubCache = new Map());
const av1SubInflight = gAv1Sub.__loftAv1SubInflight ?? (gAv1Sub.__loftAv1SubInflight = new Map());

async function resolveAnimeAv1Streams(opts: {
  title: string;
  altTitles?: string[];
  ep: number;
  mode: 'dub' | 'sub';
}): Promise<HlsSourceItem[]> {
  const cacheKey = `av1:${opts.mode}:${opts.ep}:${normMatchText(opts.title)}`;
  const cached = av1SubCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) return cached.sources;
  const inflight = av1SubInflight.get(cacheKey);
  if (inflight) return inflight;

  const task = (async (): Promise<HlsSourceItem[]> => {
    const ua = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml'
    };
    const targetList = cleanExternalSearchQueries(opts.title, opts.altTitles);
    const matchTargets = cleanMatchTargets(opts.title, opts.altTitles);
    if (!targetList.length) return [];

    try {
      let bestShow: { path: string; score: number } | null = null;
      for (const q of targetList.slice(0, 3)) {
        const sRes = await fetchWithTimeout(
          `https://animeav1.com/catalogo?search=${encodeURIComponent(q)}`,
          { headers: ua },
          2800
        );
        if (!sRes.ok) continue;
        const html = await sRes.text();
        const cards = Array.from(
          html.matchAll(/<a[^>]+href=["'](\/media\/[^"'/?#]+)["'][^>]*>([\s\S]{0,600}?)<\/a>/gi)
        );
        for (const c of cards) {
          const path = c[1];
          const labelText = c[2]
            .replace(/<[^>]+>/g, ' ')
            .replace(/^\s*Ver\s+/i, '')
            .replace(/\s+/g, ' ')
            .trim();
          const sc = scoreExternalAnimeTitle(labelText || path.split('/').pop() || '', matchTargets, path);
          if (sc >= 350 && (!bestShow || sc > bestShow.score)) {
            bestShow = { path, score: sc };
          }
        }
        if (bestShow && bestShow.score >= 850) break;
      }

      if (!bestShow) return [];
      const epPageUrl = `https://animeav1.com${bestShow.path}/${opts.ep}`;
      if (!isSafeExternalHttpsUrl(epPageUrl)) return [];

      const epRes = await fetchWithTimeout(epPageUrl, { headers: ua }, 4500);
      if (!epRes.ok) return [];
      const epHtml = await epRes.text();

      const embedsStart = epHtml.search(/embeds\s*:\s*\{/i);
      if (embedsStart < 0) return [];
      const embedsSlice = epHtml.slice(embedsStart, embedsStart + 4500);

      const sectionKey = opts.mode === 'dub' ? 'DUB' : 'SUB';
      const secMatch = embedsSlice.match(new RegExp(`${sectionKey}\\s*:\\s*\\[([\\s\\S]*?)\\]`));
      if (!secMatch?.[1]) return [];

      const zillaIds = Array.from(
        new Set(
          Array.from(secMatch[1].matchAll(/player\.zilla-networks\.com\/play\/([a-f0-9]{16,64})/gi)).map(
            (m) => m[1]
          )
        )
      );
      if (!zillaIds.length) return [];

      return zillaIds.slice(0, 2).map((id) => ({
        url: buildStreamProxyUrl(
          `https://player.zilla-networks.com/m3u8/${id}`,
          `https://player.zilla-networks.com/play/${id}`
        ),
        isM3U8: true,
        provider: 'animeav1' as const,
        cleanRaw: opts.mode === 'dub',
        audioLang: opts.mode === 'dub' ? 'es' : 'ja',
        audioLangs: [opts.mode === 'dub' ? 'es' : 'ja'],
        hasMultiAudio: false
      }));
    } catch {
      return [];
    }
  })()
    .then((sources) => {
      capMap(av1SubCache, 180);
      av1SubCache.set(cacheKey, {
        sources,
        expiresAt: Date.now() + (sources.length > 0 ? 12 * 60 * 1000 : 45 * 1000)
      });
      return sources;
    })
    .finally(() => {
      av1SubInflight.delete(cacheKey);
    });

  av1SubInflight.set(cacheKey, task);
  return task;
}

async function resolveAnimesOnlineCloudPtDub(opts: {
  title: string;
  altTitles?: string[];
  ep: number;
}): Promise<HlsSourceItem[]> {
  const ua = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml'
  };
  const targetList = cleanExternalSearchQueries(opts.title, opts.altTitles);
  const matchTargets = cleanMatchTargets(opts.title, opts.altTitles);
  if (!targetList.length) return [];

  try {
    let bestShow: { url: string; score: number } | null = null;
    const queries = targetList.slice(0, 2);
    const searchResults = await Promise.all(
      queries.map(async (q) => {
        try {
          const res = await fetchWithTimeout(
            `https://animesonline.cloud/?s=${encodeURIComponent(`${q} dublado`)}`,
            { headers: ua },
            4200
          );
          if (!res.ok) return '';
          return await res.text();
        } catch {
          return '';
        }
      })
    );
    const seenUrls = new Set<string>();
    for (const html of searchResults) {
      if (!html) continue;
      for (const m of html.matchAll(/<a[^>]+href=["'](https:\/\/animesonline\.cloud\/anime\/[^"'?#]+)["'][^>]*>([\s\S]{0,1200}?)<\/a>/gi)) {
        const showUrl = m[1];
        if (seenUrls.has(showUrl)) continue;
        seenUrls.add(showUrl);
        if (!/dublado/i.test(showUrl)) continue;
        const innerText = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        const slugTitle = decodeURIComponent(showUrl.split('/').filter(Boolean).pop() || '').replace(/-/g, ' ');
        const rawTitle = (innerText || slugTitle).trim();
        const sc = scoreExternalAnimeTitle(rawTitle, matchTargets, showUrl);
        if (sc >= 320 && (!bestShow || sc > bestShow.score)) {
          bestShow = { url: showUrl, score: sc };
        }
      }
    }

    if (!bestShow || !isSafeExternalHttpsUrl(bestShow.url)) return [];
    const showRes = await fetchWithTimeout(bestShow.url, { headers: ua }, 4200);
    if (!showRes.ok) return [];
    const showHtml = await showRes.text();

    const epUrls = Array.from(
      new Set(
        Array.from(
          showHtml.matchAll(/href=["'](https:\/\/animesonline\.cloud\/episodio\/[^"'?#]+)["']/gi),
          (m) => m[1]
        )
      )
    );
    if (!epUrls.length) return [];

    const exactEpUrl =
      epUrls.find((u) => {
        const m = u.match(/episodio[\s_-]*0*(\d{1,4})\b/i);
        return m ? Number(m[1]) === opts.ep : false;
      }) || epUrls[opts.ep - 1];
    if (!exactEpUrl || !isSafeExternalHttpsUrl(exactEpUrl)) return [];

    const epRes = await fetchWithTimeout(exactEpUrl, { headers: { ...ua, Referer: bestShow.url } }, 4200);
    if (!epRes.ok) return [];
    const epHtml = decodeBasicHtmlEntities(await epRes.text()).replace(/\\\//g, '/');

    const out: HlsSourceItem[] = [];
    const mp4Candidates = Array.from(
      new Set(
        Array.from(epHtml.matchAll(/https?:\/\/[^"'\s<>]+\.(?:m3u8|mp4)(?:\?[^"'\s<>]*)?/gi), (m) => m[0])
      )
    ).filter((u) => !/mangas\.cloud/i.test(u) && isSafeExternalHttpsUrl(u));

    for (const mediaUrl of mp4Candidates.slice(0, 2)) {
      const isM3u8 = /\.m3u8(\?|$)/i.test(mediaUrl);
      if (!isM3u8) {
        try {
          const probe = await fetchWithTimeout(
            mediaUrl,
            { headers: { ...ua, Referer: 'https://animesonline.cloud/', Range: 'bytes=0-1024' } },
            3200
          );
          const ct = (probe.headers.get('content-type') || '').toLowerCase();
          if (!probe.ok && probe.status !== 206) continue;
          if (!ct.includes('video/') && !ct.includes('octet-stream')) continue;
        } catch {
          continue;
        }
      }
      out.push({
        url: buildStreamProxyUrl(mediaUrl, 'https://animesonline.cloud/', isM3u8 ? 'm3u8' : 'mp4'),
        isM3U8: isM3u8,
        provider: 'animesonline',
        cleanRaw: true,
        audioLang: 'pt',
        audioLangs: ['pt'],
        hasMultiAudio: false
      });
    }

    if (out.length === 0) {
      const bloggerToken = epHtml.match(/https:\/\/www\.blogger\.com\/video\.g\?token=[^"'\s<>\\]+/i)?.[0];
      if (bloggerToken && isSafeExternalHttpsUrl(bloggerToken)) {
        const vidRes = await fetchWithTimeout(
          bloggerToken,
          { headers: { ...ua, Referer: 'https://animesonline.cloud/' } },
          4000
        );
        if (vidRes.ok) {
          const vidHtml = decodeBasicHtmlEntities(await vidRes.text())
            .replace(/\\u0026/g, '&')
            .replace(/\\u003d/g, '=')
            .replace(/\\\//g, '/');
          const gvCandidates = Array.from(
            vidHtml.matchAll(/https:\/\/[a-z0-9.-]+\.googlevideo\.com\/videoplayback[^"'\s<>\\]+/g),
            (m) => m[0]
          );
          const byItag = new Map<string, { url: string; quality?: string; prio: number }>();
          for (const c of gvCandidates) {
            const parsed = isSafeExternalHttpsUrl(c);
            if (!parsed || !parsed.hostname.endsWith('.googlevideo.com')) continue;
            const itag = parsed.searchParams.get('itag') || '';
            const mime = (parsed.searchParams.get('mime') || '').toLowerCase();
            if (!itag || (mime && !mime.startsWith('video/'))) continue;
            if (!byItag.has(itag)) {
              const quality =
                itag === '37' ? '1080p' : itag === '22' ? '720p' : itag === '59' ? '480p' : itag === '18' ? '360p' : undefined;
              const prio = itag === '37' ? 0 : itag === '22' ? 1 : itag === '59' ? 2 : itag === '18' ? 3 : 4;
              byItag.set(itag, { url: parsed.toString(), quality, prio });
            }
          }
          const sorted = Array.from(byItag.values()).sort((a, b) => a.prio - b.prio);
          const hd = sorted.filter((x) => x.quality === '1080p' || x.quality === '720p');
          for (const item of (hd.length ? hd : sorted).slice(0, 2)) {
            out.push({
              url: buildStreamProxyUrl(item.url, null, 'mp4'),
              isM3U8: false,
              provider: 'animesonline',
              cleanRaw: true,
              quality: item.quality,
              audioLang: 'pt',
              audioLangs: ['pt'],
              hasMultiAudio: false
            });
          }
        }
      }
    }

    return out;
  } catch {
    return [];
  }
}

async function resolveAniLibertyRuDub(opts: {
  title: string;
  altTitles?: string[];
  ep: number;
}): Promise<HlsSourceItem[]> {
  const ua = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'application/json'
  };
  const targetList = cleanExternalSearchQueries(opts.title, opts.altTitles);
  const matchTargets = cleanMatchTargets(opts.title, opts.altTitles);
  if (!targetList.length) return [];

  try {
    let bestRelease: { id: number; score: number } | null = null;
    const queries = targetList.slice(0, 2);
    const results = await Promise.all(
      queries.map(async (q) => {
        try {
          const res = await fetchWithTimeout(
            `https://aniliberty.top/api/v1/app/search/releases?query=${encodeURIComponent(q)}`,
            { headers: ua },
            4200
          );
          if (!res.ok) return [];
          const json = (await res.json()) as Array<{
            id?: number;
            name?: { english?: string; main?: string; alternative?: string };
          }>;
          return Array.isArray(json) ? json : [];
        } catch {
          return [];
        }
      })
    );
    const normalizeRomanSeason = (s: string) =>
      s
        .replace(/\bii\b/gi, '2')
        .replace(/\biii\b/gi, '3')
        .replace(/\biv\b/gi, '4');
    const normTargets = matchTargets.map(normalizeRomanSeason);
    const hasSpinoffToken = (s: string) => /\b(chuugakkou|junior high|short story|chibi|mini)\b/i.test(s);
    const targetHasSpinoff = matchTargets.some(hasSpinoffToken);

    const seenIds = new Set<number>();
    for (const items of results) {
      for (const item of items) {
        if (!item?.id || !Number.isInteger(item.id) || seenIds.has(item.id)) continue;
        seenIds.add(item.id);
        const candidates = [item.name?.english, item.name?.main, item.name?.alternative].filter(
          (s): s is string => typeof s === 'string' && s.trim().length > 0
        );
        if (!targetHasSpinoff && candidates.some(hasSpinoffToken)) continue;
        let bestSc = 0;
        for (const c of candidates) {
          const sc = scoreExternalAnimeTitle(normalizeRomanSeason(c), normTargets);
          if (sc > bestSc) bestSc = sc;
        }
        if (bestSc >= 520 && (!bestRelease || bestSc > bestRelease.score)) {
          bestRelease = { id: item.id, score: bestSc };
        }
      }
    }

    if (!bestRelease) return [];
    const relRes = await fetchWithTimeout(
      `https://aniliberty.top/api/v1/anime/releases/${bestRelease.id}`,
      { headers: ua },
      4200
    );
    if (!relRes.ok) return [];
    const rel = (await relRes.json()) as {
      episodes?: Array<{
        ordinal?: number;
        hls_1080?: string | null;
        hls_720?: string | null;
        hls_480?: string | null;
      }>;
    };
    const epObj = rel.episodes?.find((e) => Number(e.ordinal) === opts.ep);
    if (!epObj) return [];

    const out: HlsSourceItem[] = [];
    const tiers: Array<{ url?: string | null; quality: string }> = [
      { url: epObj.hls_1080, quality: '1080p' },
      { url: epObj.hls_720, quality: '720p' }
    ];
    for (const tier of tiers) {
      if (!tier.url || !isSafeExternalHttpsUrl(tier.url)) continue;
      out.push({
        url: buildStreamProxyUrl(tier.url, 'https://aniliberty.top/'),
        isM3U8: true,
        provider: 'aniliberty',
        cleanRaw: true,
        quality: tier.quality,
        audioLang: 'ru',
        audioLangs: ['ru'],
        hasMultiAudio: false
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function resolveMeusAnimesPtDub(opts: {
  title: string;
  altTitles?: string[];
  ep: number;
}): Promise<HlsSourceItem[]> {
  const ua = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml'
  };
  const targetList = cleanExternalSearchQueries(opts.title, opts.altTitles);
  const matchTargets = cleanMatchTargets(opts.title, opts.altTitles);
  if (!targetList.length) return [];

  try {
    let bestShow: { url: string; score: number } | null = null;
    const queries = targetList.slice(0, 2);
    const searchResults = await Promise.all(
      queries.map(async (q) => {
        try {
          const res = await fetchWithTimeout(
            `https://meusanimes.blog/?s=${encodeURIComponent(q)}`,
            { headers: ua },
            4200
          );
          if (!res.ok) return '';
          return await res.text();
        } catch {
          return '';
        }
      })
    );

    const compactNorm = (s: string) => normMatchText(s).replace(/\s+/g, '');
    const seenUrls = new Set<string>();
    const targetCompacts = new Set(matchTargets.map(compactNorm).filter((s) => s.length >= 4));
    const hasDigitOrSequel = (s: string) => /\b(0|2|3|4|ii|iii|iv|movie|filme|ova|special|roze)\b/i.test(s);
    const targetHasSequel = matchTargets.some(hasDigitOrSequel);

    for (const html of searchResults) {
      if (!html) continue;
      for (const m of html.matchAll(
        /<a[^>]+href=["'](https:\/\/meusanimes\.blog\/a\/[^"'?#]+)["'][^>]*>([\s\S]{0,1200}?)<\/a>/gi
      )) {
        const showUrl = m[1];
        if (seenUrls.has(showUrl)) continue;
        seenUrls.add(showUrl);
        if (!/dublado/i.test(showUrl)) continue;
        const slugRaw = decodeURIComponent(showUrl.split('/').filter(Boolean).pop() || '');
        const slugClean = slugRaw.replace(/-?dublado$/i, '').replace(/-/g, ' ').trim();
        const innerText = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        const slugCompact = compactNorm(slugClean);
        if (!targetHasSequel && hasDigitOrSequel(slugClean)) continue;

        let sc = Math.max(
          scoreExternalAnimeTitle(slugClean, matchTargets, showUrl),
          innerText ? scoreExternalAnimeTitle(innerText, matchTargets, showUrl) : -1000
        );
        if (sc < 500 && targetCompacts.has(slugCompact)) {
          sc = 960;
        }
        if (sc >= 500 && (!bestShow || sc > bestShow.score)) {
          bestShow = { url: showUrl, score: sc };
        }
      }
    }

    if (!bestShow || !isSafeExternalHttpsUrl(bestShow.url)) return [];
    const showRes = await fetchWithTimeout(bestShow.url, { headers: ua }, 4200);
    if (!showRes.ok) return [];
    const showHtml = await showRes.text();

    const epUrls = Array.from(
      new Set(
        Array.from(
          showHtml.matchAll(/href=["'](https:\/\/meusanimes\.blog\/e\/[^"'?#]+)["']/gi),
          (m) => m[1]
        )
      )
    );
    if (!epUrls.length) return [];

    const exactEpUrl = epUrls.find((u) => {
      const m = u.match(/episodio[\s_-]*0*(\d{1,4})\/?$/i);
      return m ? Number(m[1]) === opts.ep : false;
    });
    if (!exactEpUrl || !isSafeExternalHttpsUrl(exactEpUrl)) return [];

    const epRes = await fetchWithTimeout(
      exactEpUrl,
      { headers: { ...ua, Referer: bestShow.url } },
      4200
    );
    if (!epRes.ok) return [];
    const epHtml = decodeBasicHtmlEntities(await epRes.text()).replace(/\\\//g, '/');

    const vidMatch = epHtml.match(/#\/video\/([^/"'\s]+)\/([^/"'\s]+)\/([^/"'\s]+)/i);
    if (!vidMatch) return [];
    const [, tmdb, season, epNum] = vidMatch;

    const baseApi = 'https://serv01.meusdoramas.club/';
    const apiUrl = `${baseApi}posts/get-video.php?tmdb=${encodeURIComponent(tmdb)}&season_number=${encodeURIComponent(season)}&episode_number=${encodeURIComponent(epNum)}`;
    if (!isSafeExternalHttpsUrl(apiUrl)) return [];

    const apiRes = await fetchWithTimeout(
      apiUrl,
      { headers: { ...ua, Referer: baseApi, Accept: 'application/json' } },
      4500
    );
    if (!apiRes.ok) return [];
    const apiJson = (await apiRes.json()) as {
      success?: boolean;
      videoUrl?: string | Array<{ src?: string; url?: string; file?: string; label?: string }>;
    };
    if (!apiJson?.success || !apiJson.videoUrl) return [];

    const extractBlogger = async (bloggerUrl: string): Promise<HlsSourceItem[]> => {
      if (!isSafeExternalHttpsUrl(bloggerUrl)) return [];
      const bRes = await fetchWithTimeout(
        bloggerUrl,
        { headers: { ...ua, Referer: baseApi } },
        4500
      );
      if (!bRes.ok) return [];
      const bHtml = decodeBasicHtmlEntities(await bRes.text())
        .replace(/\\u0026/g, '&')
        .replace(/\\u003d/g, '=')
        .replace(/\\\//g, '/');
      const gvMatches = Array.from(
        bHtml.matchAll(/https:\/\/[a-z0-9.-]+\.googlevideo\.com\/videoplayback[^"'\s<>\\]+/g),
        (m) => m[0]
      );
      const byItag = new Map<string, { url: string; quality?: string; prio: number }>();
      for (const c of gvMatches) {
        const parsed = isSafeExternalHttpsUrl(c);
        if (!parsed || !parsed.hostname.endsWith('.googlevideo.com')) continue;
        const itag = parsed.searchParams.get('itag') || '';
        const mime = (parsed.searchParams.get('mime') || '').toLowerCase();
        if (!itag || (mime && !mime.startsWith('video/'))) continue;
        if (!byItag.has(itag)) {
          const quality =
            itag === '37' ? '1080p' : itag === '22' ? '720p' : itag === '59' ? '480p' : itag === '18' ? '360p' : undefined;
          const prio = itag === '37' ? 0 : itag === '22' ? 1 : itag === '59' ? 2 : itag === '18' ? 3 : 4;
          byItag.set(itag, { url: parsed.toString(), quality, prio });
        }
      }
      const sorted = Array.from(byItag.values()).sort((a, b) => a.prio - b.prio);
      const hd = sorted.filter((x) => x.quality === '1080p' || x.quality === '720p');
      return (hd.length ? hd : sorted).slice(0, 2).map((item) => ({
        url: buildStreamProxyUrl(item.url, null, 'mp4'),
        isM3U8: false,
        provider: 'meusanimes' as const,
        cleanRaw: true,
        quality: item.quality,
        audioLang: 'pt',
        audioLangs: ['pt'],
        hasMultiAudio: false
      }));
    };

    if (typeof apiJson.videoUrl === 'string') {
      if (/blogger\.com\/video\.g/i.test(apiJson.videoUrl)) {
        return await extractBlogger(apiJson.videoUrl);
      }
      if (/\.(m3u8|mp4)(\?|$)/i.test(apiJson.videoUrl) && isSafeExternalHttpsUrl(apiJson.videoUrl)) {
        const isM3u8 = /\.m3u8(\?|$)/i.test(apiJson.videoUrl);
        return [
          {
            url: buildStreamProxyUrl(apiJson.videoUrl, baseApi, isM3u8 ? 'm3u8' : 'mp4'),
            isM3U8: isM3u8,
            provider: 'meusanimes',
            cleanRaw: true,
            audioLang: 'pt',
            audioLangs: ['pt'],
            hasMultiAudio: false
          }
        ];
      }
      return [];
    }

    const out: HlsSourceItem[] = [];
    for (const entry of apiJson.videoUrl.slice(0, 2)) {
      const candidate = (entry?.src || entry?.url || entry?.file || '').trim();
      if (!candidate || !isSafeExternalHttpsUrl(candidate)) continue;
      if (/blogger\.com\/video\.g/i.test(candidate)) {
        out.push(...(await extractBlogger(candidate)));
      } else if (/\.(m3u8|mp4)(\?|$)/i.test(candidate)) {
        const isM3u8 = /\.m3u8(\?|$)/i.test(candidate);
        out.push({
          url: buildStreamProxyUrl(candidate, baseApi, isM3u8 ? 'm3u8' : 'mp4'),
          isM3U8: isM3u8,
          provider: 'meusanimes',
          cleanRaw: true,
          audioLang: 'pt',
          audioLangs: ['pt'],
          hasMultiAudio: false
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

async function resolveExtraLangDubs(opts: {
  anilistId?: number;
  title: string;
  altTitles?: string[];
  ep: number;
}): Promise<HlsSourceItem[]> {
  const cacheKey = `v6:${opts.anilistId || 0}:${opts.ep}:${normMatchText(opts.title)}`;
  const cached = extraDubCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.sources;
  }
  const inflight = extraDubInflight.get(cacheKey);
  if (inflight) return inflight;

  const task = Promise.all([
    resolveAnimesDigitalPtDub({ title: opts.title, altTitles: opts.altTitles, ep: opts.ep }),
    resolveMeusAnimesPtDub({ title: opts.title, altTitles: opts.altTitles, ep: opts.ep }),
    resolveAnimesOnlineCloudPtDub({ title: opts.title, altTitles: opts.altTitles, ep: opts.ep }),
    resolveAnimeAv1Streams({ title: opts.title, altTitles: opts.altTitles, ep: opts.ep, mode: 'dub' }),
    resolveAnimeWorldItDub({ title: opts.title, altTitles: opts.altTitles, ep: opts.ep }),
    resolveAniLibertyRuDub({ title: opts.title, altTitles: opts.altTitles, ep: opts.ep })
  ])
    .then(([ptSources, ptMeusSources, ptBackupSources, esSources, itSources, ruSources]) => {
      const merged = [...ptSources, ...ptMeusSources, ...ptBackupSources, ...esSources, ...itSources, ...ruSources];
      const hasMajor =
        (ptSources.length > 0 || ptMeusSources.length > 0 || ptBackupSources.length > 0) &&
        esSources.length > 0 &&
        (itSources.length > 0 || ruSources.length > 0);
      const ttlMs = hasMajor ? 12 * 60 * 1000 : merged.length > 0 ? 5 * 60 * 1000 : 60 * 1000;
      capMap(extraDubCache, 180);
      extraDubCache.set(cacheKey, { sources: merged, expiresAt: Date.now() + ttlMs });
      return merged;
    })
    .finally(() => {
      extraDubInflight.delete(cacheKey);
    });

  extraDubInflight.set(cacheKey, task);
  return task;
}

const gVidnest = globalThis as typeof globalThis & {
  __loftVidnestKey?: { value: string; expiresAt: number };
  __loftVidnestKeyPromise?: Promise<string | null>;
  __loftVidnestEndpointCache?: Map<string, { data: Record<string, unknown> | null; explicitEmpty: boolean; expiresAt: number }>;
  __loftVidnestEndpointInflight?: Map<string, Promise<{ data: Record<string, unknown> | null; explicitEmpty: boolean }>>;
};
const vidnestEndpointCache =
  gVidnest.__loftVidnestEndpointCache ?? (gVidnest.__loftVidnestEndpointCache = new Map());
const vidnestEndpointInflight =
  gVidnest.__loftVidnestEndpointInflight ?? (gVidnest.__loftVidnestEndpointInflight = new Map());

export async function getVidnestTransportKey(): Promise<string | null> {
  if (process.env.VIDNEST_CIPHER_KEY) return process.env.VIDNEST_CIPHER_KEY.trim();
  const cached = gVidnest.__loftVidnestKey;
  if (cached && Date.now() < cached.expiresAt && cached.value) return cached.value;
  if (gVidnest.__loftVidnestKeyPromise) return gVidnest.__loftVidnestKeyPromise;

  const task = (async () => {
    try {
      const edgeKey = await edgeCacheGet<string>('vidnest-key-v2');
      if (edgeKey) {
        gVidnest.__loftVidnestKey = { value: edgeKey, expiresAt: Date.now() + 6 * 60 * 60 * 1000 };
        return edgeKey;
      }

      const res = await fetchWithTimeout(
        'https://vidnest.fun/anime/154587/1/sub',
        { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' } },
        3500
      );
      if (!res.ok) return null;
      const html = await res.text();
      const rawChunks = Array.from(
        html.matchAll(/src=["']([^"']*\/_next\/static\/chunks\/[^"']+\.js)["']/g),
        (m) => (m[1].startsWith('http') ? m[1] : `https://vidnest.fun${m[1]}`)
      ).filter((u) => isSafeExternalHttpsUrl(u) !== null);

      // Prioritize compact page/app chunks over large framework/webpack bundles to save Worker subrequests
      const orderedChunks = [...rawChunks].sort((a, b) => {
        const rank = (u: string) => {
          if (/\/app\//i.test(u)) return 0;
          if (/webpack|framework|main-|polyfills/i.test(u)) return 2;
          return 1;
        };
        return rank(a) - rank(b);
      });
      const candidates = orderedChunks.slice(0, 14);
      if (!candidates.length) return null;

      let found: string | null = null;
      for (let i = 0; i < candidates.length && !found; i += 4) {
        const batch = candidates.slice(i, i + 4);
        const controller = new AbortController();
        found = await Promise.any(
          batch.map(async (chunkUrl) => {
            const cr = await fetchWithTimeout(chunkUrl, {}, 3000, controller.signal);
            if (!cr.ok) throw new Error('chunk HTTP error');
            const ct = await cr.text();
            const match = ct.match(/([A-Za-z0-9_-]{24,64})["'],i=["']https:\/\/promox\.vidnest\.fun["']/);
            if (match?.[1]) {
              controller.abort();
              return match[1];
            }
            throw new Error('no match');
          })
        ).catch(() => null);
      }

      if (found) {
        gVidnest.__loftVidnestKey = { value: found, expiresAt: Date.now() + 6 * 60 * 60 * 1000 };
        await edgeCachePut('vidnest-key-v2', found, 6 * 60 * 60);
      }
      return found;
    } catch {
      return null;
    } finally {
      gVidnest.__loftVidnestKeyPromise = undefined;
    }
  })();

  gVidnest.__loftVidnestKeyPromise = task;
  return task;
}

async function decryptVidnestPayload(
  payload: { v?: number; d?: string; n?: string },
  transportKey: string
): Promise<Record<string, unknown> | null> {
  if (!payload || payload.v !== 2 || !payload.d || !payload.n) {
    return payload as Record<string, unknown>;
  }
  try {
    const enc = new TextEncoder();
    const hashBuf = await crypto.subtle.digest('SHA-256', enc.encode(`${payload.n}|${transportKey}`));
    const aesKey = await crypto.subtle.importKey('raw', hashBuf, { name: 'AES-GCM' }, false, ['decrypt']);
    const b64 = payload.d.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (b64.length % 4)) % 4;
    const binStr = atob(b64 + '='.repeat(padLen));
    const raw = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) raw[i] = binStr.charCodeAt(i);
    if (raw.length < 28) return null;
    const iv = raw.subarray(0, 12);
    const body = raw.subarray(12); // Web Crypto expects ciphertext + 16-byte GCM auth tag concatenated
    const decBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, body);
    const decrypted = new TextDecoder().decode(decBuf);
    return JSON.parse(decrypted) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function parseAudioMediaTagLang(attrs: string): string | null {
  const langMatch = attrs.match(/LANGUAGE="([^"]+)"/i)?.[1]?.trim() || '';
  const nameMatch = attrs.match(/NAME="([^"]+)"/i)?.[1]?.trim() || '';
  const combined = `${langMatch} ${nameMatch}`.toLowerCase();
  if (!combined.trim()) return null;
  if (/portugu|brazil|brasil|\bpt\b|\bpt-br\b|\bpob\b|\bpor\b/.test(combined)) return 'pt';
  if (/english|\beng\b|\ben\b/.test(combined)) return 'en';
  if (/span|espa|\bspa\b|\bes\b|latino|castellano/.test(combined)) return 'es';
  if (/fren|fran|\bfre\b|\bfra\b|\bfr\b/.test(combined)) return 'fr';
  if (/germ|deut|\bger\b|\bdeu\b|\bde\b/.test(combined)) return 'de';
  if (/ital|\bita\b|\bit\b/.test(combined)) return 'it';
  if (/beng|bang|\bben\b|\bbn\b/.test(combined)) return 'bn';
  if (/hind|\bhin\b|\bhi\b/.test(combined)) return 'hi';
  if (/arab|\bara\b|\bar\b/.test(combined)) return 'ar';
  if (/japan|nihon|\bjpn\b|\bja\b/.test(combined)) return 'ja';
  if (/kore|\bkor\b|\bko\b/.test(combined)) return 'ko';
  if (/russ|\brus\b|\bru\b/.test(combined)) return 'ru';
  if (/chin|mand|\bchi\b|\bzho\b|\bzh\b/.test(combined)) return 'zh';
  const rawToken = (langMatch || nameMatch).split(/[-_\s]/)[0]?.toLowerCase() || '';
  return rawToken.length >= 2 ? rawToken.slice(0, 2) : null;
}

async function inspectM3u8MultiAudio(
  rawM3u8Url: string,
  referer?: string
): Promise<{ audioLangs: string[]; hasEnAudio: boolean; hasJaAudio: boolean }> {
  try {
    const res = await fetchWithTimeout(
      rawM3u8Url,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          ...(referer ? { Referer: referer } : {})
        }
      },
      2400
    );
    if (!res.ok) return { audioLangs: [], hasEnAudio: false, hasJaAudio: false };
    const text = (await res.text()).slice(0, 8192);
    const lines = text.split(/\r?\n/);
    const langs = new Set<string>();
    for (const line of lines) {
      if (!/^#EXT-X-MEDIA:/i.test(line) || !/TYPE=AUDIO/i.test(line)) continue;
      const iso = parseAudioMediaTagLang(line);
      if (iso) langs.add(iso);
    }
    const audioLangs = Array.from(langs);
    return {
      audioLangs,
      hasEnAudio: langs.has('en'),
      hasJaAudio: langs.has('ja')
    };
  } catch {
    return { audioLangs: [], hasEnAudio: false, hasJaAudio: false };
  }
}

async function fetchVidnestEndpoint(
  url: string,
  transportKey: string
): Promise<{ data: Record<string, unknown> | null; explicitEmpty: boolean }> {
  const hit = vidnestEndpointCache.get(url);
  if (hit && Date.now() < hit.expiresAt) {
    return { data: hit.data, explicitEmpty: hit.explicitEmpty };
  }
  const inflight = vidnestEndpointInflight.get(url);
  if (inflight) return inflight;

  const task = (async (): Promise<{ data: Record<string, unknown> | null; explicitEmpty: boolean }> => {
    try {
      const rand = new Uint8Array(16);
      crypto.getRandomValues(rand);
      let bin = '';
      for (let i = 0; i < rand.length; i++) bin += String.fromCharCode(rand[i]);
      const nonce = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const res = await fetchWithTimeout(
        `${url}?_n=${encodeURIComponent(nonce)}`,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          }
        },
        6500
      );
      if (res.status === 404) {
        const out = { data: null, explicitEmpty: true };
        capMap(vidnestEndpointCache, 120);
        vidnestEndpointCache.set(url, { ...out, expiresAt: Date.now() + 90 * 1000 });
        return out;
      }
      if (!res.ok) return { data: null, explicitEmpty: false };
      const json = (await res.json()) as { v?: number; d?: string; n?: string };
      const dec = await decryptVidnestPayload(json, transportKey);
      const out = { data: dec, explicitEmpty: dec !== null };
      if (dec !== null) {
        capMap(vidnestEndpointCache, 120);
        vidnestEndpointCache.set(url, { ...out, expiresAt: Date.now() + 90 * 1000 });
      }
      return out;
    } catch {
      return { data: null, explicitEmpty: false };
    } finally {
      vidnestEndpointInflight.delete(url);
    }
  })();

  vidnestEndpointInflight.set(url, task);
  return task;
}

async function resolveVidnestHls(opts: {
  anilistId?: number;
  ep: number;
  audio: 'sub' | 'dub';
}): Promise<{
  sources: HlsSourceItem[];
  tracks: Array<{ url: string; label: string; lang: string; kind: string }>;
  intro: { start: number; end: number } | null;
  outro: { start: number; end: number } | null;
  confirmedEmpty: boolean;
}> {
  if (!opts.anilistId || !Number.isInteger(opts.anilistId)) {
    return { sources: [], tracks: [], intro: null, outro: null, confirmedEmpty: false };
  }

  const transportKey = await getVidnestTransportKey();
  if (!transportKey) return { sources: [], tracks: [], intro: null, outro: null, confirmedEmpty: false };

  const endpoints: Array<{
    provider: 'hianime' | 'animetsu' | 'animehub' | 'aniwave';
    url: string;
    defaultRef: string;
    subCompareUrl?: string;
  }> = [
    {
      provider: 'animetsu',
      url: `https://promox.vidnest.fun/animetsu/${opts.anilistId}/${opts.ep}/${opts.audio}`,
      defaultRef: 'https://animetsu.cc/'
    },
    {
      provider: 'hianime',
      url: `https://promox.vidnest.fun/hianime/anime/${opts.anilistId}/${opts.ep}/${opts.audio}/hd-2`,
      defaultRef: 'https://megaplay.buzz/'
    }
  ];

  const collectedSources: HlsSourceItem[] = [];
  const collectedTracks: Array<{ url: string; label: string; lang: string; kind: string }> = [];
  let intro: { start: number; end: number } | null = null;
  let outro: { start: number; end: number } | null = null;
  const seenUrls = new Set<string>();
  const seenTrackKeys = new Set<string>();

  let hianimeSubUrls: Set<string> | null = null;
  let explicitEmptyResponses = 0;

  await Promise.all(
    endpoints.map(async (epDef) => {
      const [{ data: dec, explicitEmpty }, hiSubRes] = await Promise.all([
        fetchVidnestEndpoint(epDef.url, transportKey),
        epDef.provider === 'hianime' && opts.audio === 'dub'
          ? fetchVidnestEndpoint(
              `https://promox.vidnest.fun/hianime/anime/${opts.anilistId}/${opts.ep}/sub/hd-2`,
              transportKey
            )
          : Promise.resolve(null)
      ]);
      if (epDef.provider === 'hianime' && hiSubRes?.data) {
        hianimeSubUrls = new Set(
          (Array.isArray(hiSubRes.data.sources)
            ? (hiSubRes.data.sources as Array<{ url?: string; file?: string }>)
            : []
          )
            .map((s) => (s.url || s.file || '').trim())
            .filter(Boolean)
        );
      }
      if (explicitEmpty) explicitEmptyResponses += 1;
      if (!dec) return;

      const rawIntro = dec.intro as { start?: number; end?: number } | undefined;
      if (
        !intro &&
        typeof rawIntro?.start === 'number' &&
        typeof rawIntro?.end === 'number' &&
        rawIntro.end > rawIntro.start
      ) {
        intro = { start: rawIntro.start, end: rawIntro.end };
      }
      const rawOutro = dec.outro as { start?: number; end?: number } | undefined;
      if (
        !outro &&
        typeof rawOutro?.start === 'number' &&
        typeof rawOutro?.end === 'number' &&
        rawOutro.end > rawOutro.start
      ) {
        outro = { start: rawOutro.start, end: rawOutro.end };
      }

      const mergedTrackList = [
        ...(Array.isArray(dec.tracks) ? dec.tracks : []),
        ...(Array.isArray(dec.subtitles) ? dec.subtitles : [])
      ] as Array<{ file?: string; url?: string; label?: string; lang?: string; kind?: string }>;
      const nonThumbTracks = mergedTrackList.filter(
        (tr) => tr.kind !== 'thumbnails' && Boolean((tr.file || tr.url || '').trim())
      );

      for (const tr of nonThumbTracks) {
        const rawUrl = (tr.file || tr.url || '').trim();
        const safeTr = isSafeExternalHttpsUrl(rawUrl);
        if (!safeTr) continue;
        const label = (tr.label || tr.lang || 'Subtitles').trim();
        const lang = mapSubtitleLabelToIso(label, tr.lang);
        const dedupKey = `${lang}:${safeTr.toString()}`;
        if (seenTrackKeys.has(dedupKey)) continue;
        seenTrackKeys.add(dedupKey);
        collectedTracks.push({
          url: buildStreamProxyUrl(safeTr.toString(), epDef.defaultRef),
          label,
          lang,
          kind: tr.kind || 'subtitles'
        });
      }

      const rawSources = [
        ...(Array.isArray(dec.sources) ? dec.sources : []),
        ...(Array.isArray(dec.multiSrc) ? dec.multiSrc : [])
      ] as Array<{ url?: string; file?: string; referer?: string; type?: string; label?: string; lang?: string }>;

      const validSources = rawSources
        .map((s) => ({
          rawUrl: (s.url || s.file || '').trim(),
          hintLabel: (s.label || s.lang || '').trim(),
          refUrl: s.referer && isSafeExternalHttpsUrl(s.referer) ? s.referer : epDef.defaultRef
        }))
        .filter((s) => isSafeExternalHttpsUrl(s.rawUrl) !== null);

      await Promise.all(
        validSources.map(async (s, idx) => {
          if (seenUrls.has(s.rawUrl)) return;
          const hintedIso = s.hintLabel ? parseAudioMediaTagLang(`NAME="${s.hintLabel}"`) : null;

          if (opts.audio === 'dub') {
            let hasDubAudio = false;
            let hasMultiAudio = false;
            let detectedLangs: string[] = hintedIso && hintedIso !== 'ja' ? [hintedIso] : [];

            const shouldInspectManifest = idx <= 1 && /\.m3u8(\?|$)/i.test(s.rawUrl);
            if (shouldInspectManifest) {
              const meta = await inspectM3u8MultiAudio(s.rawUrl, s.refUrl);
              const dubOnlyLangs = meta.audioLangs.filter((l) => l !== 'ja');
              if (epDef.provider === 'hianime') {
                if (hianimeSubUrls && hianimeSubUrls.has(s.rawUrl)) {
                  hasDubAudio = dubOnlyLangs.length > 0;
                  hasMultiAudio = meta.audioLangs.length > 1;
                  if (!hasDubAudio) return;
                  detectedLangs = meta.audioLangs;
                } else {
                  hasDubAudio = true;
                  if (meta.audioLangs.length > 0) {
                    detectedLangs =
                      dubOnlyLangs.length > 0
                        ? meta.audioLangs
                        : [...(hintedIso ? [hintedIso] : []), ...meta.audioLangs];
                    hasMultiAudio = meta.audioLangs.length > 1;
                  }
                }
              } else if (epDef.provider === 'animetsu' || epDef.provider === 'animehub') {
                hasDubAudio = true;
                if (meta.audioLangs.length > 0) {
                  detectedLangs = dubOnlyLangs.length > 0 ? meta.audioLangs : [...detectedLangs, ...meta.audioLangs];
                  hasMultiAudio = meta.audioLangs.length > 1;
                }
              } else {
                hasDubAudio = !s.rawUrl.includes('shiora') || dubOnlyLangs.length > 0;
                if (meta.audioLangs.length > 0) {
                  detectedLangs = dubOnlyLangs.length > 0 ? meta.audioLangs : [...detectedLangs, ...meta.audioLangs];
                  hasMultiAudio = meta.audioLangs.length > 1;
                }
              }
            } else if (epDef.provider === 'hianime') {
              if (hianimeSubUrls && hianimeSubUrls.has(s.rawUrl)) return;
              hasDubAudio = true;
            } else if (epDef.provider === 'animetsu' || epDef.provider === 'animehub') {
              hasDubAudio = true;
            } else {
              hasDubAudio = !s.rawUrl.includes('shiora');
            }

            if (!hasDubAudio || seenUrls.has(s.rawUrl)) return;
            seenUrls.add(s.rawUrl);
            const dedupLangs = Array.from(new Set(detectedLangs.filter(Boolean)));
            const isEnglishDubProvider =
              epDef.provider === 'hianime' ||
              epDef.provider === 'animetsu' ||
              epDef.provider === 'animehub' ||
              epDef.provider === 'aniwave';
            const primaryDubLang =
              dedupLangs.find((l) => l !== 'ja') || (isEnglishDubProvider ? 'en' : undefined);
            const finalLangs = Array.from(
              new Set([
                ...(primaryDubLang ? [primaryDubLang] : []),
                ...dedupLangs
              ])
            );
            collectedSources.push({
              url: buildStreamProxyUrl(s.rawUrl, s.refUrl),
              isM3U8: true,
              provider: epDef.provider,
              cleanRaw: true,
              ...(primaryDubLang ? { audioLang: primaryDubLang } : {}),
              audioLangs: finalLangs,
              hasMultiAudio
            });
          } else {
            const isCleanRaw =
              epDef.provider === 'hianime' || epDef.provider === 'animetsu' || nonThumbTracks.length > 0;
            let detectedLangs: string[] = ['ja'];
            let hasMultiAudio = false;
            if (idx === 0 && /\.m3u8(\?|$)/i.test(s.rawUrl)) {
              const meta = await inspectM3u8MultiAudio(s.rawUrl, s.refUrl);
              if (meta.audioLangs.length > 0) {
                detectedLangs = meta.audioLangs;
                hasMultiAudio = meta.audioLangs.length > 1;
              }
            }
            if (seenUrls.has(s.rawUrl)) return;
            seenUrls.add(s.rawUrl);
            collectedSources.push({
              url: buildStreamProxyUrl(s.rawUrl, s.refUrl),
              isM3U8: true,
              provider: epDef.provider,
              cleanRaw: isCleanRaw,
              audioLang: 'ja',
              audioLangs: detectedLangs,
              hasMultiAudio
            });
          }
        })
      );
    })
  );

  // CRITICAL ORDERING:
  // For SUB/RAW: Always place clean soft-subbed streams (ZERO burned-in English captions) BEFORE hardsub mirrors!
  // For DUB: Place true dedicated English dub streams / clean multi-audio CDNs first.
  collectedSources.sort((a, b) => {
    const score = (item: HlsSourceItem) => {
      const dec = decodeURIComponent(item.url).toLowerCase();
      if (opts.audio === 'sub') {
        if (item.cleanRaw && item.provider === 'hianime') return 0;
        if (item.cleanRaw) return 1;
        if (dec.includes('dragonbyte') && !dec.includes('/cdns/')) return 2;
        return 3;
      }
      if (item.provider === 'hianime' && !item.hasMultiAudio) return 0;
      if (dec.includes('dragonbyte') && !dec.includes('/cdns/')) return 1;
      if (item.provider === 'hianime') return 2;
      return 3;
    };
    return score(a) - score(b);
  });

  // Sort tracks so Full Subtitles appear before Forced or Signs & Songs
  collectedTracks.sort((a, b) => {
    const isSecondary = (lbl: string) => /signs?\s*(&|and)?\s*songs|forced/i.test(lbl) ? 1 : 0;
    return isSecondary(a.label) - isSecondary(b.label);
  });

  return {
    sources: collectedSources,
    tracks: collectedTracks,
    intro,
    outro,
    confirmedEmpty: collectedSources.length === 0 && explicitEmptyResponses >= 2
  };
}

export async function resolveHlsFromEndpoints(opts: {
  anilistId?: number;
  title: string;
  altTitles?: string[];
  ep: number;
  audio: 'sub' | 'dub';
  dubLang?: string;
  customEndpoint?: string;
  customHentaiEndpoint?: string;
  isAdult?: boolean;
  allowAdult?: boolean;
  fresh?: boolean;
}): Promise<ResolvedHlsPayload> {
  const adultMode = Boolean(opts.isAdult && opts.allowAdult);
  const cacheKey = `${opts.anilistId || 0}:${opts.ep}:${opts.audio}:${adultMode ? '18' : 'sfw'}:${(opts.customEndpoint || '').trim()}:${adultMode ? (opts.customHentaiEndpoint || '').trim() : ''}:${normMatchText(opts.title)}`;

  const sortForDubLang = (payload: ResolvedHlsPayload): ResolvedHlsPayload => {
    const prefDub = (opts.dubLang || '').trim().toLowerCase();
    if (opts.audio !== 'dub' || !prefDub || prefDub === 'auto' || prefDub === 'ja' || payload.sources.length <= 1) {
      return payload;
    }
    const matchesLang = (item: HlsSourceItem, lang: string) =>
      item.audioLang === lang || (item.audioLangs || []).includes(lang);
    const sorted = [...payload.sources].sort((a, b) => {
      const aMatch = matchesLang(a, prefDub) ? 0 : 1;
      const bMatch = matchesLang(b, prefDub) ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return getSourceQualityRank(a) - getSourceQualityRank(b);
    });
    return { ...payload, sources: sorted };
  };

  if (!opts.fresh) {
    const cached = hlsCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return sortForDubLang(cached.data);
    }
    const inflight = hlsInflight.get(cacheKey);
    if (inflight) return inflight.then(sortForDubLang);

    const edgeHit = await edgeCacheGet<ResolvedHlsPayload>(`hls-v8:${cacheKey}`);
    if (edgeHit && edgeHit.sources.length > 0) {
      capMap(hlsCache, 220);
      hlsCache.set(cacheKey, { data: edgeHit, expiresAt: Date.now() + 4 * 60 * 1000 });
      return sortForDubLang(edgeHit);
    }
  }

  const task = resolveHlsFromEndpointsUncached(opts)
    .then(async (result) => {
      capMap(hlsCache, 220);
      hlsCache.set(cacheKey, { data: result, expiresAt: Date.now() + (result.sources.length > 0 ? 4 : 1) * 60 * 1000 });
      if (result.sources.length > 0) {
        await edgeCachePut(`hls-v8:${cacheKey}`, result, 4 * 60);
      }
      return result;
    })
    .finally(() => {
      if (!opts.fresh) hlsInflight.delete(cacheKey);
    });

  if (!opts.fresh) hlsInflight.set(cacheKey, task);
  return task.then(sortForDubLang);
}

async function resolveHlsFromEndpointsUncached(opts: {
  anilistId?: number;
  title: string;
  altTitles?: string[];
  ep: number;
  audio: 'sub' | 'dub';
  dubLang?: string;
  customEndpoint?: string;
  customHentaiEndpoint?: string;
  isAdult?: boolean;
  allowAdult?: boolean;
}): Promise<ResolvedHlsPayload> {
  const adultActive = Boolean(opts.isAdult && opts.allowAdult);
  const candidates = [
    ...(adultActive ? [opts.customHentaiEndpoint, process.env.HENTAI_API_URL] : []),
    opts.customEndpoint,
    process.env.ANIWATCH_API_URL,
    process.env.HLS_EXTRACTOR_API_URL
  ]
    .map((x) => (x || '').trim())
    .filter(Boolean);

  for (const rawBase of candidates) {
    const safeBase = isSafeExternalHttpsUrl(rawBase);
    if (!safeBase || !opts.title.trim()) continue;
    const base = safeBase.origin + safeBase.pathname.replace(/\/+$/, '');

    try {
      const searchRes = await fetchWithTimeout(
        `${base}/api/v2/hianime/search?q=${encodeURIComponent(opts.title)}`,
        { headers: { Accept: 'application/json' } },
        4500
      );
      if (!searchRes.ok) continue;

      const searchJson = (await searchRes.json()) as {
        data?: { animes?: Array<{ id?: string }> };
      };
      const firstAnimeId = searchJson?.data?.animes?.[0]?.id;
      if (!firstAnimeId) continue;

      const epsRes = await fetchWithTimeout(
        `${base}/api/v2/hianime/anime/${encodeURIComponent(firstAnimeId)}/episodes`,
        { headers: { Accept: 'application/json' } },
        4500
      );
      if (!epsRes.ok) continue;

      const epsJson = (await epsRes.json()) as {
        data?: { episodes?: Array<{ number?: number; episodeId?: string }> };
      };
      const matchedEp =
        epsJson?.data?.episodes?.find((item) => item.number === opts.ep) ||
        epsJson?.data?.episodes?.[opts.ep - 1];
      if (!matchedEp?.episodeId) continue;

      const srcRes = await fetchWithTimeout(
        `${base}/api/v2/hianime/episode/sources?animeEpisodeId=${encodeURIComponent(matchedEp.episodeId)}&category=${opts.audio}`,
        { headers: { Accept: 'application/json' } },
        5000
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

      const sources: HlsSourceItem[] = await Promise.all(
        (srcJson?.data?.sources || [])
          .filter((s) => typeof s.url === 'string' && isSafeExternalHttpsUrl(s.url) !== null)
          .map(async (s, idx) => {
            const rawSrc = s.url as string;
            const isM3U8 = Boolean(s.isM3U8 || s.type === 'hls' || rawSrc.includes('.m3u8'));
            const meta = isM3U8 && idx < 2 ? await inspectM3u8MultiAudio(rawSrc) : { audioLangs: [] };
            const defaultLang = opts.audio === 'dub' ? 'en' : 'ja';
            const audioLangs = meta.audioLangs.length > 0 ? meta.audioLangs : [defaultLang];
            return {
              url: buildStreamProxyUrl(rawSrc),
              isM3U8,
              provider: 'hianime' as const,
              cleanRaw: true,
              audioLang: defaultLang,
              audioLangs,
              hasMultiAudio: audioLangs.length > 1
            };
          })
      );

      const tracks = (srcJson?.data?.tracks || [])
        .map((tr) => ({
          url: tr.url || tr.file || '',
          label: tr.label || tr.lang || 'Subtitles',
          lang: mapSubtitleLabelToIso(tr.label || '', tr.lang),
          kind: tr.kind || 'captions'
        }))
        .filter((tr) => isSafeExternalHttpsUrl(tr.url) !== null)
        .map((tr) => ({ ...tr, url: buildStreamProxyUrl(tr.url) }));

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

  // Primary built-in zero-config direct HLS & Multi-Language Dub + +18 Hentai extractors
  const [
    direct,
    allAnime,
    extraDubs,
    adultHentaiSources,
    adultWatchHentaiSources,
    adultHentaiGasmSources,
    adultHentaiPlaySources,
    universalSubDigital,
    universalSubAv1
  ] = await Promise.all([
    resolveVidnestHls({ anilistId: opts.anilistId, ep: opts.ep, audio: opts.audio }),
    opts.title.trim()
      ? resolveFromAllAnime({
          anilistId: opts.anilistId,
          title: opts.title,
          ep: opts.ep,
          audio: opts.audio,
          allowAdult: adultActive
        })
      : Promise.resolve({ sources: [], tracks: [] }),
    opts.audio === 'dub' && opts.title.trim()
      ? resolveExtraLangDubs({
          anilistId: opts.anilistId,
          title: opts.title,
          altTitles: opts.altTitles,
          ep: opts.ep
        })
      : Promise.resolve([] as HlsSourceItem[]),
    adultActive && opts.audio === 'sub' && opts.title.trim()
      ? resolveHentaiMamaStreams({
          title: opts.title,
          altTitles: opts.altTitles,
          ep: opts.ep
        })
      : Promise.resolve([] as HlsSourceItem[]),
    adultActive && opts.audio === 'sub' && opts.title.trim()
      ? resolveWatchHentaiStreams({
          title: opts.title,
          altTitles: opts.altTitles,
          ep: opts.ep
        })
      : Promise.resolve([] as HlsSourceItem[]),
    adultActive && opts.audio === 'sub' && opts.title.trim()
      ? resolveHentaiGasmStreams({
          title: opts.title,
          altTitles: opts.altTitles,
          ep: opts.ep
        })
      : Promise.resolve([] as HlsSourceItem[]),
    adultActive && opts.audio === 'sub' && opts.title.trim()
      ? resolveHentaiPlayStreams({
          title: opts.title,
          altTitles: opts.altTitles,
          ep: opts.ep
        })
      : Promise.resolve([] as HlsSourceItem[]),
    opts.audio === 'sub' && opts.title.trim()
      ? resolveAnimesDigitalStreams({
          title: opts.title,
          altTitles: opts.altTitles,
          ep: opts.ep,
          mode: 'sub'
        })
      : Promise.resolve([] as HlsSourceItem[]),
    !adultActive && opts.audio === 'sub' && opts.title.trim()
      ? resolveAnimeAv1Streams({
          title: opts.title,
          altTitles: opts.altTitles,
          ep: opts.ep,
          mode: 'sub'
        })
      : Promise.resolve([] as HlsSourceItem[])
  ]);

  const prefDub = (opts.dubLang || '').trim().toLowerCase();
  const sortBucketByQuality = (list: HlsSourceItem[]) =>
    [...list].sort((a, b) => getSourceQualityRank(a) - getSourceQualityRank(b));

  const subStreamPool = [
    ...adultHentaiSources,
    ...adultWatchHentaiSources,
    ...adultHentaiGasmSources,
    ...adultHentaiPlaySources,
    ...direct.sources.filter((s) => s.cleanRaw && !isKnownBlockedCdn(s.url)),
    ...allAnime.sources,
    ...direct.sources.filter((s) => !s.cleanRaw && !isKnownBlockedCdn(s.url)),
    ...universalSubDigital,
    ...universalSubAv1
  ];

  const healthyDubDirect = direct.sources.filter((s) => !isKnownBlockedCdn(s.url));
  const allDubPool = sortBucketByQuality([
    ...extraDubs,
    ...healthyDubDirect.filter((s) => s.cleanRaw),
    ...allAnime.sources,
    ...healthyDubDirect.filter((s) => !s.cleanRaw)
  ]);

  const matchesLang = (item: HlsSourceItem, lang: string) =>
    item.audioLang === lang || (item.audioLangs || []).includes(lang);

  const rawBucket =
    opts.audio === 'dub'
      ? [
          ...(prefDub && prefDub !== 'auto' && prefDub !== 'ja'
            ? allDubPool.filter((s) => matchesLang(s, prefDub))
            : []),
          ...(prefDub !== 'pt' ? allDubPool.filter((s) => matchesLang(s, 'pt')) : []),
          ...(prefDub !== 'es' ? allDubPool.filter((s) => matchesLang(s, 'es')) : []),
          ...(prefDub !== 'it' ? allDubPool.filter((s) => matchesLang(s, 'it')) : []),
          ...(prefDub !== 'ru' ? allDubPool.filter((s) => matchesLang(s, 'ru')) : []),
          ...(prefDub !== 'en' ? allDubPool.filter((s) => matchesLang(s, 'en')) : []),
          ...allDubPool
        ]
      : subStreamPool;

  const deduped: HlsSourceItem[] = [];
  const seen = new Set<string>();
  for (const s of rawBucket) {
    if (seen.has(s.url) || isKnownBlockedCdn(s.url)) continue;
    seen.add(s.url);
    deduped.push(s);
  }
  const availableTracks = direct.tracks.length > 0 ? direct.tracks : allAnime.tracks;

  return {
    configured: true,
    sources: deduped,
    tracks: availableTracks,
    intro: direct.intro,
    outro: direct.outro,
    vidnestEmpty: direct.confirmedEmpty
  };
}

export async function probeAudioAvailability(opts: {
  anilistId: number;
  title?: string;
  altTitles?: string[];
  ep: number;
  knownDubWorking?: boolean;
}): Promise<AudioAvailability> {
  const key = `${opts.anilistId}:${opts.ep}`;
  if (opts.knownDubWorking) {
    const confirmed: AudioAvailability = { sub: true, dub: true, dubLangs: [] };
    capMap(audioAvailCache);
    audioAvailCache.set(key, { data: confirmed, expiresAt: Date.now() + 15 * 60 * 1000 });
    return confirmed;
  }

  const cached = audioAvailCache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  const [dubHls, extraDubs] = await Promise.all([
    resolveVidnestHls({ anilistId: opts.anilistId, ep: opts.ep, audio: 'dub' }),
    opts.title?.trim()
      ? resolveExtraLangDubs({
          anilistId: opts.anilistId,
          title: opts.title,
          altTitles: opts.altTitles,
          ep: opts.ep
        })
      : Promise.resolve([] as HlsSourceItem[])
  ]);
  const workingDubHls = dubHls.sources.filter((s) => !isKnownBlockedCdn(s.url));
  const workingExtraDubs = extraDubs.filter((s) => !isKnownBlockedCdn(s.url));
  let hasDub = workingDubHls.length > 0 || workingExtraDubs.length > 0;

  if (!hasDub && opts.title?.trim()) {
    try {
      const sRes = await fetchWithTimeout(
        'https://api.allanime.day/api',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Referer: 'https://allanime.to',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          },
          body: JSON.stringify({
            query: `query($search: SearchInput, $limit: Int, $translationType: VaildTranslationTypeEnumType) {
              shows(search: $search, limit: $limit, page: 1, translationType: $translationType, countryOrigin: ALL) {
                edges { _id name englishName availableEpisodesDetail }
              }
            }`,
            variables: {
              search: { allowAdult: false, allowUnknown: false, query: opts.title.trim() },
              limit: 10,
              translationType: 'dub'
            }
          })
        },
        3000
      );
      if (sRes.ok) {
        const sJson = (await sRes.json()) as {
          data?: {
            shows?: {
              edges?: Array<{
                _id?: string;
                name?: string;
                englishName?: string | null;
                availableEpisodesDetail?: { sub?: string[]; dub?: string[] };
              }>;
            };
          };
        };
        hasDub = Boolean(
          sJson.data?.shows?.edges?.some(
            (e) => scoreAllAnimeEdge(e, opts.title || '', opts.ep, 'dub') >= 300
          )
        );
      }
    } catch {
      // ignore fallback timeout
    }
  }

  const dubLangSet = new Set<string>();
  for (const s of [...workingExtraDubs, ...workingDubHls]) {
    for (const l of s.audioLangs || (s.audioLang ? [s.audioLang] : [])) {
      if (l && l !== 'ja') dubLangSet.add(l);
    }
  }
  const dubLangs = Array.from(dubLangSet);

  const out: AudioAvailability = {
    sub: true,
    dub: hasDub,
    dubLangs
  };
  capMap(audioAvailCache);
  audioAvailCache.set(key, { data: out, expiresAt: Date.now() + 10 * 60 * 1000 });
  return out;
}
