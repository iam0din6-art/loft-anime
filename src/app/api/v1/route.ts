import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;

  return NextResponse.json(
    {
      name: 'Anime Loft Serverless API',
      version: '1.0.0',
      serverless: true,
      description:
        'Zero-cost serverless anime catalog, episode metadata, multi-language WebVTT subtitles, AniSkip timestamps, embed server health, and HLS extractor aggregator.',
      sources: ['AniList GraphQL', 'Ani.zip', 'Kitsu', 'AniSkip', 'OpenSubtitles Community', 'Embed Prober', 'AniWatch HLS'],
      endpoints: {
        search: {
          method: 'GET',
          path: '/api/v1/search',
          params: ['q', 'genre', 'season', 'year', 'format', 'sort', 'page'],
          example: `${origin}/api/v1/search?q=Frieren`
        },
        anime: {
          method: 'GET',
          path: '/api/v1/anime/{anilistId}',
          example: `${origin}/api/v1/anime/154587`
        },
        episodes: {
          method: 'GET',
          path: '/api/v1/anime/{anilistId}/episodes',
          params: ['lang'],
          example: `${origin}/api/v1/anime/154587/episodes?lang=pt`
        },
        stream: {
          method: 'GET',
          path: '/api/v1/stream/{anilistId}/{ep}',
          params: ['audio (sub|dub)', 'format', 'title', 'endpoint'],
          example: `${origin}/api/v1/stream/154587/1?audio=sub`
        },
        schedule: {
          method: 'GET',
          path: '/api/v1/schedule',
          example: `${origin}/api/v1/schedule`
        },
        subtitleProxy: {
          method: 'GET',
          path: '/api/player/subtitles/vtt?url={encodedSubtitleUrl}'
        }
      },
      supportedLanguages: ['pt', 'en', 'bn', 'hi', 'es', 'fr', 'de', 'ja', 'ko', 'ru', 'zh', 'ar']
    },
    {
      headers: {
        'Cache-Control': 'public, max-age=300, s-maxage=300'
      }
    }
  );
}
