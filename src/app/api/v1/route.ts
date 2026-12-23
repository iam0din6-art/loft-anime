import { NextRequest, NextResponse } from 'next/server';
import { serverAdultEnabled } from '@/lib/anilist';
import { getReleasesConfig } from '@/lib/releases';
import { APP_RELEASE_NOTE_KEYS, SITE_VERSION, SITE_VERSION_CODE } from '@/lib/site-status';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const adultEnabled = await serverAdultEnabled();
  const { downloads } = getReleasesConfig();

  return NextResponse.json(
    {
      name: 'Anime Loft Serverless API',
      version: SITE_VERSION,
      androidVersionCode: SITE_VERSION_CODE,
      serverless: true,
      description:
        'Open-source, zero-hosting serverless anime & manga metadata aggregator, WebVTT subtitles normalizer, AniSkip timestamps, Watch Party sync, and multi-tracker bridge.',
      downloads,
      releaseNotes: APP_RELEASE_NOTE_KEYS,
      sources: [
        'AniList GraphQL',
        'MangaDex',
        'WeebCentral Full-Chapter Index',
        'Mangakakalot.gg Full-Chapter Index',
        'Ani.zip',
        'Cinemeta IMDb',
        'Kitsu',
        'Jikan / MyAnimeList',
        'Simkl',
        'AniSkip',
        'OpenSubtitles Stremio v3',
        'Embed Prober',
        '3-Mode Adaptive HLS (720p–1080p: JP Pure, Multi-Dub, JP + Multi-Lang Subs)',
        ...(adultEnabled ? ['+18 Catalog & Direct Resolver'] : [])
      ],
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
          params: ['audio (sub|dub)', 'lang', 'dubLang', 'format', 'title', 'endpoint'],
          example: `${origin}/api/v1/stream/154587/1?audio=sub&lang=pt`
        },
        manga: {
          method: 'GET',
          path: '/api/v1/manga/{anilistId}',
          params: ['lang'],
          example: `${origin}/api/v1/manga/30013?lang=pt`
        },
        schedule: {
          method: 'GET',
          path: '/api/v1/schedule',
          example: `${origin}/api/v1/schedule`
        },
        watchParty: {
          method: 'GET | POST',
          path: '/api/v1/party/{roomCode}',
          description: 'Ephemeral playback sync and room chat/reactions'
        },
        presence: {
          method: 'GET | POST',
          path: '/api/v1/presence',
          params: ['key'],
          description: 'Ephemeral Discord Rich Presence desktop bridge relay'
        },
        trackersSync: {
          method: 'POST',
          path: '/api/v1/trackers/sync',
          description: 'Read-only sync for MyAnimeList, Kitsu, and Simkl watchlists'
        },
        leaderboard: {
          method: 'GET | POST',
          path: '/api/v1/leaderboard',
          description: 'Public opt-in community ranking; Discord login required for participation'
        },
        subtitleProxy: {
          method: 'GET',
          path: '/api/player/subtitles/vtt?url={encodedSubtitleUrl}'
        },
        ...(adultEnabled
          ? {
              hentai: {
                method: 'GET',
                path: '/api/v1/hentai',
                params: ['id', 'ep', 'audio (sub|dub)', 'q', 'genre', 'page', 'endpoint'],
                description: 'Unlocked +18 Hentai catalog & direct stream resolver',
                example: `${origin}/api/v1/hentai?genre=Hentai`
              }
            }
          : {})
      },
      supportedLanguages: ['pt', 'en', 'bn', 'hi', 'es', 'fr', 'de', 'ja', 'ko', 'ru', 'zh', 'ar']
    },
    {
      headers: {
        'Cache-Control': adultEnabled ? 'no-store' : 'public, max-age=300, s-maxage=300'
      }
    }
  );
}
