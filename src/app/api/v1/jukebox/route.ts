import { NextRequest, NextResponse } from 'next/server';
import { getAnimeThemes, parseThemeEntry } from '@/lib/themes';

export const dynamic = 'force-dynamic';

export interface JukeboxTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  art?: string;
  url: string;
  kind: 'OP' | 'ED';
  label: string;
  source?: 'deezer' | 'itunes';
  animeTitle: string;
}

interface ItunesResult {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
}

interface DeezerResult {
  id?: number;
  title?: string;
  preview?: string;
  artist?: { name?: string };
  album?: { title?: string; cover_medium?: string; cover?: string };
}

interface RawCandidateTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  art?: string;
  url: string;
  source: 'deezer' | 'itunes';
}

interface ResolvedAnime {
  id: number;
  idMal: number;
  title: string;
  romaji: string;
  native: string;
  cover: string;
  score: number;
}

const g = globalThis as typeof globalThis & {
  __loftJukeboxCacheV5?: Map<string, { payload: Record<string, unknown>; expiresAt: number }>;
  __loftJukeboxAnimeCacheV5?: Map<string, { animes: ResolvedAnime[]; expiresAt: number }>;
};
const searchCache = g.__loftJukeboxCacheV5 ?? (g.__loftJukeboxCacheV5 = new Map());
const animeCache = g.__loftJukeboxAnimeCacheV5 ?? (g.__loftJukeboxAnimeCacheV5 = new Map());

// Strictly reject covers, remixes, karaoke, instrumentals, fandubs, and parody versions.
// Official TV Size / Opening / Ending versions are intentionally kept.
const REJECT_PATTERNS =
  /\b(slowed|reverb|nightcore|8[- ]?bit|music box|lullaby|karaoke|instrumental|off vocal|no vocal|minus one|tribute|ringtone|orchestra|piano cover|piano solo|for piano|violin cover|acoustic cover|guitar cover|drum cover|bass cover|metal version|rock cover|spanish version|english version|english cover|portuguese version|pt[- ]?br|fandub|dublado|versao em portugues|cover by|parody|lo-?fi|sped up|speed up|bass boosted|phonk|remix|mashup|karaoke version|guide melody|vocaloid cover|synthesia|tutorial|bgm|ost version)\b/i;

const ARTIST_STOPWORDS = new Set(['feat', 'ft', 'featuring', 'with', 'and', 'the', 'x', 'vs']);

function normalize(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function significantWords(str: string, stopwords?: Set<string>): string[] {
  return normalize(str)
    .split(' ')
    .filter((w) => w.length >= 2 && (!stopwords || !stopwords.has(w)));
}

function scoreTitleMatch(candidateTitle: string, targetTitle: string): number {
  const t = normalize(candidateTitle);
  const q = normalize(targetTitle);
  if (!t || !q) return 0;

  // Strip common official suffixes like "(TV Size)" or "- From THE FIRST TAKE"
  const tClean = t.replace(/\b(tv size|short ver|anime ver|full ver|single ver|opening|ending)\b/g, '').trim() || t;

  if (tClean === q || t === q) return 70;
  if (q.length >= 3 && (tClean.startsWith(`${q} `) || tClean.endsWith(` ${q}`))) return 55;
  if (q.length >= 4 && tClean.includes(q)) return 46;
  if (tClean.length >= 4 && q.includes(tClean) && tClean.length / q.length >= 0.65) return 38;

  const qWords = significantWords(q);
  if (!qWords.length) return 0;
  const tWordSet = new Set(significantWords(tClean));
  const hits = qWords.filter((w) => tWordSet.has(w)).length;
  const ratio = hits / qWords.length;

  // Require full match for 1-word titles, >= 60% for multi-word titles
  if (qWords.length === 1) return hits === 1 ? 44 : 0;
  if (ratio >= 0.6) return Math.round(ratio * 42);
  return 0;
}

function scoreArtistMatch(candidateArtist: string, targetArtist: string): number {
  const a = normalize(candidateArtist);
  const q = normalize(targetArtist);
  if (!q) return 0;
  if (!a) return 0;

  // MAL sometimes lists multiple artists separated by commas or "&"
  const artistParts = targetArtist
    .split(/,|&|\bfeat\.?\b|\bft\.?\b|\bwith\b|\bx\b/i)
    .map((p) => normalize(p.replace(/\([^)]*\)/g, ' ')))
    .filter((p) => p.length >= 2);

  for (const part of [q, ...artistParts]) {
    if (a === part) return 55;
    if (part.length >= 3 && (a.includes(part) || part.includes(a))) return 42;
  }

  const qWords = significantWords(q, ARTIST_STOPWORDS);
  if (!qWords.length) return 0;
  const aWords = significantWords(a, ARTIST_STOPWORDS);
  const hits = qWords.filter((w) => aWords.some((aw) => aw === w || (w.length >= 4 && aw.includes(w)))).length;
  const ratio = hits / qWords.length;
  if (ratio >= 0.5) return Math.round(ratio * 38);
  return 0;
}

