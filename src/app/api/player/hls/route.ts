import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function isSafeExternalHttpsUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^fc|^fd|^fe80/i.test(host)
    ) {
      return null;
    }
    return u;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const title = (req.nextUrl.searchParams.get('title') || '').trim();
  const ep = Math.max(1, Number(req.nextUrl.searchParams.get('ep')) || 1);
  const audio = req.nextUrl.searchParams.get('audio') === 'dub' ? 'dub' : 'sub';
  const customEndpoint = (req.nextUrl.searchParams.get('endpoint') || '').trim();

  const rawBase = customEndpoint || (process.env.ANIWATCH_API_URL || '').trim();
  if (!rawBase || !title) {
    return NextResponse.json({ configured: false, sources: [], tracks: [] });
  }

  const baseUrl = isSafeExternalHttpsUrl(rawBase);
  if (!baseUrl) {
    return NextResponse.json({ configured: false, error: 'Invalid HTTPS endpoint', sources: [], tracks: [] }, { status: 400 });
  }

  const base = baseUrl.origin + baseUrl.pathname.replace(/\/+$/, '');

  try {
    // Support standard aniwatch-api v2 endpoints
    const searchRes = await fetch(`${base}/api/v2/hianime/search?q=${encodeURIComponent(title)}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4500)
    });
    if (!searchRes.ok) {
      return NextResponse.json({ configured: true, sources: [], tracks: [] });
    }

    const searchJson = (await searchRes.json()) as {
      data?: { animes?: Array<{ id?: string; name?: string }> };
    };
    const firstAnimeId = searchJson?.data?.animes?.[0]?.id;
    if (!firstAnimeId) {
      return NextResponse.json({ configured: true, sources: [], tracks: [] });
    }

    const epsRes = await fetch(`${base}/api/v2/hianime/anime/${encodeURIComponent(firstAnimeId)}/episodes`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4500)
    });
    if (!epsRes.ok) {
      return NextResponse.json({ configured: true, sources: [], tracks: [] });
    }

    const epsJson = (await epsRes.json()) as {
      data?: { episodes?: Array<{ number?: number; episodeId?: string }> };
    };
    const matchedEp =
      epsJson?.data?.episodes?.find((item) => item.number === ep) ||
      epsJson?.data?.episodes?.[ep - 1];
    if (!matchedEp?.episodeId) {
      return NextResponse.json({ configured: true, sources: [], tracks: [] });
    }

    const srcRes = await fetch(
      `${base}/api/v2/hianime/episode/sources?animeEpisodeId=${encodeURIComponent(matchedEp.episodeId)}&category=${audio}`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5000)
      }
    );
    if (!srcRes.ok) {
      return NextResponse.json({ configured: true, sources: [], tracks: [] });
    }

    const srcJson = (await srcRes.json()) as {
      data?: {
        sources?: Array<{ url?: string; type?: string; isM3U8?: boolean }>;
        tracks?: Array<{ url?: string; file?: string; lang?: string; label?: string; kind?: string }>;
        intro?: { start?: number; end?: number };
        outro?: { start?: number; end?: number };
      };
    };

    const sources = (srcJson?.data?.sources || [])
      .filter((s) => typeof s.url === 'string' && s.url.startsWith('https://'))
      .map((s) => ({
        url: s.url as string,
        isM3U8: Boolean(s.isM3U8 || s.type === 'hls' || (s.url && s.url.includes('.m3u8')))
      }));

    const tracks = (srcJson?.data?.tracks || [])
      .map((tr) => ({
        url: tr.url || tr.file || '',
        label: tr.label || tr.lang || 'Subtitles',
        lang: tr.lang || '',
        kind: tr.kind || 'captions'
      }))
      .filter((tr) => tr.url.startsWith('https://'));

    return NextResponse.json({
      configured: true,
      sources,
      tracks,
      intro: srcJson?.data?.intro || null,
      outro: srcJson?.data?.outro || null
    });
  } catch {
    return NextResponse.json({ configured: true, sources: [], tracks: [] });
  }
}
