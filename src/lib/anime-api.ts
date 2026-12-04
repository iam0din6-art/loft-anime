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

export interface AudioAvailability {
  sub: boolean;
  dub: boolean;
  dubLangs: string[];
}

const g = globalThis as typeof globalThis & {
  __loftV1ZipCache?: Map<number, { data: AniZipFullResponse | null; expiresAt: number }>;
  __loftV1SubCache?: Map<string, { imdbId: string | null; tracks: ResolvedSubtitleTrack[]; expiresAt: number }>;
  __loftV1SkipCache?: Map<string, { intervals: SkipInterval[]; expiresAt: number }>;
  __loftV1HealthCache?: Map<string, { ok: boolean; checkedAt: number }>;
  __loftV1KitsuCache?: Map<string, { items: UnifiedEpisodeItem[]; expiresAt: number }>;
  __loftV1AudioAvailCache?: Map<string, { data: AudioAvailability; expiresAt: number }>;
};

const zipCache = g.__loftV1ZipCache ?? (g.__loftV1ZipCache = new Map());
const subCache = g.__loftV1SubCache ?? (g.__loftV1SubCache = new Map());
const skipCache = g.__loftV1SkipCache ?? (g.__loftV1SkipCache = new Map());
const healthCache = g.__loftV1HealthCache ?? (g.__loftV1HealthCache = new Map());
const kitsuCache = g.__loftV1KitsuCache ?? (g.__loftV1KitsuCache = new Map());
const audioAvailCache = g.__loftV1AudioAvailCache ?? (g.__loftV1AudioAvailCache = new Map());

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
  format?: string | null,
  preferredLang?: string | null
): Promise<{ imdbId: string | null; tracks: ResolvedSubtitleTrack[] }> {
  const cleanFormat = (format || '').toUpperCase();
  const prefIso = (preferredLang || '').toLowerCase().trim().slice(0, 2);
  const cacheKey = `${anilistId}:${ep}:${cleanFormat}:${prefIso || 'default'}`;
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
          const iso = meta?.iso || code.slice(0, 2) || 'und';
          const basePriority = meta?.priority ?? 50;
          const boostedPriority = prefIso && iso === prefIso ? 0 : basePriority + 1;
          return {
            id: s.id || `${code}-${idx}`,
            rawUrl: s.url as string,
            iso,
            label: meta?.label || (code ? code.toUpperCase() : 'Subtitles'),
            priority: boostedPriority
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

async function resolveFromAllAnime(opts: {
  title: string;
  ep: number;
  audio: 'sub' | 'dub';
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
        edges { _id name englishName availableEpisodesDetail }
      }
    }`;
    const sRes = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        query: searchQuery,
        variables: {
          search: { allowAdult: false, allowUnknown: false, query: opts.title },
          limit: 5,
          translationType: opts.audio
        }
      }),
      signal: AbortSignal.timeout(4500)
    });
    if (!sRes.ok) return { sources: [], tracks: [] };
    const sJson = (await sRes.json()) as {
      data?: { shows?: { edges?: Array<{ _id?: string; availableEpisodesDetail?: { sub?: string[]; dub?: string[] } }> } };
    };
    const show = sJson.data?.shows?.edges?.[0];
    if (!show?._id) return { sources: [], tracks: [] };

    const epQuery = `query($showId: String!, $translationType: VaildTranslationTypeEnumType!, $episodeString: String!) {
      episode(showId: $showId, translationType: $translationType, episodeString: $episodeString) {
        sourceUrls
      }
    }`;
    const epRes = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        query: epQuery,
        variables: {
          showId: show._id,
          translationType: opts.audio,
          episodeString: String(opts.ep)
        }
      }),
      signal: AbortSignal.timeout(4500)
    });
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

    for (const item of rawSources.slice(0, 4)) {
      if (item.decoded.startsWith('/apivtwo/clock')) {
        const clockPath = item.decoded.replace('/apivtwo/clock?', '/apivtwo/clock.json?').replace('/apivtwo/clock.json.json', '/apivtwo/clock.json');
        const clockUrl = `https://allanime.day${clockPath.startsWith('/') ? '' : '/'}${clockPath}`;
        if (!isSafeExternalHttpsUrl(clockUrl)) continue;
        try {
          const cRes = await fetch(clockUrl, {
            headers: { Accept: 'application/json', Referer: 'https://allanime.to', 'User-Agent': headers['User-Agent'] },
            signal: AbortSignal.timeout(3500)
          });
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
      sources.push({ url: c.url, isM3U8: c.isM3U8 });
    }
    return { sources, tracks: [] };
  } catch {
    return { sources: [], tracks: [] };
  }
}

