export const ANILIST_API = 'https://graphql.anilist.co';

export interface MediaTag {
  name: string;
  rank: number | null;
  isMediaSpoiler: boolean | null;
  isAdult: boolean | null;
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
  tags?: MediaTag[] | null;
  officialDubLangs?: string[];
  description?: string | null;
  trailer?: { id: string; site: string } | null;
}

export const MEDIA_FIELDS = `
  id idMal
  title { romaji english native }
  coverImage { extraLarge large color }
  bannerImage format status episodes averageScore seasonYear genres isAdult
  tags { name rank isMediaSpoiler isAdult }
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
  tags?: MediaTag[] | null;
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
  tags { name rank isMediaSpoiler isAdult }
`;

export const HOME_QUERY = `query($season: MediaSeason, $year: Int) {
  trending: Page(perPage: 12) { media(type: ANIME, sort: TRENDING_DESC __ADULT__) { ${MEDIA_FIELDS} description(asHtml: false) trailer { id site } } }
  season: Page(perPage: 12) { media(type: ANIME, season: $season, seasonYear: $year, sort: POPULARITY_DESC __ADULT__) { ${MEDIA_FIELDS} description(asHtml: false) trailer { id site } } }
  airing: Page(perPage: 12) { media(type: ANIME, status: RELEASING, sort: [TRENDING_DESC, POPULARITY_DESC], __ADULT__) { ${MEDIA_FIELDS} description(asHtml: false) trailer { id site } } }
  top: Page(perPage: 10) { media(type: ANIME, sort: SCORE_DESC __ADULT__) { ${MEDIA_FIELDS} } }
  movies: Page(perPage: 12) { media(type: ANIME, format: MOVIE, sort: POPULARITY_DESC __ADULT__) { ${MEDIA_FIELDS} } }
  upcoming: Page(perPage: 12) { media(type: ANIME, status: NOT_YET_RELEASED, sort: POPULARITY_DESC __ADULT__) { ${MEDIA_FIELDS} } }
  classics: Page(perPage: 12) { media(type: ANIME, startDate_lesser: 20160101, format_in: [TV, MOVIE], sort: SCORE_DESC __ADULT__) { ${MEDIA_FIELDS} } }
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

export function isPlaceholderCoverUrl(raw?: string | null): boolean {
  if (!raw) return true;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return true;
  return (
    /\/default\.(jpg|jpeg|png|webp)(\?.*)?$/i.test(cleaned) ||
    cleaned.includes('/banners/blank/') ||
    cleaned.includes('/no-image') ||
    cleaned.includes('questionmark')
  );
}

export function upgradeCoverUrl(raw?: string | null): string {
  if (!raw) return '';
  let cleaned = raw.trim();
  if (!cleaned || isPlaceholderCoverUrl(cleaned)) return '';

  // Unwrap local MangaDex proxy to upgrade the inner URL, then re-wrap cleanly
  if (cleaned.startsWith('/api/v1/manga/image?')) {
    try {
      const u = new URL(cleaned, 'https://loft.local');
      const inner = u.searchParams.get('url');
      if (inner) {
        const upgraded = upgradeCoverUrl(inner);
        if (upgraded && upgraded !== inner) {
          u.searchParams.set('url', upgraded);
          return `${u.pathname}${u.search}`;
        }
      }
    } catch {
      // keep original
    }
    return cleaned;
  }

  // AniList: /cover/small/ or /cover/medium/ -> /cover/large/ (AniList extraLarge CDN path)
  if (/anilist\.co\/file\/anilistcdn\/media\/.+\/cover\/(small|medium)\//i.test(cleaned)) {
    cleaned = cleaned.replace(/\/cover\/(small|medium)\//i, '/cover/large/');
  }

  // MangaDex: upgrade tiny .256.jpg thumbs to crisp .512.jpg (avoid multi-MB full PNGs on card grids)
  if (/^https:\/\/uploads\.mangadex\.org\/covers\/[^/]+\/[^/]+\.256\.jpg(\?.*)?$/i.test(cleaned)) {
    cleaned = cleaned.replace(/\.256\.jpg(\?.*)?$/i, '.512.jpg$1');
  }

  // Kitsu: tiny/small/medium -> large (reliable fast high-res) instead of huge original PNGs that can 404/timeout
  if (/^https:\/\/media\.kitsu\.(io|app)\/(anime|manga)\/(poster_images|cover_images)\/[^/]+\/(tiny|small|medium)\./i.test(cleaned)) {
    cleaned = cleaned.replace(/\/(tiny|small|medium)\./i, '/large.');
  }

  // MyAnimeList / Jikan: strip small thumbnail resize prefix and upgrade to large image
  if (/^https:\/\/cdn\.myanimelist\.net\/r\/\d+x\d+\/images\/(anime|manga)\//i.test(cleaned)) {
    cleaned = cleaned.replace(/\/r\/\d+x\d+\//i, '/');
  }
  if (/^https:\/\/cdn\.myanimelist\.net\/images\/(anime|manga)\/\d+\/\d+[ts](\.(jpg|webp))(\?.*)?$/i.test(cleaned)) {
    cleaned = cleaned.replace(/(\d+)[ts](\.(jpg|webp))(\?.*)?$/i, '$1l$2$4');
  }
  if (/^https:\/\/cdn\.myanimelist\.net\/images\/(anime|manga)\/\d+\/\d+(\.(jpg|webp))(\?.*)?$/i.test(cleaned)) {
    cleaned = cleaned.replace(/(\d+)(\.(jpg|webp))(\?.*)?$/i, '$1l$2$4');
  }

  return cleaned;
}

export function coverOf(
  m: Pick<Media, 'bannerImage'> & {
    coverImage?: { extraLarge?: string | null; large?: string | null; medium?: string | null } | null;
  }
): string {
  const candidates = [m.coverImage?.extraLarge, m.coverImage?.large, m.coverImage?.medium, m.bannerImage];
  for (const c of candidates) {
    const upgraded = upgradeCoverUrl(c);
    if (upgraded) return upgraded;
  }
  return '';
}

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
  allVAs?: Array<{ id: number; languageV2?: string | null }>;
  ptVAs?: Array<{ id: number }>;
  esVAs?: Array<{ id: number }>;
  frVAs?: Array<{ id: number }>;
  deVAs?: Array<{ id: number }>;
  itVAs?: Array<{ id: number }>;
  koVAs?: Array<{ id: number }>;
}

export interface ExternalLinkInfo {
  site: string;
  url: string | null;
  type: string | null;
  color?: string | null;
  language?: string | null;
}

export function getOfficialStreamingLinks(
  links?: Array<ExternalLinkInfo | null> | null
): Array<{ site: string; url: string; color?: string | null; language?: string | null }> {
  if (!Array.isArray(links) || !links.length) return [];
  const seen = new Set<string>();
  const out: Array<{ site: string; url: string; color?: string | null; language?: string | null }> = [];
  for (const link of links) {
    if (!link || link.type !== 'STREAMING' || !link.url || !link.site) continue;
    const rawUrl = link.url.trim();
    if (!/^https:\/\//i.test(rawUrl)) continue;
    const key = link.site.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      site: link.site.trim(),
      url: rawUrl,
      color: link.color ?? null,
      language: link.language ?? null
    });
  }
  return out;
}

export type MediaDetail = Media & {
  description: string | null;
  duration: number | null;
  season: string | null;
  studios: { nodes: { id?: number; name: string }[] } | null;
  trailer: { id: string; site: string } | null;
  nextAiringEpisode?: { airingAt: number; episode: number } | null;
  streamingEpisodes?: StreamingEpisodeInfo[] | null;
  externalLinks?: Array<ExternalLinkInfo | null> | null;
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

export const DETAIL_QUERY = `query($id: Int) {
  Media(id: $id, type: ANIME) {
    ${MEDIA_FIELDS}
    description(asHtml: false)
    duration
    season
    studios(isMain: true) { nodes { id name } }
    trailer { id site }
    nextAiringEpisode { airingAt episode }
    streamingEpisodes { title thumbnail url site }
    externalLinks { site url type color language }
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
        allVAs: voiceActors {
          id
          languageV2
        }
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
    recommendations(perPage: 20, sort: RATING_DESC) {
      nodes {
        mediaRecommendation {
          ${MEDIA_FIELDS}
        }
      }
    }
  }
}`;

export const WATCH_MEDIA_QUERY = `query($id: Int) {
  Media(id: $id, type: ANIME) {
    ${MEDIA_FIELDS}
    streamingEpisodes { title thumbnail url site }
  }
}`;

const ANILIST_VA_LANG_MAP: Record<string, string> = {
  portuguese: 'pt',
  'brazilian portuguese': 'pt',
  english: 'en',
  spanish: 'es',
  'latin american spanish': 'es',
  'castilian spanish': 'es',
  french: 'fr',
  german: 'de',
  italian: 'it',
  korean: 'ko',
  chinese: 'zh',
  mandarin: 'zh',
  cantonese: 'zh',
  thai: 'th',
  indonesian: 'id',
  russian: 'ru',
  arabic: 'ar',
  polish: 'pl',
  turkish: 'tr',
  vietnamese: 'vi',
  ukrainian: 'uk',
  hungarian: 'hu',
  hebrew: 'he',
  dutch: 'nl',
  czech: 'cs',
  romanian: 'ro',
  greek: 'el',
  persian: 'fa',
  hindi: 'hi',
  tagalog: 'fil',
  filipino: 'fil',
  swedish: 'sv',
  catalan: 'ca'
};

const DUB_LANG_PRIORITY = ['pt', 'en', 'es', 'fr', 'de', 'it', 'ko', 'zh', 'th', 'id', 'ru', 'ar'];

export function extractOfficialDubLangs(characters?: { edges?: CharacterEdge[] | null } | null): string[] {
  const edges = characters?.edges || [];
  const found = new Set<string>();
  if (edges.some((e) => (e.ptVAs?.length || 0) > 0)) found.add('pt');
  if (edges.some((e) => (e.enVAs?.length || 0) > 0)) found.add('en');
  if (edges.some((e) => (e.esVAs?.length || 0) > 0)) found.add('es');
  if (edges.some((e) => (e.frVAs?.length || 0) > 0)) found.add('fr');
  if (edges.some((e) => (e.deVAs?.length || 0) > 0)) found.add('de');
  if (edges.some((e) => (e.itVAs?.length || 0) > 0)) found.add('it');
  if (edges.some((e) => (e.koVAs?.length || 0) > 0)) found.add('ko');
  for (const edge of edges) {
    for (const va of edge.allVAs || []) {
      const raw = (va.languageV2 || '').trim().toLowerCase();
      if (!raw || raw === 'japanese') continue;
      const mapped = ANILIST_VA_LANG_MAP[raw];
      if (mapped) {
        found.add(mapped);
      } else {
        for (const [label, code] of Object.entries(ANILIST_VA_LANG_MAP)) {
          if (raw.includes(label)) {
            found.add(code);
            break;
          }
        }
      }
    }
  }
  return Array.from(found).sort((a, b) => {
    const ia = DUB_LANG_PRIORITY.indexOf(a);
    const ib = DUB_LANG_PRIORITY.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}

export interface ScheduleEntry {
  id: number;
  episode: number;
  airingAt: number;
  media: Media;
}

export const SCHEDULE_QUERY = `query($start: Int, $end: Int, $page: Int) {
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

export const SEARCH_ANIME_QUERY = `query($q: String) {
  Page(perPage: 40) {
    media(type: ANIME, search: $q, sort: SEARCH_MATCH, __ADULT__) { ${MEDIA_FIELDS} }
  }
}`;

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

export const MANGA_DETAIL_QUERY = `query($id: Int) {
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
    recommendations(perPage: 20, sort: RATING_DESC) {
      nodes {
        mediaRecommendation { ${MANGA_FIELDS} }
      }
    }
  }
}`;

export function filterMangaDetailAdult(detail: MangaDetail, allowAdult: boolean): MangaDetail {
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

export const STAFF_PERSON_QUERY = `query($id: Int) {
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
}`;

type FilteredCharacterEdge = Omit<StaffCharacterEdge, 'media'> & {
  media: (Media | null)[];
};

export function filterStaffAdult(staff: StaffPerson, allowAdult: boolean): StaffPerson {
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

export function isSequelSeasonTitle(item: {
  title?: { english?: string | null; romaji?: string | null } | null;
}): boolean {
  const candidates = [item.title?.english, item.title?.romaji]
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .map((s) => s.toLowerCase().trim());
  for (const t of candidates) {
    if (
      /\b(?:season\s*(?:[2-9]|\d{2})|(?:[2-9]|1\d)(?:nd|rd|th)\s+season|final\s+season|last\s+season|part\s*[2-9]|cour\s*[2-9]|s[2-9]\b|the\s+final\s+chapters?|shippuden|after\s+story|brotherhood\s*$)\b/i.test(
        t
      )
    ) {
      // Allow FMA: Brotherhood since it's a standalone remake, skip explicit sequel markers
      if (/\bbrotherhood\s*$/i.test(t) && !/\b(?:season|part|final)\b/i.test(t)) continue;
      return true;
    }
    if (/\s+(?:ii|iii|iv|v|vi)(?:\s|$|:|-)/i.test(t)) return true;
    if (/\s+[2-9]$/.test(t) && !/\b(?:part|no|vol|mob\s+psycho)\b/i.test(t)) return true;
  }
  return false;
}

export function franchiseDedupeKey(item: {
  id?: number;
  title?: { english?: string | null; romaji?: string | null } | null;
}): string {
  const raw = (item.title?.english || item.title?.romaji || '').toLowerCase().trim();
  if (!raw) return `id:${item.id ?? 0}`;
  let s = raw
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+(?:the\s+)?(?:final|last|next|new)\s+season.*$/i, '')
    .replace(/\s+season\s+\d+.*$/i, '')
    .replace(/\s+\d+(?:st|nd|rd|th)\s+season.*$/i, '')
    .replace(/\s+part\s+\d+.*$/i, '')
    .replace(/\s+cour\s+\d+.*$/i, '')
    .replace(/\s+chapter\s+\d+.*$/i, '')
    .replace(/\s+(?:the\s+)?(?:movie|ova|ona|special|recap).*$/i, '')
    .replace(/\s*[:]\s+.*$/, '')
    .replace(/\s+[-–—]\s*.*$/, '')
    .replace(/\s+(?:ii|iii|iv|v|vi|vii)\s*$/i, '')
    .replace(/\s+[2-9]\s*$/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (s.length < 3) {
    s = raw.replace(/[^a-z0-9]+/g, ' ').trim();
  }
  return s || `id:${item.id ?? 0}`;
}
