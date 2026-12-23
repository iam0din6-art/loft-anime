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
  __loftJukeboxCacheV6?: Map<string, { payload: Record<string, unknown>; expiresAt: number }>;
  __loftJukeboxAnimeCacheV6?: Map<string, { animes: ResolvedAnime[]; expiresAt: number }>;
  __loftJukeboxNativeCacheV6?: Map<number, { native: string; expiresAt: number }>;
};
const searchCache = g.__loftJukeboxCacheV6 ?? (g.__loftJukeboxCacheV6 = new Map());
const animeCache = g.__loftJukeboxAnimeCacheV6 ?? (g.__loftJukeboxAnimeCacheV6 = new Map());
const nativeCache = g.__loftJukeboxNativeCacheV6 ?? (g.__loftJukeboxNativeCacheV6 = new Map());

// Strictly reject covers, remixes, karaoke, instrumentals, fandubs, and parody versions.
// Official TV Size / Opening / Ending versions are intentionally kept.
const REJECT_PATTERNS =
  /\b(slowed|reverb|nightcore|8[- ]?bit|music box|lullaby|karaoke|instrumental|off vocal|no vocal|minus one|tribute|ringtone|orchestra|piano cover|piano solo|for piano|violin cover|acoustic cover|guitar cover|drum cover|bass cover|metal version|rock cover|spanish version|english version|english cover|portuguese version|pt[- ]?br|fandub|dublado|versao em portugues|cover by|parody|lo-?fi|sped up|speed up|bass boosted|phonk|remix|mashup|karaoke version|guide melody|vocaloid cover|synthesia|tutorial|bgm|ost version)\b|ピアノアレンジ|オルゴール|カラオケ|カバー|インストゥルメンタル/i;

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

const HAS_JAPANESE_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/;

function extractCvNames(artist: string): string[] {
  return Array.from(artist.matchAll(/CV\s*[:.]\s*([^),/]+)/gi))
    .map((m) => m[1].trim())
    .filter(Boolean);
}

function extractJapaneseArtistAliases(artistName: string): string[] {
  const out = new Set<string>();
  const full = artistName.trim();
  if (full) out.add(full);
  for (const m of full.matchAll(/CV\s*[:.]\s*([^),/×&]+)/gi)) {
    const va = m[1].trim();
    if (va) out.add(va);
  }
  const base = full.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (base && base.length >= 2) out.add(base);
  return Array.from(out);
}

function extractTitleParts(title: string): { primaryTitle: string; altTitle: string } {
  const primaryTitle = title
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[★☆♪♥♡]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const altTitleMatch = title.match(/\(([^)]{2,45})\)/);
  const altTitle = altTitleMatch ? altTitleMatch[1].trim() : '';
  return { primaryTitle: primaryTitle || title, altTitle };
}

async function resolveNativeTitleByMal(idMal: number): Promise<string> {
  const cached = nativeCache.get(idMal);
  if (cached && Date.now() < cached.expiresAt) return cached.native;
  try {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: AbortSignal.timeout(3500),
      body: JSON.stringify({
        query: 'query($m: Int) { Media(idMal: $m, type: ANIME) { title { native } } }',
        variables: { m: idMal }
      })
    });
    if (!res.ok) return '';
    const json = (await res.json()) as { data?: { Media?: { title?: { native?: string | null } } } };
    const native = (json.data?.Media?.title?.native || '').trim();
    nativeCache.set(idMal, { native, expiresAt: Date.now() + 60 * 60 * 1000 });
    return native;
  } catch {
    return '';
  }
}

function albumMatchesAnime(album: string | undefined, nativeTitle: string): boolean {
  if (!album || !nativeTitle) return false;
  const normAlbum = normalize(album);
  const normNative = normalize(nativeTitle);
  if (!normAlbum || !normNative) return false;
  if (normAlbum.includes(normNative)) return true;
  if (normNative.length >= 6 && normAlbum.includes(normNative.slice(0, 6))) return true;
  return false;
}

async function discoverNativeArtistHints(
  jobs: Array<{ title: string; artist: string }>,
  nativeTitle: string
): Promise<Map<string, string[]>> {
  const hints = new Map<string, string[]>();
  if (!nativeTitle || !HAS_JAPANESE_RE.test(nativeTitle)) return hints;

  // Pick up to 2 unique (CV:) entries, preferring ones with a Japanese altTitle
  const picked: Array<{ key: string; queryTitle: string; altTitle: string; primaryTitle: string }> = [];
  const seenKeys = new Set<string>();
  const sorted = [...jobs].sort((a, b) => {
    const aHasJp = HAS_JAPANESE_RE.test(a.title) ? 1 : 0;
    const bHasJp = HAS_JAPANESE_RE.test(b.title) ? 1 : 0;
    return bHasJp - aHasJp;
  });
  for (const job of sorted) {
    const cvs = extractCvNames(job.artist);
    if (!cvs.length) continue;
    const key = normalize(cvs[0]);
    if (!key || seenKeys.has(key)) continue;
    const { primaryTitle, altTitle } = extractTitleParts(job.title);
    const queryTitle = altTitle && HAS_JAPANESE_RE.test(altTitle) ? altTitle : primaryTitle;
    if (!queryTitle) continue;
    seenKeys.add(key);
    picked.push({ key, queryTitle, altTitle, primaryTitle });
    if (picked.length >= 2) break;
  }

  await Promise.all(
    picked.map(async ({ key, queryTitle, altTitle, primaryTitle }) => {
      const results = await searchItunes(`${queryTitle} ${nativeTitle}`, 6, 'JP');
      const hit = results.find((track) => {
        if (REJECT_PATTERNS.test(`${track.title} ${track.album || ''} ${track.artist}`)) return false;
        const ts = Math.max(
          scoreTitleMatch(track.title, primaryTitle),
          altTitle ? scoreTitleMatch(track.title, altTitle) : 0
        );
        if (ts < 60) return false;
        const hasAlbumLink = albumMatchesAnime(track.album, nativeTitle);
        const hasCvCredit = /CV\s*[:.]/i.test(track.artist);
        return hasAlbumLink || hasCvCredit;
      });
      if (!hit) return;
      const aliases = extractJapaneseArtistAliases(hit.artist);
      if (aliases.length) hints.set(key, aliases);
    })
  );

  return hints;
}

