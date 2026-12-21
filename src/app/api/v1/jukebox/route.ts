import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

interface ItunesResult {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
}

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') || '').trim().slice(0, 120);
  if (!q) {
    return NextResponse.json({ tracks: [] });
  }

  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=12`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/2.0' },
      cache: 'no-store'
    });
    if (!res.ok) {
      return NextResponse.json({ tracks: [] }, { status: 502 });
    }
    const data = (await res.json()) as { results?: ItunesResult[] };
    const tracks = (data.results || [])
      .filter((r) => typeof r.previewUrl === 'string' && r.previewUrl.startsWith('https://'))
      .map((r) => ({
        id: String(r.trackId || r.previewUrl),
        title: r.trackName || 'Untitled',
        artist: r.artistName || 'Unknown Artist',
        album: r.collectionName || '',
        art: (r.artworkUrl100 || '').replace('100x100bb', '200x200bb'),
        url: r.previewUrl as string
      }));

    return NextResponse.json(
      { tracks },
      { headers: { 'Cache-Control': 'public, max-age=300' } }
    );
  } catch {
    return NextResponse.json({ tracks: [] }, { status: 500 });
  }
}
