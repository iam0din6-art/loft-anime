import { NextRequest, NextResponse } from 'next/server';
import { getSearch } from '@/lib/anilist';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || '').trim();
  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }
  try {
    const media = await getSearch(q.slice(0, 100));
    return NextResponse.json({ results: media.slice(0, 8) });
  } catch {
    return NextResponse.json({ results: [], error: 'Search unavailable' }, { status: 502 });
  }
}
