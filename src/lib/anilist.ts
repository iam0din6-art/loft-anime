import { cookies, headers } from 'next/headers';
import { fetchAniZipRaw } from './anime-api';
import {
  fallbackAnimeDetail,
  fallbackBrowseAnimeServer,
  fallbackHomeDataServer,
  fallbackMangaBrowseServer,
  fallbackMangaDetail,
  fallbackScheduleServer,
  fallbackSearchAnimeServer
} from './catalog-fallback';
import { edgeCacheGet, edgeCachePut, fetchWithTimeout } from './edge-cache';
import {
  buildAdultGenreArgs,
  matchesAdultModeAnime,
  matchesAdultModeManga,
  resolveAdultMode,
  type AdultMode
} from './hentai-filter';
import {
  ALL_ANILIST_GENRES,
  ANILIST_API,
  DETAIL_QUERY,
  HOME_QUERY,
  MANGA_DETAIL_QUERY,
  MANGA_FIELDS,
  MEDIA_FIELDS,
  SCHEDULE_QUERY,
  SEARCH_ANIME_QUERY,
  STAFF_PERSON_QUERY,
  coverOf,
  currentSeason,
  currentUtcDayKey,
  extractOfficialDubLangs,
  filterMangaDetailAdult,
  filterStaffAdult,
  franchiseDedupeKey,
  getDailySpotlight,
  isSequelSeasonTitle,
  titleOf,
  upgradeCoverUrl,
  type CharacterEdge,
  type HomeData,
  type MangaDetail,
  type MangaMedia,
  type MangaRelationEdge,
  type MangaStaffEdge,
  type Media,
  type MediaDetail,
  type MediaRelationEdge,
  type ScheduleEntry,
  type StaffCharacterEdge,
  type StaffEdge,
  type StaffMediaEdge,
  type StaffPerson,
  type StreamingEpisodeInfo,
  type VoiceActorPerson
} from './anilist-helpers';

export {
  ANILIST_API,
  coverOf,
  extractOfficialDubLangs,
  getDailySpotlight,
  titleOf,
  type CharacterEdge,
  type HomeData,
  type MangaDetail,
  type MangaMedia,
  type MangaRelationEdge,
  type MangaStaffEdge,
  type Media,
  type MediaDetail,
  type MediaRelationEdge,
  type ScheduleEntry,
  type StaffCharacterEdge,
  type StaffEdge,
  type StaffMediaEdge,
  type StaffPerson,
  type StreamingEpisodeInfo,
  type VoiceActorPerson
};

async function adultVar(): Promise<boolean | null> {
  try {
    const hdrs = await headers();
    const rawCookie = hdrs.get('cookie') || '';
    if (/(?:^|;\s*)loft_nsfw=0(?:;|$)/.test(rawCookie)) return false;
    if (/(?:^|;\s*)loft_nsfw=1(?:;|$)/.test(rawCookie)) return null;
    const store = await cookies();
    return store.get('loft_nsfw')?.value === '1' ? null : false;
  } catch {
    return false;
  }
}

export async function serverAdultEnabled(): Promise<boolean> {
  return (await adultVar()) === null;
}

export {
  POPULAR_STUDIOS,
  ADULT_STUDIOS,
  ADULT_TAGS,
  sanitizeAdultTag,
  type StudioItem,
  type AdultTagItem
} from './studios';
import { sanitizeAdultTag } from './studios';
import { PT_BR_DUB_IDS, getDubLanguage, normalizeDubFilter } from './dubs';

const ALLOWED_ANIME_FORMATS = new Set(['TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL', 'TV_SHORT', 'MUSIC']);
const ALLOWED_MANGA_FORMATS = new Set(['MANGA', 'ONE_SHOT', 'NOVEL']);
const ALLOWED_SEASONS = new Set(['WINTER', 'SPRING', 'SUMMER', 'FALL']);
const ALLOWED_ANIME_STATUSES = new Set(['RELEASING', 'FINISHED', 'NOT_YET_RELEASED']);
const ALLOWED_LENGTHS = new Set(['short', 'medium', 'long']);
const ALLOWED_SORTS = new Set([
  'POPULARITY_DESC',
  'TRENDING_DESC',
  'SCORE_DESC',
  'START_DATE_DESC',
  'FAVOURITES_DESC'
]);

type LocaleDubMedia = Media & {
  dubCast?: {
    edges?: Array<{ voiceActors?: Array<{ id: number }> | null } | null> | null;
  } | null;
};

function mediaFieldsForLocale(locale: string): { code: string; aniListLang: string; fields: string } | null {
  const language = getDubLanguage(locale);
  if (!language) return null;

  return {
    code: language.code,
    aniListLang: language.aniListLang,
    fields: `${MEDIA_FIELDS}
      dubCast: characters(sort: [ROLE, RELEVANCE, ID], perPage: 8) {
        edges {
          voiceActors(language: ${language.aniListLang}, sort: RELEVANCE) { id }
        }
      }`
  };
}

function addLocaleDubLanguages(media: LocaleDubMedia[], languageCode: string): Media[] {
  return media.map((item) => {
    const hasDub = (item.dubCast?.edges ?? []).some((edge) => (edge?.voiceActors?.length ?? 0) > 0);
    const { dubCast: _dubCast, ...cleanMedia } = item;
    return {
      ...cleanMedia,
      officialDubLangs: hasDub ? [languageCode] : []
    };
  });
}

/* --------------------- Fast Resilient In-Memory + Edge TTL Cache --------------------- */
interface CacheBox<T> {
  data: T;
  expiresAt: number;
}

const g = globalThis as typeof globalThis & {
  __loftAniCache?: Map<string, CacheBox<unknown>>;
  __loftGoodAdultCache?: Map<string, CacheBox<unknown>>;
  __loftAniInflight?: Map<string, Promise<unknown>>;
  __loftAniRevalidate?: Map<string, Promise<unknown>>;
  __loftAniCooldownUntil?: number;
};
const memCache = g.__loftAniCache ?? (g.__loftAniCache = new Map<string, CacheBox<unknown>>());
const goodAdultCache =
  g.__loftGoodAdultCache ?? (g.__loftGoodAdultCache = new Map<string, CacheBox<unknown>>());
const inflightQueries = g.__loftAniInflight ?? (g.__loftAniInflight = new Map<string, Promise<unknown>>());
const inflightRevalidations =
  g.__loftAniRevalidate ?? (g.__loftAniRevalidate = new Map<string, Promise<unknown>>());

function getCached<T>(key: string): { hit: T | null; fresh: boolean } {
  const box = memCache.get(key) as CacheBox<T> | undefined;
  if (!box) return { hit: null, fresh: false };
  return { hit: box.data, fresh: Date.now() < box.expiresAt };
}

function setCached<T>(key: string, data: T, ttlMs: number) {
  if (memCache.size > 1000) {
    const firstKey = memCache.keys().next().value;
    if (firstKey) memCache.delete(firstKey);
  }
  memCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

function edgeCachePutBg(key: string, data: unknown, ttlSeconds: number) {
  void edgeCachePut(key, data, ttlSeconds).catch(() => {});
}

function revalidateInBg(key: string, fn: () => Promise<unknown>) {
  if (inflightRevalidations.has(key)) return;
  const p = fn()
    .catch(() => {})
    .finally(() => {
      inflightRevalidations.delete(key);
    });
  inflightRevalidations.set(key, p);
}

function getGoodAdult<T>(key: string): T | null {
  const box = goodAdultCache.get(key) as CacheBox<T> | undefined;
  if (!box || Date.now() >= box.expiresAt) return null;
  return box.data;
}

function setGoodAdult<T>(key: string, data: T) {
  if (goodAdultCache.size > 200) {
    const firstKey = goodAdultCache.keys().next().value;
    if (firstKey) goodAdultCache.delete(firstKey);
  }
  goodAdultCache.set(key, { data, expiresAt: Date.now() + 6 * 60 * 60 * 1000 });
}

export async function queryAniList<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const reqKey = JSON.stringify({ query, variables: variables ?? null });
  const pending = inflightQueries.get(reqKey) as Promise<T> | undefined;
  if (pending) return pending;

  const task = (async (): Promise<T> => {
    let lastError = 'AniList unavailable';

    for (let attempt = 0; attempt < 3; attempt++) {
      const waitWindow = (g.__loftAniCooldownUntil ?? 0) - Date.now();
      if (waitWindow > 50) {
        await new Promise((r) => setTimeout(r, Math.min(1500, waitWindow)));
      }

      let res: Response;
      try {
        res = await fetchWithTimeout(
          ANILIST_API,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              'User-Agent': 'AnimeLoft/2.9.0 (+https://github.com/iam0din6-art/AnimeLoft-Release)'
            },
            body: JSON.stringify({ query, variables })
          },
          4800
        );
      } catch {
        lastError = 'network';
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
        }
        continue;
      }

      if (res.status === 429 || res.status >= 500) {
        lastError = `AniList rate limit (${res.status})`;
        const retryHdr = Number(res.headers.get('retry-after') || '0');
        const waitMs =
          Number.isFinite(retryHdr) && retryHdr > 0
            ? Math.min(1200, Math.max(400, retryHdr * 1000))
            : Math.min(1200, 450 * (attempt + 1) + Math.floor(Math.random() * 200));
        g.__loftAniCooldownUntil = Date.now() + waitMs;
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, waitMs));
        }
        continue;
      }
      if (!res.ok) throw new Error(`AniList ${res.status}`);

      const json = await res.json();
      if (json.errors) throw new Error(json.errors[0]?.message || 'AniList error');
      return json.data as T;
    }

    throw new Error(lastError);
  })();

  inflightQueries.set(reqKey, task);
  try {
    return await task;
  } finally {
    inflightQueries.delete(reqKey);
  }
}

// When +18 is on we must OMIT the isAdult argument entirely — passing null
// makes AniList return zero results.
async function adultClause(): Promise<string> {
  return (await adultVar()) === false ? 'isAdult: false' : '';
}

