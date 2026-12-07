import { NextRequest, NextResponse } from 'next/server';
import { isSafeExternalHttpsUrl } from '@/lib/anime-api';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

const MAX_BYTES = 20 * 1024 * 1024;

function isMangaDexHost(host: string): boolean {
  const lower = host.toLowerCase();
  return lower === 'uploads.mangadex.org' || lower.endsWith('.mangadex.network') || lower.endsWith('.mangadex.org');
}

function isMangaPillHost(host: string): boolean {
  const lower = host.toLowerCase();
  return (
    lower === 'mangapill.com' ||
    lower.endsWith('.mangapill.com') ||
    lower === 'readdetectiveconan.com' ||
    lower.endsWith('.readdetectiveconan.com')
  );
}

function isAllowedMangaImageHost(host: string): boolean {
  const lower = host.toLowerCase();
  return (
    isMangaDexHost(lower) ||
    isMangaPillHost(lower) ||
    lower.endsWith('.anilist.co') ||
    lower === 'weebcentral.com' ||
    lower.endsWith('.weebcentral.com') ||
    lower === 'planeptune.us' ||
    lower.endsWith('.planeptune.us') ||
    lower === 'lastation.us' ||
    lower.endsWith('.lastation.us') ||
    lower === 'lowee.us' ||
    lower.endsWith('.lowee.us') ||
    lower === 'leanbox.us' ||
    lower.endsWith('.leanbox.us') ||
    lower === 'compsci88.com' ||
    lower.endsWith('.compsci88.com') ||
    lower.endsWith('.mangalife.us') ||
    lower.endsWith('.mangasee123.com')
  );
}

export async function GET(req: NextRequest) {
  const rawUrl = (req.nextUrl.searchParams.get('url') || '').trim();
  const parsed = isSafeExternalHttpsUrl(rawUrl);

  if (!parsed || !isAllowedMangaImageHost(parsed.hostname)) {
    return NextResponse.json({ error: 'Blocked or invalid image URL' }, { status: 400 });
  }

  const referer = isMangaDexHost(parsed.hostname)
    ? 'https://mangadex.org/'
    : isMangaPillHost(parsed.hostname)
      ? 'https://mangapill.com/'
      : 'https://weebcentral.com/';

  try {
    const upstream = await fetch(parsed.toString(), {
      method: 'GET',
      cache: 'no-store',
      redirect: 'follow',
      signal: AbortSignal.timeout(12000),
      headers: {
        Referer: referer,
        'User-Agent': 'Mozilla/5.0 (compatible; AnimeLoft/2.0)'
      }
    });

    if (!upstream.ok) {
      return NextResponse.json({ error: `Upstream ${upstream.status}` }, { status: 502 });
    }

    const finalParsed = isSafeExternalHttpsUrl(upstream.url || parsed.toString());
    if (!finalParsed || !isAllowedMangaImageHost(finalParsed.hostname)) {
      return NextResponse.json({ error: 'Blocked redirect host' }, { status: 403 });
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/') || contentType.includes('svg')) {
      return NextResponse.json({ error: 'Unsupported media type' }, { status: 415 });
    }

    const contentLength = Number(upstream.headers.get('content-length') || 0);
    if (contentLength > MAX_BYTES) {
      return NextResponse.json({ error: 'Image too large' }, { status: 413 });
    }

    const buf = await upstream.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) {
      return NextResponse.json({ error: 'Image too large' }, { status: 413 });
    }

    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(buf.byteLength),
        'Cache-Control': 'public, max-age=86400, immutable',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  } catch {
    return NextResponse.json({ error: 'Image proxy error' }, { status: 502 });
  }
}
