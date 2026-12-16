import { NextResponse } from 'next/server';
import { getVidnestTransportKey } from '@/lib/anime-api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const key = await getVidnestTransportKey();
    if (!key) {
      return NextResponse.json({ key: null }, { status: 502 });
    }
    return NextResponse.json(
      { key },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=7200'
        }
      }
    );
  } catch {
    return NextResponse.json({ key: null }, { status: 502 });
  }
}