function scoreAnimeCandidate(
  media: {
    popularity?: number | null;
    title?: { english?: string | null; romaji?: string | null; native?: string | null };
    synonyms?: string[] | null;
  },
  rawQuery: string
): number {
  const key = normalize(rawQuery);
  if (!key) return 0;
  const keyWords = significantWords(key);
  const names = [
    media.title?.english || '',
    media.title?.romaji || '',
    media.title?.native || '',
    ...(media.synonyms || [])
  ]
    .filter(Boolean)
    .map(normalize)
    .filter(Boolean);

  let best = 0;
  for (const name of names) {
    if (name === key) {
      best = Math.max(best, 100);
    } else if (name.startsWith(key)) {
      best = Math.max(best, 80);
    } else if (name.includes(key) && key.length >= 3) {
      best = Math.max(best, 65);
    } else if (key.includes(name) && name.length >= 4) {
      best = Math.max(best, 55);
    } else if (keyWords.length >= 2) {
      const nWords = new Set(significantWords(name));
      const hits = keyWords.filter((w) => nWords.has(w)).length;
      const ratio = hits / keyWords.length;
      if (ratio >= 0.6) best = Math.max(best, Math.round(ratio * 60));
    }
  }
  if (best === 0) return 0;
  // Tie-break slightly by popularity so main TV series beat obscure specials
  return best + Math.min(12, Math.log10((media.popularity || 1) + 1) * 2);
}

async function searchItunes(term: string, limit = 6, country?: string): Promise<RawCandidateTrack[]> {
  try {
    const cc = country ? `&country=${encodeURIComponent(country)}` : '';
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=${limit}${cc}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/2.0' },
      signal: AbortSignal.timeout(4500),
      cache: 'no-store'
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: ItunesResult[] };
    return (data.results || [])
      .filter((r) => typeof r.previewUrl === 'string' && r.previewUrl.startsWith('https://'))
      .map((r) => ({
        id: `it-${r.trackId || r.previewUrl}`,
        title: r.trackName || 'Untitled',
        artist: r.artistName || 'Unknown Artist',
        album: r.collectionName || '',
        art: (r.artworkUrl100 || '').replace('100x100bb', '200x200bb'),
        url: r.previewUrl as string,
        source: 'itunes' as const
      }));
  } catch {
    return [];
  }
}

