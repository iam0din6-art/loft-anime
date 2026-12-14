import { cookies } from 'next/headers';

export const ANILIST_API = 'https://graphql.anilist.co';

async function adultVar(): Promise<boolean | null> {
  try {
    const store = await cookies();
    return store.get('loft_nsfw')?.value === '1' ? null : false;
  } catch {
    return false;
  }
}

export async function serverAdultEnabled(): Promise<boolean> {
  return (await adultVar()) === null;
}

export interface Media {
  id: number;
  idMal: number | null;
  title: { romaji: string; english: string | null; native: string | null };
  coverImage: { extraLarge: string; large: string; color: string | null };
  bannerImage: string | null;
  format: string | null;
  status: string | null;
  episodes: number | null;
  averageScore: number | null;
  seasonYear: number | null;
  genres: string[];
  isAdult: boolean;
  description?: string | null;
  trailer?: { id: string; site: string } | null;
}

const MEDIA_FIELDS = `
  id idMal
  title { romaji english native }
  coverImage { extraLarge large color }
  bannerImage format status episodes averageScore seasonYear genres isAdult
`;

export interface HomeData {
  trending: Media[];
  season: Media[];
  airing: Media[];
  top: Media[];
  movies: Media[];
  upcoming: Media[];
  classics: Media[];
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
import { PT_BR_DUB_IDS } from './dubs';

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

const HOME_QUERY = `query($season: MediaSeason, $year: Int) {
  trending: Page(perPage: 20) { media(type: ANIME, sort: TRENDING_DESC __ADULT__) { ${MEDIA_FIELDS} description(asHtml: false) trailer { id site } } }
  season: Page(perPage: 20) { media(type: ANIME, season: $season, seasonYear: $year, sort: POPULARITY_DESC __ADULT__) { ${MEDIA_FIELDS} description(asHtml: false) trailer { id site } } }
  airing: Page(perPage: 20) { media(type: ANIME, status: RELEASING, sort: [TRENDING_DESC, POPULARITY_DESC], __ADULT__) { ${MEDIA_FIELDS} description(asHtml: false) trailer { id site } } }
  top: Page(perPage: 20) { media(type: ANIME, sort: SCORE_DESC __ADULT__) { ${MEDIA_FIELDS} } }
  movies: Page(perPage: 20) { media(type: ANIME, format: MOVIE, sort: POPULARITY_DESC __ADULT__) { ${MEDIA_FIELDS} } }
  upcoming: Page(perPage: 20) { media(type: ANIME, status: NOT_YET_RELEASED, sort: POPULARITY_DESC __ADULT__) { ${MEDIA_FIELDS} } }
  classics: Page(perPage: 20) { media(type: ANIME, startDate_lesser: 20160101, format_in: [TV, MOVIE], sort: SCORE_DESC __ADULT__) { ${MEDIA_FIELDS} } }
}`;

/* --------------------- Fast Resilient In-Memory TTL Cache --------------------- */
interface CacheBox<T> {
  data: T;
  expiresAt: number;
}

const g = globalThis as typeof globalThis & {
  __loftAniCache?: Map<string, CacheBox<unknown>>;
  __loftAniInflight?: Map<string, Promise<unknown>>;
  __loftAniCooldownUntil?: number;
};
const memCache = g.__loftAniCache ?? (g.__loftAniCache = new Map<string, CacheBox<unknown>>());
const inflightQueries = g.__loftAniInflight ?? (g.__loftAniInflight = new Map<string, Promise<unknown>>());

function getCached<T>(key: string): { hit: T | null; fresh: boolean } {
  const box = memCache.get(key) as CacheBox<T> | undefined;
  if (!box) return { hit: null, fresh: false };
  return { hit: box.data, fresh: Date.now() < box.expiresAt };
}

function setCached<T>(key: string, data: T, ttlMs: number) {
  if (memCache.size > 600) {
    const firstKey = memCache.keys().next().value;
    if (firstKey) memCache.delete(firstKey);
  }
  memCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

export async function queryAniList<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const reqKey = JSON.stringify({ query, variables: variables ?? null });
  const pending = inflightQueries.get(reqKey) as Promise<T> | undefined;
  if (pending) return pending;

  const task = (async (): Promise<T> => {
    let lastError = 'AniList unavailable';

    for (let attempt = 0; attempt < 4; attempt++) {
      const waitWindow = (g.__loftAniCooldownUntil ?? 0) - Date.now();
      if (waitWindow > 50) {
        await new Promise((r) => setTimeout(r, Math.min(2500, waitWindow)));
      }

      let res: Response;
      try {
        res = await fetch(ANILIST_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ query, variables }),
          cache: 'no-store',
          signal: AbortSignal.timeout(8000)
        });
      } catch {
        lastError = 'network';
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
        continue;
      }

      if (res.status === 429 || res.status >= 500) {
        lastError = `AniList rate limit (${res.status})`;
        const retryHdr = Number(res.headers.get('retry-after') || '0');
        const waitMs =
          Number.isFinite(retryHdr) && retryHdr > 0
            ? Math.min(4500, Math.max(1000, retryHdr * 1000))
            : Math.min(4000, 1000 * (attempt + 1) + Math.floor(Math.random() * 300));
        g.__loftAniCooldownUntil = Date.now() + waitMs;
        await new Promise((r) => setTimeout(r, waitMs));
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

function currentSeason() {
  const d = new Date();
  const seasons = ['WINTER', 'SPRING', 'SUMMER', 'FALL'] as const;
  return { season: seasons[Math.floor(d.getMonth() / 3)], year: d.getFullYear() };
}

function currentUtcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function getHomeData(): Promise<HomeData> {
  const { season, year } = currentSeason();
  const nsfw = (await adultVar()) === null ? 'nsfw' : 'sfw';
  const dayKey = currentUtcDayKey();
  const cacheKey = `home:${dayKey}:${nsfw}:${season}:${year}`;
  const { hit, fresh } = getCached<HomeData>(cacheKey);
  if (hit && fresh) return hit;

  try {
    const d = await queryAniList<{
      trending?: { media?: Media[] };
      season?: { media?: Media[] };
      airing?: { media?: Media[] };
      top?: { media?: Media[] };
      movies?: { media?: Media[] };
      upcoming?: { media?: Media[] };
      classics?: { media?: Media[] };
    }>(HOME_QUERY.replace(/__ADULT__/g, (await adultClause())), { season, year });

    const data: HomeData = {
      trending: d.trending?.media ?? [],
      season: d.season?.media ?? [],
      airing: d.airing?.media ?? [],
      top: d.top?.media ?? [],
      movies: d.movies?.media ?? [],
      upcoming: d.upcoming?.media ?? [],
      classics: d.classics?.media ?? []
    };
    setCached(cacheKey, data, 15 * 60 * 1000);
    return data;
  } catch (err) {
    if (hit) return hit;
    throw err;
  }
}

export function getDailySpotlight(data: HomeData, count = 6): Media[] {
  const poolMap = new Map<number, Media>();
  for (const list of [data.airing, data.trending, data.season]) {
    for (const m of list) {
      if (!poolMap.has(m.id)) poolMap.set(m.id, m);
    }
  }
  const all = Array.from(poolMap.values());
  if (!all.length) return [];

  const rich = all.filter((m) => Boolean(m.bannerImage) && (m.averageScore ?? 0) >= 65);
  const candidates = rich.length >= count ? rich : all.filter((m) => Boolean(m.bannerImage));
  const list = candidates.length >= 3 ? candidates : all;

  const dayIndex = Math.floor(Date.now() / 86_400_000);
  const picked: Media[] = [];
  const used = new Set<number>();
  const step = Math.max(1, Math.floor(list.length / count));

  for (let i = 0; i < count && picked.length < list.length; i++) {
    let idx = (dayIndex * 3 + i * step) % list.length;
    let guard = 0;
    while (used.has(list[idx].id) && guard < list.length) {
      idx = (idx + 1) % list.length;
      guard++;
    }
    const item = list[idx];
    if (!used.has(item.id)) {
      used.add(item.id);
      picked.push(item);
    }
  }
  return picked;
}

export function titleOf(m: Pick<Media, 'title'>, locale: string): string {
  void locale;
  return m.title.english || m.title.romaji || m.title.native || 'Untitled';
}

export function coverOf(m: Pick<Media, 'coverImage' | 'bannerImage'>): string {
  const candidates = [m.coverImage?.extraLarge, m.coverImage?.large, m.bannerImage];
  for (const c of candidates) {
    if (!c) continue;
    const cleaned = c.trim();
    if (cleaned && !cleaned.endsWith('/default.jpg')) return cleaned;
  }
  return '';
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

  const cacheKey = `art-v2:${anilistId}`;
  const { hit, fresh } = getCached<{ poster: string | null; fanart: string | null }>(cacheKey);
  if (hit && fresh) {
    return {
      poster: hit.poster || baseCover,
      fanart: hit.fanart || baseBanner
    };
  }

  let poster: string | null = null;
  let fanart: string | null = null;
  let kitsuId: number | null = null;

  const good = (u?: string | null) =>
    Boolean(u && u.startsWith('https://') && !u.includes('/banners/blank/') && !u.endsWith('/default.jpg'));

  try {
    const res = await fetch(`https://api.ani.zip/mappings?anilist_id=${anilistId}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(2500)
    });
    if (res.ok) {
      const json = (await res.json()) as {
        mappings?: { kitsu_id?: number };
        images?: Array<{ coverType?: string; url?: string }>;
      };
      kitsuId = typeof json.mappings?.kitsu_id === 'number' ? json.mappings.kitsu_id : null;
      const imgs = Array.isArray(json.images) ? json.images : [];
      poster = imgs.find((i) => i.coverType === 'Poster' && good(i.url))?.url || null;
      fanart =
        imgs.find((i) => i.coverType === 'Fanart' && good(i.url))?.url ||
        imgs.find((i) => i.coverType === 'Banner' && good(i.url))?.url ||
        null;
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
      const kr = await fetch(kitsuUrl, {
        headers: { Accept: 'application/vnd.api+json', 'User-Agent': 'AnimeLoft/1.0' },
        cache: 'no-store',
        signal: AbortSignal.timeout(2500)
      });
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
          if (!poster && good(kPoster)) poster = kPoster!;
          if (!fanart && good(kBanner)) fanart = kBanner!;
        }
      }
    } catch {
      // ignore Kitsu fallback failure
    }
  }

  setCached(cacheKey, { poster, fanart }, 12 * 60 * 60 * 1000);
  return {
    poster: poster || baseCover,
    fanart: fanart || baseBanner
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
  status?: string | null;
  minScore?: number | null;
  length?: string | null;
  sort?: string;
  adultOnly?: boolean;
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

export async function getBrowse(vars: BrowseVars): Promise<BrowseResult> {
  const clause = (await adultClause());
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
  const cleanTag = allowAdult && vars.adultOnly ? sanitizeAdultTag(vars.tag) : null;
  const validYear =
    typeof vars.year === 'number' && Number.isInteger(vars.year) && vars.year >= 1950 && vars.year <= 2100
      ? vars.year
      : null;

  const normalizedVars: BrowseVars = {
    ...vars,
    page: Math.max(1, vars.page ?? 1),
    format: cleanFormat,
    season: cleanSeason,
    status: cleanStatus,
    minScore: cleanMinScore,
    length: cleanLength,
    sort: cleanSort,
    tag: cleanTag,
    year: validYear
  };

  const nsfw = clause ? 'sfw' : 'nsfw';
  const cacheKey = `browse:${nsfw}:${JSON.stringify(normalizedVars)}`;
  const { hit, fresh } = getCached<BrowseResult>(cacheKey);
  if (hit && fresh) return hit;

  // Enforce strict +18 safety: never expose adultOnly, Hentai, or adult tags unless +18 is active
  if (!allowAdult && (normalizedVars.adultOnly || normalizedVars.genre === 'Hentai' || vars.tag)) {
    return { media: [], hasNext: false, total: 0 };
  }

  if (normalizedVars.studio && Number.isInteger(normalizedVars.studio) && normalizedVars.studio > 0) {
    const tagField = cleanTag ? 'tags { name }' : '';
    const studioQuery = `query($studioId: Int, $page: Int) {
      Studio(id: $studioId) {
        id name
        media(page: $page, perPage: 50, sort: [${cleanSort}]) {
          pageInfo { hasNextPage total }
          nodes { ${MEDIA_FIELDS} type season ${tagField} }
        }
      }
    }`;
    try {
      const d = await queryAniList<{
        Studio: {
          media: {
            pageInfo: { hasNextPage: boolean; total: number };
            nodes: (Media & { type?: string; season?: string | null; tags?: { name: string }[] })[];
          };
        } | null;
      }>(studioQuery, { studioId: normalizedVars.studio, page: normalizedVars.page });

      const seen = new Set<number>();
      const filtered = (d.Studio?.media?.nodes ?? []).filter((m) => {
        if (!m || m.type !== 'ANIME') return false;
        if (!allowAdult && m.isAdult) return false;
        if (normalizedVars.adultOnly && !m.isAdult) return false;
        if (seen.has(m.id)) return false;
        seen.add(m.id);
        if (cleanFormat && m.format !== cleanFormat) return false;
        if (cleanStatus && m.status !== cleanStatus) return false;
        if (cleanMinScore && (m.averageScore ?? 0) < cleanMinScore) return false;
        if (cleanLength && !matchesLength(m.episodes, cleanLength)) return false;
        if (validYear && m.seasonYear !== validYear) return false;
        if (cleanSeason && m.season !== cleanSeason) return false;
        if (normalizedVars.genre && !m.genres?.includes(normalizedVars.genre)) return false;
        if (cleanTag && !(m.tags ?? []).some((t) => t.name === cleanTag)) return false;
        return true;
      });
      const result: BrowseResult = {
        media: filtered,
        hasNext: Boolean(d.Studio?.media?.pageInfo?.hasNextPage),
        total: d.Studio?.media?.pageInfo?.total ?? filtered.length
      };
      setCached(cacheKey, result, 10 * 60 * 1000);
      return result;
    } catch (err) {
      if (hit) return hit;
      throw err;
    }
  }

  // Dedicated PT-BR Dub catalog filter via curated confirmed PT-BR dubbed AniList IDs
  if (vars.audio === 'pt-dub') {
    const ptPage = Math.max(1, vars.page ?? 1);
    if (ptPage > 1 || vars.adultOnly) {
      return { media: [], hasNext: false, total: 0 };
    }
    try {
      const ptArgs: string[] = ['type: ANIME', 'id_in: $ids', `sort: [${cleanSort}]`];
      if (cleanSeason) ptArgs.push(`season: ${cleanSeason}`);
      if (validYear) ptArgs.push(`seasonYear: ${validYear}`);
      if (cleanFormat) ptArgs.push(`format: ${cleanFormat}`);
      if (cleanStatus) ptArgs.push(`status: ${cleanStatus}`);
      if (cleanMinScore) ptArgs.push(`averageScore_greater: ${cleanMinScore - 1}`);
      if (normalizedVars.genre) ptArgs.push(`genre: ${JSON.stringify(normalizedVars.genre)}`);
      if (clause) ptArgs.push(clause);

      const d = await queryAniList<{ Page: { media: Media[] } }>(
        `query($ids: [Int]) {
          Page(page: 1, perPage: 50) {
            media(${ptArgs.join(', ')}) { ${MEDIA_FIELDS} }
          }
        }`,
        { ids: PT_BR_DUB_IDS }
      );
      const filtered = (d.Page?.media ?? []).filter((m) => matchesLength(m.episodes, cleanLength));
      const result: BrowseResult = {
        media: filtered,
        hasNext: false,
        total: filtered.length
      };
      setCached(cacheKey, result, 10 * 60 * 1000);
      return result;
    } catch (err) {
      if (hit) return hit;
      throw err;
    }
  }

  // Audio availability filter (Subbed / Dubbed) via AllAnime AniList-mapped index
  if (vars.audio === 'dub' || vars.audio === 'sub') {
    try {
      const aaPage = Math.max(1, vars.page ?? 1);
      const aaSort =
        vars.sort === 'SCORE_DESC' || vars.sort === 'TRENDING_DESC' ? 'Top' : 'Popular';
      const aaRes = await fetch('https://api.allanime.day/api', {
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
              allowAdult: allowAdult && Boolean(vars.adultOnly),
              allowUnknown: false,
              sortBy: aaSort,
              ...(vars.year ? { year: vars.year } : {}),
              ...(vars.genre ? { genres: [vars.genre] } : {})
            },
            limit: 42,
            page: aaPage,
            translationType: vars.audio
          }
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(4500)
      });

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
            const count = vars.audio === 'dub' ? e.availableEpisodes?.dub : e.availableEpisodes?.sub;
            return typeof count === 'number' && count > 0;
          })
          .map((e) => Number(e.aniListId))
          .filter((id) => Number.isInteger(id) && id > 0);

        // Verified multi-lang dubbed catalog highlights (PT-BR + EN + IT) mixed cleanly into Page 1 Dub Browse
        const MULTI_DUB_PRIORITY_IDS =
          vars.audio === 'dub' && aaPage === 1 && !vars.year && !vars.season
            ? PT_BR_DUB_IDS.slice(0, 18)
            : [];

        const ids = Array.from(new Set([...MULTI_DUB_PRIORITY_IDS, ...rawAaIds])).slice(0, 44);

        if (ids.length > 0) {
          const extraArgs: string[] = ['type: ANIME', 'id_in: $ids'];
          if (vars.season) extraArgs.push(`season: ${vars.season}`);
          if (vars.year) extraArgs.push(`seasonYear: ${vars.year}`);
          if (vars.format) extraArgs.push(`format: ${vars.format}`);
          if (cleanStatus) extraArgs.push(`status: ${cleanStatus}`);
          if (cleanMinScore) extraArgs.push(`averageScore_greater: ${cleanMinScore - 1}`);
          if (vars.genre) extraArgs.push(`genre: ${JSON.stringify(vars.genre)}`);
          if (clause) extraArgs.push(clause);
          else if (vars.adultOnly) extraArgs.push('isAdult: true');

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
            .filter((m): m is Media => Boolean(m && matchesLength(m.episodes, cleanLength)));
          if (vars.sort === 'SCORE_DESC') {
            media = [...media].sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0));
          } else if (vars.sort === 'START_DATE_DESC') {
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
  if (normalizedVars.genre) args.push(`genre: ${JSON.stringify(normalizedVars.genre)}`);
  if (cleanTag) args.push(`tag: ${JSON.stringify(cleanTag)}`);
  if (normalizedVars.search) args.push('search: $search');
  args.push(`sort: [${cleanSort}]`);
  if (clause) {
    args.push(clause);
  } else if (normalizedVars.adultOnly) {
    args.push('isAdult: true');
  }

  const query = `query($page: Int${normalizedVars.search ? ', $search: String' : ''}) {
    Page(page: $page, perPage: 30) {
      pageInfo { hasNextPage total }
      media(${args.join(', ')}) { ${MEDIA_FIELDS} }
    }
  }`;

  try {
    const d = await queryAniList<{
      Page: { pageInfo: { hasNextPage: boolean; total: number }; media: Media[] };
    }>(query, {
      page: normalizedVars.page,
      ...(normalizedVars.search ? { search: normalizedVars.search } : {})
    });
    const result: BrowseResult = {
      media: d.Page.media ?? [],
      hasNext: d.Page.pageInfo.hasNextPage,
      total: d.Page.pageInfo.total
    };
    setCached(cacheKey, result, 10 * 60 * 1000);
    return result;
  } catch (err) {
    if (hit) return hit;
    throw err;
  }
}

const ALL_ANILIST_GENRES = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Ecchi',
  'Fantasy',
  'Hentai',
  'Horror',
  'Mahou Shoujo',
  'Mecha',
  'Music',
  'Mystery',
  'Psychological',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
  'Thriller'
];

export async function getGenres(): Promise<string[]> {
  const allowAdult = (await adultVar()) !== false;
  return allowAdult ? ALL_ANILIST_GENRES : ALL_ANILIST_GENRES.filter((g) => g !== 'Hentai');
}

/* --------------------------------- Search --------------------------------- */

const SEARCH_QUERY = `query($q: String) {
  Page(perPage: 40) {
    media(type: ANIME, search: $q, sort: SEARCH_MATCH, __ADULT__) { ${MEDIA_FIELDS} }
  }
}`;

export async function getSearch(q: string): Promise<Media[]> {
  const trimmed = q.trim();
  if (!trimmed) return [];
  const clause = (await adultClause());
  const nsfw = clause ? 'sfw' : 'nsfw';
  const cacheKey = `search:${nsfw}:${trimmed.toLowerCase()}`;
  const { hit, fresh } = getCached<Media[]>(cacheKey);
  if (hit && fresh) return hit;

  try {
    const d = await queryAniList<{ Page: { media: Media[] } }>(
      SEARCH_QUERY.replace(/__ADULT__/g, clause),
      { q: trimmed }
    );
    const list = d.Page.media ?? [];
    setCached(cacheKey, list, 60 * 1000);
    return list;
  } catch (err) {
    if (hit) return hit;
    throw err;
  }
}

/* --------------------------------- Detail --------------------------------- */

const DETAIL_QUERY = `query($id: Int) {
  Media(id: $id, type: ANIME) {
    ${MEDIA_FIELDS}
    description(asHtml: false)
    duration
    season
    studios(isMain: true) { nodes { id name } }
    trailer { id site }
    nextAiringEpisode { airingAt episode }
    streamingEpisodes { title thumbnail url site }
    staff(sort: [RELEVANCE, ID], perPage: 6) {
      edges {
        role
        node {
          id
          name { full }
          image { large medium }
        }
      }
    }
    characters(sort: [ROLE, RELEVANCE, ID], perPage: 12) {
      edges {
        role
        node {
          id
          name { full }
          image { large medium }
        }
        jpVAs: voiceActors(language: JAPANESE, sort: RELEVANCE) {
          id
          name { full }
          image { large medium }
        }
        enVAs: voiceActors(language: ENGLISH, sort: RELEVANCE) {
          id
          name { full }
          image { large medium }
        }
        ptVAs: voiceActors(language: PORTUGUESE, sort: RELEVANCE) { id }
        esVAs: voiceActors(language: SPANISH, sort: RELEVANCE) { id }
        frVAs: voiceActors(language: FRENCH, sort: RELEVANCE) { id }
        deVAs: voiceActors(language: GERMAN, sort: RELEVANCE) { id }
        itVAs: voiceActors(language: ITALIAN, sort: RELEVANCE) { id }
        koVAs: voiceActors(language: KOREAN, sort: RELEVANCE) { id }
      }
    }
    relations {
      edges {
        relationType(version: 2)
        node {
          ${MEDIA_FIELDS}
          type
        }
      }
    }
    recommendations(perPage: 12, sort: RATING_DESC) {
      nodes {
        mediaRecommendation {
          ${MEDIA_FIELDS}
        }
      }
    }
  }
}`;

export interface StreamingEpisodeInfo {
  title: string | null;
  thumbnail: string | null;
  url: string | null;
  site: string | null;
}

export interface MediaRelationEdge {
  relationType: string | null;
  node: (Media & { type?: string | null }) | null;
}

export interface StaffEdge {
  role: string | null;
  node: {
    id: number;
    name: { full: string };
    image: { large?: string | null; medium?: string | null } | null;
  } | null;
}

export interface VoiceActorPerson {
  id: number;
  name: { full: string };
  image: { large?: string | null; medium?: string | null } | null;
}

export interface CharacterEdge {
  role: string | null;
  node: {
    id: number;
    name: { full: string };
    image: { large?: string | null; medium?: string | null } | null;
  } | null;
  jpVAs: VoiceActorPerson[];
  enVAs: VoiceActorPerson[];
  ptVAs?: Array<{ id: number }>;
  esVAs?: Array<{ id: number }>;
  frVAs?: Array<{ id: number }>;
  deVAs?: Array<{ id: number }>;
  itVAs?: Array<{ id: number }>;
  koVAs?: Array<{ id: number }>;
}

export type MediaDetail = Media & {
  description: string | null;
  duration: number | null;
  season: string | null;
  studios: { nodes: { id?: number; name: string }[] } | null;
  trailer: { id: string; site: string } | null;
  nextAiringEpisode?: { airingAt: number; episode: number } | null;
  streamingEpisodes?: StreamingEpisodeInfo[] | null;
  staff?: { edges: StaffEdge[] } | null;
  characters?: { edges: CharacterEdge[] } | null;
  officialDubLangs?: string[];
  relations?: {
    edges: MediaRelationEdge[];
  } | null;
  recommendations?: {
    nodes: { mediaRecommendation: Media | null }[];
  } | null;
};

export function extractOfficialDubLangs(characters?: { edges?: CharacterEdge[] | null } | null): string[] {
  const edges = characters?.edges || [];
  const langs: string[] = [];
  if (edges.some((e) => (e.ptVAs?.length || 0) > 0)) langs.push('pt');
  if (edges.some((e) => (e.enVAs?.length || 0) > 0)) langs.push('en');
  if (edges.some((e) => (e.esVAs?.length || 0) > 0)) langs.push('es');
  if (edges.some((e) => (e.frVAs?.length || 0) > 0)) langs.push('fr');
  if (edges.some((e) => (e.deVAs?.length || 0) > 0)) langs.push('de');
  if (edges.some((e) => (e.itVAs?.length || 0) > 0)) langs.push('it');
  if (edges.some((e) => (e.koVAs?.length || 0) > 0)) langs.push('ko');
  return langs;
}

export async function getMedia(id: number): Promise<MediaDetail | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const cacheKey = `media-v2:${id}`;
  const { hit, fresh } = getCached<MediaDetail | null>(cacheKey);
  if (hit && fresh) return hit;

  try {
    const d = await queryAniList<{ Media: MediaDetail | null }>(DETAIL_QUERY, { id });
    const media = d.Media ?? null;
    if (media) {
      media.officialDubLangs = extractOfficialDubLangs(media.characters);
      setCached(cacheKey, media, 15 * 60 * 1000);
    }
    return media;
  } catch {
    return hit ?? null;
  }
}

/* ----------------------------- Weekly Schedule ----------------------------- */

export interface ScheduleEntry {
  id: number;
  episode: number;
  airingAt: number;
  media: Media;
}

const SCHEDULE_QUERY = `query($start: Int, $end: Int, $page: Int) {
  Page(page: $page, perPage: 50) {
    airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
      id
      episode
      airingAt
      media {
        ${MEDIA_FIELDS}
      }
    }
  }
}`;

export async function getWeeklySchedule(): Promise<ScheduleEntry[]> {
  const allowAdult = (await adultVar()) !== false;
  const nowSec = Math.floor(Date.now() / 1000);
  // Align window to 10-minute bucket so cache hits consistently
  const start = Math.floor(nowSec / 600) * 600 - 12 * 3600;
  const end = start + 7 * 24 * 3600 + 12 * 3600;
  const cacheKey = `schedule:${allowAdult ? 'nsfw' : 'sfw'}:${Math.floor(nowSec / 600)}`;
  const { hit, fresh } = getCached<ScheduleEntry[]>(cacheKey);
  if (hit && fresh) return hit;

  try {
    const [p1, p2] = await Promise.all([
      queryAniList<{ Page: { airingSchedules: (ScheduleEntry | null)[] } }>(SCHEDULE_QUERY, { start, end, page: 1 }),
      queryAniList<{ Page: { airingSchedules: (ScheduleEntry | null)[] } }>(SCHEDULE_QUERY, { start, end, page: 2 })
    ]);
    const combined = [...(p1.Page?.airingSchedules ?? []), ...(p2.Page?.airingSchedules ?? [])].filter(
      (item): item is ScheduleEntry =>
        Boolean(item && item.media && (allowAdult || !item.media.isAdult))
    );
    setCached(cacheKey, combined, 10 * 60 * 1000);
    return combined;
  } catch {
    return hit ?? [];
  }
}

/* ----------------------------- Manga & Manhwa ----------------------------- */

export interface MangaMedia {
  id: number;
  idMal?: number | null;
  title: { romaji: string; english: string | null; native: string | null };
  synonyms?: string[];
  coverImage: { extraLarge: string; large: string; color: string | null };
  bannerImage: string | null;
  format: string | null;
  status: string | null;
  chapters: number | null;
  volumes: number | null;
  averageScore: number | null;
  countryOfOrigin: string | null;
  genres: string[];
  isAdult: boolean;
  description?: string | null;
  startDate?: { year: number | null } | null;
}

const MANGA_FIELDS = `
  id idMal
  title { romaji english native }
  synonyms
  coverImage { extraLarge large color }
  bannerImage format status chapters volumes averageScore countryOfOrigin genres isAdult
  startDate { year }
`;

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
}

export async function getMangaBrowse(vars: MangaBrowseVars): Promise<{
  media: MangaMedia[];
  hasNext: boolean;
  total: number;
}> {
  const clause = (await adultClause());
  const allowAdult = clause === '';
  if (!allowAdult && (vars.adultOnly || vars.genre === 'Hentai' || vars.tag)) {
    return { media: [], hasNext: false, total: 0 };
  }

  const cleanLang = vars.lang?.trim().toLowerCase() || '';
  const cleanFormat = vars.format && ALLOWED_MANGA_FORMATS.has(vars.format) ? vars.format : null;
  const cleanSort = vars.sort && ALLOWED_SORTS.has(vars.sort) ? vars.sort : 'POPULARITY_DESC';
  const cleanTag = allowAdult && vars.adultOnly ? sanitizeAdultTag(vars.tag) : null;
  const yearNum = vars.year ? Number(vars.year) : 0;
  const validYear = Number.isInteger(yearNum) && yearNum >= 1950 && yearNum <= 2100 ? yearNum : 0;
  const cleanStatus =
    vars.status && ['RELEASING', 'FINISHED', 'HIATUS', 'NOT_YET_RELEASED'].includes(vars.status)
      ? vars.status
      : null;

  const normalizedVars: MangaBrowseVars = {
    ...vars,
    page: Math.max(1, vars.page ?? 1),
    format: cleanFormat,
    tag: cleanTag,
    sort: cleanSort,
    status: cleanStatus
  };

  const nsfw = clause ? 'sfw' : 'nsfw';
  const cacheKey = `manga:${nsfw}:${JSON.stringify(normalizedVars)}`;
  const { hit, fresh } = getCached<{ media: MangaMedia[]; hasNext: boolean; total: number }>(cacheKey);
  if (hit && fresh) return hit;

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
      mdParams.append('contentRating[]', 'safe');
      mdParams.append('contentRating[]', 'suggestive');
      if (allowAdult) {
        mdParams.append('contentRating[]', 'erotica');
        if (normalizedVars.adultOnly) mdParams.append('contentRating[]', 'pornographic');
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

      const mdRes = await fetch(`https://api.mangadex.org/manga?${mdParams.toString()}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/1.0' },
        cache: 'no-store',
        signal: AbortSignal.timeout(5500)
      });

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
        if (normalizedVars.genre) extraArgs.push(`genre: ${JSON.stringify(normalizedVars.genre)}`);
        if (cleanTag) extraArgs.push(`tag: ${JSON.stringify(cleanTag)}`);
        if (validYear) {
          extraArgs.push(`startDate_greater: ${validYear}0000`);
          extraArgs.push(`startDate_lesser: ${validYear}9999`);
        }
        if (cleanStatus) extraArgs.push(`status: ${cleanStatus}`);
        if (clause) extraArgs.push(clause);
        else if (normalizedVars.adultOnly) extraArgs.push('isAdult: true');

        const alQuery = `query($ids: [Int]) {
          Page(page: 1, perPage: 40) {
            media(${extraArgs.join(', ')}) { ${MANGA_FIELDS} }
          }
        }`;
        const alData = await queryAniList<{ Page: { media: MangaMedia[] } }>(alQuery, { ids: orderedIds });
        const byId = new Map((alData.Page?.media || []).map((m) => [m.id, m]));
        const media = orderedIds.map((id) => byId.get(id)).filter((m): m is MangaMedia => Boolean(m));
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
  if (normalizedVars.genre) args.push(`genre: ${JSON.stringify(normalizedVars.genre)}`);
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
  else if (normalizedVars.adultOnly) args.push('isAdult: true');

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
    const res = {
      media: d.Page.media ?? [],
      hasNext: d.Page.pageInfo.hasNextPage,
      total: d.Page.pageInfo.total
    };
    setCached(cacheKey, res, 10 * 60 * 1000);
    return res;
  } catch (err) {
    if (hit) return hit;
    throw err;
  }
}

export interface MangaStaffEdge {
  role: string | null;
  node: {
    id: number;
    name: { full: string | null } | null;
    image?: { large?: string | null; medium?: string | null } | null;
    staffMedia?: { nodes?: (MangaMedia | null)[] | null } | null;
  } | null;
}

export interface MangaRelationEdge {
  relationType: string | null;
  node: (MangaMedia & { type?: 'ANIME' | 'MANGA' | null }) | null;
}

export interface MangaDetail extends MangaMedia {
  staff?: { edges?: (MangaStaffEdge | null)[] | null } | null;
  relations?: { edges?: (MangaRelationEdge | null)[] | null } | null;
  recommendations?: { nodes: { mediaRecommendation: MangaMedia | null }[] } | null;
}

export async function getMangaDetail(id: number): Promise<MangaDetail | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const allowAdult = (await serverAdultEnabled());
  const cacheKey = `manga-detail-v2:${id}`;
  const { hit, fresh } = getCached<MangaDetail | null>(cacheKey);
  if (hit && fresh) {
    if (hit.isAdult && !allowAdult) return null;
    return filterMangaDetailAdult(hit, allowAdult);
  }