export async function getHomeData(locale = 'en'): Promise<HomeData> {
  const { season, year } = currentSeason();
  const clause = await adultClause();
  const nsfw = clause === '' ? 'nsfw' : 'sfw';
  const dayKey = currentUtcDayKey();
  const localeDub = mediaFieldsForLocale(locale);
  const cacheKey = `home-v2:${locale}:${dayKey}:${nsfw}:${season}:${year}`;
  const { hit, fresh } = getCached<HomeData>(cacheKey);

  const fetchAndStore = async (): Promise<HomeData> => {
    const d = await queryAniList<{
      trending?: { media?: LocaleDubMedia[] };
      season?: { media?: LocaleDubMedia[] };
      airing?: { media?: LocaleDubMedia[] };
      top?: { media?: LocaleDubMedia[] };
      movies?: { media?: LocaleDubMedia[] };
      upcoming?: { media?: LocaleDubMedia[] };
      classics?: { media?: LocaleDubMedia[] };
    }>(HOME_QUERY.replace(/__ADULT__/g, clause).replaceAll(MEDIA_FIELDS, localeDub?.fields ?? MEDIA_FIELDS), {
      season,
      year
    });

    const withLocaleDubs = (items: LocaleDubMedia[] = []) =>
      localeDub ? addLocaleDubLanguages(items, localeDub.code) : items;

    const data: HomeData = {
      trending: withLocaleDubs(d.trending?.media),
      season: withLocaleDubs(d.season?.media),
      airing: withLocaleDubs(d.airing?.media),
      top: withLocaleDubs(d.top?.media),
      movies: withLocaleDubs(d.movies?.media),
      upcoming: withLocaleDubs(d.upcoming?.media),
      classics: withLocaleDubs(d.classics?.media)
    };
    setCached(cacheKey, data, 30 * 60 * 1000);
    edgeCachePutBg(cacheKey, data, 30 * 60);
    return data;
  };

  if (hit) {
    if (!fresh) revalidateInBg(cacheKey, fetchAndStore);
    return hit;
  }

  const edgeHit = await edgeCacheGet<HomeData>(cacheKey);
  if (edgeHit) {
    setCached(cacheKey, edgeHit, 30 * 60 * 1000);
    return edgeHit;
  }

  try {
    return await fetchAndStore();
  } catch (err) {
    const fb = await fallbackHomeDataServer(clause === '').catch(() => null);
    if (fb && (fb.trending.length > 0 || fb.airing.length > 0 || fb.top.length > 0)) {
      setCached(cacheKey, fb, 10 * 60 * 1000);
      edgeCachePutBg(cacheKey, fb, 10 * 60);
      return fb;
    }
    throw err;
  }
}

