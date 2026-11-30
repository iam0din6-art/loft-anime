import { cookies } from 'next/headers';

export const ANILIST_API = 'https://graphql.anilist.co';

function adultVar(): boolean | null {
  return cookies().get('loft_nsfw')?.value === '1' ? null : false;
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
}

const HOME_QUERY = `query($season: MediaSeason, $year: Int) {
  trending: Page(perPage: 20) { media(type: ANIME, sort: TRENDING_DESC __ADULT__) { ${MEDIA_FIELDS} } }
  season: Page(perPage: 20) { media(type: ANIME, season: $season, seasonYear: $year, sort: POPULARITY_DESC __ADULT__) { ${MEDIA_FIELDS} } }
  airing: Page(perPage: 20) { media(type: ANIME, status: RELEASING, sort: [TRENDING_DESC, POPULARITY_DESC], __ADULT__) { ${MEDIA_FIELDS} } }
  top: Page(perPage: 20) { media(type: ANIME, sort: SCORE_DESC __ADULT__) { ${MEDIA_FIELDS} } }
}`;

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
  let lastError = 'AniList unavailable';

  for (let attempt = 0; attempt < 3; attempt++) {
    let res: Response;
    try {
      res = await fetch(ANILIST_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query: HOME_QUERY.replace(/__ADULT__/g, adultClause()),
          variables: { season, year }
        }),
        cache: 'no-store'
      });
    } catch {
      lastError = 'network';
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      continue;
    }

    if (res.status === 429) {
      const wait = Math.min(Number(res.headers.get('Retry-After')) || 4, 20);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    if (!res.ok) throw new Error(`AniList ${res.status}`);

    const json = await res.json();
    if (json.errors) throw new Error(json.errors[0]?.message || 'AniList error');
    const d = json.data;
    return {
      trending: d.trending?.media ?? [],
      season: d.season?.media ?? [],
      airing: d.airing?.media ?? [],
      top: d.top?.media ?? []
    };
  }
  throw new Error(lastError);
}

export function titleOf(m: Media, locale: string): string {
  if (locale === 'en' || !m.title.english) return m.title.english || m.title.romaji;
  return m.title.english || m.title.romaji;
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
  sort?: string;
}

export interface BrowseResult {
  media: Media[];
  hasNext: boolean;
  total: number;
}

export async function getBrowse(vars: BrowseVars): Promise<BrowseResult> {
  const clause = adultClause();

  // Build media arguments dynamically: passing `season: null` makes AniList
  // ignore `seasonYear`, so null filters must be omitted entirely.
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
  let lastError = 'AniList unavailable';
  for (let attempt = 0; attempt < 3; attempt++) {
    let res: Response;
    try {
      res = await fetch(ANILIST_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables: { page: vars.page ?? 1 } }),
        cache: 'no-store'
      });
    } catch {
      lastError = 'network';
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      continue;
    }
    if (res.status === 429) {
      const wait = Math.min(Number(res.headers.get('Retry-After')) || 4, 20);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    if (!res.ok) throw new Error(`AniList ${res.status}`);
    const json = await res.json();
    if (json.errors) throw new Error(json.errors[0]?.message || 'AniList error');
    const page = json.data.Page;
    return { media: page.media ?? [], hasNext: page.pageInfo.hasNextPage, total: page.pageInfo.total };
  }
  throw new Error(lastError);
}

export async function getGenres(): Promise<string[]> {
  const res = await fetch(ANILIST_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query: '{ GenreCollection }' }),
    cache: 'no-store'
  });
  const json = await res.json();
  const list: string[] = json.data?.GenreCollection ?? [];
  // Hide the Hentai genre entirely unless +18 is enabled.
  return adultVar() === false ? list.filter((g) => g !== 'Hentai') : list;
}

/* --------------------------------- Search --------------------------------- */

const SEARCH_QUERY = `query($q: String) {
  Page(perPage: 40) {
    media(type: ANIME, search: $q, sort: SEARCH_MATCH, __ADULT__) { ${MEDIA_FIELDS} }
  }
}`;

export async function getSearch(q: string): Promise<Media[]> {
  const query = SEARCH_QUERY.replace(/__ADULT__/g, adultClause());
  let lastError = 'AniList unavailable';
  for (let attempt = 0; attempt < 3; attempt++) {
    let res: Response;
    try {
      res = await fetch(ANILIST_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables: { q } }),
        cache: 'no-store'
      });
    } catch {
      lastError = 'network';
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      continue;
    }
    if (res.status === 429) {
      const wait = Math.min(Number(res.headers.get('Retry-After')) || 4, 20);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    if (!res.ok) throw new Error(`AniList ${res.status}`);
    const json = await res.json();
    if (json.errors) throw new Error(json.errors[0]?.message || 'AniList error');
    return json.data.Page.media ?? [];
  }
  throw new Error(lastError);
}

/* --------------------------------- Detail --------------------------------- */

const DETAIL_QUERY = `query($id: Int) {
  Media(id: $id, type: ANIME) {
    ${MEDIA_FIELDS}
    description(asHtml: false)
    duration
    season
    studios(isMain: true) { nodes { name } }
    trailer { id site }
  }
}`;

export type MediaDetail = Media & {
  description: string | null;
  duration: number | null;
  season: string | null;
  studios: { nodes: { name: string }[] } | null;
  trailer: { id: string; site: string } | null;
};

export async function getMedia(id: number): Promise<MediaDetail | null> {
  const res = await fetch(ANILIST_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query: DETAIL_QUERY, variables: { id } }),
    next: { revalidate: 900 }
  });
  if (!res.ok) return null;
  const json = await res.json();
  if (json.errors) return null;
  return json.data.Media ?? null;
}