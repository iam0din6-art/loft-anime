import { NextRequest, NextResponse } from 'next/server';
import { isSafeExternalHttpsUrl } from '@/lib/anime-api';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: NextRequest, { params }: { params: { chapterId: string } }) {
  const chapterId = (params.chapterId || '').trim();
  if (!UUID_RE.test(chapterId)) {
    return NextResponse.json({ error: 'Invalid chapter ID' }, { status: 400 });
  }

  try {
    const res = await fetch(`https://api.mangadex.org/at-home/server/${encodeURIComponent(chapterId)}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/2.0' },
      signal: AbortSignal.timeout(5500)
    });

    if (!res.ok) {
      return NextResponse.json({ error: 'Chapter server unavailable' }, { status: 502 });
    }

    const json = (await res.json()) as {
      baseUrl?: string;
      chapter?: {
        hash?: string;
        data?: string[];
        dataSaver?: string[];
      };
    };

    const baseUrl = json.baseUrl || '';
    const hash = json.chapter?.hash || '';
    const safeBase = isSafeExternalHttpsUrl(baseUrl);
    if (!safeBase || !hash || !/^[0-9a-zA-Z_-]+$/.test(hash)) {
      return NextResponse.json({ error: 'Invalid chapter payload' }, { status: 502 });
    }

    const cleanBase = safeBase.origin;
    const highPages = (json.chapter?.data || []).map((file) => {
      const target = `${cleanBase}/data/${hash}/${encodeURIComponent(file)}`;
      return `/api/v1/manga/image?url=${encodeURIComponent(target)}`;
    });

    const saverPages = (json.chapter?.dataSaver || []).map((file) => {
      const target = `${cleanBase}/data-saver/${hash}/${encodeURIComponent(file)}`;
      return `/api/v1/manga/image?url=${encodeURIComponent(target)}`;
    });

    return NextResponse.json(
      {
        chapterId,
        pages: highPages,
        dataSaverPages: saverPages
      },
      {
        headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1200' }
      }
    );
  } catch {
    return NextResponse.json({ error: 'Failed to load chapter pages' }, { status: 502 });
  }
}