async function searchDeezer(term: string, limit = 6): Promise<RawCandidateTrack[]> {
  try {
    const url = `https://api.deezer.com/search?q=${encodeURIComponent(term)}&limit=${limit}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/2.0' },
      signal: AbortSignal.timeout(4500),
      cache: 'no-store'
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: DeezerResult[] };
    return (data.data || [])
      .filter((r) => typeof r.preview === 'string' && r.preview.startsWith('https://'))
      .map((r) => ({
        id: `dz-${r.id || r.preview}`,
        title: r.title || 'Untitled',
        artist: r.artist?.name || 'Unknown Artist',
        album: r.album?.title || '',
        art: r.album?.cover_medium || r.album?.cover || '',
        url: r.preview as string,
        source: 'deezer' as const
      }));
  } catch {
    return [];
  }
}

async function resolveAnimeCandidates(query: string): Promise<ResolvedAnime[]> {
  const key = normalize(query);
  if (!key || key.length < 2) return [];
  const cached = animeCache.get(key);
  if (cached && Date.now() < cached.expiresAt) return cached.animes;

  try {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
      body: JSON.stringify({
        query: `query($q: String) {
          Page(page: 1, perPage: 10) {
            media(search: $q, type: ANIME, sort: [SEARCH_MATCH]) {
              id
              idMal
              format
              popularity
              title { english romaji native }
              synonyms
              coverImage { large }
            }
          }
        }`,
        variables: { q: query }
      })
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: {
        Page?: {
          media?: Array<{
            id: number;
            idMal: number | null;
            format?: string | null;
            popularity?: number | null;
            title?: { english?: string | null; romaji?: string | null; native?: string | null };
            synonyms?: string[] | null;
            coverImage?: { large?: string | null };
          }>;
        };
      };
    };

    const ranked: ResolvedAnime[] = (json.data?.Page?.media || [])
      .filter((m): m is typeof m & { idMal: number } => Boolean(m?.idMal))
      .map((m) => {
        let score = scoreAnimeCandidate(m, query);
        if (score > 0 && (m.format === 'TV' || m.format === 'ONA')) score += 4;
        return {
          id: m.id,
          idMal: m.idMal,
          title: m.title?.english || m.title?.romaji || m.title?.native || query,
          romaji: m.title?.romaji || '',
          native: m.title?.native || '',
          cover: m.coverImage?.large || '',
          score
        };
      })
      .filter((m) => m.score >= 45)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    if (animeCache.size > 200) {
      const first = animeCache.keys().next().value;
      if (first !== undefined) animeCache.delete(first);
    }
    animeCache.set(key, {
      animes: ranked,
      expiresAt: Date.now() + (ranked.length ? 2 * 60 * 60 * 1000 : 15 * 60 * 1000)
    });
    return ranked;
  } catch {
    return [];
  }
}

async function resolveBestOfficialPreview(
  title: string,
  artist: string,
  meta: { kind: 'OP' | 'ED'; label: string; animeTitle: string }
): Promise<JukeboxTrack | null> {
  const primaryTitle = title
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[★☆♪♥♡]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const primaryArtist = artist
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const altTitleMatch = title.match(/\(([^)]{2,45})\)/);
  const altTitle = altTitleMatch ? altTitleMatch[1].trim() : '';
  const hasArtist = primaryArtist.length >= 2;

  const searchTitle = primaryTitle || title;
  const cleanQ = `${searchTitle} ${primaryArtist}`.trim();
  const [dz, it] = await Promise.all([searchDeezer(cleanQ, 6), searchItunes(cleanQ, 6)]);
  const pool: RawCandidateTrack[] = [...dz, ...it];

  if (altTitle && pool.length < 4) {
    const altQ = `${altTitle} ${primaryArtist}`.trim();
    const [dzAlt, itAlt] = await Promise.all([searchDeezer(altQ, 4), searchItunes(altQ, 4, 'JP')]);
    pool.push(...dzAlt, ...itAlt);
  }

  if (!pool.length) {
    const itJp = await searchItunes(cleanQ, 5, 'JP');
    pool.push(...itJp);
  }
  if (!pool.length) return null;

  const scored = pool
    .filter((track) => !REJECT_PATTERNS.test(`${track.title} ${track.album || ''} ${track.artist}`))
    .map((track) => {
      const t1 = scoreTitleMatch(track.title, searchTitle);
      const t2 = altTitle ? scoreTitleMatch(track.title, altTitle) : 0;
      const titleScore = Math.max(t1, t2);
      const artistScore = hasArtist ? scoreArtistMatch(track.artist, primaryArtist) : 0;

      // Require BOTH title AND artist match whenever MAL specifies an artist,
      // preventing unrelated songs with a similar word from leaking in.
      const valid = hasArtist
        ? titleScore >= 36 && artistScore >= 24 && titleScore + artistScore >= 68
        : titleScore >= 50;

      const total = titleScore + artistScore + (track.source === 'deezer' ? 2 : 0);
      return { track, valid, total };
    })
    .filter((entry) => entry.valid)
    .sort((a, b) => b.total - a.total);

  if (!scored.length) return null;
  const best = scored[0].track;
  return {
    ...best,
    id: `${meta.kind}-${meta.label}-${best.id}`,
    title: primaryTitle || best.title,
    artist: primaryArtist || best.artist,
    kind: meta.kind,
    label: meta.label,
    animeTitle: meta.animeTitle
  };
}

function dedupeTracks(list: JukeboxTrack[]): JukeboxTrack[] {
  const seenUrl = new Set<string>();
  const out: JukeboxTrack[] = [];
  for (const t of list) {
    if (t.kind !== 'OP' && t.kind !== 'ED') continue;
    if (!t.url || seenUrl.has(t.url)) continue;
    seenUrl.add(t.url);
    out.push(t);
  }
  return out;
}

export async function GET(req: NextRequest) {
  const rawQ = (req.nextUrl.searchParams.get('q') || '').trim().slice(0, 120);
  const idMalParam = Number(req.nextUrl.searchParams.get('idMal') || '0');
  const hasDirectMal = Number.isInteger(idMalParam) && idMalParam > 0;
  const directTitle = (req.nextUrl.searchParams.get('title') || rawQ).trim().slice(0, 120);
  const directAniId = Number(req.nextUrl.searchParams.get('id') || '0');
  const bypassCache = req.nextUrl.searchParams.get('fresh') === '1';

  if (!rawQ && !hasDirectMal) {
    return NextResponse.json({ tracks: [], anime: null });
  }

  const cacheKey = hasDirectMal ? `mal:${idMalParam}` : normalize(rawQ);
  if (!bypassCache) {
    const hit = searchCache.get(cacheKey);
    if (hit && Date.now() < hit.expiresAt) {
      return NextResponse.json(hit.payload, {
        headers: { 'Cache-Control': 'public, max-age=180' }
      });
    }
  }

  try {
    // Strictly resolve against verified Anime entries and their official MAL/Jikan OP/ED list.
    // Never fall back to raw Deezer/iTunes search results (avoids unrelated non-anime songs).
    const candidates: ResolvedAnime[] = hasDirectMal
      ? [
          {
            id: Number.isInteger(directAniId) && directAniId > 0 ? directAniId : idMalParam,
            idMal: idMalParam,
            title: directTitle || `Anime #${idMalParam}`,
            romaji: '',
            native: '',
            cover: '',
            score: 100
          }
        ]
      : await resolveAnimeCandidates(rawQ);

    let tracks: JukeboxTrack[] = [];
    let matchedAnime: { id: number; title: string; cover: string } | null = null;

    for (const anime of candidates) {
      const themes = await getAnimeThemes(anime.idMal);
      const themeJobs = [
        ...themes.openings.slice(0, 8).map((raw, i) => ({ raw, kind: 'OP' as const, label: `OP ${i + 1}` })),
        ...themes.endings.slice(0, 6).map((raw, i) => ({ raw, kind: 'ED' as const, label: `ED ${i + 1}` }))
      ];
      if (!themeJobs.length) continue;

      const resolved = await Promise.all(
        themeJobs.map((job) => {
          const parsed = parseThemeEntry(job.raw);
          return resolveBestOfficialPreview(parsed.title, parsed.artist, {
            kind: job.kind,
            label: job.label,
            animeTitle: anime.title
          });
        })
      );

      const verified = dedupeTracks(resolved.filter((t): t is JukeboxTrack => Boolean(t)));
      if (verified.length > 0) {
        tracks = verified.slice(0, 14);
        matchedAnime = { id: anime.id, title: anime.title, cover: anime.cover };
        break;
      }
    }

    const payload = {
      tracks,
      anime: matchedAnime
    };

    if (tracks.length > 0) {
      if (searchCache.size > 150) {
        const first = searchCache.keys().next().value;
        if (first !== undefined) searchCache.delete(first);
      }
      searchCache.set(cacheKey, { payload, expiresAt: Date.now() + 10 * 60 * 1000 });
    }

    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'public, max-age=300' }
    });
  } catch {
    return NextResponse.json({ tracks: [], anime: null }, { status: 500 });
  }
}
