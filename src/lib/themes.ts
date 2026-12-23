import { fetchWithTimeout } from './edge-cache';

export interface AnimeThemesData {
  openings: string[];
  endings: string[];
}

export interface ParsedTheme {
  raw: string;
  title: string;
  artist: string;
  query: string;
}

const g = globalThis as typeof globalThis & {
  __loftThemesCacheV3?: Map<number, { data: AnimeThemesData; expiresAt: number }>;
};
const themesCache = g.__loftThemesCacheV3 ?? (g.__loftThemesCacheV3 = new Map());

function decodeEntities(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function cleanThemeEntry(raw: string): string {
  return decodeEntities(raw)
    .replace(/^[\s>]+/, '')
    .replace(/^\d+:\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseThemeEntry(raw: string): ParsedTheme {
  const cleaned = cleanThemeEntry(raw)
    .replace(/\s*\(eps?[^)]*\)\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Common MAL / Jikan format: "Song Title" by Artist Name (preserve "(CV: ...)" credits!)
  const stripNonCvTrailing = (rawArtist: string) =>
    rawArtist.replace(/\s*\((?!\s*CV\s*[:.])[^)]*\)\s*$/gi, '').trim();

  const quoted = cleaned.match(/^"([^"]+)"\s*(?:\([^)]*\))?\s*by\s+(.+)$/i);
  if (quoted) {
    const title = quoted[1].trim();
    const artist = stripNonCvTrailing(quoted[2]);
    return { raw: cleaned, title, artist, query: `${title} ${artist}`.trim() };
  }

  const bySplit = cleaned.split(/\s+by\s+/i);
  if (bySplit.length >= 2) {
    const title = bySplit[0].replace(/^["'>\s]+|["'\s]+$/g, '').trim();
    const artist = stripNonCvTrailing(bySplit.slice(1).join(' by '));
    return { raw: cleaned, title, artist, query: `${title} ${artist}`.trim() };
  }

  const titleOnly = cleaned.replace(/^["'>\s]+|["'\s]+$/g, '').trim();
  return { raw: cleaned, title: titleOnly, artist: '', query: titleOnly };
}

function extractMalThemeBlock(html: string, blockClass: string): string[] {
  const marker = `js-theme-songs ${blockClass}`;
  const idx = html.indexOf(marker);
  if (idx === -1) return [];

  let sectionEnd = Math.min(html.length, idx + 45000);
  if (blockClass === 'opnening' || blockClass === 'opening') {
    const edIdx = html.indexOf('js-theme-songs ending', idx + marker.length);
    if (edIdx > idx) sectionEnd = edIdx;
  } else {
    const tableEnd = html.indexOf('</table>', idx + marker.length);
    if (tableEnd > idx) sectionEnd = tableEnd + 8;
  }
  const slice = html.slice(idx, sectionEnd);

  const out: string[] = [];
  const seen = new Set<string>();

  // Match each <tr> containing theme-song-index or theme-song-artist
  const rows = slice.split(/<tr\b/i).slice(1);
  for (const row of rows) {
    if (!row.includes('theme-song-')) continue;
    const indexedMatch = row.match(/<span class="theme-song-index"[^>]*>[\s\S]*?<\/span>([\s\S]*?)(?:<input|<\/td>)/i);
    const singleCellMatch = row.match(/<td[^>]*width="84%"[^>]*>([\s\S]*?)(?:<input|<\/td>)/i);
    const fallbackCellMatch = row.match(/<td[^>]*>([\s\S]*?theme-song-artist[\s\S]*?)(?:<input|<\/td>)/i);
    const body = indexedMatch
      ? indexedMatch[1]
      : singleCellMatch
        ? singleCellMatch[1]
        : fallbackCellMatch
          ? fallbackCellMatch[1]
          : row.replace(/^[^>]*>/, '');
    const stripped = decodeEntities(
      body
        .replace(/<span class="theme-song-episode"[^>]*>[\s\S]*?<\/span>/gi, '')
        .replace(/<span class="theme-song-artist"[^>]*>([\s\S]*?)<\/span>/gi, ' $1')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;|\u00a0/g, ' ')
        .replace(/^[\s>]+/, '')
        .replace(/\s+/g, ' ')
        .trim()
    );
    if (!stripped || stripped.length < 2) continue;
    const key = stripped.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(stripped);
    if (out.length >= 12) break;
  }

  return out;
}

async function fetchMalThemesHtml(malId: number): Promise<AnimeThemesData> {
  const res = await fetchWithTimeout(
    `https://myanimelist.net/anime/${malId}`,
    {
      headers: {
        Accept: 'text/html',
        'User-Agent': 'Mozilla/5.0 (compatible; AnimeLoft/2.0)'
      }
    },
    4500
  );
  if (!res.ok) return { openings: [], endings: [] };
  const html = await res.text();
  const rawOpenings = extractMalThemeBlock(html, 'opnening');
  const openings = rawOpenings.length ? rawOpenings : extractMalThemeBlock(html, 'opening');
  const endings = extractMalThemeBlock(html, 'ending');
  return { openings, endings };
}

async function fetchJikanThemes(malId: number): Promise<AnimeThemesData> {
  const res = await fetchWithTimeout(
    `https://api.jikan.moe/v4/anime/${malId}/themes`,
    { headers: { Accept: 'application/json' } },
    4500
  );
  if (!res.ok) return { openings: [], endings: [] };
  const json = (await res.json()) as {
    data?: {
      openings?: unknown[];
      endings?: unknown[];
    };
  };

  const openings = Array.isArray(json.data?.openings)
    ? json.data.openings
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map(cleanThemeEntry)
        .slice(0, 12)
    : [];

  const endings = Array.isArray(json.data?.endings)
    ? json.data.endings
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map(cleanThemeEntry)
        .slice(0, 12)
    : [];

  return { openings, endings };
}

export async function getAnimeThemes(malId: number | null | undefined): Promise<AnimeThemesData> {
  if (!malId || !Number.isInteger(malId) || malId <= 0) {
    return { openings: [], endings: [] };
  }

  const hit = themesCache.get(malId);
  if (hit && Date.now() < hit.expiresAt) {
    return hit.data;
  }

  let result: AnimeThemesData = { openings: [], endings: [] };

  try {
    result = await fetchMalThemesHtml(malId);
  } catch {
    result = { openings: [], endings: [] };
  }

  if (!result.openings.length && !result.endings.length) {
    try {
      result = await fetchJikanThemes(malId);
    } catch {
      result = { openings: [], endings: [] };
    }
  }

  if (result.openings.length || result.endings.length) {
    if (themesCache.size > 250) {
      const first = themesCache.keys().next().value;
      if (first !== undefined) themesCache.delete(first);
    }
    themesCache.set(malId, { data: result, expiresAt: Date.now() + 6 * 60 * 60 * 1000 });
  }
  return result;
}