  try {
    const d = await queryAniList<{ Media: MangaDetail | null }>(
      `query($id: Int) {
        Media(id: $id, type: MANGA) {
          ${MANGA_FIELDS}
          description(asHtml: false)
          staff(sort: [RELEVANCE, ID], perPage: 6) {
            edges {
              role
              node {
                id
                name { full }
                image { large medium }
                staffMedia(type: MANGA, sort: [POPULARITY_DESC], perPage: 10) {
                  nodes { ${MANGA_FIELDS} }
                }
              }
            }
          }
          relations {
            edges {
              relationType(version: 2)
              node {
                ${MANGA_FIELDS}
                type
              }
            }
          }
          recommendations(perPage: 10, sort: RATING_DESC) {
            nodes {
              mediaRecommendation { ${MANGA_FIELDS} }
            }
          }
        }
      }`,
      { id }
    );
    const m = d.Media ?? null;
    if (m) setCached(cacheKey, m, 15 * 60 * 1000);
    if (m?.isAdult && !allowAdult) return null;
    return m ? filterMangaDetailAdult(m, allowAdult) : null;
  } catch {
    return hit && (allowAdult || !hit.isAdult) ? filterMangaDetailAdult(hit, allowAdult) : null;
  }
}

function filterMangaDetailAdult(detail: MangaDetail, allowAdult: boolean): MangaDetail {
  if (allowAdult) return detail;
  return {
    ...detail,
    staff: detail.staff?.edges
      ? {
          edges: detail.staff.edges.map((edge) =>
            edge?.node?.staffMedia?.nodes
              ? {
                  ...edge,
                  node: {
                    ...edge.node,
                    staffMedia: {
                      nodes: edge.node.staffMedia.nodes.filter((w) => w && !w.isAdult)
                    }
                  }
                }
              : edge
          )
        }
      : detail.staff,
    relations: detail.relations?.edges
      ? {
          edges: detail.relations.edges.filter((edge) => edge?.node && !edge.node.isAdult)
        }
      : detail.relations,
    recommendations: detail.recommendations?.nodes
      ? {
          nodes: detail.recommendations.nodes.filter(
            (n) => n?.mediaRecommendation && !n.mediaRecommendation.isAdult
          )
        }
      : detail.recommendations
  };
}