function normArtTitle(t?: string | null): string {
  return (t || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function kitsuMatchesTitle(
  attr: { canonicalTitle?: string; titles?: Record<string, string | undefined>; nsfw?: boolean } | undefined,
  searchTitle: string
): boolean {
  if (!attr || attr.nsfw) return false;
  const target = normArtTitle(searchTitle);
  if (!target) return false;
  const candidates = [attr.canonicalTitle, ...(Object.values(attr.titles || {}))]
    .map((v) => normArtTitle(v))
    .filter(Boolean);
  for (const cand of candidates) {
    if (cand === target || cand.startsWith(`${target} `) || target.startsWith(`${cand} `)) {
      return true;
    }
    const tWords = target.split(' ').filter((w) => w.length > 2);
    const cSet = new Set(cand.split(' '));
    if (tWords.length > 0 && tWords.filter((w) => cSet.has(w)).length / tWords.length >= 0.75) {
      return true;
    }
  }
  return false;
}

export async function resolveHighResArtwork(
  anilistId: number,
  fallbackCover?: string | null,
  fallbackBanner?: string | null,
  searchTitle?: string | null,
  isAdult = false
): Promise<{ poster: string; fanart: string }> {
  const baseCover = fallbackCover || '';
  const baseBanner = fallbackBanner || baseCover;
  if (!Number.isInteger(anilistId) || anilistId <= 0) {
    return { poster: baseCover, fanart: baseBanner };
  }

  // Never swap authentic AniList artwork on +18/adult titles (Kitsu/AniZip often omit or mis-map R18 entries)
  if (isAdult) {
    return { poster: baseCover, fanart: baseBanner };
  }

  const cacheKey = `art-v3:${anilistId}`;
  const { hit, fresh } = getCached<{ poster: string | null; fanart: string | null }>(cacheKey);
  if (hit && fresh) {
    return {
      poster: upgradeCoverUrl(hit.poster) || baseCover,
      fanart: upgradeCoverUrl(hit.fanart) || baseBanner
    };
  }

  const edgeArt = await edgeCacheGet<{ poster: string | null; fanart: string | null }>(cacheKey);
  if (edgeArt) {
    setCached(cacheKey, edgeArt, 12 * 60 * 60 * 1000);
    return {
      poster: upgradeCoverUrl(edgeArt.poster) || baseCover,
      fanart: upgradeCoverUrl(edgeArt.fanart) || baseBanner
    };
  }

  let poster: string | null = null;
  let fanart: string | null = null;
  let kitsuId: number | null = null;

  const good = (u?: string | null) =>
    Boolean(u && u.startsWith('https://') && !u.includes('/banners/blank/') && !u.endsWith('/default.jpg'));

  try {
    const json = await fetchAniZipRaw(anilistId);
    if (json) {
      kitsuId = typeof json.mappings?.kitsu_id === 'number' ? json.mappings.kitsu_id : null;
      const imgs = Array.isArray(json.images) ? json.images : [];
      const rawPoster = imgs.find((i) => i.coverType === 'Poster' && good(i.url))?.url || null;
      const rawFanart =
        imgs.find((i) => i.coverType === 'Fanart' && good(i.url))?.url ||
        imgs.find((i) => i.coverType === 'Banner' && good(i.url))?.url ||
        null;
      poster = rawPoster ? upgradeCoverUrl(rawPoster) || rawPoster : null;
      fanart = rawFanart ? upgradeCoverUrl(rawFanart) || rawFanart : null;
    }
  } catch {
    // ignore transient lookup failure
  }

  if ((!poster || !fanart) && (kitsuId || searchTitle)) {
    try {
      const kitsuUrl = kitsuId
        ? `https://kitsu.io/api/edge/anime/${kitsuId}`
        : `https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(
            (searchTitle || '').slice(0, 72)
          )}&page[limit]=3`;
      const kr = await fetchWithTimeout(
        kitsuUrl,
        {
          headers: { Accept: 'application/vnd.api+json', 'User-Agent': 'AnimeLoft/2.9.0' }
        },
        4000
      );
      if (kr.ok) {
        type KitsuAttr = {
          canonicalTitle?: string;
          titles?: Record<string, string | undefined>;
          nsfw?: boolean;
          posterImage?: { original?: string; large?: string };
          coverImage?: { original?: string; large?: string };
        };
        const kj = (await kr.json()) as {
          data?: { attributes?: KitsuAttr } | Array<{ attributes?: KitsuAttr }>;
        };
        const item = Array.isArray(kj.data)
          ? kj.data.find((x) => kitsuMatchesTitle(x.attributes, searchTitle || ''))
          : kj.data;
        const attr = item?.attributes;
        if (attr && (kitsuId || kitsuMatchesTitle(attr, searchTitle || ''))) {
          const kPoster = attr?.posterImage?.original || attr?.posterImage?.large;
          const kBanner = attr?.coverImage?.original || attr?.coverImage?.large;
          if (!poster && good(kPoster)) poster = upgradeCoverUrl(kPoster!) || kPoster!;
          if (!fanart && good(kBanner)) fanart = upgradeCoverUrl(kBanner!) || kBanner!;
        }
      }
    } catch {
      // ignore Kitsu fallback failure
    }
  }

  setCached(cacheKey, { poster, fanart }, 12 * 60 * 60 * 1000);
  await edgeCachePut(cacheKey, { poster, fanart }, 12 * 60 * 60);
  return {
    poster: poster || upgradeCoverUrl(baseCover) || baseCover,
    fanart: fanart || upgradeCoverUrl(baseBanner) || baseBanner
  };
}

/* ----------------------------- Browse / filters ----------------------------- */

export interface BrowseVars {
  page?: number;
  season?: string | null;
  year?: number | null;
  format?: string | null;
  genre?: string | null;
  tag?: string | null;
  search?: string | null;
  studio?: number | null;
  audio?: 'sub' | 'dub' | 'pt-dub' | null;
  dubLang?: string | null;
  status?: string | null;
  minScore?: number | null;
  length?: string | null;
  sort?: string;
  adultOnly?: boolean;
  adultMode?: AdultMode | null;
}

export interface BrowseResult {
  media: Media[];
  hasNext: boolean;
  total: number;
}

function matchesLength(episodes: number | null, length: string | null): boolean {
  if (!length) return true;
  if (episodes == null) return false;
  if (length === 'short') return episodes <= 13;
  if (length === 'medium') return episodes >= 14 && episodes <= 26;
  if (length === 'long') return episodes >= 27;
  return true;
}

export async function getBrowse(vars: BrowseVars, locale = 'en'): Promise<BrowseResult> {
  const clause = await adultClause();
  const allowAdult = clause === '';
  const cleanFormat = vars.format && ALLOWED_ANIME_FORMATS.has(vars.format) ? vars.format : null;
  const cleanSeason = vars.season && ALLOWED_SEASONS.has(vars.season) ? vars.season : null;
  const cleanStatus = vars.status && ALLOWED_ANIME_STATUSES.has(vars.status) ? vars.status : null;
  const cleanLength = vars.length && ALLOWED_LENGTHS.has(vars.length) ? vars.length : null;
  const cleanMinScore =
    typeof vars.minScore === 'number' && Number.isFinite(vars.minScore) && vars.minScore >= 50 && vars.minScore <= 95
      ? Math.round(vars.minScore)
      : null;
  const cleanSort = vars.sort && ALLOWED_SORTS.has(vars.sort) ? vars.sort : 'POPULARITY_DESC';
  const effectiveAdultOnly = allowAdult && (Boolean(vars.adultOnly) || vars.genre === 'Hentai');
  const adultMode = resolveAdultMode(effectiveAdultOnly, vars.adultMode, vars.genre);
  const extraAdultGenre =
    effectiveAdultOnly && vars.genre && vars.genre !== 'Hentai' && vars.genre !== 'Ecchi'
      ? vars.genre
      : null;
  const cleanTag = effectiveAdultOnly ? sanitizeAdultTag(vars.tag) : null;
  const validYear =
    typeof vars.year === 'number' && Number.isInteger(vars.year) && vars.year >= 1950 && vars.year <= 2100
      ? vars.year
      : null;

  const { audio: normAudio, dubLang: normDubLang } = normalizeDubFilter(vars.audio, vars.dubLang);

  const normalizedVars: BrowseVars = {
    ...vars,
    page: Math.max(1, vars.page ?? 1),
    adultOnly: effectiveAdultOnly,
    adultMode: effectiveAdultOnly ? adultMode : null,
    genre: effectiveAdultOnly
      ? adultMode === 'ecchi'
        ? extraAdultGenre || 'Ecchi'
        : extraAdultGenre || 'Hentai'
      : vars.genre,
    audio: normAudio,
    dubLang: normDubLang,
    format: cleanFormat,
    season: cleanSeason,
    status: cleanStatus,
    minScore: cleanMinScore,
    length: cleanLength,
    sort: cleanSort,
    tag: cleanTag,
    year: validYear
  };

  const localeDub = mediaFieldsForLocale(locale);
  const nsfw = clause ? 'sfw' : 'nsfw';
  const cacheKey = `browse-v5:${locale}:${nsfw}:${JSON.stringify(normalizedVars)}`;
  const { hit, fresh } = getCached<BrowseResult>(cacheKey);
  if (hit && fresh) return hit;

  const edgeHit = await edgeCacheGet<BrowseResult>(cacheKey);
  if (edgeHit) {
    setCached(cacheKey, edgeHit, 10 * 60 * 1000);
    return edgeHit;
  }

  // Enforce strict +18 safety: never expose adultOnly, Hentai, or adult tags unless +18 is active
  if (!allowAdult && (normalizedVars.adultOnly || normalizedVars.genre === 'Hentai' || vars.tag)) {
    return { media: [], hasNext: false, total: 0 };
  }

  if (normalizedVars.studio && Number.isInteger(normalizedVars.studio) && normalizedVars.studio > 0) {
    const studioQuery = `query($studioId: Int, $page: Int) {
      Studio(id: $studioId) {
        id name
        media(page: $page, perPage: 50, sort: [${cleanSort}]) {
          pageInfo { hasNextPage total }
          nodes { ${localeDub?.fields ?? MEDIA_FIELDS} type season }
        }
      }
    }`;
    try {
      const d = await queryAniList<{
        Studio: {
          media: {
            pageInfo: { hasNextPage: boolean; total: number };
            nodes: (LocaleDubMedia & { type?: string; season?: string | null; tags?: { name: string }[] })[];
          };
        } | null;
      }>(studioQuery, { studioId: normalizedVars.studio, page: normalizedVars.page });

      const seen = new Set<number>();
      const filtered = (d.Studio?.media?.nodes ?? []).filter((m) => {
        if (!m || m.type !== 'ANIME') return false;
        if (!allowAdult && m.isAdult) return false;
        if (normalizedVars.adultOnly && !matchesAdultModeAnime(m, adultMode)) return false;
        if (seen.has(m.id)) return false;
        seen.add(m.id);
        if (cleanFormat && m.format !== cleanFormat) return false;
        if (cleanStatus && m.status !== cleanStatus) return false;
        if (cleanMinScore && (m.averageScore ?? 0) < cleanMinScore) return false;
        if (cleanLength && !matchesLength(m.episodes, cleanLength)) return false;
        if (validYear && m.seasonYear !== validYear) return false;
        if (cleanSeason && m.season !== cleanSeason) return false;
        if (normalizedVars.adultOnly) {
          if (extraAdultGenre && !m.genres?.includes(extraAdultGenre)) return false;
        } else if (normalizedVars.genre && !m.genres?.includes(normalizedVars.genre)) return false;
        if (cleanTag && !(m.tags ?? []).some((t) => t.name === cleanTag)) return false;
        return true;
      });
      const result: BrowseResult = {
        media: localeDub ? addLocaleDubLanguages(filtered, localeDub.code) : filtered,
        hasNext: Boolean(d.Studio?.media?.pageInfo?.hasNextPage),
        total: d.Studio?.media?.pageInfo?.total ?? filtered.length
      };
      setCached(cacheKey, result, 10 * 60 * 1000);
      await edgeCachePut(cacheKey, result, 10 * 60);
      return result;
    } catch (err) {
      if (hit) return hit;
      const fb = await fallbackBrowseAnimeServer(normalizedVars, allowAdult).catch(() => null);
      if (fb && fb.media.length > 0) return fb;
      throw err;
    }
  }

  // Multi-language Dub catalog filter (PT-BR, EN, ES, FR, DE, IT, KO)
  const dubInfo = normAudio === 'dub' ? getDubLanguage(normDubLang) : null;
  if (normAudio === 'dub' && dubInfo) {
    const browsePage = Math.max(1, normalizedVars.page ?? 1);
    const langArgs: string[] = ['type: ANIME'];
    if (cleanSeason) langArgs.push(`season: ${cleanSeason}`);
    if (validYear) langArgs.push(`seasonYear: ${validYear}`);
    if (cleanFormat) langArgs.push(`format: ${cleanFormat}`);
    if (cleanStatus) langArgs.push(`status: ${cleanStatus}`);
    if (cleanMinScore) langArgs.push(`averageScore_greater: ${cleanMinScore - 1}`);
    if (cleanLength === 'short') langArgs.push('episodes_lesser: 14');
    else if (cleanLength === 'medium') {
      langArgs.push('episodes_greater: 13');
      langArgs.push('episodes_lesser: 27');
    } else if (cleanLength === 'long') {
      langArgs.push('episodes_greater: 26');
    }
    if (normalizedVars.adultOnly) {
      langArgs.push(...buildAdultGenreArgs({ adultMode, extraGenre: extraAdultGenre }));
    } else if (normalizedVars.genre) {
      langArgs.push(`genre: ${JSON.stringify(normalizedVars.genre)}`);
    }
    if (cleanTag) langArgs.push(`tag: ${JSON.stringify(cleanTag)}`);
    if (normalizedVars.search) langArgs.push('search: $search');
    langArgs.push(`sort: [${cleanSort}]`);
    if (clause) langArgs.push(clause);

    type DubScanMedia = Media & {
      characters?: {
        edges?: Array<{
          va?: Array<{ id: number }> | null;
          localeVa?: Array<{ id: number }> | null;
        } | null> | null;
      } | null;
    };
    const localeVaField =
      localeDub && localeDub.code !== dubInfo.code
        ? `localeVa: voiceActors(language: ${localeDub.aniListLang}, sort: RELEVANCE) { id }`
        : '';

    const scanQuery = `query($p: Int${normalizedVars.search ? ', $search: String' : ''}) {
      Page(page: $p, perPage: 36) {
        pageInfo { hasNextPage }
        media(${langArgs.join(', ')}) {
          ${MEDIA_FIELDS}
          characters(sort: [ROLE, RELEVANCE, ID], perPage: 8) {
            edges {
              va: voiceActors(language: ${dubInfo.aniListLang}, sort: RELEVANCE) { id }
              ${localeVaField}
            }
          }
        }
      }
    }`;

    try {
      const scanStart = (browsePage - 1) * 2 + 1;
      const searchVars = normalizedVars.search ? { search: normalizedVars.search } : {};

      const ptCuratedPromise: Promise<Media[]> =
        dubInfo.code === 'pt' &&
        browsePage === 1 &&
        !normalizedVars.adultOnly &&
        !normalizedVars.search &&
        !cleanTag
          ? (async () => {
              const ptArgs: string[] = ['type: ANIME', 'id_in: $ids', `sort: [${cleanSort}]`];
              if (cleanSeason) ptArgs.push(`season: ${cleanSeason}`);
              if (validYear) ptArgs.push(`seasonYear: ${validYear}`);
              if (cleanFormat) ptArgs.push(`format: ${cleanFormat}`);
              if (cleanStatus) ptArgs.push(`status: ${cleanStatus}`);
              if (cleanMinScore) ptArgs.push(`averageScore_greater: ${cleanMinScore - 1}`);
              if (normalizedVars.genre) ptArgs.push(`genre: ${JSON.stringify(normalizedVars.genre)}`);
              if (clause) ptArgs.push(clause);
              const chunks: number[][] = [];
              for (let i = 0; i < PT_BR_DUB_IDS.length; i += 50) {
                chunks.push(PT_BR_DUB_IDS.slice(i, i + 50));
              }
              const pages = await Promise.all(
                chunks.map((ids) =>
                  queryAniList<{ Page: { media: Media[] } }>(
                    `query($ids: [Int]) {
                      Page(page: 1, perPage: 50) {
                        media(${ptArgs.join(', ')}) { ${MEDIA_FIELDS} }
                      }
                    }`,
                    { ids }
                  ).catch(() => ({ Page: { media: [] as Media[] } }))
                )
              );
              const seen = new Set<number>();
              const combined: Media[] = [];
              for (const p of pages) {
                for (const m of p.Page?.media ?? []) {
                  if (!seen.has(m.id) && matchesLength(m.episodes, cleanLength)) {
                    seen.add(m.id);
                    combined.push(m);
                  }
                }
              }
              return combined;
            })().catch(() => [])
          : Promise.resolve([]);

      const [ptCurated, scan1, scan2] = await Promise.all([
        ptCuratedPromise,
        queryAniList<{ Page: { pageInfo: { hasNextPage: boolean }; media: DubScanMedia[] } }>(
          scanQuery,
          { p: scanStart, ...searchVars }
        ),
        queryAniList<{ Page: { pageInfo: { hasNextPage: boolean }; media: DubScanMedia[] } }>(
          scanQuery,
          { p: scanStart + 1, ...searchVars }
        ).catch(() => ({ Page: { pageInfo: { hasNextPage: false }, media: [] as DubScanMedia[] } }))
      ]);

      const merged = new Map<number, Media>();
      for (const item of ptCurated) {
        merged.set(item.id, item);
      }

      const scanBatches = [scan1, scan2];
      let hasMoreScanPages = Boolean(scan2.Page?.pageInfo?.hasNextPage);

      const collectMatches = (items: DubScanMedia[]) => {
        for (const item of items) {
          const edges = item.characters?.edges ?? [];
          const hasDubVa = edges.some((e) => (e?.va?.length ?? 0) > 0);
          if (!hasDubVa) continue;
          const hasLocaleDub = localeDub
            ? edges.some((e) => ((localeDub.code === dubInfo.code ? e?.va : e?.localeVa)?.length ?? 0) > 0)
            : false;
          const { characters: _chars, ...cleanMedia } = item;
          void _chars;
          const existing = merged.get(item.id);
          if (existing) {
            if (localeDub) {
              merged.set(item.id, {
                ...existing,
                officialDubLangs: hasLocaleDub ? [localeDub.code] : []
              });
            }
            continue;
          }
          merged.set(cleanMedia.id, {
            ...cleanMedia,
            ...(localeDub ? { officialDubLangs: hasLocaleDub ? [localeDub.code] : [] } : {})
          });
        }
      };

      for (const batch of scanBatches) {
        collectMatches(batch.Page?.media ?? []);
      }

      if (merged.size < 18 && hasMoreScanPages) {
        const extraPages = await Promise.all([
          queryAniList<{ Page: { pageInfo: { hasNextPage: boolean }; media: DubScanMedia[] } }>(
            scanQuery,
            { p: scanStart + 2, ...searchVars }
          ).catch(() => null),
          queryAniList<{ Page: { pageInfo: { hasNextPage: boolean }; media: DubScanMedia[] } }>(
            scanQuery,
            { p: scanStart + 3, ...searchVars }
          ).catch(() => null)
        ]);
        for (const extra of extraPages) {
          if (extra?.Page) {
            collectMatches(extra.Page.media ?? []);
            hasMoreScanPages = Boolean(extra.Page.pageInfo?.hasNextPage);
          }
        }
      }

      const media = Array.from(merged.values()).slice(0, 36);
      const result: BrowseResult = {
        media,
        hasNext: hasMoreScanPages && media.length >= 12,
        total: media.length
      };
      if (media.length > 0) {
        setCached(cacheKey, result, 10 * 60 * 1000);
        edgeCachePutBg(cacheKey, result, 10 * 60);
      } else {
        setCached(cacheKey, result, 30 * 1000);
      }
      return result;
    } catch (err) {
      if (hit) return hit;
      const fb = await fallbackBrowseAnimeServer(normalizedVars, allowAdult).catch(() => null);
      if (fb && fb.media.length > 0) return fb;
      throw err;
    }
  }

  // Audio availability filter via AllAnime index.
  // Inside +18 mode, skip AllAnime for `sub` so AniList's full pure Hentai catalog (1500+)
  // is not replaced by AllAnime's tiny (~26 item) subset.
  if (normAudio === 'dub' || (normAudio === 'sub' && !normalizedVars.adultOnly)) {
    try {
      const aaPage = Math.max(1, normalizedVars.page ?? 1);
      const aaSort =
        cleanSort === 'SCORE_DESC' || cleanSort === 'TRENDING_DESC' ? 'Top' : 'Popular';
      const aaRes = await fetchWithTimeout(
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
            query: `query($search: SearchInput, $limit: Int, $page: Int, $translationType: VaildTranslationTypeEnumType) {
              shows(search: $search, limit: $limit, page: $page, translationType: $translationType, countryOrigin: ALL) {
                edges { aniListId availableEpisodes }
              }
            }`,
            variables: {
              search: {
                allowAdult: allowAdult && Boolean(normalizedVars.adultOnly),
                allowUnknown: false,
                sortBy: aaSort,
                ...(validYear ? { year: validYear } : {}),
                ...(normalizedVars.genre ? { genres: [normalizedVars.genre] } : {})
              },
              limit: 42,
              page: aaPage,
              translationType: normAudio
            }
          })
        },
        4500
      );

      if (aaRes.ok) {
        const aaJson = (await aaRes.json()) as {
          data?: {
            shows?: {
              edges?: Array<{ aniListId?: string | null; availableEpisodes?: { sub?: number; dub?: number } }>;
            };
          };
        };
        const rawAaIds = (aaJson.data?.shows?.edges || [])
          .filter((e) => {
            const count = normAudio === 'dub' ? e.availableEpisodes?.dub : e.availableEpisodes?.sub;
            return typeof count === 'number' && count > 0;
          })
          .map((e) => Number(e.aniListId))
          .filter((id) => Number.isInteger(id) && id > 0);

        // Verified multi-lang dubbed catalog highlights mixed cleanly into Page 1 Dub Browse
        const MULTI_DUB_PRIORITY_IDS =
          normAudio === 'dub' && aaPage === 1 && !validYear && !cleanSeason
            ? PT_BR_DUB_IDS.slice(0, 18)
            : [];

        const ids = Array.from(new Set([...MULTI_DUB_PRIORITY_IDS, ...rawAaIds])).slice(0, 44);

        if (ids.length > 0) {
          const extraArgs: string[] = ['type: ANIME', 'id_in: $ids'];
          if (cleanSeason) extraArgs.push(`season: ${cleanSeason}`);
          if (validYear) extraArgs.push(`seasonYear: ${validYear}`);
          if (cleanFormat) extraArgs.push(`format: ${cleanFormat}`);
          if (cleanStatus) extraArgs.push(`status: ${cleanStatus}`);
          if (cleanMinScore) extraArgs.push(`averageScore_greater: ${cleanMinScore - 1}`);
          if (normalizedVars.adultOnly) {
            extraArgs.push(...buildAdultGenreArgs({ adultMode, extraGenre: extraAdultGenre }));
          } else if (normalizedVars.genre) {
            extraArgs.push(`genre: ${JSON.stringify(normalizedVars.genre)}`);
          }
          if (clause) extraArgs.push(clause);

          const alData = await queryAniList<{ Page: { media: Media[] } }>(
            `query($ids: [Int]) {
              Page(page: 1, perPage: 48) {
                media(${extraArgs.join(', ')}) { ${MEDIA_FIELDS} }
              }
            }`,
            { ids }
          );
          const byId = new Map((alData.Page?.media || []).map((m) => [m.id, m]));
          let media = ids
            .map((id) => byId.get(id))
            .filter(
              (m): m is Media =>
                Boolean(
                  m &&
                    matchesLength(m.episodes, cleanLength) &&
                    (!normalizedVars.adultOnly || matchesAdultModeAnime(m, adultMode))
                )
            );
          if (cleanSort === 'SCORE_DESC') {
            media = [...media].sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0));
          } else if (cleanSort === 'START_DATE_DESC') {
            media = [...media].sort((a, b) => (b.seasonYear ?? 0) - (a.seasonYear ?? 0));
          }
          const result: BrowseResult = {
            media,
            hasNext: (aaJson.data?.shows?.edges?.length ?? 0) >= 30,
            total: Math.max(media.length, aaPage * 30 + (media.length >= 20 ? 30 : 0))
          };
          setCached(cacheKey, result, 2 * 60 * 1000);
          return result;
        }
      }
    } catch {
      // Fall back gracefully to standard AniList query if AllAnime index times out
    }
  }

  const args: string[] = ['type: ANIME'];
  if (cleanSeason) args.push(`season: ${cleanSeason}`);
  if (validYear) args.push(`seasonYear: ${validYear}`);
  if (cleanFormat) args.push(`format: ${cleanFormat}`);
  if (cleanStatus) args.push(`status: ${cleanStatus}`);
  if (cleanMinScore) args.push(`averageScore_greater: ${cleanMinScore - 1}`);
  if (cleanLength === 'short') args.push('episodes_lesser: 14');
  else if (cleanLength === 'medium') {
    args.push('episodes_greater: 13');
    args.push('episodes_lesser: 27');
  } else if (cleanLength === 'long') {
    args.push('episodes_greater: 26');
  }
  if (normalizedVars.adultOnly) {
    args.push(...buildAdultGenreArgs({ adultMode, extraGenre: extraAdultGenre }));
  } else if (normalizedVars.genre) {
    args.push(`genre: ${JSON.stringify(normalizedVars.genre)}`);
  }
  if (cleanTag) args.push(`tag: ${JSON.stringify(cleanTag)}`);
  if (normalizedVars.search) args.push('search: $search');
  args.push(`sort: [${cleanSort}]`);
  if (clause) {
    args.push(clause);
  }

  const query = `query($page: Int${normalizedVars.search ? ', $search: String' : ''}) {
    Page(page: $page, perPage: 30) {
      pageInfo { hasNextPage total }
      media(${args.join(', ')}) { ${localeDub?.fields ?? MEDIA_FIELDS} }
    }
  }`;

  try {
    const d = await queryAniList<{
      Page: { pageInfo: { hasNextPage: boolean; total: number }; media: LocaleDubMedia[] };
    }>(query, {
      page: normalizedVars.page,
      ...(normalizedVars.search ? { search: normalizedVars.search } : {})
    });
    const rawMedia = localeDub
      ? addLocaleDubLanguages(d.Page.media ?? [], localeDub.code)
      : d.Page.media ?? [];
    const media = normalizedVars.adultOnly
      ? rawMedia.filter((m) => matchesAdultModeAnime(m, adultMode))
      : rawMedia;
    const result: BrowseResult = {
      media,
      hasNext: d.Page.pageInfo.hasNextPage,
      total: d.Page.pageInfo.total
    };
    setCached(cacheKey, result, 10 * 60 * 1000);
    if (normalizedVars.adultOnly && result.media.length >= 15) {
      setGoodAdult(cacheKey, result);
    }
    edgeCachePutBg(cacheKey, result, 10 * 60);
    return result;
  } catch (err) {
    if (normalizedVars.adultOnly) {
      const lastGood = getGoodAdult<BrowseResult>(cacheKey);
      if (lastGood && lastGood.media.length > 0) return lastGood;
    }
    if (hit) return hit;
    const fb = await fallbackBrowseAnimeServer(normalizedVars, allowAdult).catch(() => null);
    if (fb && fb.media.length > 0) {
      if (normalizedVars.adultOnly) {
        // Short in-memory only TTL so a transient AniList 429 never poisons Hentai with a small fallback list
        setCached(cacheKey, fb, 45 * 1000);
      } else {
        setCached(cacheKey, fb, 5 * 60 * 1000);
        edgeCachePutBg(cacheKey, fb, 5 * 60);
      }
      return fb;
    }
    throw err;
  }
}

