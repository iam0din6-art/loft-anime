import { cookies } from 'next/headers';

export const ANILIST_API = 'https://graphql.anilist.co';

function adultVar(): boolean | null {
  try {
    return cookies().get('loft_nsfw')?.value === '1' ? null : false;
  } catch {
    return false;
  }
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

export const POPULAR_STUDIOS: { id: number; name: string }[] = [
  { id: 569, name: 'MAPPA' },
  { id: 43, name: 'ufotable' },
  { id: 2, name: 'Kyoto Animation' },
  { id: 11, name: 'MADHOUSE' },
  { id: 4, name: 'Bones' },
  { id: 858, name: 'Wit Studio' },
  { id: 561, name: 'A-1 Pictures' },
  { id: 21, name: 'Studio Ghibli' },
  { id: 6222, name: 'CloverWorks' },
  { id: 803, name: 'TRIGGER' },
  { id: 10, name: 'Production I.G' },
  { id: 44, name: 'Shaft' },
  { id: 287, name: 'david production' },
  { id: 14, name: 'Sunrise' },
  { id: 6145, name: 'Science SARU' },
  { id: 18, name: 'Toei Animation' }
];

const HOME_QUERY = `query($season: MediaSeason, $year: Int) {
  trending: Page(perPage: 20) { media(type: ANIME, sort: TRENDING_DESC __ADULT__) { ${MEDIA_FIELDS} description(asHtml: false) } }
  season: Page(perPage: 20) { media(type: ANIME, season: $season, seasonYear: $year, sort: POPULARITY_DESC __ADULT__) { ${MEDIA_FIELDS} } }
  airing: Page(perPage: 20) { media(type: ANIME, status: RELEASING, sort: [TRENDING_DESC, POPULARITY_DESC], __ADULT__) { ${MEDIA_FIELDS} } }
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
};
const memCache = g.__loftAniCache ?? (g.__loftAniCache = new Map<string, CacheBox<unknown>>());

function getCached<T>(key: string): { hit: T | null; fresh: boolean } {
  const box = memCache.get(key) as CacheBox<T> | undefined;
  if (!box) return { hit: null, fresh: false };
  return { hit: box.data, fresh: Date.now() < box.expiresAt };
}

function setCached<T>(key: string, data: T, ttlMs: number) {
  if (memCache.size > 200) {
    const firstKey = memCache.keys().next().value;
    if (firstKey) memCache.delete(firstKey);
  }
  memCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

async function queryAniList<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  let lastError = 'AniList unavailable';

  for (let attempt = 0; attempt < 2; attempt++) {
    let res: Response;
    try {
      res = await fetch(ANILIST_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables }),
        cache: 'no-store',
        signal: AbortSignal.timeout(7000)
      });
    } catch {
      lastError = 'network';
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      continue;
    }

    if (res.status === 429) {
      lastError = 'AniList rate limit (429)';
      await new Promise((r) => setTimeout(r, 900));
      continue;
    }
    if (!res.ok) throw new Error(`AniList ${res.status}`);

    const json = await res.json();
    if (json.errors) throw new Error(json.errors[0]?.message || 'AniList error');
    return json.data as T;
  }

  throw new Error(lastError);
}

// When +18 is on we must OMIT the isAdult argument entirely — passing null
// makes AniList return zero results.
function adultClause(): string {
  return adultVar() === false ? 'isAdult: false' : '';
}

function currentSeason() {
  const d = new Date();
  const seasons = ['WINTER', 'SPRING', 'SUMMER', 'FALL'] as const;
  return { season: seasons[Math.floor(d.getMonth() / 3)], year: d.getFullYear() };
}

export async function getHomeData(): Promise<HomeData> {
  const { season, year } = currentSeason();
  const nsfw = adultVar() === null ? 'nsfw' : 'sfw';
  const cacheKey = `home:${nsfw}:${season}:${year}`;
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
    }>(HOME_QUERY.replace(/__ADULT__/g, adultClause()), { season, year });

    const data: HomeData = {
      trending: d.trending?.media ?? [],
      season: d.season?.media ?? [],
      airing: d.airing?.media ?? [],
      top: d.top?.media ?? [],
      movies: d.movies?.media ?? [],
      upcoming: d.upcoming?.media ?? [],
      classics: d.classics?.media ?? []
    };
    setCached(cacheKey, data, 2 * 60 * 1000);
    return data;
  } catch (err) {
    if (hit) return hit;
    throw err;
  }
}

export function titleOf(m: Media, locale: string): string {
  void locale;
  return m.title.english || m.title.romaji || m.title.native || 'Untitled';
}

export function coverOf(m: Media): string {
  return m.coverImage.extraLarge || m.coverImage.large;
}

/* ----------------------------- Browse / filters ----------------------------- */

export interface BrowseVars {
  page?: number;
  season?: string | null;
  year?: number | null;
  format?: string | null;
  genre?: string | null;
  studio?: number | null;
  sort?: string;
}

export interface BrowseResult {
  media: Media[];
  hasNext: boolean;
  total: number;
}

export async function getBrowse(vars: BrowseVars): Promise<BrowseResult> {
  const clause = adultClause();
  const allowAdult = clause === '';
  const nsfw = clause ? 'sfw' : 'nsfw';
  const cacheKey = `browse:${nsfw}:${JSON.stringify(vars)}`;
  const { hit, fresh } = getCached<BrowseResult>(cacheKey);
  if (hit && fresh) return hit;

  if (vars.studio && Number.isInteger(vars.studio) && vars.studio > 0) {
    const sortArg = vars.sort || 'POPULARITY_DESC';
    const studioQuery = `query($studioId: Int, $page: Int) {
      Studio(id: $studioId) {
        id name
        media(page: $page, perPage: 40, sort: [${sortArg}]) {
          pageInfo { hasNextPage total }
          nodes { ${MEDIA_FIELDS} type season }
        }
      }
    }`;
    try {
      const d = await queryAniList<{
        Studio: {
          media: {
            pageInfo: { hasNextPage: boolean; total: number };
            nodes: (Media & { type?: string; season?: string | null })[];
          };
        } | null;
      }>(studioQuery, { studioId: vars.studio, page: vars.page ?? 1 });

      const seen = new Set<number>();
      const filtered = (d.Studio?.media?.nodes ?? []).filter((m) => {
        if (!m || m.type !== 'ANIME') return false;
        if (!allowAdult && m.isAdult) return false;
        if (seen.has(m.id)) return false;
        seen.add(m.id);
        if (vars.format && m.format !== vars.format) return false;
        if (vars.year && m.seasonYear !== vars.year) return false;
        if (vars.season && m.season !== vars.season) return false;
        if (vars.genre && !m.genres?.includes(vars.genre)) return false;
        return true;
      });
      const result: BrowseResult = {
        media: filtered,
        hasNext: Boolean(d.Studio?.media?.pageInfo?.hasNextPage),
        total: d.Studio?.media?.pageInfo?.total ?? filtered.length
      };
      setCached(cacheKey, result, 2 * 60 * 1000);
      return result;
    } catch (err) {
      if (hit) return hit;
      throw err;
    }
  }

  const args: string[] = ['type: ANIME'];
  if (vars.season) args.push(`season: ${vars.season}`);
  if (vars.year) args.push(`seasonYear: ${vars.year}`);
  if (vars.format) args.push(`format: ${vars.format}`);
  if (vars.genre) args.push(`genre: ${JSON.stringify(vars.genre)}`);
  args.push(`sort: [${vars.sort || 'POPULARITY_DESC'}]`);
  if (clause) args.push(clause);

  const query = `query($page: Int) {
    Page(page: $page, perPage: 30) {
      pageInfo { hasNextPage total }
      media(${args.join(', ')}) { ${MEDIA_FIELDS} }
    }
  }`;

  try {
    const d = await queryAniList<{
      Page: { pageInfo: { hasNextPage: boolean; total: number }; media: Media[] };
    }>(query, { page: vars.page ?? 1 });
    const result: BrowseResult = {
      media: d.Page.media ?? [],
      hasNext: d.Page.pageInfo.hasNextPage,
      total: d.Page.pageInfo.total
    };
    setCached(cacheKey, result, 2 * 60 * 1000);
    return result;
  } catch (err) {
    if (hit) return hit;
    throw err;
  }
}

const FALLBACK_GENRES = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Ecchi',
  'Fantasy',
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
  const allowAdult = adultVar() !== false;
  const cacheKey = `genres:${allowAdult ? 'nsfw' : 'sfw'}`;
  const { hit, fresh } = getCached<string[]>(cacheKey);
  if (hit && fresh) return hit;

  try {
    const d = await queryAniList<{ GenreCollection?: string[] }>('{ GenreCollection }');
    const list: string[] = d?.GenreCollection ?? FALLBACK_GENRES;
    const filtered = allowAdult ? list : list.filter((g) => g !== 'Hentai');
    setCached(cacheKey, filtered, 30 * 60 * 1000);
    return filtered;
  } catch {
    return hit || FALLBACK_GENRES;
  }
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
  const clause = adultClause();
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

export type MediaDetail = Media & {
  description: string | null;
  duration: number | null;
  season: string | null;
  studios: { nodes: { id?: number; name: string }[] } | null;
  trailer: { id: string; site: string } | null;
  nextAiringEpisode?: { airingAt: number; episode: number } | null;
  streamingEpisodes?: StreamingEpisodeInfo[] | null;
  relations?: {
    edges: MediaRelationEdge[];
  } | null;
  recommendations?: {
    nodes: { mediaRecommendation: Media | null }[];
  } | null;
};

export async function getMedia(id: number): Promise<MediaDetail | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const cacheKey = `media:${id}`;
  const { hit, fresh } = getCached<MediaDetail | null>(cacheKey);
  if (hit && fresh) return hit;

  try {
    const d = await queryAniList<{ Media: MediaDetail | null }>(DETAIL_QUERY, { id });
    const media = d.Media ?? null;
    if (media) setCached(cacheKey, media, 15 * 60 * 1000);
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
  const allowAdult = adultVar() !== false;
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