import { NextRequest, NextResponse } from 'next/server';
import { edgeCacheGet, edgeCachePut, fetchWithTimeout } from '@/lib/edge-cache';

const ANILIST_API = 'https://graphql.anilist.co';

interface ReleaseItem {
  mediaId: number;
  episode: number;
  airingAt: number;
  title: string;
  cover: string;
}

interface MangaReleaseItem {
  mediaId: number;
  title: string;
  cover: string;
  chapters: number | null;
  updatedAt: number;
}

const CACHE = new Map<
  string,
  { expiresAt: number; items: ReleaseItem[]; mangaItems: MangaReleaseItem[] }
>();

const QUERY = `query($ids: [Int], $start: Int, $end: Int) {
  Page(perPage: 25) {
    airingSchedules(mediaId_in: $ids, airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
      episode
      airingAt
      media {
        id
        title { english romaji }
        coverImage { large medium }
      }
    }
  }
}`;

const MANGA_QUERY = `query($mangaIds: [Int]) {
  Page(perPage: 15) {
    media(id_in: $mangaIds, type: MANGA, status: RELEASING, sort: UPDATED_AT_DESC) {
      id
      chapters
      updatedAt
      title { english romaji }
      coverImage { large medium }
    }
  }
}`;

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('ids') || '';
  const rawManga = req.nextUrl.searchParams.get('mangaIds') || '';
  const ids = Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0)
    )
  ).slice(0, 50);

  const mangaIds = Array.from(
    new Set(
      rawManga
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0)
    )
  ).slice(0, 20);

  if (!ids.length && !mangaIds.length) {
    return NextResponse.json({ items: [], mangaItems: [] });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const bucket = Math.floor(nowSec / 600);
  const key = `${bucket}:${[...ids].sort((a, b) => a - b).join(',')}|m:${[...mangaIds]
    .sort((a, b) => a - b)
    .join(',')}`;
  const hit = CACHE.get(key);
  if (hit && Date.now() < hit.expiresAt) {
    return NextResponse.json({ items: hit.items, mangaItems: hit.mangaItems });
  }
  const edgeHit = await edgeCacheGet<{ items: ReleaseItem[]; mangaItems: MangaReleaseItem[] }>(`releases-v1:${key}`);
  if (edgeHit) {
    return NextResponse.json(edgeHit);
  }

  const start = nowSec - 24 * 3600;
  const end = nowSec + 24 * 3600;
  const sevenDaysAgo = nowSec - 7 * 24 * 3600;

  try {
    const [animeRes, mangaRes] = await Promise.all([
      ids.length
        ? fetchWithTimeout(
            ANILIST_API,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
              body: JSON.stringify({ query: QUERY, variables: { ids, start, end } })
            },
            6000
          ).catch(() => null)
        : Promise.resolve(null),
      mangaIds.length
        ? fetchWithTimeout(
            ANILIST_API,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
              body: JSON.stringify({ query: MANGA_QUERY, variables: { mangaIds } })
            },
            6000
          ).catch(() => null)
        : Promise.resolve(null)
    ]);

    let items: ReleaseItem[] = [];
    if (animeRes?.ok) {
      const json = await animeRes.json();
      const rawSchedules: Array<{
        episode: number;
        airingAt: number;
        media?: {
          id: number;
          title?: { english?: string | null; romaji?: string | null };
          coverImage?: { large?: string; medium?: string };
        };
      }> = json?.data?.Page?.airingSchedules ?? [];

      items = rawSchedules
        .filter((s) => s?.media?.id)
        .map((s) => ({
          mediaId: s.media!.id,
          episode: s.episode,
          airingAt: s.airingAt,
          title: s.media?.title?.english || s.media?.title?.romaji || 'Anime',
          cover: s.media?.coverImage?.large || s.media?.coverImage?.medium || ''
        }))
        .sort((a, b) => b.airingAt - a.airingAt);
    }

    let mangaItems: MangaReleaseItem[] = [];
    if (mangaRes?.ok) {
      const mJson = await mangaRes.json();
      const rawMangaRows: Array<{
        id: number;
        chapters?: number | null;
        updatedAt?: number;
        title?: { english?: string | null; romaji?: string | null };
        coverImage?: { large?: string; medium?: string };
      }> = mJson?.data?.Page?.media ?? [];

      mangaItems = rawMangaRows
        .filter((m) => m?.id && (!m.updatedAt || m.updatedAt >= sevenDaysAgo))
        .map((m) => ({
          mediaId: m.id,
          title: m.title?.english || m.title?.romaji || 'Manga',
          cover: m.coverImage?.large || m.coverImage?.medium || '',
          chapters: m.chapters || null,
          updatedAt: m.updatedAt || nowSec
        }));
    }

    if (CACHE.size > 100) {
      const oldest = CACHE.keys().next().value;
      if (oldest) CACHE.delete(oldest);
    }
    CACHE.set(key, { expiresAt: Date.now() + 10 * 60 * 1000, items, mangaItems });
    void edgeCachePut(`releases-v1:${key}`, { items, mangaItems }, 600);

    return NextResponse.json({ items, mangaItems });
  } catch {
    return NextResponse.json({ items: [], mangaItems: [] });
  }
}