export async function getGenres(): Promise<string[]> {
  const allowAdult = (await adultVar()) !== false;
  return allowAdult ? ALL_ANILIST_GENRES : ALL_ANILIST_GENRES.filter((g) => g !== 'Hentai');
}

/* --------------------------------- Search --------------------------------- */

export async function getSearch(q: string, locale = 'en'): Promise<Media[]> {
  const trimmed = q.trim();
  if (!trimmed) return [];
  const clause = await adultClause();
  const nsfw = clause ? 'sfw' : 'nsfw';
  const localeDub = mediaFieldsForLocale(locale);
  const cacheKey = `search-v2:${locale}:${nsfw}:${trimmed.toLowerCase()}`;
  const { hit, fresh } = getCached<Media[]>(cacheKey);

  const fetchAndStore = async (): Promise<Media[]> => {
    const d = await queryAniList<{ Page: { media: LocaleDubMedia[] } }>(
      SEARCH_ANIME_QUERY.replace(/__ADULT__/g, clause).replaceAll(MEDIA_FIELDS, localeDub?.fields ?? MEDIA_FIELDS),
      { q: trimmed }
    );
    const list = localeDub
      ? addLocaleDubLanguages(d.Page.media ?? [], localeDub.code)
      : d.Page.media ?? [];
    setCached(cacheKey, list, 10 * 60 * 1000);
    edgeCachePutBg(cacheKey, list, 10 * 60);
    return list;
  };

  if (hit) {
    if (!fresh) revalidateInBg(cacheKey, fetchAndStore);
    return hit;
  }

  const edgeHit = await edgeCacheGet<Media[]>(cacheKey);
  if (edgeHit) {
    setCached(cacheKey, edgeHit, 10 * 60 * 1000);
    return edgeHit;
  }

  try {
    return await fetchAndStore();
  } catch (err) {
    const fb = await fallbackSearchAnimeServer(trimmed, clause === '').catch(() => []);
    if (fb.length > 0) {
      setCached(cacheKey, fb, 5 * 60 * 1000);
      edgeCachePutBg(cacheKey, fb, 5 * 60);
      return fb;
    }
    throw err;
  }
}

