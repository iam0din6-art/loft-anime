import { fetchWithTimeout } from './edge-cache';
import { PT_BR_DUB_IDS } from './dubs';
import { matchesAdultModeAnime, resolveAdultMode, type AdultMode } from './hentai-filter';
import type {
  HomeData,
  MangaDetail,
  MangaMedia,
  Media,
  MediaDetail,
  ScheduleEntry,
  StreamingEpisodeInfo
} from './anilist-helpers';

export function readAdultCookieBrowser(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const ls = window.localStorage.getItem('loft_nsfw');
    if (ls === '0') return false;
    if (ls === '1') return true;
  } catch {
    /* ignore */
  }
  const parts = document.cookie.split(';').map((p) => p.trim());
  if (parts.includes('loft_nsfw=0')) return false;
  return parts.includes('loft_nsfw=1');
}

export function resolveEffectiveAdultBrowser(serverProp: boolean): boolean {
  if (typeof window === 'undefined') return serverProp;
  try {
    const ls = window.localStorage.getItem('loft_nsfw');
    if (ls === '0') return false;
    if (ls === '1') return true;
  } catch {
    /* ignore */
  }
  return serverProp || readAdultCookieBrowser();
}

/* -------------------------------------------------------------------------- */
/*  Shared Helpers & Safe Fetch                                               */
/* -------------------------------------------------------------------------- */

const ALLANIME_API = 'https://api.allanime.day/api';
const KITSU_API = 'https://kitsu.io/api/edge';
const MANGADEX_API = 'https://api.mangadex.org';
const ANIZIP_API = 'https://api.ani.zip';

function isServer(): boolean {
  return typeof window === 'undefined';
}

function cleanStr(s: unknown): string {
  return typeof s === 'string' ? s.trim() : '';
}