function mapSubtitleLabelToIso(label: string, rawLang?: string): string {
  const src = `${rawLang || ''} ${label}`.toLowerCase();
  if (/portugu|brazil|brasil|\bpt\b|\bpob\b/.test(src)) return 'pt';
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

function buildStreamProxyUrl(targetUrl: string, referer?: string | null): string {
  const qs = new URLSearchParams({ url: targetUrl });
  if (referer) qs.set('referer', referer);
  return `/api/v1/stream-proxy?${qs.toString()}`;
}

const gVidnest = globalThis as typeof globalThis & {
  __loftVidnestKey?: { value: string; expiresAt: number };
};

async function getVidnestTransportKey(): Promise<string | null> {
  if (process.env.VIDNEST_CIPHER_KEY) return process.env.VIDNEST_CIPHER_KEY.trim();
  const cached = gVidnest.__loftVidnestKey;
  if (cached && Date.now() < cached.expiresAt && cached.value) return cached.value;

  try {
    const res = await fetch('https://vidnest.fun/anime/154587/1/sub', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
      signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) return null;
    const html = await res.text();
    const chunks = Array.from(
      html.matchAll(/src=["']([^"']*\/_next\/static\/chunks\/[^"']+\.js)["']/g),
      (m) => m[1]
    );
    for (const chunk of chunks.slice(0, 14)) {
      const chunkUrl = chunk.startsWith('http') ? chunk : `https://vidnest.fun${chunk}`;
      if (!isSafeExternalHttpsUrl(chunkUrl)) continue;
      const cr = await fetch(chunkUrl, { signal: AbortSignal.timeout(3500) });
      if (!cr.ok) continue;
      const ct = await cr.text();
      const match = ct.match(/([A-Za-z0-9_-]{24,64})["'],i=["']https:\/\/promox\.vidnest\.fun["']/);
      if (match?.[1]) {
        gVidnest.__loftVidnestKey = { value: match[1], expiresAt: Date.now() + 6 * 60 * 60 * 1000 };
        return match[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function decryptVidnestPayload(
  payload: { v?: number; d?: string; n?: string },
  transportKey: string
): Promise<Record<string, unknown> | null> {
  if (!payload || payload.v !== 2 || !payload.d || !payload.n) {
    return payload as Record<string, unknown>;
  }
  try {
    const crypto = await import('crypto');
    const aesKey = crypto.createHash('sha256').update(`${payload.n}|${transportKey}`).digest();
    const raw = Buffer.from(payload.d.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    if (raw.length < 28) return null;
    const iv = raw.subarray(0, 12);
    const authTag = raw.subarray(raw.length - 16);
    const cipherText = raw.subarray(12, raw.length - 16);
    const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(cipherText), decipher.final()]).toString('utf8');
    return JSON.parse(decrypted) as Record<string, unknown>;
  } catch {
    return null;
  }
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
}> {
  if (!opts.anilistId || !Number.isInteger(opts.anilistId)) {
    return { sources: [], tracks: [], intro: null, outro: null };
  }

  const transportKey = await getVidnestTransportKey();
  if (!transportKey) return { sources: [], tracks: [], intro: null, outro: null };

  const crypto = await import('crypto');
  const endpoints = [
    {
      url: `https://promox.vidnest.fun/hianime/anime/${opts.anilistId}/${opts.ep}/${opts.audio}/hd-2`,
      defaultRef: 'https://megaplay.buzz/'
    },
    {
      url: `https://promox.vidnest.fun/animehub/${opts.anilistId}/${opts.ep}/${opts.audio}`,
      defaultRef: 'https://play2.echovideo.ru/'
    },
    {
      url: `https://promox.vidnest.fun/aniwave_hls/${opts.anilistId}/${opts.ep}/${opts.audio}`,
      defaultRef: 'https://play.vhscdn.to/'
    }
  ];

  const collectedSources: HlsSourceItem[] = [];
  const collectedTracks: Array<{ url: string; label: string; lang: string; kind: string }> = [];
  let intro: { start: number; end: number } | null = null;
  let outro: { start: number; end: number } | null = null;
  const seenUrls = new Set<string>();

  await Promise.all(
    endpoints.map(async (epDef) => {
      try {
        const nonce = crypto.randomBytes(16).toString('base64url');
        const res = await fetch(`${epDef.url}?_n=${encodeURIComponent(nonce)}`, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            Referer: 'https://vidnest.fun/',
            Origin: 'https://vidnest.fun'
          },
          signal: AbortSignal.timeout(4500)
        });
        if (!res.ok) return;
        const json = (await res.json()) as { v?: number; d?: string; n?: string };
        const dec = await decryptVidnestPayload(json, transportKey);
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

        const rawSources = Array.isArray(dec.sources)
          ? (dec.sources as Array<{ url?: string; file?: string; referer?: string; type?: string }>)
          : [];
        for (const s of rawSources) {
          const rawUrl = (s.url || s.file || '').trim();
          const safeSrc = isSafeExternalHttpsUrl(rawUrl);
          if (!safeSrc || seenUrls.has(rawUrl)) continue;
          seenUrls.add(rawUrl);
          const refUrl = s.referer && isSafeExternalHttpsUrl(s.referer) ? s.referer : epDef.defaultRef;
          collectedSources.push({
            url: buildStreamProxyUrl(safeSrc.toString(), refUrl),
            isM3U8: true
          });
        }

        const rawTracks = Array.isArray(dec.tracks)
          ? (dec.tracks as Array<{ file?: string; url?: string; label?: string; kind?: string }>)
          : [];
        for (const tr of rawTracks) {
          const rawUrl = (tr.file || tr.url || '').trim();
          const safeTr = isSafeExternalHttpsUrl(rawUrl);
          if (!safeTr || tr.kind === 'thumbnails') continue;
          const label = (tr.label || 'Subtitles').trim();
          const lang = mapSubtitleLabelToIso(label);
          collectedTracks.push({
            url: buildStreamProxyUrl(safeTr.toString(), epDef.defaultRef),
            label,
            lang,
            kind: tr.kind || 'subtitles'
          });
        }
      } catch {
        // try remaining sources silently
      }
    })
  );

  // Prioritize reliable multi-bitrate CDNs (dragonbyte/direct) before PNG-cloaked mirrors
  collectedSources.sort((a, b) => {
    const score = (u: string) => {
      const dec = decodeURIComponent(u).toLowerCase();
      if (dec.includes('dragonbyte') && !dec.includes('/cdns/')) return 0;
      if (dec.includes('dragonbyte')) return 1;
      if (dec.includes('shiora') || dec.includes('tiktok')) return 3;
      return 2;
    };
    return score(a.url) - score(b.url);
  });

  return {
    sources: collectedSources,
    tracks: collectedTracks,
    intro,
    outro
  };
}

export async function resolveHlsFromEndpoints(opts: {
  anilistId?: number;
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
  const candidates = [opts.customEndpoint, process.env.ANIWATCH_API_URL, process.env.HLS_EXTRACTOR_API_URL]
    .map((x) => (x || '').trim())
    .filter(Boolean);

  for (const rawBase of candidates) {
    const safeBase = isSafeExternalHttpsUrl(rawBase);
    if (!safeBase || !opts.title.trim()) continue;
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
          url: buildStreamProxyUrl(s.url as string),
          isM3U8: Boolean(s.isM3U8 || s.type === 'hls' || (s.url && s.url.includes('.m3u8')))
        }));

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

  // Primary built-in zero-config direct HLS extractor by AniList ID (multi-server + VTT tracks + intro/outro)
  const direct = await resolveVidnestHls({ anilistId: opts.anilistId, ep: opts.ep, audio: opts.audio });
  if (direct.sources.length > 0) {
    return {
      configured: true,
      sources: direct.sources,
      tracks: direct.tracks,
      intro: direct.intro,
      outro: direct.outro
    };
  }

  // Secondary fallback via AllAnime
  if (opts.title.trim()) {
    const fallback = await resolveFromAllAnime({ title: opts.title, ep: opts.ep, audio: opts.audio });
    if (fallback.sources.length > 0) {
      return {
        configured: true,
        sources: fallback.sources,
        tracks: fallback.tracks,
        intro: null,
        outro: null
      };
    }
  }

  return {
    configured: true,
    sources: [],
    tracks: [],
    intro: null,
    outro: null
  };
}

export async function probeAudioAvailability(opts: {
  anilistId: number;
  title?: string;
  ep: number;
  knownDubWorking?: boolean;
}): Promise<AudioAvailability> {
  const key = `${opts.anilistId}:${opts.ep}`;
  if (opts.knownDubWorking) {
    const confirmed: AudioAvailability = { sub: true, dub: true, dubLangs: ['en'] };
    capMap(audioAvailCache);
    audioAvailCache.set(key, { data: confirmed, expiresAt: Date.now() + 15 * 60 * 1000 });
    return confirmed;
  }

  const cached = audioAvailCache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  let hasDub = false;

  // 1. Check VidNest decrypted sources for dub
  try {
    const transportKey = await getVidnestTransportKey();
    if (transportKey) {
      const crypto = await import('crypto');
      const urls = [
        `https://promox.vidnest.fun/hianime/anime/${opts.anilistId}/${opts.ep}/dub/hd-2`,
        `https://promox.vidnest.fun/animehub/${opts.anilistId}/${opts.ep}/dub`
      ];
      const results = await Promise.all(
        urls.map(async (u) => {
          try {
            const nonce = crypto.randomBytes(16).toString('base64url');
            const res = await fetch(`${u}?_n=${encodeURIComponent(nonce)}`, {
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                Referer: 'https://vidnest.fun/',
                Origin: 'https://vidnest.fun'
              },
              signal: AbortSignal.timeout(3000)
            });
            if (!res.ok) return false;
            const json = (await res.json()) as { v?: number; d?: string; n?: string };
            const dec = await decryptVidnestPayload(json, transportKey);
            const rawSources = Array.isArray(dec?.sources) ? dec.sources : [];
            return rawSources.length > 0;
          } catch {
            return false;
          }
        })
      );
      if (results.some(Boolean)) hasDub = true;
    }
  } catch {
    // ignore transient probe errors
  }

  // 2. Fallback check via AllAnime availableEpisodesDetail.dub when VidNest didn't confirm dub
  if (!hasDub && opts.title?.trim()) {
    try {
      const sRes = await fetch('https://api.allanime.day/api', {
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
              edges { availableEpisodesDetail }
            }
          }`,
          variables: {
            search: { allowAdult: false, allowUnknown: false, query: opts.title.trim() },
            limit: 3,
            translationType: 'dub'
          }
        }),
        signal: AbortSignal.timeout(3000)
      });
      if (sRes.ok) {
        const sJson = (await sRes.json()) as {
          data?: { shows?: { edges?: Array<{ availableEpisodesDetail?: { dub?: string[] } }> } };
        };
        const epStr = String(opts.ep);
        hasDub = Boolean(
          sJson.data?.shows?.edges?.some((e) => Array.isArray(e.availableEpisodesDetail?.dub) && e.availableEpisodesDetail.dub.includes(epStr))
        );
      }
    } catch {
      // ignore fallback timeout
    }
  }

  const out: AudioAvailability = {
    sub: true,
    dub: hasDub,
    dubLangs: hasDub ? ['en'] : []
  };
  capMap(audioAvailCache);
  audioAvailCache.set(key, { data: out, expiresAt: Date.now() + 10 * 60 * 1000 });
  return out;
}