/* --------------------------------- Detail --------------------------------- */

export async function getMediaStatus(id: number): Promise<{ media: MediaDetail | null; unavailable: boolean }> {
  if (!Number.isInteger(id) || id <= 0) return { media: null, unavailable: false };
  const cacheKey = `media-v5:${id}`;
  const { hit, fresh } = getCached<MediaDetail | null>(cacheKey);

  const fetchAndStore = async (): Promise<MediaDetail | null> => {
    const d = await queryAniList<{ Media: MediaDetail | null }>(DETAIL_QUERY, { id });
    const media = d.Media ?? null;
    if (media) {
      media.officialDubLangs = extractOfficialDubLangs(media.characters);
      setCached(cacheKey, media, 60 * 60 * 1000);
      edgeCachePutBg(cacheKey, media, 60 * 60);
    }
    return media;
  };

  if (hit) {
    if (!fresh) revalidateInBg(cacheKey, fetchAndStore);
    return { media: hit, unavailable: false };
  }

  const edgeHit = await edgeCacheGet<MediaDetail | null>(cacheKey);
  if (edgeHit) {
    setCached(cacheKey, edgeHit, 60 * 60 * 1000);
    return { media: edgeHit, unavailable: false };
  }

  try {
    const media = await fetchAndStore();
    return { media, unavailable: false };
  } catch {
    const fb = await fallbackAnimeDetail(id, true).catch(() => null);
    if (fb) {
      setCached(cacheKey, fb, 15 * 60 * 1000);
      edgeCachePutBg(cacheKey, fb, 15 * 60);
      return { media: fb, unavailable: false };
    }
    return { media: null, unavailable: true };
  }
}

export async function getMedia(id: number): Promise<MediaDetail | null> {
  const res = await getMediaStatus(id);
  return res.media;
}

function simTieBreak(seedId: number, itemId: number): number {
  let h = (seedId * 2654435761) ^ (itemId * 40503);
  h = ((h >>> 16) ^ h) * 0x45d9f3b;
  h = ((h >>> 16) ^ h) * 0x45d9f3b;
  return ((h >>> 16) ^ h) >>> 0;
}

const GENERIC_SIMILARITY_TAGS = new Set<string>([
  'male protagonist',
  'female protagonist',
  'primarily teen cast',
  'primarily adult cast',
  'primarily male cast',
  'primarily female cast',
  'primarily child cast',
  'ensemble cast',
  'shounen',
  'seinen',
  'shoujo',
  'josei',
  'kids',
  'foreign',
  'coming of age',
  'episodic',
  'anthology',
  'heterosexual',
  'nudity',
  'gore',
  'language barrier',
  'urban',
  'work',
  'school',
  'cgi',
  'full cgi',
  'anachronism',
  'found family',
  'tragedy',
  'revenge',
  'super power',
  'swordplay',
  'magic',
  'demons',
  'monsters',
  'gods',
  'age gap',
  'body horror',
  'anti-hero',
  'conspiracy',
  'politics',
  'war',
  'military'
]);

const ULTRA_GENERIC_GENRES = new Set<string>(['action', 'adventure', 'comedy', 'drama', 'fantasy']);

export async function getSimilarAnime(
  media: MediaDetail,
  allowAdult: boolean,
  excludeIds: number[] = [],
  locale = 'en'
): Promise<Media[]> {
  const genres = (media.genres || []).filter((g) => g && (allowAdult || g !== 'Hentai')).slice(0, 4);
  const specificGenres = genres.filter((g) => !ULTRA_GENERIC_GENRES.has(g.toLowerCase()));
  const strongTagObjects = (media.tags || [])
    .filter(
      (t) =>
        t?.name &&
        !t.isMediaSpoiler &&
        (allowAdult || !t.isAdult) &&
        (t.rank ?? 0) >= 55 &&
        !GENERIC_SIMILARITY_TAGS.has(t.name.toLowerCase())
    )
    .sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0))
    .slice(0, 8);
  const strongTags = strongTagObjects.map((t) => t.name);

  if (genres.length === 0 && strongTags.length === 0) return [];

  const cacheKey = `similar-anime-v3:${media.id}:${allowAdult ? '18' : 'sfw'}:${locale}`;
  const { hit, fresh } = getCached<Media[]>(cacheKey);
  if (hit && fresh) return hit.filter((x) => !excludeIds.includes(x.id)).slice(0, 12);

  const edgeHit = await edgeCacheGet<Media[]>(cacheKey);
  if (edgeHit && edgeHit.length > 0) {
    setCached(cacheKey, edgeHit, 30 * 60 * 1000);
    return edgeHit.filter((x) => !excludeIds.includes(x.id)).slice(0, 12);
  }

  const excludeSet = new Set<number>([media.id, ...excludeIds]);
  const selfFranchise = franchiseDedupeKey(media);
  const mediaGenreSet = new Set(genres.map((g) => g.toLowerCase()));
  const mediaTagRankMap = new Map(strongTagObjects.map((t) => [t.name.toLowerCase(), t.rank ?? 60]));
  const adultClause = allowAdult && media.isAdult ? 'isAdult: true' : 'isAdult: false';
  const targetYear = media.seasonYear ?? null;
  const discoveryPage = 1 + (media.id % 3);

  type ScoredCandidate = Media & {
    tags?: Array<{ name: string; rank?: number; isMediaSpoiler?: boolean; isAdult?: boolean }>;
  };

  // Query 1: tight tag intersection pool (trending + score) for genuinely thematic matches
  const byTagQuery =
    strongTags.length > 0
      ? queryAniList<{ Page: { media: ScoredCandidate[] } }>(
          `query($tags: [String]) {
            Page(page: 1, perPage: 50) {
              media(type: ANIME, ${adultClause}, tag_in: $tags, averageScore_greater: 66, sort: [TRENDING_DESC, FAVOURITES_DESC]) {
                ${MEDIA_FIELDS}
              }
            }
          }`,
          { tags: strongTags.slice(0, 5) }
        ).catch(() => null)
      : Promise.resolve(null);

  // Query 2: deeper catalogue slice by specific tags/genres so obscure gems surface instead of global top-10 repeats
  const byDeepTagQuery =
    strongTags.length >= 2
      ? queryAniList<{ Page: { media: ScoredCandidate[] } }>(
          `query($tags: [String], $page: Int) {
            Page(page: $page, perPage: 50) {
              media(type: ANIME, ${adultClause}, tag_in: $tags, averageScore_greater: 68, sort: [POPULARITY_DESC]) {
                ${MEDIA_FIELDS}
              }
            }
          }`,
          { tags: strongTags.slice(0, 4), page: discoveryPage }
        ).catch(() => null)
      : Promise.resolve(null);

  // Query 3: genre-matched trending/score fallback (prefer specific genres over Action/Fantasy)
  const genreQueryTargets = specificGenres.length > 0 ? specificGenres.slice(0, 3) : genres.slice(0, 3);
  const byGenreQuery =
    genreQueryTargets.length >= 1
      ? queryAniList<{ Page: { media: ScoredCandidate[] } }>(
          `query($genres: [String], $page: Int) {
            Page(page: $page, perPage: 50) {
              media(type: ANIME, ${adultClause}, genre_in: $genres, averageScore_greater: 68, sort: [TRENDING_DESC, SCORE_DESC]) {
                ${MEDIA_FIELDS}
              }
            }
          }`,
          { genres: genreQueryTargets, page: specificGenres.length > 0 ? 1 : discoveryPage }
        ).catch(() => null)
      : Promise.resolve(null);

  const [tagRes, deepRes, genreRes] = await Promise.all([byTagQuery, byDeepTagQuery, byGenreQuery]);
  const candidateMap = new Map<number, ScoredCandidate>();
  for (const item of [
    ...(tagRes?.Page?.media ?? []),
    ...(deepRes?.Page?.media ?? []),
    ...(genreRes?.Page?.media ?? [])
  ]) {
    if (!item || excludeSet.has(item.id)) continue;
    if (!allowAdult && item.isAdult) continue;
    if (isSequelSeasonTitle(item)) continue;
    if (franchiseDedupeKey(item) === selfFranchise) continue;
    if (!candidateMap.has(item.id)) candidateMap.set(item.id, item);
  }

  const scoredAll = Array.from(candidateMap.values())
    .map((item) => {
      let sharedTags = 0;
      let tagWeight = 0;
      for (const t of item.tags || []) {
        if (!t?.name || t.isMediaSpoiler) continue;
        const srcRank = mediaTagRankMap.get(t.name.toLowerCase());
        if (srcRank && (t.rank ?? 0) >= 45) {
          sharedTags += 1;
          tagWeight += 10 + Math.round(((srcRank + (t.rank ?? 50)) / 200) * 6);
        }
      }
      const sharedGenres = (item.genres || []).filter((g) => mediaGenreSet.has(g.toLowerCase())).length;
      const sharedSpecificGenres = (item.genres || []).filter(
        (g) => mediaGenreSet.has(g.toLowerCase()) && !ULTRA_GENERIC_GENRES.has(g.toLowerCase())
      ).length;
      const sameFormat = Boolean(media.format && item.format === media.format);
      const yearBonus =
        targetYear && item.seasonYear ? Math.max(0, 4 - Math.floor(Math.abs(targetYear - item.seasonYear) / 4)) : 0;
      const scoreBonus = Math.round(((item.averageScore ?? 70) - 65) / 6);
      const simScore =
        tagWeight + sharedSpecificGenres * 6 + sharedGenres * 2 + (sameFormat ? 2 : 0) + yearBonus + scoreBonus;
      const tier =
        sharedTags >= 2 ? 3 : sharedTags >= 1 && sharedGenres >= 1 ? 2 : sharedGenres >= 2 ? 1 : 0;
      return { item, sharedTags, sharedGenres, tier, simScore };
    })
    .filter((entry) => entry.tier >= 1)
    .sort(
      (a, b) =>
        b.tier - a.tier ||
        b.simScore - a.simScore ||
        simTieBreak(media.id, b.item.id) - simTieBreak(media.id, a.item.id)
    );

  const fallbackPool =
    scoredAll.length < 12
      ? Array.from(candidateMap.values())
          .map((item) => ({
            item,
            sharedGenres: (item.genres || []).filter((g) => mediaGenreSet.has(g.toLowerCase())).length
          }))
          .filter((entry) => entry.sharedGenres >= 1)
          .sort(
            (a, b) =>
              b.sharedGenres - a.sharedGenres ||
              simTieBreak(media.id, b.item.id) - simTieBreak(media.id, a.item.id)
          )
          .map((entry) => entry.item)
      : [];

  const picked: Media[] = [];
  const pickedIds = new Set<number>();
  const pickedFranchises = new Set<string>([selfFranchise]);

  // Keep tags intact so Classificação Indicativa stays accurate on every similar-title card!
  const pushUnique = (item: ScoredCandidate) => {
    if (picked.length >= 12 || pickedIds.has(item.id)) return;
    const fk = franchiseDedupeKey(item);
    if (pickedFranchises.has(fk)) return;
    pickedIds.add(item.id);
    pickedFranchises.add(fk);
    picked.push(item as Media);
  };

  for (const entry of scoredAll) pushUnique(entry.item);
  for (const item of fallbackPool) pushUnique(item);

  if (picked.length > 0) {
    setCached(cacheKey, picked, 60 * 60 * 1000);
    edgeCachePutBg(cacheKey, picked, 60 * 60);
  }
  return picked.slice(0, 12);
}

