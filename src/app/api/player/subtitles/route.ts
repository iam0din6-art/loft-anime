import { NextRequest, NextResponse } from 'next/server';
import { getMedia, serverAdultEnabled, titleOf } from '@/lib/anilist';
import { resolveSubtitlesForEpisode } from '@/lib/anime-api';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const searchParams = req.nextUrl.searchParams;
  const anilistId = Number(searchParams.get('anilistId') || searchParams.get('id'));
  const ep = Number(searchParams.get('ep') || 1);
  const format = (searchParams.get('format') || '').trim().toUpperCase().slice(0, 20);
  const lang = (searchParams.get('lang') || '').trim().toLowerCase().slice(0, 8);
  const titleParam = (searchParams.get('title') || '').trim().slice(0, 160);

  if (!Number.isInteger(anilistId) || anilistId <= 0) {
    return NextResponse.json({ error: 'Invalid anime ID' }, { status: 400 });
  }
  if (!Number.isInteger(ep) || ep < 1 || ep > 5000) {
    return NextResponse.json({ error: 'Invalid episode number' }, { status: 400 });
  }

  try {
    const media = await getMedia(anilistId);
    if (!media) {
      return NextResponse.json({ error: 'Anime not found' }, { status: 404 });
    }
    const allowAdult = (await serverAdultEnabled()) && searchParams.get('adult') === '1';
    if (media.isAdult && !allowAdult) {
      return NextResponse.json(
        { error: 'Adult (+18) filter is locked' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const fallbackTitle = titleParam || titleOf(media, 'en');
    const rawSynonyms = (media as { synonyms?: unknown }).synonyms;
    const altTitles = Array.from(
      new Set(
        [
          media.title?.english,
          media.title?.romaji,
          titleParam,
          ...(Array.isArray(rawSynonyms) ? rawSynonyms : [])
        ]
          .map((t) => (typeof t === 'string' ? t.trim() : ''))
          .filter(Boolean)
      )
    );
    const result = await resolveSubtitlesForEpisode(
      anilistId,
      ep,
      format,
      lang,
      fallbackTitle,
      media.isAdult,
      altTitles
    );
    return NextResponse.json(result, {
      headers: {
        'Cache-Control': media.isAdult ? 'no-store' : 'public, s-maxage=300, stale-while-revalidate=600'
      }
    });
  } catch {
    return NextResponse.json(
      { error: 'Failed to resolve subtitles' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
