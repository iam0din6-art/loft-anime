import { NextRequest, NextResponse } from 'next/server';
import { isSafeExternalHttpsUrl } from '@/lib/anime-api';
import { fetchWithTimeout } from '@/lib/edge-cache';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 12 * 1024 * 1024;

function isAllowedCoverHost(host: string): boolean {
  const lower = host.toLowerCase();
  return (
    lower === 's4.anilist.co' ||
    lower === 's1.anilist.co' ||
    lower === 's2.anilist.co' ||
    lower === 's3.anilist.co' ||
    lower.endsWith('.anilist.co') ||
    lower === 'media.kitsu.io' ||
    lower === 'media.kitsu.app' ||
    lower.endsWith('.kitsu.io') ||
    lower.endsWith('.kitsu.app') ||
    lower === 'uploads.mangadex.org' ||
    lower.endsWith('.mangadex.org') ||
    lower.endsWith('.mangadex.network') ||
    lower === 'cdn.myanimelist.net' ||
    lower.endsWith('.myanimelist.net') ||
    lower === 'img1.ak.crunchyroll.com' ||
    lower === 'artworks.thetvdb.com' ||
    lower === 'image.tmdb.org' ||
    lower === 'images.fanart.tv' ||
    lower === 'assets.fanart.tv'
  );
}

function sniffRasterMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif';
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export async function GET(req: NextRequest) {
  const rawUrl = (req.nextUrl.searchParams.get('url') || '').trim();
  const parsed = isSafeExternalHttpsUrl(rawUrl);

  if (!parsed || !isAllowedCoverHost(parsed.hostname)) {
    return NextResponse.json({ error: 'Blocked or invalid cover URL' }, { status: 400 });
  }

  try {
    const lowerHost = parsed.hostname.toLowerCase();
    const isMd = lowerHost === 'uploads.mangadex.org' || lowerHost.endsWith('.mangadex.org') || lowerHost.endsWith('.mangadex.network');
    let upstream = await fetchWithTimeout(
      parsed.toString(),
      {
        method: 'GET',
        redirect: 'follow',
        headers: {
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          'User-Agent': isMd ? 'AnimeLoft/2.0' : 'Mozilla/5.0 (compatible; AnimeLoft/2.0)'
        }
      },
      10000
    );

    if (upstream.status === 403 && !isMd) {
      upstream = await fetchWithTimeout(
        parsed.toString(),
        {
          method: 'GET',
          redirect: 'follow',
          headers: {
            Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
            'User-Agent': 'AnimeLoft/2.0'
          }
        },
        10000
      );
    }

    if (!upstream.ok) {
      return NextResponse.json({ error: `Upstream ${upstream.status}` }, { status: 502 });
    }

    const finalParsed = isSafeExternalHttpsUrl(upstream.url || parsed.toString());
    if (!finalParsed || !isAllowedCoverHost(finalParsed.hostname)) {
      return NextResponse.json({ error: 'Blocked redirect host' }, { status: 403 });
    }

    const len = Number(upstream.headers.get('content-length') || 0);
    if (len > MAX_BYTES) {
      return NextResponse.json({ error: 'Image too large' }, { status: 413 });
    }

    const buf = await upstream.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) {
      return NextResponse.json({ error: 'Image too large' }, { status: 413 });
    }

    let servedType = (upstream.headers.get('content-type') || '').toLowerCase();
    if (!servedType.startsWith('image/') || servedType.includes('svg')) {
      const sniffed = sniffRasterMime(new Uint8Array(buf.slice(0, 16)));
      if (!sniffed) {
        return NextResponse.json({ error: 'Unsupported media type' }, { status: 415 });
      }
      servedType = sniffed;
    }

    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': servedType,
        'Content-Length': String(buf.byteLength),
        'Cache-Control': 'public, max-age=86400, immutable',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  } catch {
    return NextResponse.json({ error: 'Cover proxy error' }, { status: 502 });
  }
}