export async function getSimilarManga(
  manga: MangaDetail,
  allowAdult: boolean,
  excludeIds: number[] = []
): Promise<MangaMedia[]> {
  const genres = (manga.genres || []).filter((g) => g && (allowAdult || g !== 'Hentai')).slice(0, 4);
  const specificGenres = genres.filter((g) => !ULTRA_GENERIC_GENRES.has(g.toLowerCase()));
  const strongTagObjects = (manga.tags || [])
    .filter(
      (t) =>
        t?.name &&
        !t.isMediaSpoiler &&
        (allowAdult || !t.isAdult) &&
        (t.rank ?? 0) >= 55 &&
        !GENERIC_SIMILARITY_TAGS.has(t.name.toLowerCase())
    )
    .sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0))
    .slice(0, 8);
  const strongTags = strongTagObjects.map((t) => t.name);

  if (genres.length === 0 && strongTags.length === 0) return [];

  const cacheKey = `similar-manga-v2:${manga.id}:${allowAdult ? '18' : 'sfw'}`;
  const { hit, fresh } = getCached<MangaMedia[]>(cacheKey);
  if (hit && fresh) return hit.filter((x) => !excludeIds.includes(x.id)).slice(0, 12);

  const edgeHit = await edgeCacheGet<MangaMedia[]>(cacheKey);
  if (edgeHit && edgeHit.length > 0) {
    setCached(cacheKey, edgeHit, 60 * 60 * 1000);
    return edgeHit.filter((x) => !excludeIds.includes(x.id)).slice(0, 12);
  }

  const excludeSet = new Set<number>([manga.id, ...excludeIds]);
  const selfFranchise = franchiseDedupeKey(manga);
  const mediaGenreSet = new Set(genres.map((g) => g.toLowerCase()));
  const mediaTagRankMap = new Map(strongTagObjects.map((t) => [t.name.toLowerCase(), t.rank ?? 60]));
  const adultClause = allowAdult && manga.isAdult ? 'isAdult: true' : 'isAdult: false';
  const discoveryPage = 1 + (manga.id % 3);

  type ScoredManga = MangaMedia & {
    tags?: Array<{ name: string; rank?: number; isMediaSpoiler?: boolean; isAdult?: boolean }>;
  };

  const byTagQuery =
    strongTags.length > 0
      ? queryAniList<{ Page: { media: ScoredManga[] } }>(
          `query($tags: [String]) {
            Page(page: 1, perPage: 50) {
              media(type: MANGA, ${adultClause}, tag_in: $tags, averageScore_greater: 66, sort: [TRENDING_DESC, FAVOURITES_DESC]) {
                ${MANGA_FIELDS}
              }
            }
          }`,
          { tags: strongTags.slice(0, 5) }
        ).catch(() => null)
      : Promise.resolve(null);

  const genreQueryTargets = specificGenres.length > 0 ? specificGenres.slice(0, 3) : genres.slice(0, 3);
  const byGenreQuery =
    genreQueryTargets.length >= 1
      ? queryAniList<{ Page: { media: ScoredManga[] } }>(
          `query($genres: [String], $page: Int) {
            Page(page: $page, perPage: 50) {
              media(type: MANGA, ${adultClause}, genre_in: $genres, averageScore_greater: 68, sort: [TRENDING_DESC, SCORE_DESC]) {
                ${MANGA_FIELDS}
              }
            }
          }`,
          { genres: genreQueryTargets, page: specificGenres.length > 0 ? 1 : discoveryPage }
        ).catch(() => null)
      : Promise.resolve(null);

  const [tagRes, genreRes] = await Promise.all([byTagQuery, byGenreQuery]);
  const candidateMap = new Map<number, ScoredManga>();
  for (const item of [...(tagRes?.Page?.media ?? []), ...(genreRes?.Page?.media ?? [])]) {
    if (!item || excludeSet.has(item.id)) continue;
    if (!allowAdult && item.isAdult) continue;
    if (isSequelSeasonTitle(item)) continue;
    if (franchiseDedupeKey(item) === selfFranchise) continue;
    if (!candidateMap.has(item.id)) candidateMap.set(item.id, item);
  }

  const scoredAll = Array.from(candidateMap.values())
    .map((item) => {
      let sharedTags = 0;
      let tagWeight = 0;
      for (const t of item.tags || []) {
        if (!t?.name || t.isMediaSpoiler) continue;
        const srcRank = mediaTagRankMap.get(t.name.toLowerCase());
        if (srcRank && (t.rank ?? 0) >= 45) {
          sharedTags += 1;
          tagWeight += 10 + Math.round(((srcRank + (t.rank ?? 50)) / 200) * 6);
        }
      }
      const sharedGenres = (item.genres || []).filter((g) => mediaGenreSet.has(g.toLowerCase())).length;
      const sharedSpecificGenres = (item.genres || []).filter(
        (g) => mediaGenreSet.has(g.toLowerCase()) && !ULTRA_GENERIC_GENRES.has(g.toLowerCase())
      ).length;
      const sameOrigin = Boolean(manga.countryOfOrigin && item.countryOfOrigin === manga.countryOfOrigin);
      const scoreBonus = Math.round(((item.averageScore ?? 70) - 65) / 6);
      const simScore = tagWeight + sharedSpecificGenres * 6 + sharedGenres * 2 + (sameOrigin ? 2 : 0) + scoreBonus;
      const tier =
        sharedTags >= 2 ? 3 : sharedTags >= 1 && sharedGenres >= 1 ? 2 : sharedGenres >= 2 ? 1 : 0;
      return { item, sharedTags, sharedGenres, tier, simScore };
    })
    .filter((entry) => entry.tier >= 1)
    .sort(
      (a, b) =>
        b.tier - a.tier ||
        b.simScore - a.simScore ||
        simTieBreak(manga.id, b.item.id) - simTieBreak(manga.id, a.item.id)
    );

  const fallbackPool =
    scoredAll.length < 12
      ? Array.from(candidateMap.values())
          .map((item) => ({
            item,
            sharedGenres: (item.genres || []).filter((g) => mediaGenreSet.has(g.toLowerCase())).length
          }))
          .filter((entry) => entry.sharedGenres >= 1)
          .sort(
            (a, b) =>
              b.sharedGenres - a.sharedGenres ||
              simTieBreak(manga.id, b.item.id) - simTieBreak(manga.id, a.item.id)
          )
          .map((entry) => entry.item)
      : [];

  const picked: MangaMedia[] = [];
  const pickedIds = new Set<number>();
  const pickedFranchises = new Set<string>([selfFranchise]);

  // Keep tags intact so Classificação Indicativa stays accurate on every card!
  const pushUnique = (item: ScoredManga) => {
    if (picked.length >= 12 || pickedIds.has(item.id)) return;
    const fk = franchiseDedupeKey(item);
    if (pickedFranchises.has(fk)) return;
    pickedIds.add(item.id);
    pickedFranchises.add(fk);
    picked.push(item as MangaMedia);
  };

  for (const entry of scoredAll) pushUnique(entry.item);
  for (const item of fallbackPool) pushUnique(item);

  if (picked.length > 0) {
    setCached(cacheKey, picked, 60 * 60 * 1000);
    edgeCachePutBg(cacheKey, picked, 60 * 60);
  }
  return picked.slice(0, 12);
}

