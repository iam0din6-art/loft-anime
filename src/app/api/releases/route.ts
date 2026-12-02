import { NextRequest, NextResponse } from 'next/server';

const ANILIST_API = 'https://graphql.anilist.co';

interface ReleaseItem {
  mediaId: number;
  episode: number;
  airingAt: number;
  title: string;
  cover: string;
}

const CACHE = new Map<string, { expiresAt: number; items: ReleaseItem[] }>();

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

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('ids') || '';
  const ids = Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0)
    )
  ).slice(0, 50);

  if (!ids.length) {
    return NextResponse.json({ items: [] });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const bucket = Math.floor(nowSec / 600);
  const key = `${bucket}:${ids.sort((a, b) => a - b).join(',')}`;
  const hit = CACHE.get(key);
  if (hit && Date.now() < hit.expiresAt) {
    return NextResponse.json({ items: hit.items });
  }

  const start = nowSec - 24 * 3600;
  const end = nowSec + 24 * 3600;

  try {
    const res = await fetch(ANILIST_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { ids, start, end } }),
      cache: 'no-store',
      signal: AbortSignal.timeout(6000)
    });
    if (!res.ok) {
      return NextResponse.json({ items: [] });
    }
    const json = await res.json();
    const rawSchedules: Array<{
      episode: number;
      airingAt: number;
      media?: {
        id: number;
        title?: { english?: string | null; romaji?: string | null };
        coverImage?: { large?: string; medium?: string };
      };
    }> = json?.data?.Page?.airingSchedules ?? [];

    const items: ReleaseItem[] = rawSchedules
      .filter((s) => s?.media?.id)
      .map((s) => ({
        mediaId: s.media!.id,
        episode: s.episode,
        airingAt: s.airingAt,
        title: s.media?.title?.english || s.media?.title?.romaji || 'Anime',
        cover: s.media?.coverImage?.large || s.media?.coverImage?.medium || ''
      }))
      .sort((a, b) => b.airingAt - a.airingAt);

    if (CACHE.size > 100) {
      const oldest = CACHE.keys().next().value;
      if (oldest) CACHE.delete(oldest);
    }
    CACHE.set(key, { expiresAt: Date.now() + 10 * 60 * 1000, items });

    return NextResponse.json({ items });
  } catch {
    return NextResponse.json({ items: [] });
  }
}
