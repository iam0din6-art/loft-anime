import { NextRequest, NextResponse } from 'next/server';
import { getMedia, serverAdultEnabled, titleOf } from '@/lib/anilist';
import { extractCrossIds, fetchAniZipRaw, fetchKitsuEpisodesFallback, type UnifiedEpisodeItem } from '@/lib/anime-api';
import { getEpisodeMetadataMap } from '@/lib/episodes';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0 || id > 10_000_000) {
    return NextResponse.json({ error: 'Invalid anime ID' }, { status: 400 });
  }

  const lang = (req.nextUrl.searchParams.get('lang') || 'pt').toLowerCase().slice(0, 10);

  try {
    const [media, aniZip] = await Promise.all([getMedia(id), fetchAniZipRaw(id)]);
    if (!media) {
      return NextResponse.json({ error: 'Anime not found' }, { status: 404 });
    }
    if (media.isAdult && (!(await serverAdultEnabled()) || req.nextUrl.searchParams.get('adult') !== '1')) {
      return NextResponse.json({ error: 'Adult content requires the +18 filter' }, { status: 403 });
    }

    const crossIds = extractCrossIds(id, aniZip);
    const metaMap = await getEpisodeMetadataMap(id, lang, media.streamingEpisodes);

    // If AniZip + streamingEpisodes yielded no episode metadata, enrich from Kitsu free API
    let kitsuMap: Record<number, UnifiedEpisodeItem> = {};
    if (Object.keys(metaMap).length === 0) {
      const kitsuList = await fetchKitsuEpisodesFallback(crossIds.kitsuId, media.title.romaji || media.title.english || undefined);
      kitsuMap = Object.fromEntries(kitsuList.map((item) => [item.episode, item]));
    }

    const knownTotal = media.episodes || Math.max(1, Object.keys(metaMap).length, Object.keys(kitsuMap).length);
    const cap = Math.min(knownTotal, 1000);
    const episodes = [];

    for (let ep = 1; ep <= cap; ep++) {
      const zipMeta = metaMap[ep];
      const kitMeta = kitsuMap[ep];
      episodes.push({
        episode: ep,
        title: zipMeta?.title || kitMeta?.title || null,
        thumbnail: zipMeta?.thumbnail || kitMeta?.thumbnail || null,
        durationMinutes: zipMeta?.length || kitMeta?.durationMinutes || media.duration || null,
        overview: zipMeta?.overview || kitMeta?.overview || null,
        streamApi: `/api/v1/stream/${id}/${ep}${media.isAdult ? '?adult=1' : ''}`,
        subtitlesApi: `/api/player/subtitles?anilistId=${id}&ep=${ep}${media.isAdult ? '&adult=1' : ''}`
      });
    }

    return NextResponse.json(
      {
        api: 'Anime Loft API v1',
        anilistId: id,
        title: titleOf(media, lang),
        lang,
        totalEpisodes: media.episodes ?? episodes.length,
        episodes
      },
      {
        headers: {
          'Cache-Control': media.isAdult ? 'no-store' : 'public, s-maxage=300, stale-while-revalidate=900'
        }
      }
    );
  } catch {
    return NextResponse.json({ error: 'Failed to load episodes' }, { status: 502 });
  }
}
