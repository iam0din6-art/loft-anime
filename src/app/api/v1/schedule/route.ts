import { NextResponse } from 'next/server';
import { coverOf, getWeeklySchedule } from '@/lib/anilist';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const entries = await getWeeklySchedule();
    return NextResponse.json(
      {
        api: 'Anime Loft API v1',
        total: entries.length,
        schedule: entries.map((item) => ({
          id: item.id,
          mediaId: item.media.id,
          idMal: item.media.idMal,
          episode: item.episode,
          airingAt: item.airingAt,
          airingIso: new Date(item.airingAt * 1000).toISOString(),
          title: item.media.title.english || item.media.title.romaji || item.media.title.native || 'Untitled',
          cover: coverOf(item.media),
          format: item.media.format,
          score: item.media.averageScore
        }))
      },
      {
        headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=900' }
      }
    );
  } catch {
    return NextResponse.json({ error: 'Schedule temporarily unavailable', schedule: [] }, { status: 503 });
  }
}
