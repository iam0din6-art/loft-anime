import { NextRequest, NextResponse } from 'next/server';
import { isSafeExternalHttpsUrl } from '@/lib/anime-api';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WC_CH_RE = /^wc:([0-9a-zA-Z]{16,40})$/;
const MP_CH_RE = /^mp:([0-9-]+\/[a-z0-9-]+)$/i;
const AS_CH_RE = /^as:([a-z0-9-]+):(\d+(?:\.\d+)?)$/i;
const MK_CH_RE = /^mk:([a-z0-9-]+\.\d+\/[a-z0-9._-]+)$/i;
const MKG_CH_RE = /^mkg:([a-z0-9-]+\/[a-z0-9._-]+)$/i;

const gChap = globalThis as typeof globalThis & {
  __loftMangaChapCache?: Map<string, { data: { chapterId: string; pages: string[]; dataSaverPages: string[] }; expiresAt: number }>;
};
const chapCache = gChap.__loftMangaChapCache ?? (gChap.__loftMangaChapCache = new Map());

function saveChapCache(key: string, data: { chapterId: string; pages: string[]; dataSaverPages: string[] }) {
  if (chapCache.size > 120) {
    const first = chapCache.keys().next().value;
    if (first) chapCache.delete(first);
  }
  chapCache.set(key, { data, expiresAt: Date.now() + 8 * 60 * 1000 });
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ chapterId: string }> }) {
  const { chapterId: rawChapterId } = await params;
  const chapterId = (rawChapterId || '').trim();
  const wcMatch = WC_CH_RE.exec(chapterId);
  const mpMatch = MP_CH_RE.exec(chapterId);
  const asMatch = AS_CH_RE.exec(chapterId);
  const mkMatch = MK_CH_RE.exec(chapterId);
  const mkgMatch = MKG_CH_RE.exec(chapterId);

  if (!UUID_RE.test(chapterId) && !wcMatch && !mpMatch && !asMatch && !mkMatch && !mkgMatch) {
    return NextResponse.json({ error: 'Invalid chapter ID' }, { status: 400 });
  }

  const cachedChap = chapCache.get(chapterId);
  if (cachedChap && Date.now() < cachedChap.expiresAt) {
    return NextResponse.json(cachedChap.data, {
      headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1200', 'X-Loft-Cache': 'HIT' }
    });
  }

  try {
    if (mkgMatch) {
      const mkgPath = mkgMatch[1];
      const mkgRes = await fetch(`https://www.mangakakalot.gg/manga/${mkgPath}`, {
        cache: 'no-store',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Referer: 'https://www.mangakakalot.gg/'
        },
        signal: AbortSignal.timeout(8000)
      });

      if (!mkgRes.ok) {
        return NextResponse.json({ error: 'Chapter server unavailable' }, { status: 502 });
      }

      const html = await mkgRes.text();
      const pages: string[] = [];
      const seen = new Set<string>();

      for (const m of html.matchAll(/<img[^>]+(?:data-src|src)=["'](https:\/\/[^"']+)["'][^>]*>/gi)) {
        const raw = m[1];
        if (/\/(?:logo|icon|avatar|banner|themes|ads?|favicon)/i.test(raw)) continue;
        if (!/(?:2xstorage|mkklcdn|mangakakalot|natomanga|nelomanga|mangagoku)/i.test(raw)) continue;
        const safe = isSafeExternalHttpsUrl(raw);
        if (!safe || seen.has(safe.toString())) continue;
        seen.add(safe.toString());
        pages.push(`/api/v1/manga/image?url=${encodeURIComponent(safe.toString())}`);
      }

      if (!pages.length) {
        return NextResponse.json({ error: 'No pages returned' }, { status: 502 });
      }

      return NextResponse.json(
        { chapterId, pages, dataSaverPages: pages },
        { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1200' } }
      );
    }

    if (asMatch) {
      const [, slug, chapNum] = asMatch;
      const asRes = await fetch(
        `https://api.asurascans.com/api/series/${encodeURIComponent(slug)}/chapters/${encodeURIComponent(chapNum)}`,
        {
          cache: 'no-store',
          headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/2.0' },
          signal: AbortSignal.timeout(8000)
        }
      );

      if (!asRes.ok) {
        return NextResponse.json({ error: 'Chapter server unavailable' }, { status: 502 });
      }

      const asJson = (await asRes.json()) as {
        data?: { chapter?: { pages?: Array<{ url?: string }> } };
      };
      const pages: string[] = [];
      const seen = new Set<string>();

      for (const p of asJson?.data?.chapter?.pages || []) {
        if (!p?.url) continue;
        const safe = isSafeExternalHttpsUrl(p.url);
        if (!safe || seen.has(safe.toString())) continue;
        seen.add(safe.toString());
        pages.push(`/api/v1/manga/image?url=${encodeURIComponent(safe.toString())}`);
      }

      if (!pages.length) {
        return NextResponse.json({ error: 'No pages returned' }, { status: 502 });
      }

      return NextResponse.json(
        { chapterId, pages, dataSaverPages: pages },
        { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1200' } }
      );
    }

    if (mkMatch) {
      const mkPath = mkMatch[1];
      const mkRes = await fetch(`https://mangakatana.com/manga/${mkPath}`, {
        cache: 'no-store',
        headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://mangakatana.com/' },
        signal: AbortSignal.timeout(8000)
      });

      if (!mkRes.ok) {
        return NextResponse.json({ error: 'Chapter server unavailable' }, { status: 502 });
      }

      const html = await mkRes.text();
      const thzqMatch = html.match(/var\s+thzq\s*=\s*\[([\s\S]*?)\];/);
      const rawBlock = thzqMatch ? thzqMatch[1] : html;
      const pages: string[] = [];
      const seen = new Set<string>();

      const urlRe = thzqMatch
        ? /['"](https:\/\/[^'"]+)['"]/g
        : /(https:\/\/i\d+\.mangakatana\.com\/[^"'\s<>]+)/g;

      for (const m of rawBlock.matchAll(urlRe)) {
        const raw = m[1];
        const safe = isSafeExternalHttpsUrl(raw);
        if (!safe || seen.has(safe.toString())) continue;
        seen.add(safe.toString());
        pages.push(`/api/v1/manga/image?url=${encodeURIComponent(safe.toString())}`);
      }

      if (!pages.length) {
        return NextResponse.json({ error: 'No pages returned' }, { status: 502 });
      }

      return NextResponse.json(
        { chapterId, pages, dataSaverPages: pages },
        { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1200' } }
      );
    }

    if (mpMatch) {
      const mpPath = mpMatch[1];
      const mpRes = await fetch(`https://mangapill.com/chapters/${mpPath}`, {
        cache: 'no-store',
        headers: {
          'User-Agent': 'Mozilla/5.0',
          Referer: 'https://mangapill.com/'
        },
        signal: AbortSignal.timeout(8000)
      });

      if (!mpRes.ok) {
        return NextResponse.json({ error: 'Chapter server unavailable' }, { status: 502 });
      }

      const html = await mpRes.text();
      const pages: string[] = [];
      const seen = new Set<string>();

      for (const m of html.matchAll(/(?:data-src|src)="(https:\/\/[^"]+)"/g)) {
        const raw = m[1];
        if (!raw.includes('/mangap/') && !raw.includes('readdetectiveconan') && !raw.includes('mangapill')) continue;
        const safe = isSafeExternalHttpsUrl(raw);
        if (!safe || seen.has(safe.toString())) continue;
        seen.add(safe.toString());
        pages.push(`/api/v1/manga/image?url=${encodeURIComponent(safe.toString())}`);
      }

      if (!pages.length) {
        return NextResponse.json({ error: 'No pages returned' }, { status: 502 });
      }

      return NextResponse.json(
        {
          chapterId,
          pages,
          dataSaverPages: pages
        },
        {
          headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1200' }
        }
      );
    }

    if (wcMatch) {
      const wcId = wcMatch[1];
      const wcRes = await fetch(
        `https://weebcentral.com/chapters/${encodeURIComponent(wcId)}/images?is_prev=False&current_page=1&reading_style=long_strip`,
        {
          cache: 'no-store',
          headers: {
            'User-Agent': 'Mozilla/5.0',
            Referer: `https://weebcentral.com/chapters/${encodeURIComponent(wcId)}`
          },
          signal: AbortSignal.timeout(8000)
        }
      );

      if (!wcRes.ok) {
        return NextResponse.json({ error: 'Chapter server unavailable' }, { status: 502 });
      }

      const html = await wcRes.text();
      const pages: string[] = [];
      const seen = new Set<string>();

      for (const m of html.matchAll(/<img[^>]+src="(https:\/\/[^"]+)"/g)) {
        const raw = m[1];
        if (raw.includes('/static/')) continue;
        const safe = isSafeExternalHttpsUrl(raw);
        if (!safe || seen.has(safe.toString())) continue;
        seen.add(safe.toString());
        pages.push(`/api/v1/manga/image?url=${encodeURIComponent(safe.toString())}`);
      }

      if (!pages.length) {
        return NextResponse.json({ error: 'No pages returned' }, { status: 502 });
      }

      return NextResponse.json(
        {
          chapterId,
          pages,
          dataSaverPages: pages
        },
        {
          headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1200' }
        }
      );
    }

    let res = await fetch(`https://api.mangadex.org/at-home/server/${encodeURIComponent(chapterId)}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/2.0' },
      signal: AbortSignal.timeout(6000)
    });

    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 220));
      res = await fetch(`https://api.mangadex.org/at-home/server/${encodeURIComponent(chapterId)}`, {
        cache: 'no-store',
        headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/2.0' },
        signal: AbortSignal.timeout(6000)
      });
    }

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

    const payload = {
      chapterId,
      pages: highPages,
      dataSaverPages: saverPages
    };
    saveChapCache(chapterId, payload);

    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1200', 'X-Loft-Cache': 'MISS' }
    });
  } catch {
    return NextResponse.json({ error: 'Failed to load chapter pages' }, { status: 502 });
  }
}
