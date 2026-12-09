import { NextRequest, NextResponse } from 'next/server';
import { extractOfficialDubLangs, getMedia, titleOf } from '@/lib/anilist';
import {
  extractCrossIds,
  fetchAniZipRaw,
  resolveEmbedServers,
  resolveHlsFromEndpoints,
  resolveSkipIntervals,
  resolveSubtitlesForEpisode
} from '@/lib/anime-api';

export const dynamic = 'force-dynamic';

interface StreamResponsePayload {
  api: string;
  anilistId: number;
  malId: number | null;
  imdbId: string | null;
  episode: number;
  audio: 'sub' | 'dub';
  audioAvailability: {
    sub: boolean;
    dub: boolean;
    dubLangs: string[];
    officialDubLangs: string[];
    allDubInitials: string[];
  };
  servers: Awaited<ReturnType<typeof resolveEmbedServers>>;
  hls: {
    configured: boolean;
    sources: Awaited<ReturnType<typeof resolveHlsFromEndpoints>>['sources'];
    rawSources: Awaited<ReturnType<typeof resolveHlsFromEndpoints>>['sources'];
    dubSources: Awaited<ReturnType<typeof resolveHlsFromEndpoints>>['sources'];
    tracks: Awaited<ReturnType<typeof resolveHlsFromEndpoints>>['tracks'];
  };
  subtitles: Awaited<ReturnType<typeof resolveSubtitlesForEpisode>>['tracks'];
  skipIntervals: Awaited<ReturnType<typeof resolveSkipIntervals>>;
}

const gStream = globalThis as typeof globalThis & {
  __loftStreamRouteCache?: Map<string, { data: StreamResponsePayload; expiresAt: number }>;
  __loftStreamRouteInflight?: Map<string, Promise<StreamResponsePayload>>;
};

const routeCache = gStream.__loftStreamRouteCache ?? (gStream.__loftStreamRouteCache = new Map());
const routeInflight = gStream.__loftStreamRouteInflight ?? (gStream.__loftStreamRouteInflight = new Map());

const PRIORITY_ORDER = ['pt', 'en', 'es', 'fr', 'de', 'it', 'ko', 'hi', 'bn', 'ar', 'ru', 'zh'];

function sortLangCodes(codes: Iterable<string>): string[] {
  const uniq = Array.from(new Set(Array.from(codes).map((c) => c.trim().toLowerCase()).filter(Boolean)));
  return uniq.sort((a, b) => {
    const ia = PRIORITY_ORDER.indexOf(a);
    const ib = PRIORITY_ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
  });
}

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
  const fresh = sp.get('fresh') === '1';

  const cacheKey = `${anilistId}:${ep}:${audio}:${langParam || 'en'}:${skipProbes ? 'hls' : 'full'}:${customEndpoint}`;

  if (!fresh) {
    const cached = routeCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return NextResponse.json(cached.data, {
        headers: { 'Cache-Control': 'public, s-maxage=90, stale-while-revalidate=300' }
      });
    }
  }

  let task = !fresh ? routeInflight.get(cacheKey) : undefined;
  if (!task) {
    task = (async (): Promise<StreamResponsePayload> => {
      const [aniZip, media] = await Promise.all([
        fetchAniZipRaw(anilistId),
        getMedia(anilistId)
      ]);

      const crossIds = extractCrossIds(anilistId, aniZip);
      const malId = media?.idMal ?? crossIds.malId;
      const resolvedTitle = titleParam || (media ? titleOf(media, 'en') : '');
      const resolvedFormat = formatParam || media?.format || crossIds.type || '';
      const officialDubLangs = media ? (media.officialDubLangs ?? extractOfficialDubLangs(media.characters)) : [];

      const [subData, skipIntervals, embedServers, subHlsData, dubHlsData] = await Promise.all([
        skipProbes && sp.get('withSubs') !== '1'
          ? Promise.resolve({ imdbId: crossIds.imdbId, tracks: [] })
          : resolveSubtitlesForEpisode(anilistId, ep, resolvedFormat, langParam, resolvedTitle),
        skipProbes
          ? Promise.resolve([])
          : resolveSkipIntervals(malId, ep),
        skipProbes
          ? Promise.resolve([])
          : resolveEmbedServers({ anilistId, malId, ep, audio }),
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

      const playableDubLangs = dubSources.length > 0 ? sortLangCodes(dubLangSet.size > 0 ? dubLangSet : ['en']) : [];
      const hasAnyDub = dubSources.length > 0 || officialDubLangs.length > 0;
      const allDubInitials = sortLangCodes([...playableDubLangs, ...officialDubLangs]);

      const activeSources = audio === 'dub' ? dubSources : rawSources;
      const activeIntro = subHlsData.intro || dubHlsData.intro;
      const activeOutro = subHlsData.outro || dubHlsData.outro;

      const audioAvailability = {
        sub: true,
        dub: dubSources.length > 0 || (embedServers.some((s) => s.healthy) && officialDubLangs.length > 0),
        dubLangs: playableDubLangs,
        officialDubLangs: sortLangCodes(officialDubLangs),
        allDubInitials: hasAnyDub ? allDubInitials : []
      };

      const mergedSkips = [...skipIntervals];
      if (activeIntro && !mergedSkips.some((x) => x.type === 'op')) {
        mergedSkips.push({ type: 'op', startTime: activeIntro.start, endTime: activeIntro.end });
      }
      if (activeOutro && !mergedSkips.some((x) => x.type === 'ed')) {
        mergedSkips.push({ type: 'ed', startTime: activeOutro.start, endTime: activeOutro.end });
      }

      const payload: StreamResponsePayload = {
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
      };

      if (routeCache.size > 240) {
        const first = routeCache.keys().next().value;
        if (first) routeCache.delete(first);
      }
      routeCache.set(cacheKey, { data: payload, expiresAt: Date.now() + 90 * 1000 });
      return payload;
    })().finally(() => {
      routeInflight.delete(cacheKey);
    });

    if (!fresh) routeInflight.set(cacheKey, task);
  }

  try {
    const payload = await task;
    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'public, s-maxage=90, stale-while-revalidate=300' }
    });
  } catch {
    return NextResponse.json({ error: 'Stream aggregation failed' }, { status: 502 });
  }
}
