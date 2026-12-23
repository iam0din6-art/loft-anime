import { NextRequest, NextResponse } from 'next/server';
import { coverOf, getMedia } from '@/lib/anilist';
import { extractCrossIds, fetchAniZipRaw } from '@/lib/anime-api';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0 || id > 10_000_000) {
    return NextResponse.json({ error: 'Invalid anime ID' }, { status: 400 });
  }

  try {
    const [media, aniZip] = await Promise.all([getMedia(id), fetchAniZipRaw(id)]);
    if (!media) {
      return NextResponse.json({ error: 'Anime not found' }, { status: 404 });
    }

    const crossIds = extractCrossIds(id, aniZip);

    return NextResponse.json(
      {
        api: 'Anime Loft API v1',
        id: media.id,
        ids: {
          ...crossIds,
          malId: media.idMal ?? crossIds.malId
        },
        title: {
          preferred: media.title.english || media.title.romaji || media.title.native || 'Untitled',
          romaji: media.title.romaji,
          english: media.title.english,
          native: media.title.native
        },
        description: media.description || null,
        cover: coverOf(media),
        banner: media.bannerImage,
        format: media.format,
        status: media.status,
        season: media.season,
        year: media.seasonYear,
        episodes: media.episodes,
        durationMinutes: media.duration,
        score: media.averageScore,
        genres: media.genres,
        isAdult: media.isAdult,
        studios: (media.studios?.nodes || []).map((s) => ({ id: s.id ?? null, name: s.name })),
        trailer: media.trailer || null,
        nextAiringEpisode: media.nextAiringEpisode || null,
        links: {
          episodes: `/api/v1/anime/${media.id}/episodes`,
          streamEp1: `/api/v1/stream/${media.id}/1`
        }
      },
      {
        headers: {
          'Cache-Control': media.isAdult
            ? 'private, no-store'
            : 'public, s-maxage=300, stale-while-revalidate=900'
        }
      }
    );
  } catch {
    return NextResponse.json({ error: 'Failed to load anime details' }, { status: 502 });
  }
}
