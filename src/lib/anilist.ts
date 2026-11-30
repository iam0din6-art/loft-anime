export const ANILIST_API = 'https://graphql.anilist.co';

export interface Media {
  id: number;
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
  id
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
  trending: Page(perPage: 20) { media(type: ANIME, sort: TRENDING_DESC, isAdult: false) { ${MEDIA_FIELDS} } }
  season: Page(perPage: 20) { media(type: ANIME, season: $season, seasonYear: $year, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA_FIELDS} } }
  airing: Page(perPage: 20) { media(type: ANIME, status: RELEASING, sort: [TRENDING_DESC, POPULARITY_DESC], isAdult: false) { ${MEDIA_FIELDS} } }
  top: Page(perPage: 20) { media(type: ANIME, sort: SCORE_DESC, isAdult: false) { ${MEDIA_FIELDS} } }
}`;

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
        body: JSON.stringify({ query: HOME_QUERY, variables: { season, year } }),
        next: { revalidate: 900 }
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