async function resolveBestOfficialPreview(
  title: string,
  artist: string,
  meta: {
    kind: 'OP' | 'ED';
    label: string;
    animeTitle: string;
    nativeTitle?: string;
    extraArtistAliases?: string[];
  }
): Promise<JukeboxTrack | null> {
  const { primaryTitle, altTitle } = extractTitleParts(title);
  const cvMatches = extractCvNames(artist);
  const primaryArtist = artist
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const extraAliases = (meta.extraArtistAliases || []).filter((s) => s.length >= 2);
  const jpCvHint = extraAliases.find((s) => HAS_JAPANESE_RE.test(s) && !/\(/.test(s)) || extraAliases[0] || '';
  const searchArtist = cvMatches.length > 0 ? cvMatches.join(' ') : primaryArtist;
  const artistTargets = Array.from(
    new Set([searchArtist, primaryArtist, ...cvMatches, ...extraAliases].filter((s) => s.length >= 2))
  );
  const hasArtist = artistTargets.length > 0;

  const searchTitle = primaryTitle || title;
  const hasJpAlt = Boolean(altTitle && HAS_JAPANESE_RE.test(altTitle));
  const cleanQ = `${searchTitle} ${searchArtist}`.trim();

  // When we already discovered a Japanese CV artist alias, query iTunes JP directly in parallel!
  const jpDirectPromise =
    jpCvHint && (hasJpAlt || cvMatches.length > 0)
      ? searchItunes(`${hasJpAlt ? altTitle : searchTitle} ${jpCvHint}`.trim(), 6, 'JP')
      : Promise.resolve<RawCandidateTrack[]>([]);

  const [dz, it, jpDirect] = await Promise.all([
    searchDeezer(cleanQ, 6),
    searchItunes(cleanQ, 6),
    jpDirectPromise
  ]);
  const pool: RawCandidateTrack[] = [...jpDirect, ...dz, ...it];

  // If primary query used CV name and returned few results, also try character/unit name or alt title
  if (cvMatches.length > 0 && primaryArtist && pool.length < 4) {
    const charQ = `${searchTitle} ${primaryArtist}`.trim();
    const [dzChar, itChar] = await Promise.all([searchDeezer(charQ, 4), searchItunes(charQ, 4, 'JP')]);
    pool.push(...dzChar, ...itChar);
  }

  if (altTitle && pool.length < 4) {
    const altQ = `${altTitle} ${jpCvHint || searchArtist}`.trim();
    const [dzAlt, itAlt] = await Promise.all([searchDeezer(altQ, 4), searchItunes(altQ, 5, 'JP')]);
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
      const artistScore = hasArtist
        ? Math.max(...artistTargets.map((target) => scoreArtistMatch(track.artist, target)))
        : 0;
      const albumLinked = albumMatchesAnime(track.album, meta.nativeTitle || '');

      // Require BOTH title AND artist match whenever MAL specifies an artist,
      // or an exact title match whose official album explicitly names the anime.
      const valid = hasArtist
        ? (titleScore >= 36 && artistScore >= 24 && titleScore + artistScore >= 68) ||
          (albumLinked && titleScore >= 60)
        : titleScore >= 50;

      const total = titleScore + artistScore + (albumLinked ? 15 : 0) + (track.source === 'deezer' ? 2 : 0);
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
        ...themes.openings.slice(0, 12).map((raw, i) => ({ raw, kind: 'OP' as const, label: `OP ${i + 1}` })),
        ...themes.endings.slice(0, 12).map((raw, i) => ({ raw, kind: 'ED' as const, label: `ED ${i + 1}` }))
      ];
      if (!themeJobs.length) continue;

      const parsedJobs = themeJobs.map((job) => {
        const parsed = parseThemeEntry(job.raw);
        return { ...job, title: parsed.title, artist: parsed.artist };
      });
      const needsNativeLookup = parsedJobs.some((job) => /CV\s*[:.]/i.test(job.artist));
      const nativeTitle =
        anime.native || (needsNativeLookup ? await resolveNativeTitleByMal(anime.idMal) : '');
      const nativeArtistHints =
        needsNativeLookup && nativeTitle ? await discoverNativeArtistHints(parsedJobs, nativeTitle) : new Map<string, string[]>();

      const resolved = await Promise.all(
        parsedJobs.map((job) => {
          const cvs = extractCvNames(job.artist);
          const extraArtistAliases = cvs.flatMap((cv) => nativeArtistHints.get(normalize(cv)) || []);
          return resolveBestOfficialPreview(job.title, job.artist, {
            kind: job.kind,
            label: job.label,
            animeTitle: anime.title,
            nativeTitle,
            extraArtistAliases
          });
        })
      );

      const verified = dedupeTracks(resolved.filter((t): t is JukeboxTrack => Boolean(t)));
      if (verified.length > 0) {
        tracks = verified.slice(0, 24);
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