export interface StaffCharacterEdge {
  role: string | null;
  node: {
    id: number;
    name: { full: string | null; native?: string | null } | null;
    image?: { large?: string | null; medium?: string | null } | null;
  } | null;
  media?: (Media | null)[] | null;
}

export interface StaffMediaEdge {
  staffRole: string | null;
  node: (Media & { type?: 'ANIME' | 'MANGA' | null }) | null;
}

export interface StaffPerson {
  id: number;
  name: { full: string | null; native?: string | null; alternative?: (string | null)[] | null } | null;
  image?: { large?: string | null; medium?: string | null } | null;
  description?: string | null;
  primaryOccupations?: (string | null)[] | null;
  gender?: string | null;
  age?: number | null;
  homeTown?: string | null;
  favourites?: number | null;
  yearsActive?: (number | null)[] | null;
  characters?: { edges?: (StaffCharacterEdge | null)[] | null } | null;
  staffMedia?: { edges?: (StaffMediaEdge | null)[] | null } | null;
}

type FilteredCharacterEdge = Omit<StaffCharacterEdge, 'media'> & {
  media: (Media | null)[];
};

function filterStaffAdult(staff: StaffPerson, allowAdult: boolean): StaffPerson {
  if (allowAdult) return staff;
  return {
    ...staff,
    characters: staff.characters?.edges
      ? {
          edges: staff.characters.edges
            .map((edge): FilteredCharacterEdge | null => {
              if (!edge) return null;
              const safeMedia = (edge.media || []).filter((m) => m && !m.isAdult);
              if ((edge.media?.length || 0) > 0 && safeMedia.length === 0) return null;
              return { ...edge, media: safeMedia };
            })
            .filter((e): e is FilteredCharacterEdge => e !== null)
        }
      : staff.characters,
    staffMedia: staff.staffMedia?.edges
      ? {
          edges: staff.staffMedia.edges.filter((edge) => edge?.node && !edge.node.isAdult)
        }
      : staff.staffMedia
  };
}
export async function getStaffPerson(id: number): Promise<StaffPerson | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const allowAdult = (await serverAdultEnabled());
  const cacheKey = `staff-v1:${id}`;
  const { hit, fresh } = getCached<StaffPerson | null>(cacheKey);
  if (hit && fresh) return filterStaffAdult(hit, allowAdult);

  try {
    const d = await queryAniList<{ Staff: StaffPerson | null }>(
      `query($id: Int) {
        Staff(id: $id) {
          id
          name { full native alternative }
          image { large medium }
          description(asHtml: false)
          primaryOccupations
          gender
          age
          homeTown
          favourites
          yearsActive
          characters(sort: [FAVOURITES_DESC, ROLE], perPage: 24) {
            edges {
              role
              node {
                id
                name { full native }
                image { large medium }
              }
              media {
                ${MEDIA_FIELDS}
              }
            }
          }
          staffMedia(sort: [POPULARITY_DESC], perPage: 24) {
            edges {
              staffRole
              node {
                ${MEDIA_FIELDS}
                type
              }
            }
          }
        }
      }`,
      { id }
    );
    const s = d.Staff ?? null;
    if (s) setCached(cacheKey, s, 15 * 60 * 1000);
    return s ? filterStaffAdult(s, allowAdult) : null;
  } catch {
    return hit ? filterStaffAdult(hit, allowAdult) : null;
  }
}
