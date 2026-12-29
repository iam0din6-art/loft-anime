import { NextRequest, NextResponse } from 'next/server';
import { extractOfficialDubLangs, getMedia, serverAdultEnabled, titleOf } from '@/lib/anilist';
import {
  extractCrossIds,
  fetchAniZipRaw,
  getSourceQualityRank,
  resolveEmbedServers,
  resolveHlsFromEndpoints,
  resolveSkipIntervals,
  resolveSubtitlesForEpisode
} from '@/lib/anime-api';
import { edgeCacheGet, edgeCachePut } from '@/lib/edge-cache';
import { getAudioLanguageCodes, normalizeAudioLanguage, sourceHasAudioLanguage } from '@/lib/dubs';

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
  __loftStreamRouteInflight?: Map<string, Promise<StreamResponsePayload | { error: string; status: number }>>;
};

const routeCache = gStream.__loftStreamRouteCache ?? (gStream.__loftStreamRouteCache = new Map());
const routeInflight = gStream.__loftStreamRouteInflight ?? (gStream.__loftStreamRouteInflight = new Map());

const PRIORITY_ORDER = ['pt', 'en', 'es', 'fr', 'de', 'it', 'ko', 'hi', 'bn', 'ar', 'ru', 'zh'];

function sortLangCodes(codes: Iterable<string>): string[] {
  const uniq = Array.from(
    new Set(Array.from(codes).map(normalizeAudioLanguage).filter((code) => code && code !== 'ja'))
  );
  return uniq.sort((a, b) => {
    const ia = PRIORITY_ORDER.indexOf(a);
    const ib = PRIORITY_ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
  });
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; ep: string }> }) {
  const { id: rawId, ep: rawEp } = await params;
  const anilistId = Number(rawId);
  const ep = Number(rawEp);

  if (!Number.isInteger(anilistId) || anilistId <= 0 || anilistId > 10_000_000) {
    return NextResponse.json({ error: 'Invalid anime ID' }, { status: 400 });
  }
  if (!Number.isInteger(ep) || ep < 1 || ep > 5000) {
    return NextResponse.json({ error: 'Invalid episode number' }, { status: 400 });
  }

  const sp = req.nextUrl.searchParams;
  const audio: 'sub' | 'dub' = sp.get('audio') === 'dub' ? 'dub' : 'sub';
  const langParam = (sp.get('lang') || '').trim().toLowerCase().slice(0, 8);
  const dubLangParam = (sp.get('dubLang') || '').trim().toLowerCase().slice(0, 8);
  const formatParam = (sp.get('format') || '').trim().toUpperCase().slice(0, 20);
  const titleParam = (sp.get('title') || '').trim().slice(0, 160);
  const customEndpoint = (sp.get('endpoint') || '').trim();
  const customHentaiEndpoint = (sp.get('hentaiEndpoint') || '').trim();
  const allowAdult = await serverAdultEnabled();
  const skipProbes = sp.get('mode') === 'hls';
  const fresh = sp.get('fresh') === '1';

  const preferredDubLang =
    dubLangParam && dubLangParam !== 'auto' && dubLangParam !== 'ja' ? dubLangParam : langParam;
  const effectiveDubLang =
    normalizeAudioLanguage(preferredDubLang) && normalizeAudioLanguage(preferredDubLang) !== 'ja'
      ? normalizeAudioLanguage(preferredDubLang)
      : 'en';
  const cacheKey = `${anilistId}:${ep}:${audio}:${langParam || 'en'}:${effectiveDubLang || 'auto'}:${allowAdult ? '18' : 'sfw'}:${skipProbes ? 'hls' : 'full'}:${customEndpoint}:${allowAdult ? customHentaiEndpoint : ''}`;

  if (!fresh) {
    const cached = routeCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return NextResponse.json(cached.data, {
        headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' }
      });
    }
    const edgeHit = await edgeCacheGet<StreamResponsePayload>(`stream-v13:${cacheKey}`);
    if (edgeHit && (edgeHit.hls.rawSources.length > 0 || edgeHit.hls.dubSources.length > 0)) {
      routeCache.set(cacheKey, { data: edgeHit, expiresAt: Date.now() + 300 * 1000 });
      return NextResponse.json(edgeHit, {
        headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' }
      });
    }
  }

  let task = !fresh ? routeInflight.get(cacheKey) : undefined;
  if (!task) {
    task = (async (): Promise<StreamResponsePayload | { error: string; status: number }> => {
      const [aniZip, media] = await Promise.all([
        fetchAniZipRaw(anilistId),
        getMedia(anilistId)
      ]);

      if (media?.isAdult && !allowAdult) {
        return { error: 'Adult (+18) filter is locked', status: 403 };
      }

      const isAdult = Boolean(media?.isAdult);
      const crossIds = extractCrossIds(anilistId, aniZip);
      const malId = media?.idMal ?? crossIds.malId;
      const resolvedTitle = titleParam || (media ? titleOf(media, 'en') : '');
      const altTitles = Array.from(
        new Set(
          [
            media?.title?.romaji,
            media?.title?.english,
            titleParam,
            ...(Array.isArray((media as { synonyms?: unknown } | null)?.synonyms)
              ? ((media as { synonyms?: string[] }).synonyms || [])
              : [])
          ]
            .map((t) => (typeof t === 'string' ? t.trim() : ''))
            .filter(Boolean)
        )
      );
      const resolvedFormat = formatParam || media?.format || crossIds.type || '';
      const officialDubLangs = media ? (media.officialDubLangs ?? extractOfficialDubLangs(media.characters)) : [];

      const [subData, skipIntervals, embedServers, subHlsData, dubHlsData] = await Promise.all([
        skipProbes && sp.get('withSubs') !== '1'
          ? Promise.resolve({ imdbId: crossIds.imdbId, tracks: [] })
          : resolveSubtitlesForEpisode(anilistId, ep, resolvedFormat, langParam, resolvedTitle, false, altTitles),
        skipProbes
          ? Promise.resolve([])
          : resolveSkipIntervals(malId, ep),
        skipProbes
          ? Promise.resolve([])
          : resolveEmbedServers({ anilistId, malId, ep, audio }),
        skipProbes && audio === 'dub'
          ? Promise.resolve({
              configured: true,
              sources: [],
              tracks: [],
              vidnestEmpty: false,
              intro: null,
              outro: null
            } as Awaited<ReturnType<typeof resolveHlsFromEndpoints>>)
          : resolveHlsFromEndpoints({
              anilistId,
              title: resolvedTitle,
              altTitles,
              ep,
              audio: 'sub',
              customEndpoint,
              customHentaiEndpoint: allowAdult && isAdult ? customHentaiEndpoint : undefined,
              isAdult,
              allowAdult,
              fresh
            }),
        resolveHlsFromEndpoints({
          anilistId,
          title: resolvedTitle,
          altTitles,
          ep,
          audio: 'dub',
          dubLang: effectiveDubLang || 'pt',
          customEndpoint,
          customHentaiEndpoint: allowAdult && isAdult ? customHentaiEndpoint : undefined,
          isAdult,
          allowAdult,
          fresh
        })
      ]);

      const rawSources = subHlsData.sources;
      const multiAudioDubs = rawSources.filter((s) => (s.audioLangs || []).some((l) => l !== 'ja'));
      const dubSources = [...dubHlsData.sources];
      for (const ms of multiAudioDubs) {
        if (!dubSources.some((d) => d.url === ms.url)) dubSources.push(ms);
      }

      if (effectiveDubLang) {
        dubSources.sort((a, b) => {
          const aMatch = sourceHasAudioLanguage(a, effectiveDubLang) ? 0 : 1;
          const bMatch = sourceHasAudioLanguage(b, effectiveDubLang) ? 0 : 1;
          if (aMatch !== bMatch) return aMatch - bMatch;
          return getSourceQualityRank(a) - getSourceQualityRank(b);
        });
      } else {
        dubSources.sort((a, b) => getSourceQualityRank(a) - getSourceQualityRank(b));
      }

      const dubLangSet = new Set<string>();
      for (const s of dubSources) {
        for (const language of getAudioLanguageCodes(s)) {
          if (language !== 'ja') dubLangSet.add(language);
        }
      }

      const adjustedServers = embedServers.map((s) => {
        if (!s.id.startsWith('vidnest')) return s;
        const vidnestDead =
          (audio === 'dub' ? dubHlsData.vidnestEmpty : subHlsData.vidnestEmpty) ||
          (isAdult && subHlsData.sources.length === 0 && dubHlsData.sources.length === 0);
        return vidnestDead ? { ...s, healthy: false } : s;
      });

      const playableDubLangs = sortLangCodes(dubLangSet);
      const hasAnyDub = dubSources.length > 0 || (!isAdult && officialDubLangs.length > 0);
      const allDubInitials = sortLangCodes([...playableDubLangs, ...officialDubLangs]);
      const hasRequestedDub =
        dubSources.some((source) => sourceHasAudioLanguage(source, effectiveDubLang)) ||
        (!isAdult &&
          officialDubLangs.some(
            (language) => normalizeAudioLanguage(language) === effectiveDubLang
          ) &&
          adjustedServers.some((server) => server.healthy));

      const activeSources = audio === 'dub' ? dubSources : rawSources;
      const activeIntro = subHlsData.intro || dubHlsData.intro;
      const activeOutro = subHlsData.outro || dubHlsData.outro;

      const audioAvailability = {
        sub: true,
        dub: hasRequestedDub,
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
        servers: adjustedServers,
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
      if (payload.hls.rawSources.length > 0 || payload.hls.dubSources.length > 0) {
        routeCache.set(cacheKey, { data: payload, expiresAt: Date.now() + 300 * 1000 });
        await edgeCachePut(`stream-v13:${cacheKey}`, payload, 300);
      }
      return payload;
    })().finally(() => {
      routeInflight.delete(cacheKey);
    });

    if (!fresh) routeInflight.set(cacheKey, task);
  }

  try {
    const payload = await task;
    if ('error' in payload) {
      return NextResponse.json({ error: payload.error }, { status: payload.status });
    }
    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' }
    });
  } catch {
    return NextResponse.json({ error: 'Stream aggregation failed' }, { status: 502 });
  }
}