/* ----------------------------- Weekly Schedule ----------------------------- */

export async function getWeeklyScheduleWithStatus(): Promise<{ entries: ScheduleEntry[]; unavailable: boolean }> {
  const allowAdult = (await adultVar()) !== false;
  const nowSec = Math.floor(Date.now() / 1000);
  // Align window to 20-minute bucket so cache hits consistently
  const bucket = Math.floor(nowSec / 1200);
  const start = bucket * 1200 - 12 * 3600;
  const end = start + 7 * 24 * 3600 + 12 * 3600;
  const cacheKey = `schedule:${allowAdult ? 'nsfw' : 'sfw'}:${bucket}`;
  const { hit, fresh } = getCached<ScheduleEntry[]>(cacheKey);

  const fetchAndStore = async (): Promise<ScheduleEntry[]> => {
    const [p1, p2] = await Promise.all([
      queryAniList<{ Page: { airingSchedules: (ScheduleEntry | null)[] } }>(SCHEDULE_QUERY, { start, end, page: 1 }),
      queryAniList<{ Page: { airingSchedules: (ScheduleEntry | null)[] } }>(SCHEDULE_QUERY, { start, end, page: 2 })
    ]);
    const combined = [...(p1.Page?.airingSchedules ?? []), ...(p2.Page?.airingSchedules ?? [])].filter(
      (item): item is ScheduleEntry =>
        Boolean(item && item.media && (allowAdult || !item.media.isAdult))
    );
    setCached(cacheKey, combined, 20 * 60 * 1000);
    edgeCachePutBg(cacheKey, combined, 20 * 60);
    return combined;
  };

  if (hit) {
    if (!fresh) revalidateInBg(cacheKey, fetchAndStore);
    return { entries: hit, unavailable: false };
  }

  const edgeHit = await edgeCacheGet<ScheduleEntry[]>(cacheKey);
  if (edgeHit) {
    setCached(cacheKey, edgeHit, 20 * 60 * 1000);
    return { entries: edgeHit, unavailable: false };
  }

  try {
    const combined = await fetchAndStore();
    return { entries: combined, unavailable: false };
  } catch {
    const fb = await fallbackScheduleServer(allowAdult).catch(() => []);
    if (fb.length > 0) {
      setCached(cacheKey, fb, 10 * 60 * 1000);
      edgeCachePutBg(cacheKey, fb, 10 * 60);
      return { entries: fb, unavailable: false };
    }
    return { entries: [], unavailable: true };
  }
}

export async function getWeeklySchedule(): Promise<ScheduleEntry[]> {
  const res = await getWeeklyScheduleWithStatus();
  return res.entries;
}

/* ----------------------------- Manga & Manhwa ----------------------------- */

export interface MangaBrowseVars {
  page?: number;
  country?: string | null;
  format?: string | null;
  genre?: string | null;
  tag?: string | null;
  lang?: string | null;
  year?: string | null;
  status?: string | null;
  sort?: string;
  search?: string | null;
  adultOnly?: boolean;
  adultMode?: AdultMode | null;
}