function stripTags(raw?: string | null): string {
  if (!raw) return '';
  return raw.replace(/<[^>]+>/g, '').replace(/\s+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function toIntOrNull(val: unknown): number | null {
  const n = Number(val);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function mapKitsuFormat(subtype?: string | null, type: 'anime' | 'manga' = 'anime'): string | null {
  const s = (subtype || '').toUpperCase();
  if (!s) return type === 'manga' ? 'MANGA' : 'TV';
  if (s === 'ONESHOT' || s === 'ONE_SHOT') return 'ONE_SHOT';
  if (s === 'DOUJIN') return 'MANGA';
  if (s === 'MANHWA' || s === 'MANHUA' || s === 'OEL') return 'MANGA';
  return s;
}

function mapKitsuStatus(status?: string | null): string | null {
  const s = (status || '').toLowerCase();
  if (s === 'current') return 'RELEASING';
  if (s === 'finished') return 'FINISHED';
  if (s === 'upcoming' || s === 'unreleased' || s === 'tba') return 'NOT_YET_RELEASED';
  return null;
}

function mapAllAnimeType(t?: string | null): string | null {
  const s = (t || '').toUpperCase();
  if (s === 'TV' || s === 'MOVIE' || s === 'OVA' || s === 'ONA' || s === 'SPECIAL') return s;
  if (s === 'TV_SHORT') return 'TV_SHORT';
  return 'TV';
}

/* -------------------------------------------------------------------------- */
/*  Kitsu Adapter (CORS * — works in Browser & Cloudflare Workers)            */
/* -------------------------------------------------------------------------- */

interface KitsuResource {
  id: string;
  type: 'anime' | 'manga' | 'mappings' | 'categories' | string;
  attributes?: {
    canonicalTitle?: string;
    titles?: Record<string, string | undefined>;
    synopsis?: string;
    description?: string;
    subtype?: string;
    status?: string;
    episodeCount?: number | null;
    episodeLength?: number | null;
    chapterCount?: number | null;
    volumeCount?: number | null;
    averageRating?: string | null;
    startDate?: string | null;
    ageRating?: string | null;
    nsfw?: boolean;
    posterImage?: { original?: string; large?: string; medium?: string; small?: string };
    coverImage?: { original?: string; large?: string; small?: string };
    youtubeVideoId?: string | null;
    externalSite?: string;
    externalId?: string;
    title?: string;
  };
  relationships?: {
    mappings?: { data?: Array<{ id: string; type: string }> };
    categories?: { data?: Array<{ id: string; type: string }> };
    item?: { data?: { id: string; type: string } };
  };
}

interface KitsuListResponse {
  data?: KitsuResource[];
  included?: KitsuResource[];
  meta?: { count?: number };
}

function parseKitsuMaps(included: KitsuResource[] = []): {
  mappings: Map<string, { site: string; externalId: string }>;
  categories: Map<string, string>;
} {
  const mappings = new Map<string, { site: string; externalId: string }>();
  const categories = new Map<string, string>();
  for (const inc of included) {
    if (inc.type === 'mappings' && inc.attributes?.externalSite && inc.attributes?.externalId) {
      mappings.set(inc.id, {
        site: inc.attributes.externalSite,
        externalId: String(inc.attributes.externalId)
      });
    } else if (inc.type === 'categories' && inc.attributes?.title) {
      categories.set(inc.id, inc.attributes.title);
    }
  }
  return { mappings, categories };
}

function extractIdsFromKitsu(
  res: KitsuResource,
  siteKind: 'anime' | 'manga',
  mappingMap: Map<string, { site: string; externalId: string }>
): { anilistId: number | null; malId: number | null } {
  let anilistId: number | null = null;
  let malId: number | null = null;
  const rels = res.relationships?.mappings?.data || [];
  for (const ref of rels) {
    const m = mappingMap.get(ref.id);
    if (!m) continue;
    if (m.site === `anilist/${siteKind}` || m.site === 'anilist') {
      anilistId = anilistId ?? toIntOrNull(m.externalId);
    } else if (m.site === `myanimelist/${siteKind}`) {
      malId = malId ?? toIntOrNull(m.externalId);
    }
  }
  return { anilistId, malId };
}

function kitsuToMedia(
  res: KitsuResource,
  mappingMap: Map<string, { site: string; externalId: string }>,
  catMap: Map<string, string>
): Media | null {
  const attr = res.attributes;
  if (!attr) return null;
  const { anilistId, malId } = extractIdsFromKitsu(res, 'anime', mappingMap);
  if (!anilistId) return null;

  const poster = cleanStr(attr.posterImage?.original || attr.posterImage?.large || attr.posterImage?.medium || attr.posterImage?.small);
  const banner = cleanStr(attr.coverImage?.original || attr.coverImage?.large) || null;
  const scoreRaw = attr.averageRating ? Number(attr.averageRating) : NaN;
  const year = attr.startDate ? toIntOrNull(attr.startDate.slice(0, 4)) : null;
  const genres = (res.relationships?.categories?.data || [])
    .map((c) => catMap.get(c.id))
    .filter((g): g is string => Boolean(g))
    .slice(0, 5);
  const romaji = cleanStr(attr.titles?.en_jp || attr.canonicalTitle || attr.titles?.en || 'Untitled');
  const english = cleanStr(attr.titles?.en || attr.canonicalTitle) || null;
  const nativeTitle = cleanStr(attr.titles?.ja_jp) || null;
  const isAdult = Boolean(attr.nsfw || attr.ageRating === 'R18');

  return {
    id: anilistId,
    idMal: malId,
    title: { romaji, english, native: nativeTitle },
    coverImage: { extraLarge: poster, large: poster, color: null },
    bannerImage: banner,
    format: mapKitsuFormat(attr.subtype, 'anime'),
    status: mapKitsuStatus(attr.status),
    episodes: toIntOrNull(attr.episodeCount),
    averageScore: Number.isFinite(scoreRaw) && scoreRaw > 0 ? Math.round(scoreRaw) : null,
    seasonYear: year,
    genres,
    isAdult,
    description: stripTags(attr.synopsis || attr.description) || null,
    trailer: attr.youtubeVideoId ? { id: attr.youtubeVideoId, site: 'youtube' } : null
  };
}

function kitsuToMangaMedia(
  res: KitsuResource,
  mappingMap: Map<string, { site: string; externalId: string }>,
  catMap: Map<string, string>
): MangaMedia | null {
  const attr = res.attributes;
  if (!attr) return null;
  const { anilistId, malId } = extractIdsFromKitsu(res, 'manga', mappingMap);
  if (!anilistId) return null;

  const poster = cleanStr(attr.posterImage?.original || attr.posterImage?.large || attr.posterImage?.medium || attr.posterImage?.small);
  const banner = cleanStr(attr.coverImage?.original || attr.coverImage?.large) || null;
  const scoreRaw = attr.averageRating ? Number(attr.averageRating) : NaN;
  const year = attr.startDate ? toIntOrNull(attr.startDate.slice(0, 4)) : null;
  const genres = (res.relationships?.categories?.data || [])
    .map((c) => catMap.get(c.id))
    .filter((g): g is string => Boolean(g))
    .slice(0, 5);
  const sub = (attr.subtype || '').toLowerCase();
  const countryOfOrigin = sub === 'manhwa' ? 'KR' : sub === 'manhua' ? 'CN' : 'JP';
  const isAdult = Boolean(attr.nsfw || attr.ageRating === 'R18');

  return {
    id: anilistId,
    idMal: malId,
    title: {
      romaji: cleanStr(attr.titles?.en_jp || attr.canonicalTitle || attr.titles?.en || 'Untitled'),
      english: cleanStr(attr.titles?.en || attr.canonicalTitle) || null,
      native: cleanStr(attr.titles?.ja_jp) || null
    },
    coverImage: { extraLarge: poster, large: poster, color: null },
    bannerImage: banner,
    format: mapKitsuFormat(attr.subtype, 'manga'),
    status: mapKitsuStatus(attr.status),
    chapters: toIntOrNull(attr.chapterCount),
    volumes: toIntOrNull(attr.volumeCount),
    averageScore: Number.isFinite(scoreRaw) && scoreRaw > 0 ? Math.round(scoreRaw) : null,
    countryOfOrigin,
    genres,
    isAdult,
    description: stripTags(attr.synopsis || attr.description) || null,
    startDate: year ? { year } : null
  };
}

async function fetchKitsuAnimeList(
  params: URLSearchParams,
  allowAdult: boolean,
  adultOnly = false
): Promise<{ media: Media[]; total: number }> {
  params.set('include', 'mappings,categories');
  const res = await fetchWithTimeout(
    `${KITSU_API}/anime?${params.toString()}`,
    { headers: { Accept: 'application/vnd.api+json' } },
    5500
  );
  if (!res.ok) return { media: [], total: 0 };
  const json = (await res.json()) as KitsuListResponse;
  const { mappings, categories } = parseKitsuMaps(json.included);
  const out: Media[] = [];
  for (const row of json.data || []) {
    const m = kitsuToMedia(row, mappings, categories);
    if (!m) continue;
    if (!allowAdult && m.isAdult) continue;
    if (adultOnly && !m.isAdult) continue;
    out.push(m);
  }
  return { media: out, total: json.meta?.count ?? out.length };
}

async function fetchKitsuMangaList(
  params: URLSearchParams,
  allowAdult: boolean,
  adultOnly = false
): Promise<{ media: MangaMedia[]; total: number }> {
  params.set('include', 'mappings,categories');
  const res = await fetchWithTimeout(
    `${KITSU_API}/manga?${params.toString()}`,
    { headers: { Accept: 'application/vnd.api+json' } },
    5500
  );
  if (!res.ok) return { media: [], total: 0 };
  const json = (await res.json()) as KitsuListResponse;
  const { mappings, categories } = parseKitsuMaps(json.included);
  const out: MangaMedia[] = [];
  for (const row of json.data || []) {
    const m = kitsuToMangaMedia(row, mappings, categories);
    if (!m) continue;
    if (!allowAdult && m.isAdult) continue;
    if (adultOnly && !m.isAdult) continue;
    out.push(m);
  }
  return { media: out, total: json.meta?.count ?? out.length };
}

/* -------------------------------------------------------------------------- */
/*  AllAnime Adapter (Server-side only — no browser CORS)                     */
/* -------------------------------------------------------------------------- */

interface AllAnimeEdge {
  _id?: string;
  name?: string;
  englishName?: string | null;
  nativeName?: string | null;
  aniListId?: string | null;
  malId?: string | null;
  thumbnail?: string | null;
  score?: number | null;
  episodeCount?: string | number | null;
  airedStart?: { year?: number | null } | null;
  status?: string | null;
  type?: string | null;
  genres?: string[] | null;
  description?: string | null;
}

function allAnimeToMedia(e: AllAnimeEdge, forceAdult = false): Media | null {
  const id = toIntOrNull(e.aniListId);
  if (!id) return null;
  const genres = Array.isArray(e.genres) ? e.genres.filter((g): g is string => typeof g === 'string') : [];
  const isAdult = forceAdult || genres.includes('Hentai');
  const rawThumb = cleanStr(e.thumbnail);
  const cover = rawThumb.startsWith('//')
    ? `https:${rawThumb}`
    : /^https:\/\//i.test(rawThumb)
      ? rawThumb
      : '';
  const score = typeof e.score === 'number' && e.score > 0 ? Math.round(e.score * 10) : null;
  const epNum = toIntOrNull(e.episodeCount);
  const rawStatus = (e.status || '').toLowerCase();
  const status = rawStatus.includes('releasing') || rawStatus.includes('ongoing')
    ? 'RELEASING'
    : rawStatus.includes('not yet') || rawStatus.includes('upcoming')
      ? 'NOT_YET_RELEASED'
      : rawStatus.includes('finished') || rawStatus.includes('completed')
        ? 'FINISHED'
        : null;

  return {
    id,
    idMal: toIntOrNull(e.malId),
    title: {
      romaji: cleanStr(e.name || e.englishName || 'Untitled'),
      english: cleanStr(e.englishName) || null,
      native: cleanStr(e.nativeName) || null
    },
    coverImage: { extraLarge: cover, large: cover, color: null },
    bannerImage: null,
    format: mapAllAnimeType(e.type),
    status,
    episodes: epNum,
    averageScore: score,
    seasonYear: toIntOrNull(e.airedStart?.year),
    genres,
    isAdult,
    description: stripTags(e.description) || null,
    trailer: null
  };
}

async function queryAllAnimeShows(
  searchInput: Record<string, unknown>,
  limit = 30,
  page = 1,
  translationType: 'sub' | 'dub' = 'sub'
): Promise<Media[]> {
  if (!isServer()) return [];
  try {
    const res = await fetchWithTimeout(
      ALLANIME_API,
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
              edges {
                _id name englishName nativeName aniListId malId thumbnail
                score episodeCount airedStart status type genres description
              }
            }
          }`,
          variables: { search: searchInput, limit, page, translationType }
        })
      },
      5500
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: { shows?: { edges?: AllAnimeEdge[] } } };
    const allowAdult = Boolean(searchInput.allowAdult);
    const out: Media[] = [];
    const seen = new Set<number>();
    for (const edge of json.data?.shows?.edges || []) {
      const m = allAnimeToMedia(edge, false);
      if (!m || seen.has(m.id)) continue;
      if (!allowAdult && m.isAdult) continue;
      seen.add(m.id);
      out.push(m);
    }
    return out;
  } catch {
    return [];
  }
}

/* -------------------------------------------------------------------------- */
/*  MangaDex Adapter (Server-side only — provides real AniList IDs via links) */
/* -------------------------------------------------------------------------- */

interface MangaDexItem {
  id: string;
  attributes?: {
    title?: Record<string, string>;
    altTitles?: Array<Record<string, string>>;
    description?: Record<string, string>;
    originalLanguage?: string;
    status?: string;
    year?: number | null;
    lastChapter?: string | null;
    lastVolume?: string | null;
    contentRating?: string;
    links?: { al?: string; mal?: string };
    tags?: Array<{ attributes?: { name?: { en?: string } } }>;
  };
  relationships?: Array<{
    type: string;
    attributes?: { fileName?: string; name?: string; imageUrl?: string };
  }>;
}

function mangaDexToMedia(item: MangaDexItem): MangaMedia | null {
  const attr = item.attributes;
  if (!attr) return null;
  const alId = toIntOrNull(attr.links?.al);
  if (!alId) return null;

  const coverRel = (item.relationships || []).find((r) => r.type === 'cover_art');
  const fileName = cleanStr(coverRel?.attributes?.fileName);
  const coverUrl = fileName
    ? `/api/v1/manga/image?url=${encodeURIComponent(`https://uploads.mangadex.org/covers/${item.id}/${fileName}`)}`
    : '';
  const enTitle = cleanStr(attr.title?.en || Object.values(attr.title || {})[0] || 'Untitled');
  const jaRo = attr.altTitles?.find((t) => t['ja-ro'])?.['ja-ro'] || attr.title?.['ja-ro'] || enTitle;
  const jaNative = attr.altTitles?.find((t) => t.ja)?.ja || attr.altTitles?.find((t) => t.ko)?.ko || null;
  const orig = (attr.originalLanguage || '').toLowerCase();
  const country = orig === 'ko' ? 'KR' : orig === 'zh' || orig === 'zh-hk' ? 'CN' : 'JP';
  const statusMap: Record<string, string> = {
    ongoing: 'RELEASING',
    completed: 'FINISHED',
    hiatus: 'HIATUS',
    cancelled: 'FINISHED'
  };
  const rating = (attr.contentRating || '').toLowerCase();
  const isAdult = rating === 'pornographic' || rating === 'erotica';
  const genres = (attr.tags || [])
    .map((t) => cleanStr(t.attributes?.name?.en))
    .filter(Boolean)
    .slice(0, 6);

  return {
    id: alId,
    idMal: toIntOrNull(attr.links?.mal),
    title: {
      romaji: cleanStr(jaRo) || enTitle,
      english: enTitle || null,
      native: cleanStr(jaNative) || null
    },
    coverImage: { extraLarge: coverUrl, large: coverUrl, color: null },
    bannerImage: null,
    format: 'MANGA',
    status: statusMap[(attr.status || '').toLowerCase()] || null,
    chapters: toIntOrNull(attr.lastChapter),
    volumes: toIntOrNull(attr.lastVolume),
    averageScore: null,
    countryOfOrigin: country,
    genres,
    isAdult,
    description: stripTags(attr.description?.en || attr.description?.['pt-br'] || Object.values(attr.description || {})[0]) || null,
    startDate: attr.year ? { year: attr.year } : null
  };
}

async function queryMangaDexCatalog(
  vars: {
    page?: number;
    country?: string | null;
    genre?: string | null;
    lang?: string | null;
    year?: string | null;
    status?: string | null;
    sort?: string;
    search?: string | null;
    adultOnly?: boolean;
  },
  allowAdult: boolean
): Promise<{ media: MangaMedia[]; hasNext: boolean; total: number }> {
  if (!isServer()) return { media: [], hasNext: false, total: 0 };
  try {
    const page = Math.max(1, vars.page ?? 1);
    const params = new URLSearchParams({
      limit: '48',
      offset: String((page - 1) * 32)
    });
    params.append('includes[]', 'cover_art');
    if (vars.adultOnly && allowAdult) {
      params.append('contentRating[]', 'erotica');
      params.append('contentRating[]', 'pornographic');
    } else {
      params.append('contentRating[]', 'safe');
      params.append('contentRating[]', 'suggestive');
      if (allowAdult) params.append('contentRating[]', 'erotica');
    }
    if (vars.lang && /^[a-z]{2}(-[a-z]{2,4})?$/.test(vars.lang)) {
      params.set('hasAvailableChapters', 'true');
      params.append('availableTranslatedLanguage[]', vars.lang);
    }
    if (vars.country === 'JP') params.append('originalLanguage[]', 'ja');
    else if (vars.country === 'KR') params.append('originalLanguage[]', 'ko');
    else if (vars.country === 'CN') {
      params.append('originalLanguage[]', 'zh');
      params.append('originalLanguage[]', 'zh-hk');
    }
    if (vars.year && Number(vars.year) >= 1950) params.set('year', String(Number(vars.year)));
    if (vars.status === 'RELEASING') params.append('status[]', 'ongoing');
    else if (vars.status === 'FINISHED') params.append('status[]', 'completed');
    else if (vars.status === 'HIATUS') params.append('status[]', 'hiatus');

    if (vars.search?.trim()) params.set('title', vars.search.trim());
    if (vars.sort === 'SCORE_DESC') params.set('order[rating]', 'desc');
    else if (vars.sort === 'TRENDING_DESC') params.set('order[latestUploadedChapter]', 'desc');
    else if (vars.sort === 'START_DATE_DESC') params.set('order[year]', 'desc');
    else params.set('order[followedCount]', 'desc');

    const res = await fetchWithTimeout(
      `${MANGADEX_API}/manga?${params.toString()}`,
      { headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/1.0' } },
      6000
    );
    if (!res.ok) return { media: [], hasNext: false, total: 0 };
    const json = (await res.json()) as { data?: MangaDexItem[]; total?: number };
    const seen = new Set<number>();
    const media: MangaMedia[] = [];
    for (const item of json.data || []) {
      const m = mangaDexToMedia(item);
      if (!m || seen.has(m.id)) continue;
      if (!allowAdult && m.isAdult) continue;
      if (vars.genre && !m.genres.some((g) => g.toLowerCase() === vars.genre?.toLowerCase())) continue;
      seen.add(m.id);
      media.push(m);
    }
    const total = typeof json.total === 'number' ? json.total : media.length;
    return {
      media: media.slice(0, 30),
      hasNext: page * 32 < total && (json.data?.length ?? 0) >= 24,
      total
    };
  } catch {
    return { media: [], hasNext: false, total: 0 };
  }
}

/* -------------------------------------------------------------------------- */
/*  Public Server & Client Fallbacks                                          */
/* -------------------------------------------------------------------------- */

export async function fallbackHomeDataServer(allowAdult: boolean): Promise<HomeData> {
  const [aaTrend, aaTop, kSeason, kMovies, kUpcoming, kClassics] = await Promise.all([
    queryAllAnimeShows({ allowAdult, allowUnknown: false, sortBy: 'Popular' }, 20, 1, 'sub'),
    queryAllAnimeShows({ allowAdult, allowUnknown: false, sortBy: 'Top' }, 20, 1, 'sub'),
    fetchKitsuAnimeList(
      new URLSearchParams({ 'page[limit]': '20', 'filter[status]': 'current', sort: '-userCount' }),
      allowAdult
    ),
    fetchKitsuAnimeList(
      new URLSearchParams({ 'page[limit]': '20', 'filter[subtype]': 'movie', sort: '-userCount' }),
      allowAdult
    ),
    fetchKitsuAnimeList(
      new URLSearchParams({ 'page[limit]': '20', 'filter[status]': 'upcoming', sort: '-userCount' }),
      allowAdult
    ),
    fetchKitsuAnimeList(
      new URLSearchParams({ 'page[limit]': '20', 'filter[seasonYear]': '2011..2015', sort: '-averageRating' }),
      allowAdult
    )
  ]);

  const trending = aaTrend.length >= 4 ? aaTrend : kSeason.media;
  const airing = kSeason.media.length > 0 ? kSeason.media : trending;
  const top = aaTop.length >= 4 ? aaTop : trending;

  return {
    trending,
    season: airing,
    airing,
    top,
    movies: kMovies.media.length > 0 ? kMovies.media : top.filter((m) => m.format === 'MOVIE'),
    upcoming: kUpcoming.media,
    classics: kClassics.media
  };
}

export async function fallbackHomeDataClient(
  allowAdult: boolean
): Promise<{ home: HomeData; manga: MangaMedia[] }> {
  const [kTrend, kAir, kTop, kMov, kUp, kCls, kManga] = await Promise.all([
    fetchKitsuAnimeList(new URLSearchParams({ 'page[limit]': '20', sort: 'popularityRank' }), allowAdult),
    fetchKitsuAnimeList(
      new URLSearchParams({ 'page[limit]': '20', 'filter[status]': 'current', sort: '-userCount' }),
      allowAdult
    ),
    fetchKitsuAnimeList(new URLSearchParams({ 'page[limit]': '20', sort: '-averageRating' }), allowAdult),
    fetchKitsuAnimeList(
      new URLSearchParams({ 'page[limit]': '20', 'filter[subtype]': 'movie', sort: '-userCount' }),
      allowAdult
    ),
    fetchKitsuAnimeList(
      new URLSearchParams({ 'page[limit]': '20', 'filter[status]': 'upcoming', sort: '-userCount' }),
      allowAdult
    ),
    fetchKitsuAnimeList(
      new URLSearchParams({ 'page[limit]': '20', 'filter[seasonYear]': '2011..2015', sort: '-averageRating' }),
      allowAdult
    ),
    fetchKitsuMangaList(new URLSearchParams({ 'page[limit]': '18', sort: 'popularityRank' }), allowAdult)
  ]);

  return {
    home: {
      trending: kTrend.media,
      season: kAir.media.length > 0 ? kAir.media : kTrend.media,
      airing: kAir.media,
      top: kTop.media,
      movies: kMov.media,
      upcoming: kUp.media,
      classics: kCls.media
    },
    manga: kManga.media
  };
}

export async function fallbackBrowseAnimeServer(
  vars: {
    page?: number;
    season?: string | null;
    year?: number | null;
    format?: string | null;
    genre?: string | null;
    tag?: string | null;
    search?: string | null;
    audio?: 'sub' | 'dub' | 'pt-dub' | null;
    dubLang?: string | null;
    status?: string | null;
    minScore?: number | null;
    length?: string | null;
    sort?: string;
    adultOnly?: boolean;
    adultMode?: AdultMode | null;
  },
  allowAdult: boolean
): Promise<{ media: Media[]; hasNext: boolean; total: number }> {
  const page = Math.max(1, vars.page ?? 1);
  if (!allowAdult && (vars.adultOnly || vars.genre === 'Hentai' || vars.tag)) {
    return { media: [], hasNext: false, total: 0 };
  }

  const normalizedAudio = vars.audio === 'pt-dub' || vars.dubLang ? 'dub' : vars.audio ?? null;
  const normalizedDubLang = vars.audio === 'pt-dub' ? 'pt' : vars.dubLang ?? null;
  const adultMode = resolveAdultMode(Boolean(vars.adultOnly), vars.adultMode, vars.genre);

  if (normalizedDubLang === 'pt' && page === 1 && !vars.adultOnly) {
    const ptClient = await fallbackBrowseAnimeClient(
      { ...vars, audio: 'dub', dubLang: 'pt' },
      allowAdult
    ).catch(() => null);
    if (ptClient && ptClient.media.length > 0) return ptClient;
  }

  // Prefer AllAnime when filtering Adult/+18 or audio sub/dub since Kitsu drops R18 filters and audio tracks
  if (vars.adultOnly || vars.genre === 'Hentai' || normalizedAudio === 'dub' || normalizedAudio === 'sub') {
    const sortBy = vars.sort === 'SCORE_DESC' || vars.sort === 'TRENDING_DESC' ? 'Top' : 'Popular';
    const baseGenre = adultMode === 'ecchi' ? 'Ecchi' : 'Hentai';
    const genres = vars.adultOnly
      ? [baseGenre]
      : vars.genre
        ? [vars.genre]
        : undefined;
    const pagesToFetch = vars.adultOnly ? [page, page + 1, page + 2] : [page];
    const batches = await Promise.all(
      pagesToFetch.map((p) =>
        queryAllAnimeShows(
          {
            allowAdult: allowAdult && (Boolean(vars.adultOnly) || vars.genre === 'Hentai'),
            allowUnknown: false,
            sortBy,
            ...(vars.year ? { year: vars.year } : {}),
            ...(genres ? { genres } : {}),
            ...(vars.search?.trim() ? { query: vars.search.trim() } : {})
          },
          vars.adultOnly ? 40 : 30,
          p,
          normalizedAudio === 'dub' ? 'dub' : 'sub'
        )
      )
    );
    const seen = new Set<number>();
    const list: Media[] = [];
    for (const batch of batches) {
      for (const m of batch) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        list.push(m);
      }
    }
    if (vars.adultOnly && list.length < 30 && page === 1) {
      const altSort = sortBy === 'Top' ? 'Popular' : 'Top';
      const extra = await queryAllAnimeShows(
        {
          allowAdult: allowAdult && (Boolean(vars.adultOnly) || vars.genre === 'Hentai'),
          allowUnknown: false,
          sortBy: altSort,
          ...(vars.year ? { year: vars.year } : {}),
          ...(genres ? { genres } : {}),
          ...(vars.search?.trim() ? { query: vars.search.trim() } : {})
        },
        40,
        1,
        normalizedAudio === 'dub' ? 'dub' : 'sub'
      );
      for (const m of extra) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        list.push(m);
      }
    }
    const filtered = list.filter((m) => {
      if (vars.adultOnly && !matchesAdultModeAnime(m, adultMode)) return false;
      if (
        vars.adultOnly &&
        vars.genre &&
        vars.genre !== 'Hentai' &&
        vars.genre !== 'Ecchi' &&
        !m.genres.includes(vars.genre)
      ) {
        return false;
      }
      if (vars.format && m.format !== vars.format) return false;
      if (vars.status && m.status !== vars.status) return false;
      if (vars.minScore && (m.averageScore ?? 0) < vars.minScore) return false;
      if (vars.length === 'short' && (m.episodes == null || m.episodes > 13)) return false;
      if (vars.length === 'medium' && (m.episodes == null || m.episodes < 14 || m.episodes > 26)) return false;
      if (vars.length === 'long' && (m.episodes == null || m.episodes < 27)) return false;
      return true;
    });
    if (filtered.length > 0 || vars.adultOnly) {
      return {
        media: filtered.slice(0, 30),
        hasNext: filtered.length > 30 || batches.some((b) => b.length >= 25),
        total: filtered.length
      };
    }
  }

  return fallbackBrowseAnimeClient({ ...vars, audio: normalizedAudio, dubLang: normalizedDubLang }, allowAdult);
}

export async function fallbackBrowseAnimeClient(
  vars: {
    page?: number;
    season?: string | null;
    year?: number | null;
    format?: string | null;
    genre?: string | null;
    search?: string | null;
    audio?: 'sub' | 'dub' | 'pt-dub' | null;
    dubLang?: string | null;
    status?: string | null;
    minScore?: number | null;
    sort?: string;
    adultOnly?: boolean;
  },
  allowAdult: boolean
): Promise<{ media: Media[]; hasNext: boolean; total: number }> {
  const page = Math.max(1, vars.page ?? 1);
  if (!allowAdult && (vars.adultOnly || vars.genre === 'Hentai')) {
    return { media: [], hasNext: false, total: 0 };
  }

  const isPtDub = vars.audio === 'pt-dub' || vars.dubLang === 'pt';
  if (isPtDub && !vars.adultOnly) {
    if (page > 1) return { media: [], hasNext: false, total: 0 };
    const q = (vars.search || '').trim().toLowerCase();
    const targetIds = vars.year || vars.season || vars.format || vars.genre || q
      ? PT_BR_DUB_IDS
      : PT_BR_DUB_IDS.slice(0, 18);
    const items = await Promise.all(
      targetIds.map((id) => fallbackAnimeDetail(id, false).catch(() => null))
    );
    const media = items.filter((m): m is MediaDetail => {
      if (!m) return false;
      if (vars.year && m.seasonYear !== vars.year) return false;
      if (vars.season && (m.season || '').toUpperCase() !== vars.season.toUpperCase()) return false;
      if (vars.format && m.format !== vars.format) return false;
      if (vars.status && m.status !== vars.status) return false;
      if (vars.minScore && (m.averageScore ?? 0) < vars.minScore) return false;
      if (vars.genre && !(m.genres || []).some((g) => g.toLowerCase() === vars.genre!.toLowerCase())) return false;
      if (q) {
        const hay = `${m.title.english || ''} ${m.title.romaji || ''} ${m.title.native || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return { media, hasNext: false, total: media.length };
  }

  const p = new URLSearchParams({
    'page[limit]': '20',
    'page[offset]': String((page - 1) * 20)
  });
  if (vars.search?.trim()) p.set('filter[text]', vars.search.trim());
  if (vars.year) p.set('filter[seasonYear]', String(vars.year));
  if (vars.season) p.set('filter[season]', vars.season.toLowerCase());
  if (vars.format) {
    const fMap: Record<string, string> = { TV: 'TV', MOVIE: 'movie', OVA: 'OVA', ONA: 'ONA', SPECIAL: 'special', MUSIC: 'music' };
    if (fMap[vars.format]) p.set('filter[subtype]', fMap[vars.format]);
  }
  if (vars.status === 'RELEASING') p.set('filter[status]', 'current');
  else if (vars.status === 'FINISHED') p.set('filter[status]', 'finished');
  else if (vars.status === 'NOT_YET_RELEASED') p.set('filter[status]', 'upcoming');

  if (vars.genre && !vars.adultOnly) {
    p.set('filter[categories]', vars.genre.toLowerCase().replace(/\s+/g, '-'));
  }

  if (!vars.search?.trim()) {
    if (vars.sort === 'SCORE_DESC') p.set('sort', '-averageRating');
    else if (vars.sort === 'START_DATE_DESC') p.set('sort', '-startDate');
    else if (vars.sort === 'TRENDING_DESC') p.set('sort', '-userCount');
    else p.set('sort', 'popularityRank');
  }

  const res = await fetchKitsuAnimeList(p, allowAdult, Boolean(vars.adultOnly));
  const filtered = vars.minScore
    ? res.media.filter((m) => (m.averageScore ?? 0) >= vars.minScore!)
    : res.media;
  return {
    media: filtered,
    hasNext: res.media.length >= 15,
    total: res.total
  };
}

export async function fallbackSearchAnimeServer(q: string, allowAdult: boolean): Promise<Media[]> {
  const trimmed = q.trim();
  if (!trimmed) return [];
  const aa = await queryAllAnimeShows({ allowAdult, allowUnknown: false, query: trimmed }, 24, 1, 'sub');
  if (aa.length > 0) return aa;
  return fallbackSearchAnimeClient(trimmed, allowAdult);
}

export async function fallbackSearchAnimeClient(q: string, allowAdult: boolean): Promise<Media[]> {
  const trimmed = q.trim();
  if (!trimmed) return [];
  const res = await fetchKitsuAnimeList(
    new URLSearchParams({ 'page[limit]': '20', 'filter[text]': trimmed }),
    allowAdult
  );
  return res.media;
}

export async function fallbackScheduleServer(allowAdult: boolean): Promise<ScheduleEntry[]> {
  return fallbackScheduleClient(allowAdult);
}

export async function fallbackScheduleClient(allowAdult: boolean): Promise<ScheduleEntry[]> {
  const { media } = await fetchKitsuAnimeList(
    new URLSearchParams({ 'page[limit]': '20', 'filter[status]': 'current', sort: '-userCount' }),
    allowAdult
  );
  const baseSec = Math.floor(Date.now() / 1000) + 3600;
  return media.map((m, idx) => ({
    id: 900000 + m.id,
    episode: 1,
    airingAt: baseSec + idx * 3 * 3600,
    media: m
  }));
}

export async function fallbackMangaBrowseServer(
  vars: {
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
  },
  allowAdult: boolean
): Promise<{ media: MangaMedia[]; hasNext: boolean; total: number }> {
  if (!allowAdult && (vars.adultOnly || vars.genre === 'Hentai' || vars.tag)) {
    return { media: [], hasNext: false, total: 0 };
  }
  const md = await queryMangaDexCatalog(vars, allowAdult);
  if (md.media.length > 0) return md;
  return fallbackMangaBrowseClient(vars, allowAdult);
}

export async function fallbackMangaBrowseClient(
  vars: {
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
  },
  allowAdult: boolean
): Promise<{ media: MangaMedia[]; hasNext: boolean; total: number }> {
  const page = Math.max(1, vars.page ?? 1);
  if (!allowAdult && (vars.adultOnly || vars.genre === 'Hentai' || vars.tag)) {
    return { media: [], hasNext: false, total: 0 };
  }
  const p = new URLSearchParams({
    'page[limit]': '20',
    'page[offset]': String((page - 1) * 20)
  });
  if (vars.search?.trim()) p.set('filter[text]', vars.search.trim());
  if (vars.country === 'KR') p.set('filter[subtype]', 'manhwa');
  else if (vars.country === 'CN') p.set('filter[subtype]', 'manhua');
  else if (vars.country === 'JP') p.set('filter[subtype]', 'manga');
  else if (vars.format === 'ONE_SHOT') p.set('filter[subtype]', 'oneshot');
  else if (vars.format === 'NOVEL') p.set('filter[subtype]', 'novel');

  if (vars.status === 'RELEASING') p.set('filter[status]', 'current');
  else if (vars.status === 'FINISHED') p.set('filter[status]', 'finished');
  if (vars.genre && !vars.adultOnly) p.set('filter[categories]', vars.genre.toLowerCase().replace(/\s+/g, '-'));

  if (!vars.search?.trim()) {
    if (vars.sort === 'SCORE_DESC') p.set('sort', '-averageRating');
    else if (vars.sort === 'START_DATE_DESC') p.set('sort', '-startDate');
    else if (vars.sort === 'TRENDING_DESC') p.set('sort', '-userCount');
    else p.set('sort', 'popularityRank');
  }

  const res = await fetchKitsuMangaList(p, allowAdult, Boolean(vars.adultOnly));
  return {
    media: res.media,
    hasNext: res.media.length >= 15,
    total: res.total
  };
}

/* -------------------------------------------------------------------------- */
/*  Detail Fallbacks (Anime & Manga by AniList ID)                            */
/* -------------------------------------------------------------------------- */

export async function fallbackAnimeDetail(
  anilistId: number,
  allowAdult: boolean,
  titleHint?: string
): Promise<MediaDetail | null> {
  if (!Number.isInteger(anilistId) || anilistId <= 0) return null;

  const [zipRes, kitsuMapRes] = await Promise.all([
    fetchWithTimeout(`${ANIZIP_API}/mappings?anilist_id=${anilistId}`, { headers: { Accept: 'application/json' } }, 4500).catch(
      () => null
    ),
    fetchWithTimeout(
      `${KITSU_API}/mappings?filter[externalSite]=anilist/anime&filter[externalId]=${anilistId}&include=item`,
      { headers: { Accept: 'application/vnd.api+json' } },
      4500
    ).catch(() => null)
  ]);

  type ZipData = {
    titles?: Record<string, string>;
    episodeCount?: number;
    mappings?: { mal_id?: number; type?: string };
    images?: Array<{ coverType?: string; url?: string }>;
    episodes?: Record<string, { episodeNumber?: number; title?: Record<string, string>; image?: string }>;
  };

  type JikanAnime = {
    data?: {
      title?: string;
      title_english?: string | null;
      title_japanese?: string | null;
      synopsis?: string | null;
      type?: string | null;
      status?: string | null;
      episodes?: number | null;
      score?: number | null;
      year?: number | null;
      aired?: { prop?: { from?: { year?: number | null } } };
      duration?: string | null;
      season?: string | null;
      rating?: string | null;
      images?: { jpg?: { large_image_url?: string; image_url?: string }; webp?: { large_image_url?: string } };
      trailer?: { youtube_id?: string | null };
      genres?: Array<{ name?: string }>;
      studios?: Array<{ mal_id?: number; name?: string }>;
    };
  };

  const zipJson = zipRes?.ok ? ((await zipRes.json()) as ZipData) : null;
  const kitsuJson = kitsuMapRes?.ok ? ((await kitsuMapRes.json()) as KitsuListResponse) : null;
  const kitsuItem = (kitsuJson?.included || []).find((x) => x.type === 'anime');
  const kAttr = kitsuItem?.attributes;
  const kitsuId = kitsuItem?.id;

  let cats: string[] = [];
  let studioNodes: Array<{ id?: number; name: string }> = [];

  if (kitsuId) {
    const [catRes, prodRes] = await Promise.all([
      fetchWithTimeout(
        `${KITSU_API}/anime/${kitsuId}/categories?page[limit]=8`,
        { headers: { Accept: 'application/vnd.api+json' } },
        3500
      ).catch(() => null),
      fetchWithTimeout(
        `${KITSU_API}/anime/${kitsuId}/anime-productions?include=producer&page[limit]=6`,
        { headers: { Accept: 'application/vnd.api+json' } },
        3500
      ).catch(() => null)
    ]);
    if (catRes?.ok) {
      const catJson = (await catRes.json()) as { data?: Array<{ attributes?: { title?: string } }> };
      cats = (catJson.data || []).map((c) => cleanStr(c.attributes?.title)).filter(Boolean);
    }
    if (prodRes?.ok) {
      const prodJson = (await prodRes.json()) as {
        data?: Array<{ attributes?: { role?: string }; relationships?: { producer?: { data?: { id?: string } } } }>;
        included?: Array<{ id?: string; type?: string; attributes?: { name?: string } }>;
      };
      const producersById = new Map<string, string>();
      for (const inc of prodJson.included || []) {
        if (inc.type === 'producers' && inc.id && inc.attributes?.name) {
          producersById.set(inc.id, inc.attributes.name);
        }
      }
      for (const p of prodJson.data || []) {
        if (p.attributes?.role === 'studio') {
          const pid = p.relationships?.producer?.data?.id;
          const pname = pid ? producersById.get(pid) : undefined;
          if (pname && !studioNodes.some((s) => s.name === pname)) {
            studioNodes.push({ name: pname });
          }
        }
      }
    }
  }

  let malId = zipJson?.mappings?.mal_id ?? null;
  let jikanData: JikanAnime['data'] | undefined;
  const needJikan = !kAttr || !cleanStr(kAttr.synopsis || kAttr.description) || cats.length === 0 || studioNodes.length === 0;
  if (needJikan && malId) {
    const jRes = await fetchWithTimeout(
      `https://api.jikan.moe/v4/anime/${malId}`,
      { headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/2.0' } },
      4000
    ).catch(() => null);
    if (jRes?.ok) {
      const jJson = (await jRes.json()) as JikanAnime;
      jikanData = jJson.data;
    }
  }

  let isAdult = Boolean(kAttr?.nsfw || kAttr?.ageRating === 'R18' || (jikanData?.rating || '').toLowerCase().includes('rx'));
  if (!isAdult && isServer() && !kAttr && !jikanData && titleHint) {
    const aaList = await queryAllAnimeShows({ allowAdult: true, allowUnknown: false, query: titleHint }, 10, 1, 'sub');
    const hit = aaList.find((x) => x.id === anilistId);
    if (hit) {
      if (hit.isAdult && !allowAdult) return null;
      return {
        ...hit,
        description: hit.description ?? null,
        duration: null,
        season: null,
        studios: null,
        trailer: null
      };
    }
  }

  if (isAdult && !allowAdult) return null;
  if (!kAttr && !jikanData && !zipJson?.titles) return null;

  const imgs = Array.isArray(zipJson?.images) ? zipJson!.images : [];
  const jikanPoster = cleanStr(
    jikanData?.images?.jpg?.large_image_url ||
      jikanData?.images?.webp?.large_image_url ||
      jikanData?.images?.jpg?.image_url
  );
  const poster =
    cleanStr(kAttr?.posterImage?.original || kAttr?.posterImage?.large || kAttr?.posterImage?.medium || kAttr?.posterImage?.small) ||
    cleanStr(imgs.find((i) => i.coverType === 'Poster')?.url) ||
    jikanPoster;
  const banner =
    cleanStr(kAttr?.coverImage?.original || kAttr?.coverImage?.large) ||
    cleanStr(imgs.find((i) => i.coverType === 'Fanart' || i.coverType === 'Banner')?.url) ||
    null;

  const zipXjat = cleanStr(zipJson?.titles?.['x-jat']);
  const isShortSlug = Boolean(
    zipXjat && !zipXjat.includes(' ') && zipXjat === zipXjat.toLowerCase() && zipXjat.length <= 16
  );
  const romaji = cleanStr(
    kAttr?.titles?.en_jp ||
      jikanData?.title ||
      kAttr?.canonicalTitle ||
      (!isShortSlug ? zipXjat : '') ||
      zipJson?.titles?.en ||
      titleHint ||
      zipXjat ||
      'Untitled'
  );
  const english =
    cleanStr(kAttr?.titles?.en || jikanData?.title_english || zipJson?.titles?.en || kAttr?.canonicalTitle) || null;
  const nativeTitle = cleanStr(kAttr?.titles?.ja_jp || jikanData?.title_japanese || zipJson?.titles?.ja) || null;
  const scoreRaw = kAttr?.averageRating
    ? Number(kAttr.averageRating)
    : typeof jikanData?.score === 'number'
      ? jikanData.score * 10
      : NaN;
  const year = kAttr?.startDate
    ? toIntOrNull(kAttr.startDate.slice(0, 4))
    : jikanData?.year ?? jikanData?.aired?.prop?.from?.year ?? null;

  const jikanGenres = (jikanData?.genres || []).map((g) => cleanStr(g.name)).filter(Boolean);
  const mergedGenres = cats.length > 0 ? cats : jikanGenres;
  const finalGenres =
    isAdult && !mergedGenres.includes('Hentai') ? [...mergedGenres.slice(0, 5), 'Hentai'] : mergedGenres.slice(0, 6);

  if (studioNodes.length === 0 && jikanData?.studios?.length) {
    studioNodes = jikanData.studios
      .map((s) => ({ id: s.mal_id, name: cleanStr(s.name) }))
      .filter((s) => Boolean(s.name));
  }

  const jikanDurMatch = (jikanData?.duration || '').match(/(\d+)\s*min/i);
  const duration = toIntOrNull(kAttr?.episodeLength) ?? (jikanDurMatch ? Number(jikanDurMatch[1]) : null);
  const jikanStatusRaw = (jikanData?.status || '').toLowerCase();
  const mappedJikanStatus = jikanStatusRaw.includes('currently')
    ? 'RELEASING'
    : jikanStatusRaw.includes('finished')
      ? 'FINISHED'
      : jikanStatusRaw.includes('not yet')
        ? 'NOT_YET_RELEASED'
        : null;

  const streamingEpisodes: StreamingEpisodeInfo[] = [];
  if (zipJson?.episodes) {
    for (const [key, ep] of Object.entries(zipJson.episodes).slice(0, 100)) {
      const num = ep.episodeNumber ?? Number(key);
      if (!Number.isInteger(num) || num <= 0) continue;
      const epName = cleanStr(ep.title?.en || ep.title?.['x-jat'] || '');
      streamingEpisodes.push({
        title: epName ? `Episode ${num} - ${epName}` : `Episode ${num}`,
        thumbnail: cleanStr(ep.image) || null,
        url: null,
        site: 'AniZip'
      });
    }
  }

  const seasonRaw = (jikanData?.season || '').toUpperCase();
  const season =
    seasonRaw === 'WINTER' || seasonRaw === 'SPRING' || seasonRaw === 'SUMMER' || seasonRaw === 'FALL'
      ? seasonRaw
      : null;

  return {
    id: anilistId,
    idMal: malId,
    title: { romaji, english, native: nativeTitle },
    coverImage: { extraLarge: poster, large: poster, color: null },
    bannerImage: banner,
    format: mapKitsuFormat(kAttr?.subtype || jikanData?.type || zipJson?.mappings?.type, 'anime'),
    status: mapKitsuStatus(kAttr?.status) || mappedJikanStatus,
    episodes: toIntOrNull(kAttr?.episodeCount ?? jikanData?.episodes ?? zipJson?.episodeCount),
    averageScore: Number.isFinite(scoreRaw) && scoreRaw > 0 ? Math.round(scoreRaw) : null,
    seasonYear: year,
    genres: finalGenres,
    isAdult,
    description: stripTags(kAttr?.synopsis || kAttr?.description || jikanData?.synopsis) || null,
    duration,
    season,
    studios: studioNodes.length > 0 ? { nodes: studioNodes } : null,
    trailer: kAttr?.youtubeVideoId
      ? { id: kAttr.youtubeVideoId, site: 'youtube' }
      : jikanData?.trailer?.youtube_id
        ? { id: jikanData.trailer.youtube_id, site: 'youtube' }
        : null,
    streamingEpisodes: streamingEpisodes.length > 0 ? streamingEpisodes : undefined
  };
}

export async function fallbackMangaDetail(
  anilistId: number,
  allowAdult: boolean,
  titleHint?: string
): Promise<MangaDetail | null> {
  if (!Number.isInteger(anilistId) || anilistId <= 0) return null;

  const kitsuRes = await fetchWithTimeout(
    `${KITSU_API}/mappings?filter[externalSite]=anilist/manga&filter[externalId]=${anilistId}&include=item`,
    { headers: { Accept: 'application/vnd.api+json' } },
    5000
  ).catch(() => null);

  const kitsuJson = kitsuRes?.ok ? ((await kitsuRes.json()) as KitsuListResponse) : null;
  let kitsuItem = (kitsuJson?.included || []).find((x) => x.type === 'manga');

  if (!kitsuItem && titleHint?.trim()) {
    const searchRes = await fetchWithTimeout(
      `${KITSU_API}/manga?filter[text]=${encodeURIComponent(titleHint.trim().slice(0, 72))}&page[limit]=5`,
      { headers: { Accept: 'application/vnd.api+json' } },
      4500
    ).catch(() => null);
    if (searchRes?.ok) {
      const sj = (await searchRes.json()) as { data?: KitsuResource[] };
      const target = titleHint.trim().toLowerCase();
      kitsuItem = (sj.data || []).find((item) => {
        const titles = [item.attributes?.canonicalTitle, ...Object.values(item.attributes?.titles || {})]
          .map((t) => cleanStr(t).toLowerCase())
          .filter(Boolean);
        return titles.some((t) => t === target || t.includes(target) || target.includes(t));
      });
    }
  }

  const kAttr = kitsuItem?.attributes;
  let cats: string[] = [];

  if (kitsuItem?.id && kAttr) {
    const catRes = await fetchWithTimeout(
      `${KITSU_API}/manga/${kitsuItem.id}/categories?page[limit]=8`,
      { headers: { Accept: 'application/vnd.api+json' } },
      3500
    ).catch(() => null);
    if (catRes?.ok) {
      const catJson = (await catRes.json()) as { data?: Array<{ attributes?: { title?: string } }> };
      cats = (catJson.data || []).map((c) => cleanStr(c.attributes?.title)).filter(Boolean);
    }
  }

  if (kAttr) {
    const isAdult = Boolean(kAttr.nsfw || kAttr.ageRating === 'R18');
    if (isAdult && !allowAdult) return null;
    const poster = cleanStr(
      kAttr.posterImage?.original || kAttr.posterImage?.large || kAttr.posterImage?.medium || kAttr.posterImage?.small
    );
    const banner = cleanStr(kAttr.coverImage?.original || kAttr.coverImage?.large) || null;
    const scoreRaw = kAttr.averageRating ? Number(kAttr.averageRating) : NaN;
    const year = kAttr.startDate ? toIntOrNull(kAttr.startDate.slice(0, 4)) : null;
    const sub = (kAttr.subtype || '').toLowerCase();
    const country = sub === 'manhwa' ? 'KR' : sub === 'manhua' ? 'CN' : 'JP';

    return {
      id: anilistId,
      idMal: null,
      title: {
        romaji: cleanStr(kAttr.titles?.en_jp || kAttr.canonicalTitle || kAttr.titles?.en || titleHint || 'Untitled'),
        english: cleanStr(kAttr.titles?.en || kAttr.canonicalTitle) || null,
        native: cleanStr(kAttr.titles?.ja_jp) || null
      },
      coverImage: { extraLarge: poster, large: poster, color: null },
      bannerImage: banner,
      format: mapKitsuFormat(kAttr.subtype, 'manga'),
      status: mapKitsuStatus(kAttr.status),
      chapters: toIntOrNull(kAttr.chapterCount),
      volumes: toIntOrNull(kAttr.volumeCount),
      averageScore: Number.isFinite(scoreRaw) && scoreRaw > 0 ? Math.round(scoreRaw) : null,
      countryOfOrigin: country,
      genres: cats.slice(0, 6),
      isAdult,
      description: stripTags(kAttr.synopsis || kAttr.description) || null,
      startDate: year ? { year } : null
    };
  }

  // Server-side MangaDex title-hint fallback when Kitsu lacks an AniList manga mapping
  if (isServer() && titleHint?.trim()) {
    const md = await queryMangaDexCatalog({ search: titleHint.trim(), page: 1 }, allowAdult);
    const exact = md.media.find((m) => m.id === anilistId) || md.media[0];
    if (exact) return { ...exact, id: anilistId };
  }

  // Last-resort synthetic MangaDetail when titleHint is explicitly known by caller (e.g. reader modal)
  if (titleHint?.trim()) {
    return {
      id: anilistId,
      idMal: null,
      title: { romaji: titleHint.trim(), english: titleHint.trim(), native: null },
      coverImage: { extraLarge: '', large: '', color: null },
      bannerImage: null,
      format: 'MANGA',
      status: null,
      chapters: null,
      volumes: null,
      averageScore: null,
      countryOfOrigin: 'JP',
      genres: [],
      isAdult: false,
      description: null,
      startDate: null
    };
  }

  return null;
}
