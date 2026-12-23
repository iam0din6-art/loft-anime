import { NextRequest, NextResponse } from 'next/server';
import { isSafeExternalHttpsUrl } from '@/lib/anime-api';
import { fetchWithTimeout } from '@/lib/edge-cache';

export const dynamic = 'force-dynamic';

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

function isAsuraHost(host: string): boolean {
  const lower = host.toLowerCase();
  return lower === 'asurascans.com' || lower.endsWith('.asurascans.com');
}

function isMangaKatanaHost(host: string): boolean {
  const lower = host.toLowerCase();
  return lower === 'mangakatana.com' || lower.endsWith('.mangakatana.com');
}

function isMangakakalotHost(host: string): boolean {
  const lower = host.toLowerCase();
  return (
    lower === 'mangakakalot.gg' ||
    lower.endsWith('.mangakakalot.gg') ||
    lower === '2xstorage.com' ||
    lower.endsWith('.2xstorage.com') ||
    lower === 'natomanga.com' ||
    lower.endsWith('.natomanga.com') ||
    lower === 'nelomanga.com' ||
    lower.endsWith('.nelomanga.com') ||
    lower === 'mangagoku.com' ||
    lower.endsWith('.mangagoku.com') ||
    /^(?:[a-z0-9-]+\.)?mkklcdnv\d*(?:temp)?\.com$/i.test(lower)
  );
}

function sniffRasterImageMime(bytes: Uint8Array): string | null {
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

function isAllowedMangaImageHost(host: string): boolean {
  const lower = host.toLowerCase();
  return (
    isMangaDexHost(lower) ||
    isMangaPillHost(lower) ||
    isAsuraHost(lower) ||
    isMangaKatanaHost(lower) ||
    isMangakakalotHost(lower) ||
    lower.endsWith('.anilist.co') ||
    lower === 'anilist.co' ||
    lower === 'media.kitsu.io' ||
    lower === 'media.kitsu.app' ||
    lower.endsWith('.kitsu.io') ||
    lower.endsWith('.kitsu.app') ||
    lower === 'cdn.myanimelist.net' ||
    lower.endsWith('.myanimelist.net') ||
    lower === 'img1.ak.crunchyroll.com' ||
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

  const hostLower = parsed.hostname.toLowerCase();
  const referer = isMangaDexHost(hostLower)
    ? 'https://mangadex.org/'
    : isMangaPillHost(hostLower)
      ? 'https://mangapill.com/'
      : isAsuraHost(hostLower)
        ? 'https://asurascans.com/'
        : isMangaKatanaHost(hostLower)
          ? 'https://mangakatana.com/'
          : isMangakakalotHost(hostLower)
            ? 'https://www.mangakakalot.gg/'
            : hostLower.endsWith('anilist.co')
              ? 'https://anilist.co/'
              : hostLower.endsWith('kitsu.io') || hostLower.endsWith('kitsu.app')
                ? 'https://kitsu.io/'
                : hostLower.endsWith('myanimelist.net')
                  ? 'https://myanimelist.net/'
                  : 'https://weebcentral.com/';

  try {
    const isMd = isMangaDexHost(hostLower);
    const buildHeaders = (cleanUa: boolean): Record<string, string> => ({
      Referer: referer,
      Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      'User-Agent': cleanUa ? 'AnimeLoft/2.0' : 'Mozilla/5.0 (compatible; AnimeLoft/2.0)'
    });

    let upstream = await fetchWithTimeout(
      parsed.toString(),
      {
        method: 'GET',
        redirect: 'follow',
        headers: buildHeaders(isMd)
      },
      12000
    );

    if (upstream.status === 403 || upstream.status === 429 || upstream.status >= 500) {
      await new Promise((r) => setTimeout(r, 140));
      upstream = await fetchWithTimeout(
        parsed.toString(),
        {
          method: 'GET',
          redirect: 'follow',
          headers: buildHeaders(isMd ? false : true)
        },
        12000
      );
    }

    if (!upstream.ok) {
      return NextResponse.json({ error: `Upstream ${upstream.status}` }, { status: 502 });
    }

    const finalParsed = isSafeExternalHttpsUrl(upstream.url || parsed.toString());
    if (!finalParsed || !isAllowedMangaImageHost(finalParsed.hostname)) {
      return NextResponse.json({ error: 'Blocked redirect host' }, { status: 403 });
    }

    const rawContentType = (upstream.headers.get('content-type') || '').toLowerCase();
    const contentLength = Number(upstream.headers.get('content-length') || 0);
    if (contentLength > MAX_BYTES) {
      return NextResponse.json({ error: 'Image too large' }, { status: 413 });
    }

    const buf = await upstream.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) {
      return NextResponse.json({ error: 'Image too large' }, { status: 413 });
    }

    let servedType = rawContentType;
    if (!servedType.startsWith('image/') || servedType.includes('svg')) {
      const sniffed = sniffRasterImageMime(new Uint8Array(buf.slice(0, 16)));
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
    return NextResponse.json({ error: 'Image proxy error' }, { status: 502 });
  }
}