export async function getMangaBrowse(vars: MangaBrowseVars): Promise<{
  media: MangaMedia[];
  hasNext: boolean;
  total: number;
}> {
  const clause = await adultClause();
  const allowAdult = clause === '';
  if (!allowAdult && (vars.adultOnly || vars.genre === 'Hentai' || vars.tag)) {
    return { media: [], hasNext: false, total: 0 };
  }

  const rawLang = vars.lang?.trim().toLowerCase() || '';
  const cleanLang = rawLang === 'pt' ? 'pt-br' : rawLang;
  const cleanFormat = vars.format && ALLOWED_MANGA_FORMATS.has(vars.format) ? vars.format : null;
  const cleanSort = vars.sort && ALLOWED_SORTS.has(vars.sort) ? vars.sort : 'POPULARITY_DESC';
  const effectiveAdultOnly = allowAdult && (Boolean(vars.adultOnly) || vars.genre === 'Hentai');
  const adultMode = resolveAdultMode(effectiveAdultOnly, vars.adultMode, vars.genre);
  const extraAdultGenre =
    effectiveAdultOnly && vars.genre && vars.genre !== 'Hentai' && vars.genre !== 'Ecchi'
      ? vars.genre
      : null;
  const cleanTag = effectiveAdultOnly ? sanitizeAdultTag(vars.tag) : null;
  const yearNum = vars.year ? Number(vars.year) : 0;
  const validYear = Number.isInteger(yearNum) && yearNum >= 1950 && yearNum <= 2100 ? yearNum : 0;
  const cleanStatus =
    vars.status && ['RELEASING', 'FINISHED', 'HIATUS', 'NOT_YET_RELEASED'].includes(vars.status)
      ? vars.status
      : null;

  const normalizedVars: MangaBrowseVars = {
    ...vars,
    page: Math.max(1, vars.page ?? 1),
    adultOnly: effectiveAdultOnly,
    adultMode: effectiveAdultOnly ? adultMode : null,
    genre: effectiveAdultOnly
      ? adultMode === 'ecchi'
        ? extraAdultGenre || 'Ecchi'
        : extraAdultGenre || 'Hentai'
      : vars.genre,
    format: cleanFormat,
    tag: cleanTag,
    sort: cleanSort,
    status: cleanStatus
  };

  const nsfw = clause ? 'sfw' : 'nsfw';
  const cacheKey = `manga-v5:${nsfw}:${JSON.stringify({ ...normalizedVars, lang: cleanLang || null })}`;
  const { hit, fresh } = getCached<{ media: MangaMedia[]; hasNext: boolean; total: number }>(cacheKey);
  if (hit && fresh) return hit;

  const edgeHit = await edgeCacheGet<{ media: MangaMedia[]; hasNext: boolean; total: number }>(cacheKey);
  if (edgeHit) {
    setCached(cacheKey, edgeHit, 10 * 60 * 1000);
    return edgeHit;
  }

  // When a specific translated reading language is chosen, query MangaDex for titles with real translated chapters in that language
  if (cleanLang && /^[a-z]{2}(-[a-z]{2,4})?$/.test(cleanLang)) {
    try {
      const page = normalizedVars.page ?? 1;
      const mdParams = new URLSearchParams({
        limit: '50',
        offset: String((page - 1) * 35),
        hasAvailableChapters: 'true'
      });
      mdParams.append('availableTranslatedLanguage[]', cleanLang);
      if (normalizedVars.adultOnly) {
        mdParams.append('contentRating[]', adultMode === 'ecchi' ? 'erotica' : 'pornographic');
      } else {
        mdParams.append('contentRating[]', 'safe');
        mdParams.append('contentRating[]', 'suggestive');
        if (allowAdult) {
          mdParams.append('contentRating[]', 'erotica');
        }
      }
      if (normalizedVars.country === 'JP') mdParams.append('originalLanguage[]', 'ja');
      else if (normalizedVars.country === 'KR') mdParams.append('originalLanguage[]', 'ko');
      else if (normalizedVars.country === 'CN') {
        mdParams.append('originalLanguage[]', 'zh');
        mdParams.append('originalLanguage[]', 'zh-hk');
      }
      if (validYear) mdParams.set('year', String(validYear));
      if (cleanStatus === 'RELEASING') mdParams.append('status[]', 'ongoing');
      else if (cleanStatus === 'FINISHED') mdParams.append('status[]', 'completed');
      else if (cleanStatus === 'HIATUS') mdParams.append('status[]', 'hiatus');

      if (normalizedVars.search?.trim()) mdParams.set('title', normalizedVars.search.trim());
      if (cleanSort === 'SCORE_DESC') mdParams.set('order[rating]', 'desc');
      else if (cleanSort === 'TRENDING_DESC') mdParams.set('order[latestUploadedChapter]', 'desc');
      else if (cleanSort === 'START_DATE_DESC') mdParams.set('order[year]', 'desc');
      else mdParams.set('order[followedCount]', 'desc');

      const mdRes = await fetchWithTimeout(
        `https://api.mangadex.org/manga?${mdParams.toString()}`,
        { headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/1.0' } },
        5500
      );

      if (mdRes.ok) {
        const mdJson = (await mdRes.json()) as {
          total?: number;
          data?: Array<{ attributes?: { links?: { al?: string } } }>;
        };
        const orderedIds = Array.from(
          new Set(
            (mdJson.data || [])
              .map((item) => Number(item.attributes?.links?.al))
              .filter((id) => Number.isInteger(id) && id > 0)
          )
        ).slice(0, 40);

        if (!orderedIds.length) {
          const empty = { media: [], hasNext: false, total: 0 };
          setCached(cacheKey, empty, 5 * 60 * 1000);
          return empty;
        }

        const extraArgs: string[] = ['type: MANGA', 'id_in: $ids'];
        if (cleanFormat) extraArgs.push(`format: ${cleanFormat}`);
        if (normalizedVars.adultOnly) {
          extraArgs.push(...buildAdultGenreArgs({ adultMode, extraGenre: extraAdultGenre }));
        } else if (normalizedVars.genre) {
          extraArgs.push(`genre: ${JSON.stringify(normalizedVars.genre)}`);
        }
        if (cleanTag) extraArgs.push(`tag: ${JSON.stringify(cleanTag)}`);
        if (validYear) {
          extraArgs.push(`startDate_greater: ${validYear}0000`);
          extraArgs.push(`startDate_lesser: ${validYear}9999`);
        }
        if (cleanStatus) extraArgs.push(`status: ${cleanStatus}`);
        if (clause) extraArgs.push(clause);

        const alQuery = `query($ids: [Int]) {
          Page(page: 1, perPage: 40) {
            media(${extraArgs.join(', ')}) { ${MANGA_FIELDS} }
          }
        }`;
        const alData = await queryAniList<{ Page: { media: MangaMedia[] } }>(alQuery, { ids: orderedIds });
        const byId = new Map((alData.Page?.media || []).map((m) => [m.id, m]));
        const media = orderedIds
          .map((id) => byId.get(id))
          .filter(
            (m): m is MangaMedia =>
              Boolean(m && (!normalizedVars.adultOnly || matchesAdultModeManga(m, adultMode)))
          );
        const mdTotal = typeof mdJson.total === 'number' ? mdJson.total : media.length;
        const res = {
          media,
          hasNext: page * 35 < mdTotal && (mdJson.data?.length ?? 0) >= 30,
          total: mdTotal
        };
        setCached(cacheKey, res, 10 * 60 * 1000);
        return res;
      }
    } catch {
      // fall back smoothly to AniList browse if MangaDex is temporarily unreachable
    }
  }

  const args: string[] = ['type: MANGA'];
  if (normalizedVars.country) args.push(`countryOfOrigin: ${JSON.stringify(normalizedVars.country)}`);
  if (cleanFormat) args.push(`format: ${cleanFormat}`);
  if (normalizedVars.adultOnly) {
    args.push(...buildAdultGenreArgs({ adultMode, extraGenre: extraAdultGenre }));
  } else if (normalizedVars.genre) {
    args.push(`genre: ${JSON.stringify(normalizedVars.genre)}`);
  }
  if (cleanTag) args.push(`tag: ${JSON.stringify(cleanTag)}`);
  if (validYear) {
    args.push(`startDate_greater: ${validYear}0000`);
    args.push(`startDate_lesser: ${validYear}9999`);
  }
  if (cleanStatus) args.push(`status: ${cleanStatus}`);
  if (normalizedVars.search?.trim()) {
    args.push('search: $q');
    args.push('sort: [SEARCH_MATCH]');
  } else {
    args.push(`sort: [${cleanSort}]`);
  }
  if (clause) args.push(clause);

  const query = `query($page: Int${normalizedVars.search?.trim() ? ', $q: String' : ''}) {
    Page(page: $page, perPage: 30) {
      pageInfo { hasNextPage total }
      media(${args.join(', ')}) { ${MANGA_FIELDS} }
    }
  }`;

  try {
    const d = await queryAniList<{
      Page: { pageInfo: { hasNextPage: boolean; total: number }; media: MangaMedia[] };
    }>(query, {
      page: normalizedVars.page,
      ...(normalizedVars.search?.trim() ? { q: normalizedVars.search.trim() } : {})
    });
    const rawMedia = d.Page.media ?? [];
    const media = normalizedVars.adultOnly
      ? rawMedia.filter((m) => matchesAdultModeManga(m, adultMode))
      : rawMedia;
    const res = {
      media,
      hasNext: d.Page.pageInfo.hasNextPage,
      total: d.Page.pageInfo.total
    };
    setCached(cacheKey, res, 10 * 60 * 1000);
    if (normalizedVars.adultOnly && res.media.length >= 15) {
      setGoodAdult(cacheKey, res);
    }
    edgeCachePutBg(cacheKey, res, 10 * 60);
    return res;
  } catch (err) {
    if (normalizedVars.adultOnly) {
      const lastGood = getGoodAdult<{ media: MangaMedia[]; hasNext: boolean; total: number }>(cacheKey);
      if (lastGood && lastGood.media.length > 0) return lastGood;
    }
    if (hit) return hit;
    const fb = await fallbackMangaBrowseServer(normalizedVars, allowAdult).catch(() => null);
    if (fb && fb.media.length > 0) {
      if (normalizedVars.adultOnly) {
        setCached(cacheKey, fb, 45 * 1000);
      } else {
        setCached(cacheKey, fb, 5 * 60 * 1000);
        edgeCachePutBg(cacheKey, fb, 5 * 60);
      }
      return fb;
    }
    throw err;
  }
}

export async function getMangaDetailStatus(id: number): Promise<{ manga: MangaDetail | null; unavailable: boolean }> {
  if (!Number.isInteger(id) || id <= 0) return { manga: null, unavailable: false };
  const allowAdult = await serverAdultEnabled();
  const cacheKey = `manga-detail-v3:${id}`;
  const { hit, fresh } = getCached<MangaDetail | null>(cacheKey);

  const fetchAndStore = async (): Promise<MangaDetail | null> => {
    const d = await queryAniList<{ Media: MangaDetail | null }>(MANGA_DETAIL_QUERY, { id });
    const m = d.Media ?? null;
    if (m) {
      setCached(cacheKey, m, 60 * 60 * 1000);
      edgeCachePutBg(cacheKey, m, 60 * 60);
    }
    return m;
  };

  if (hit) {
    if (!fresh) revalidateInBg(cacheKey, fetchAndStore);
    if (hit.isAdult && !allowAdult) return { manga: null, unavailable: false };
    return { manga: filterMangaDetailAdult(hit, allowAdult), unavailable: false };
  }

  const edgeHit = await edgeCacheGet<MangaDetail | null>(cacheKey);
  if (edgeHit) {
    setCached(cacheKey, edgeHit, 60 * 60 * 1000);
    if (edgeHit.isAdult && !allowAdult) return { manga: null, unavailable: false };
    return { manga: filterMangaDetailAdult(edgeHit, allowAdult), unavailable: false };
  }

  try {
    const m = await fetchAndStore();
    if (m?.isAdult && !allowAdult) return { manga: null, unavailable: false };
    return { manga: m ? filterMangaDetailAdult(m, allowAdult) : null, unavailable: false };
  } catch {
    const fb = await fallbackMangaDetail(id, true).catch(() => null);
    if (fb) {
      setCached(cacheKey, fb, 15 * 60 * 1000);
      edgeCachePutBg(cacheKey, fb, 15 * 60);
      if (fb.isAdult && !allowAdult) return { manga: null, unavailable: false };
      return { manga: filterMangaDetailAdult(fb, allowAdult), unavailable: false };
    }
    return { manga: null, unavailable: true };
  }
}

export async function getMangaDetail(id: number): Promise<MangaDetail | null> {
  const res = await getMangaDetailStatus(id);
  return res.manga;
}

export async function getStaffPersonStatus(id: number): Promise<{ person: StaffPerson | null; unavailable: boolean }> {
  if (!Number.isInteger(id) || id <= 0) return { person: null, unavailable: false };
  const allowAdult = await serverAdultEnabled();
  const cacheKey = `staff-v1:${id}`;
  const { hit, fresh } = getCached<StaffPerson | null>(cacheKey);

  const fetchAndStore = async (): Promise<StaffPerson | null> => {
    const d = await queryAniList<{ Staff: StaffPerson | null }>(STAFF_PERSON_QUERY, { id });
    const s = d.Staff ?? null;
    if (s) {
      setCached(cacheKey, s, 60 * 60 * 1000);
      edgeCachePutBg(cacheKey, s, 60 * 60);
    }
    return s;
  };

  if (hit) {
    if (!fresh) revalidateInBg(cacheKey, fetchAndStore);
    return { person: filterStaffAdult(hit, allowAdult), unavailable: false };
  }

  const edgeHit = await edgeCacheGet<StaffPerson | null>(cacheKey);
  if (edgeHit) {
    setCached(cacheKey, edgeHit, 60 * 60 * 1000);
    return { person: filterStaffAdult(edgeHit, allowAdult), unavailable: false };
  }

  try {
    const s = await fetchAndStore();
    return { person: s ? filterStaffAdult(s, allowAdult) : null, unavailable: false };
  } catch {
    return { person: null, unavailable: true };
  }
}

export async function getStaffPerson(id: number): Promise<StaffPerson | null> {
  const res = await getStaffPersonStatus(id);
  return res.person;
}

export interface StaffSearchItem {
  id: number;
  name: string;
  nativeName: string | null;
  image: string | null;
  primaryOccupations: string[];
  favourites: number;
}

const STAFF_SEARCH_QUERY = `query($search: String) {
  Page(page: 1, perPage: 18) {
    staff(search: $search, sort: [SEARCH_MATCH, FAVOURITES_DESC]) {
      id
      name { full native }
      image { large medium }
      primaryOccupations
      favourites
    }
  }
}`;

export async function getStaffSearch(query: string): Promise<StaffSearchItem[]> {
  const q = query.trim();
  if (!q) return [];
  const cacheKey = `staff-search-v1:${q.toLowerCase()}`;
  const { hit, fresh } = getCached<StaffSearchItem[]>(cacheKey);

  const fetchAndStore = async (): Promise<StaffSearchItem[]> => {
    const d = await queryAniList<{
      Page?: {
        staff?: {
          id: number;
          name?: { full?: string | null; native?: string | null } | null;
          image?: { large?: string | null; medium?: string | null } | null;
          primaryOccupations?: (string | null)[] | null;
          favourites?: number | null;
        }[];
      };
    }>(STAFF_SEARCH_QUERY, { search: q });
    const list: StaffSearchItem[] = (d.Page?.staff ?? [])
      .filter((s) => Boolean(s && s.id && s.name?.full))
      .map((s) => ({
        id: s.id,
        name: s.name?.full || '',
        nativeName: s.name?.native || null,
        image: s.image?.large || s.image?.medium || null,
        primaryOccupations: (s.primaryOccupations ?? []).filter((o): o is string => Boolean(o)).slice(0, 2),
        favourites: s.favourites ?? 0
      }));
    setCached(cacheKey, list, 30 * 60 * 1000);
    edgeCachePutBg(cacheKey, list, 30 * 60);
    return list;
  };

  if (hit) {
    if (!fresh) revalidateInBg(cacheKey, fetchAndStore);
    return hit;
  }

  const edgeHit = await edgeCacheGet<StaffSearchItem[]>(cacheKey);
  if (edgeHit) {
    setCached(cacheKey, edgeHit, 30 * 60 * 1000);
    return edgeHit;
  }

  try {
    return await fetchAndStore();
  } catch {
    return [];
  }
}

