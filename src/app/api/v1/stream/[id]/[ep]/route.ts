import { NextRequest, NextResponse } from 'next/server';
import { getMedia, titleOf } from '@/lib/anilist';
import {
  extractCrossIds,
  fetchAniZipRaw,
  probeAudioAvailability,
  resolveEmbedServers,
  resolveHlsFromEndpoints,
  resolveSkipIntervals,
  resolveSubtitlesForEpisode
} from '@/lib/anime-api';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: { id: string; ep: string } }) {
  const anilistId = Number(params.id);
  const ep = Number(params.ep);

  if (!Number.isInteger(anilistId) || anilistId <= 0 || anilistId > 10_000_000) {
    return NextResponse.json({ error: 'Invalid anime ID' }, { status: 400 });
  }
  if (!Number.isInteger(ep) || ep < 1 || ep > 5000) {
    return NextResponse.json({ error: 'Invalid episode number' }, { status: 400 });
  }

  const sp = req.nextUrl.searchParams;
  const audio: 'sub' | 'dub' = sp.get('audio') === 'dub' ? 'dub' : 'sub';
  const langParam = (sp.get('lang') || '').trim().toLowerCase().slice(0, 8);
  const formatParam = (sp.get('format') || '').trim().toUpperCase().slice(0, 20);
  const titleParam = (sp.get('title') || '').trim().slice(0, 160);
  const customEndpoint = (sp.get('endpoint') || '').trim();
  const skipProbes = sp.get('mode') === 'hls';

  try {
    // Load cross-IDs (malId / imdbId) & optional title if caller didn't pass one
    const [aniZip, media] = await Promise.all([
      fetchAniZipRaw(anilistId),
      titleParam ? Promise.resolve(null) : getMedia(anilistId)
    ]);

    const crossIds = extractCrossIds(anilistId, aniZip);
    const malId = media?.idMal ?? crossIds.malId;
    const resolvedTitle = titleParam || (media ? titleOf(media, 'en') : '');
    const resolvedFormat = formatParam || media?.format || crossIds.type || '';

    const [subData, skipIntervals, embedServers, hlsData, probedAudioAvail] = await Promise.all([
      resolveSubtitlesForEpisode(anilistId, ep, resolvedFormat, langParam),
      resolveSkipIntervals(malId, ep),
      skipProbes ? Promise.resolve([]) : resolveEmbedServers({ anilistId, malId, ep, audio }),
      resolveHlsFromEndpoints({ anilistId, title: resolvedTitle, ep, audio, customEndpoint }),
      audio === 'sub'
        ? probeAudioAvailability({ anilistId, title: resolvedTitle, ep })
        : Promise.resolve(null)
    ]);

    const audioAvailability =
      probedAudioAvail ??
      (hlsData.sources.length > 0
        ? { sub: true, dub: true, dubLangs: ['en'] }
        : { sub: true, dub: false, dubLangs: [] });

    // Merge HLS-derived intro/outro when AniSkip doesn't have entries
    const mergedSkips = [...skipIntervals];
    if (hlsData.intro && !mergedSkips.some((x) => x.type === 'op')) {
      mergedSkips.push({ type: 'op', startTime: hlsData.intro.start, endTime: hlsData.intro.end });
    }
    if (hlsData.outro && !mergedSkips.some((x) => x.type === 'ed')) {
      mergedSkips.push({ type: 'ed', startTime: hlsData.outro.start, endTime: hlsData.outro.end });
    }

    return NextResponse.json(
      {
        api: 'Anime Loft API v1',
        anilistId,
        malId,
        imdbId: subData.imdbId || crossIds.imdbId,
        episode: ep,
        audio,
        audioAvailability,
        servers: embedServers,
        hls: {
          configured: hlsData.configured,
          sources: hlsData.sources,
          tracks: hlsData.tracks
        },
        subtitles: subData.tracks,
        skipIntervals: mergedSkips
      },
      {
        headers: { 'Cache-Control': 'public, s-maxage=90, stale-while-revalidate=300' }
      }
    );
  } catch {
    return NextResponse.json({ error: 'Stream aggregation failed' }, { status: 502 });
  }
}
