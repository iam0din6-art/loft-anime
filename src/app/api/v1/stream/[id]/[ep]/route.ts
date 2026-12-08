import { NextRequest, NextResponse } from 'next/server';
import { getMedia, titleOf } from '@/lib/anilist';
import {
  extractCrossIds,
  fetchAniZipRaw,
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
    const [aniZip, media] = await Promise.all([
      fetchAniZipRaw(anilistId),
      titleParam ? Promise.resolve(null) : getMedia(anilistId)
    ]);

    const crossIds = extractCrossIds(anilistId, aniZip);
    const malId = media?.idMal ?? crossIds.malId;
    const resolvedTitle = titleParam || (media ? titleOf(media, 'en') : '');
    const resolvedFormat = formatParam || media?.format || crossIds.type || '';

    const [subData, skipIntervals, embedServers, subHlsData, dubHlsData] = await Promise.all([
      resolveSubtitlesForEpisode(anilistId, ep, resolvedFormat, langParam, resolvedTitle),
      resolveSkipIntervals(malId, ep),
      skipProbes ? Promise.resolve([]) : resolveEmbedServers({ anilistId, malId, ep, audio }),
      resolveHlsFromEndpoints({ anilistId, title: resolvedTitle, ep, audio: 'sub', customEndpoint }),
      resolveHlsFromEndpoints({ anilistId, title: resolvedTitle, ep, audio: 'dub', customEndpoint })
    ]);

    const rawSources = subHlsData.sources;
    const multiAudioDubs = rawSources.filter((s) => (s.audioLangs || []).some((l) => l !== 'ja'));
    const dubSources = [...dubHlsData.sources];
    for (const ms of multiAudioDubs) {
      if (!dubSources.some((d) => d.url === ms.url)) dubSources.push(ms);
    }

    const dubLangSet = new Set<string>();
    for (const s of dubSources) {
      for (const l of s.audioLangs || (s.audioLang ? [s.audioLang] : [])) {
        if (l && l !== 'ja') dubLangSet.add(l);
      }
    }

    const activeSources = audio === 'dub' ? dubSources : rawSources;
    const activeIntro = subHlsData.intro || dubHlsData.intro;
    const activeOutro = subHlsData.outro || dubHlsData.outro;

    const audioAvailability = {
      sub: true,
      dub: dubSources.length > 0,
      dubLangs: dubSources.length > 0 ? (dubLangSet.size > 0 ? Array.from(dubLangSet) : ['en']) : []
    };

    const mergedSkips = [...skipIntervals];
    if (activeIntro && !mergedSkips.some((x) => x.type === 'op')) {
      mergedSkips.push({ type: 'op', startTime: activeIntro.start, endTime: activeIntro.end });
    }
    if (activeOutro && !mergedSkips.some((x) => x.type === 'ed')) {
      mergedSkips.push({ type: 'ed', startTime: activeOutro.start, endTime: activeOutro.end });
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
          configured: subHlsData.configured || dubHlsData.configured,
          sources: activeSources,
          rawSources,
          dubSources,
          tracks: subHlsData.tracks.length > 0 ? subHlsData.tracks : dubHlsData.tracks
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
