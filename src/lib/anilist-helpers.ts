export const ANILIST_API = 'https://graphql.anilist.co';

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

export const MEDIA_FIELDS = `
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

export const MANGA_FIELDS = `
  id idMal
  title { romaji english native }
  synonyms
  coverImage { extraLarge large color }
  bannerImage format status chapters volumes averageScore countryOfOrigin genres isAdult
  startDate { year }
`;

export const HOME_QUERY = `query($season: MediaSeason, $year: Int) {
  trending: Page(perPage: 20) { media(type: ANIME, sort: TRENDING_DESC __ADULT__) { ${MEDIA_FIELDS} description(asHtml: false) trailer { id site } } }
  season: Page(perPage: 20) { media(type: ANIME, season: $season, seasonYear: $year, sort: POPULARITY_DESC __ADULT__) { ${MEDIA_FIELDS} description(asHtml: false) trailer { id site } } }
  airing: Page(perPage: 20) { media(type: ANIME, status: RELEASING, sort: [TRENDING_DESC, POPULARITY_DESC], __ADULT__) { ${MEDIA_FIELDS} description(asHtml: false) trailer { id site } } }
  top: Page(perPage: 20) { media(type: ANIME, sort: SCORE_DESC __ADULT__) { ${MEDIA_FIELDS} } }
  movies: Page(perPage: 20) { media(type: ANIME, format: MOVIE, sort: POPULARITY_DESC __ADULT__) { ${MEDIA_FIELDS} } }
  upcoming: Page(perPage: 20) { media(type: ANIME, status: NOT_YET_RELEASED, sort: POPULARITY_DESC __ADULT__) { ${MEDIA_FIELDS} } }
  classics: Page(perPage: 20) { media(type: ANIME, startDate_lesser: 20160101, format_in: [TV, MOVIE], sort: SCORE_DESC __ADULT__) { ${MEDIA_FIELDS} } }
}`;

export const HOME_MANGA_QUERY = `query {
  Page(page: 1, perPage: 18) {
    media(type: MANGA, sort: [TRENDING_DESC] __ADULT__) { ${MANGA_FIELDS} }
  }
}`;

export const ALL_ANILIST_GENRES = [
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

export function currentSeason() {
  const d = new Date();
  const seasons = ['WINTER', 'SPRING', 'SUMMER', 'FALL'] as const;
  return { season: seasons[Math.floor(d.getMonth() / 3)], year: d.getFullYear() };
}

export function currentUtcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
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
