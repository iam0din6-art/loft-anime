import { NextRequest, NextResponse } from 'next/server';
import { coverOf, getBrowse, getMedia, serverAdultEnabled, titleOf } from '@/lib/anilist';
import { resolveEmbedServers, resolveHlsFromEndpoints } from '@/lib/anime-api';
import { fallbackAnimeDetail, fallbackBrowseAnimeServer } from '@/lib/catalog-fallback';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!(await serverAdultEnabled())) {
    return NextResponse.json(
      { error: 'Adult (+18) Hentai API is hidden while +18 filter is locked' },
      { status: 403 }
    );
  }

  const sp = req.nextUrl.searchParams;
  const idParam = Number(sp.get('id') || 0);
  const ep = Math.max(1, Number(sp.get('ep') || 1));
  const audio: 'sub' | 'dub' = sp.get('audio') === 'dub' ? 'dub' : 'sub';
  const customHentaiEndpoint = (sp.get('endpoint') || '').trim();

  const titleHint = (sp.get('title') || '').trim().slice(0, 140);

  if (Number.isInteger(idParam) && idParam > 0) {
    const media =
      (await getMedia(idParam)) ||
      (await fallbackAnimeDetail(idParam, true, titleHint).catch(() => null));
    if (!media) {
      return NextResponse.json({ error: 'Title not found' }, { status: 404 });
    }
    if (!media.isAdult && !media.genres?.includes('Hentai')) {
      return NextResponse.json({ error: 'Not an adult (+18) title' }, { status: 400 });
    }

    const title = titleOf(media, 'en');
    const altTitles = Array.from(
      new Set([media.title.romaji, media.title.english].filter((x): x is string => Boolean(x?.trim())))
    );

    const [hls, servers] = await Promise.all([
      resolveHlsFromEndpoints({
        anilistId: media.id,
        title,
        altTitles,
        ep,
        audio,
        customHentaiEndpoint,
        isAdult: true,
        allowAdult: true
      }),
      resolveEmbedServers({ anilistId: media.id, malId: media.idMal ?? null, ep, audio })
    ]);

    const adjustedServers = servers.map((s) =>
      s.id.startsWith('vidnest') && (hls.vidnestEmpty || hls.sources.length === 0)
        ? { ...s, healthy: false }
        : s
    );

    return NextResponse.json(
      {
        api: 'Anime Loft +18 Hentai API v1',
        adultOnly: true,
        anilistId: media.id,
        malId: media.idMal ?? null,
        title,
        episode: ep,
        audio,
        sources: hls.sources,
        tracks: hls.tracks,
        servers: adjustedServers
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const page = Math.max(1, Number(sp.get('page') || 1));
  const rawMode = (sp.get('mode') || '').trim().toLowerCase();
  const adultMode: 'hentai' | 'ecchi' = rawMode === 'ecchi' ? 'ecchi' : 'hentai';
  const rawGenre = (sp.get('genre') || '').trim();
  const genre =
    adultMode === 'ecchi'
      ? rawGenre && rawGenre.toLowerCase() !== 'hentai'
        ? rawGenre
        : 'Ecchi'
      : !rawGenre || rawGenre.toLowerCase() === 'ecchi'
        ? 'Hentai'
        : rawGenre;
  const tag = (sp.get('tag') || '').trim() || null;
  const search = (sp.get('q') || '').trim() || null;
  const sort = (sp.get('sort') || 'POPULARITY_DESC').trim();
  const yearNum = Number(sp.get('year') || 0);
  const year = Number.isInteger(yearNum) && yearNum > 1960 ? yearNum : null;
  const format = (sp.get('format') || '').trim() || null;
  const studioNum = Number(sp.get('studio') || 0);
  const studio = Number.isInteger(studioNum) && studioNum > 0 ? studioNum : null;

  let browse;
  try {
    browse = await getBrowse({
      page,
      adultOnly: true,
      adultMode,
      genre,
      tag,
      search,
      year,
      format,
      studio,
      sort
    });
  } catch {
    browse = await fallbackBrowseAnimeServer(
      {
        page,
        adultOnly: true,
        adultMode,
        genre,
        tag,
        search,
        year,
        format,
        sort
      },
      true
    );
  }

  return NextResponse.json(
    {
      api: 'Anime Loft +18 Hentai API v1',
      adultOnly: true,
      mode: adultMode,
      page,
      hasNext: browse.hasNext,
      total: browse.total,
      items: browse.media.map((m) => ({
        id: m.id,
        malId: m.idMal,
        title: titleOf(m, 'en'),
        romaji: m.title.romaji,
        english: m.title.english,
        cover: coverOf(m),
        format: m.format,
        episodes: m.episodes,
        score: m.averageScore,
        genres: m.genres,
        watchUrl: `/watch/${m.id}?ep=1`,
        streamApiUrl: `/api/v1/hentai?id=${m.id}&ep=1`
      }))
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
