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
  kind?: 'OP' | 'ED' | 'SONG';
  label?: string;
  source?: 'deezer' | 'itunes';
  animeTitle?: string;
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

interface ResolvedAnime {
  id: number;
  idMal: number | null;
  title: string;
  romaji: string;
  native: string;
  cover: string;
}

const g = globalThis as typeof globalThis & {
  __loftJukeboxCacheV3?: Map<string, { payload: Record<string, unknown>; expiresAt: number }>;
  __loftJukeboxAnimeCacheV3?: Map<string, { anime: ResolvedAnime | null; expiresAt: number }>;
};
const searchCache = g.__loftJukeboxCacheV3 ?? (g.__loftJukeboxCacheV3 = new Map());
const animeCache = g.__loftJukeboxAnimeCacheV3 ?? (g.__loftJukeboxAnimeCacheV3 = new Map());

const SPAM_PATTERNS =
  /\b(slowed|reverb|nightcore|8[- ]?bit|music box|lullaby|karaoke|instrumental|tribute|ringtone|orchestra|piano cover|piano solo|for piano|violin cover|acoustic cover|guitar cover|metal version|spanish version|english version|guide melody|lo-?fi|sped up|bass boosted|phonk|remix|parody|cover)\b/i;

function normalize(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreCandidate(track: JukeboxTrack, targetTitle: string, targetArtist: string): number {
  const t = normalize(track.title);
  const a = normalize(track.artist);
  const qTitle = normalize(targetTitle);
  const qArtist = normalize(targetArtist);
  let score = 0;

  if (SPAM_PATTERNS.test(`${track.title} ${track.album || ''}`)) {
    score -= 40;
  }

  if (qTitle) {
    if (t === qTitle) score += 60;
    else if (t.includes(qTitle)) score += 35;
    else if (qTitle.includes(t) && t.length >= 3) score += 20;
    else {
      const words = qTitle.split(' ').filter((w) => w.length >= 2);
      const hits = words.filter((w) => t.includes(w)).length;
      if (words.length) score += Math.round((hits / words.length) * 28);
    }
  }

  if (qArtist) {
    if (a === qArtist) score += 50;
    else if (a.includes(qArtist) || qArtist.includes(a)) score += 35;
    else {
      const aWords = qArtist.split(' ').filter((w) => w.length >= 2);
      const aHits = aWords.filter((w) => a.includes(w)).length;
      if (aWords.length) score += Math.round((aHits / aWords.length) * 24);
    }
  }

  // Prefer Deezer slightly only when scores tie (broader J-Pop catalog)
  if (track.source === 'deezer') score += 2;
  return score;
}

async function searchItunes(term: string, limit = 8, country?: string): Promise<JukeboxTrack[]> {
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

async function searchDeezer(term: string, limit = 8): Promise<JukeboxTrack[]> {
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

async function resolveAnime(query: string): Promise<ResolvedAnime | null> {
  const key = normalize(query);
  if (!key || key.length < 2) return null;
  const cached = animeCache.get(key);
  if (cached && Date.now() < cached.expiresAt) return cached.anime;

  try {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: AbortSignal.timeout(3500),
      body: JSON.stringify({
        query: `query($q: String) {
          Page(page: 1, perPage: 6) {
            media(search: $q, type: ANIME, sort: [SEARCH_MATCH]) {
              id
              idMal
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
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: {
        Page?: {
          media?: Array<{
            id: number;
            idMal: number | null;
            popularity?: number | null;
            title?: { english?: string | null; romaji?: string | null; native?: string | null };
            synonyms?: string[] | null;
            coverImage?: { large?: string | null };
          }>;
        };
      };
    };
    const list = json.data?.Page?.media || [];
    const matching = list
      .filter((m) => {
        if (!m?.idMal) return false;
        const candidates = [
          m.title?.english || '',
          m.title?.romaji || '',
          m.title?.native || '',
          ...(m.synonyms || [])
        ]
          .filter(Boolean)
          .map(normalize);
        return candidates.some(
          (c) => c === key || c.includes(key) || (key.length >= 4 && key.includes(c) && c.length >= 4)
        );
      })
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));

    const m = matching[0] || null;
    if (!m) {
      animeCache.set(key, { anime: null, expiresAt: Date.now() + 30 * 60 * 1000 });
      return null;
    }
    const finalAnime: ResolvedAnime = {
      id: m.id,
      idMal: m.idMal,
      title: m.title?.english || m.title?.romaji || m.title?.native || query,
      romaji: m.title?.romaji || '',
      native: m.title?.native || '',
      cover: m.coverImage?.large || ''
    };
    if (animeCache.size > 200) {
      const first = animeCache.keys().next().value;
      if (first !== undefined) animeCache.delete(first);
    }
    animeCache.set(key, { anime: finalAnime, expiresAt: Date.now() + 2 * 60 * 60 * 1000 });
    return finalAnime;
  } catch {
    return null;
  }
}

async function resolveBestPreview(
  title: string,
  artist: string,
  meta: { kind: 'OP' | 'ED' | 'SONG'; label: string; animeTitle?: string }
): Promise<JukeboxTrack | null> {
  // Strip parenthesized alt-scripts and decorative stars so Deezer/iTunes search cleanly
  const primaryTitle = title
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[★☆♪♥♡]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const primaryArtist = artist
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const altTitleMatch = title.match(/\(([^)]{2,40})\)/);
  const altTitle = altTitleMatch ? altTitleMatch[1].trim() : '';

  const searchTitle = primaryTitle || title;
  const cleanQ = `${searchTitle} ${primaryArtist}`.trim();
  const [dz, it] = await Promise.all([
    searchDeezer(cleanQ, 6),
    searchItunes(cleanQ, 6)
  ]);
  const pool = [...dz, ...it];

  if (altTitle && pool.length < 3) {
    const altQ = `${altTitle} ${primaryArtist}`.trim();
    const [dzAlt, itAlt] = await Promise.all([
      searchDeezer(altQ, 4),
      searchItunes(altQ, 4, 'JP')
    ]);
    pool.push(...dzAlt, ...itAlt);
  }

  if (!pool.length) {
    const [itJp] = await Promise.all([
      searchItunes(cleanQ, 5, 'JP')
    ]);
    pool.push(...itJp);
  }
  if (!pool.length) return null;

  const scored = pool
    .map((track) => {
      const s1 = scoreCandidate(track, searchTitle, primaryArtist);
      const s2 = altTitle ? scoreCandidate(track, altTitle, primaryArtist) : -999;
      const bestScore = Math.max(s1, s2);
      const titleHit =
        scoreCandidate(track, searchTitle, '') >= 18 ||
        (altTitle ? scoreCandidate(track, altTitle, '') >= 18 : false);
      return { track, score: bestScore, titleHit };
    })
    .filter((entry) => entry.score >= 30 && entry.titleHit)
    .sort((a, b) => b.score - a.score);

  if (!scored.length) return null;
  const best = scored[0].track;
  return {
    ...best,
    id: `${meta.kind}-${meta.label}-${best.id}`,
    kind: meta.kind,
    label: meta.label,
    animeTitle: meta.animeTitle
  };
}

function dedupeTracks(list: JukeboxTrack[]): JukeboxTrack[] {
  const seenUrl = new Set<string>();
  const seenKey = new Set<string>();
  const out: JukeboxTrack[] = [];
  for (const t of list) {
    if (!t.url || seenUrl.has(t.url)) continue;
    const normKey = `${normalize(t.title)}|${normalize(t.artist)}`;
    if (!t.kind && seenKey.has(normKey)) continue;
    seenUrl.add(t.url);
    seenKey.add(normKey);
    out.push(t);
  }
  return out;
}

export async function GET(req: NextRequest) {
  const rawQ = (req.nextUrl.searchParams.get('q') || '').trim().slice(0, 120);
  if (!rawQ) {
    return NextResponse.json({ tracks: [] });
  }

  const cacheKey = normalize(rawQ);
  const hit = searchCache.get(cacheKey);
  if (hit && Date.now() < hit.expiresAt) {
    return NextResponse.json(hit.payload, {
      headers: { 'Cache-Control': 'public, max-age=300' }
    });
  }

  try {
    const looksLikeSongByArtist = /\s+by\s+/i.test(rawQ) || rawQ.includes('"');
    const cleanDirectQuery = rawQ.replace(/\s*\(eps?[^)]*\)\s*/gi, ' ').replace(/\s+by\s+/gi, ' ').replace(/"/g, '').trim();

    const tracks: JukeboxTrack[] = [];
    let matchedAnime: { id: number; title: string; cover: string } | null = null;

    // 1. Try resolving as an anime and fetching its official OP/ED songs
    if (!looksLikeSongByArtist) {
      const anime = await resolveAnime(rawQ);
      if (anime?.idMal) {
        const themes = await getAnimeThemes(anime.idMal);
        const themeJobs = [
          ...themes.openings.slice(0, 6).map((raw, i) => ({ raw, kind: 'OP' as const, label: `OP ${i + 1}` })),
          ...themes.endings.slice(0, 4).map((raw, i) => ({ raw, kind: 'ED' as const, label: `ED ${i + 1}` }))
        ];

        if (themeJobs.length > 0) {
          matchedAnime = { id: anime.id, title: anime.title, cover: anime.cover };
          const resolved = await Promise.all(
            themeJobs.map((job) => {
              const parsed = parseThemeEntry(job.raw);
              return resolveBestPreview(parsed.title, parsed.artist, {
                kind: job.kind,
                label: job.label,
                animeTitle: anime.title
              });
            })
          );
          for (const t of resolved) {
            if (t) tracks.push(t);
          }
        }
      }
    }

    // 2. Blend direct Deezer + iTunes search only when < 2 official OP/ED tracks found or searching directly
    if (tracks.length < 2 || looksLikeSongByArtist) {
      const [dz, it, itJp] = await Promise.all([
        searchDeezer(cleanDirectQuery, 8),
        searchItunes(cleanDirectQuery, 8),
        searchItunes(cleanDirectQuery, 5, 'JP')
      ]);
      const directPool = dedupeTracks([...dz, ...it, ...itJp]);
      directPool.sort(
        (a, b) => scoreCandidate(b, cleanDirectQuery, '') - scoreCandidate(a, cleanDirectQuery, '')
      );
      for (const item of directPool) {
        if (tracks.length >= 14) break;
        tracks.push({ ...item, kind: item.kind || 'SONG' });
      }
    }

    const finalTracks = dedupeTracks(tracks).slice(0, 14);
    const payload = {
      tracks: finalTracks,
      anime: matchedAnime
    };

    if (finalTracks.length > 0) {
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
