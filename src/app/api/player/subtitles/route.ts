import { NextRequest, NextResponse } from 'next/server';
import { getMedia, titleOf } from '@/lib/anilist';
import { resolveSubtitlesForEpisode } from '@/lib/anime-api';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const anilistId = Number(req.nextUrl.searchParams.get('anilistId'));
  const ep = Math.max(1, Number(req.nextUrl.searchParams.get('ep')) || 1);
  const format = (req.nextUrl.searchParams.get('format') || '').toUpperCase();
  const lang = (req.nextUrl.searchParams.get('lang') || '').trim().toLowerCase().slice(0, 8);
  const titleParam = (req.nextUrl.searchParams.get('title') || '').trim().slice(0, 160);

  if (!Number.isInteger(anilistId) || anilistId <= 0) {
    return NextResponse.json({ imdbId: null, tracks: [] });
  }

  try {
    let fallbackTitle = titleParam;
    if (!fallbackTitle) {
      const media = await getMedia(anilistId);
      if (media) fallbackTitle = titleOf(media, 'en');
    }
    const result = await resolveSubtitlesForEpisode(anilistId, ep, format, lang, fallbackTitle);
    return NextResponse.json(result, {
      headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' }
    });
  } catch {
    return NextResponse.json({ imdbId: null, tracks: [] });
  }
}
