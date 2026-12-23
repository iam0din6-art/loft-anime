import { NextRequest, NextResponse } from 'next/server';
import { coverOf, getBrowse, getSearch, serverAdultEnabled, type Media } from '@/lib/anilist';

export const dynamic = 'force-dynamic';

const VALID_SEASONS = new Set(['WINTER', 'SPRING', 'SUMMER', 'FALL']);
const VALID_FORMATS = new Set(['TV', 'TV_SHORT', 'MOVIE', 'SPECIAL', 'OVA', 'ONA']);
const VALID_SORTS = new Set(['POPULARITY_DESC', 'TRENDING_DESC', 'SCORE_DESC', 'START_DATE_DESC', 'FAVOURITES_DESC']);

function formatMediaItem(m: Media) {
  return {
    id: m.id,
    idMal: m.idMal,
    title: {
      preferred: m.title.english || m.title.romaji || m.title.native || 'Untitled',
      romaji: m.title.romaji,
      english: m.title.english,
      native: m.title.native
    },
    cover: coverOf(m),
    banner: m.bannerImage,
    format: m.format,
    status: m.status,
    episodes: m.episodes,
    score: m.averageScore,
    year: m.seasonYear,
    genres: m.genres,
    isAdult: m.isAdult,
    links: {
      anime: `/api/v1/anime/${m.id}`,
      episodes: `/api/v1/anime/${m.id}/episodes`,
      streamEp1: `/api/v1/stream/${m.id}/1`
    }
  };
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = (sp.get('q') || '').trim().slice(0, 120);

  const adultEnabled = await serverAdultEnabled();
  const cacheHeader = (pub: string) => (adultEnabled ? 'private, no-store' : pub);

  try {
    if (q) {
      const results = await getSearch(q);
      return NextResponse.json(
        {
          api: 'Anime Loft API v1',
          mode: 'search',
          query: q,
          page: 1,
          hasNext: false,
          total: results.length,
          results: results.map(formatMediaItem)
        },
        {
          headers: { 'Cache-Control': cacheHeader('public, s-maxage=120, stale-while-revalidate=300') }
        }
      );
    }

    const pageRaw = Number(sp.get('page'));
    const page = Number.isInteger(pageRaw) && pageRaw >= 1 && pageRaw <= 500 ? pageRaw : 1;

    const seasonRaw = (sp.get('season') || '').toUpperCase();
    const season = VALID_SEASONS.has(seasonRaw) ? seasonRaw : null;

    const formatRaw = (sp.get('format') || '').toUpperCase();
    const format = VALID_FORMATS.has(formatRaw) ? formatRaw : null;

    const sortRaw = (sp.get('sort') || '').toUpperCase();
    const sort = VALID_SORTS.has(sortRaw) ? sortRaw : 'TRENDING_DESC';

    const yearRaw = Number(sp.get('year'));
    const year = Number.isInteger(yearRaw) && yearRaw >= 1950 && yearRaw <= 2035 ? yearRaw : null;

    const genre = (sp.get('genre') || '').trim().slice(0, 40) || null;

    const browse = await getBrowse({ page, season, year, format, genre, sort });

    return NextResponse.json(
      {
        api: 'Anime Loft API v1',
        mode: 'catalog',
        page,
        hasNext: browse.hasNext,
        total: browse.total,
        results: browse.media.map(formatMediaItem)
      },
      {
        headers: { 'Cache-Control': cacheHeader('public, s-maxage=180, stale-while-revalidate=600') }
      }
    );
  } catch {
    return NextResponse.json({ error: 'Upstream catalog unavailable', results: [] }, { status: 503 });
  }
}
