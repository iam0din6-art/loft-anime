import { NextRequest, NextResponse } from 'next/server';
import { getMangaBrowse, getSearch } from '@/lib/anilist';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || '').trim();
  if (q.length < 2) {
    return NextResponse.json({ results: [], mangaResults: [] });
  }
  const cleanQ = q.slice(0, 100);
  try {
    const [animeRes, mangaRes] = await Promise.allSettled([
      getSearch(cleanQ),
      getMangaBrowse({ search: cleanQ, page: 1 })
    ]);
    const anime = animeRes.status === 'fulfilled' ? animeRes.value.slice(0, 7) : [];
    const manga = mangaRes.status === 'fulfilled' ? mangaRes.value.media.slice(0, 7) : [];
    if (animeRes.status === 'rejected' && mangaRes.status === 'rejected') {
      return NextResponse.json({ results: [], mangaResults: [], error: 'Search unavailable' }, { status: 502 });
    }
    return NextResponse.json({ results: anime, mangaResults: manga });
  } catch {
    return NextResponse.json({ results: [], mangaResults: [], error: 'Search unavailable' }, { status: 502 });
  }
}
