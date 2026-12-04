import { NextRequest } from 'next/server';
import { fetchAniZipRaw, isSafeExternalHttpsUrl } from '@/lib/anime-api';

export const dynamic = 'force-dynamic';

interface PosterBundle {
  poster: string | null;
  fanart: string | null;
  candidates: string[];
  expiresAt: number;
}

const g = globalThis as typeof globalThis & {
  __loftPosterCache?: Map<number, PosterBundle>;
};
const posterCache = g.__loftPosterCache ?? (g.__loftPosterCache = new Map());

function isUsableArtUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!isSafeExternalHttpsUrl(trimmed)) return false;
  if (trimmed.includes('/banners/blank/') || trimmed.endsWith('/default.jpg')) return false;
  return true;
}

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const anilistId = Number(params.id);
  if (!Number.isInteger(anilistId) || anilistId <= 0) {
    return Response.json({ error: 'Invalid anime ID' }, { status: 400 });
  }

  const cached = posterCache.get(anilistId);
  if (cached && Date.now() < cached.expiresAt) {
    return Response.json(
      { poster: cached.poster, fanart: cached.fanart, candidates: cached.candidates },
      { headers: { 'Cache-Control': 'public, max-age=43200' } }
    );
  }

  let poster: string | null = null;
  let fanart: string | null = null;
  const candidates: string[] = [];

  const pushPosterCandidate = (url: string | null | undefined, prioritize = false) => {
    if (!isUsableArtUrl(url)) return;
    if (prioritize) {
      if (!poster) poster = url;
      if (!candidates.includes(url)) candidates.unshift(url);
    } else {
      if (!poster) poster = url;
      if (!candidates.includes(url)) candidates.push(url);
    }
  };

  try {
    const zip = (await fetchAniZipRaw(anilistId)) as
      | (Awaited<ReturnType<typeof fetchAniZipRaw>> & {
          images?: Array<{ coverType?: string; url?: string }>;
        })
      | null;

    const images = Array.isArray(zip?.images) ? zip.images : [];
    for (const img of images) {
      if (!isUsableArtUrl(img.url)) continue;
      if (img.coverType === 'Poster') {
        pushPosterCandidate(img.url);
      } else if (img.coverType === 'Fanart' && !fanart) {
        fanart = img.url;
      } else if (img.coverType === 'Banner' && !fanart) {
        fanart = img.url;
      }
    }

    // Secondary high-res enrichment via AniList extraLarge + Kitsu original portrait poster
    const kitsuId = zip?.mappings?.kitsu_id;
    let searchTitle: string | null = null;

    try {
      const alRes = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query: 'query($id:Int){Media(id:$id,type:ANIME){title{romaji english} coverImage{extraLarge large} bannerImage}}',
          variables: { id: anilistId }
        }),
        signal: AbortSignal.timeout(3000)
      });
      if (alRes.ok) {
        const alJson = (await alRes.json()) as {
          data?: {
            Media?: {
              title?: { romaji?: string | null; english?: string | null };
              coverImage?: { extraLarge?: string | null; large?: string | null };
              bannerImage?: string | null;
            };
          };
        };
        const media = alJson.data?.Media;
        searchTitle = media?.title?.romaji || media?.title?.english || null;
        pushPosterCandidate(media?.coverImage?.extraLarge || media?.coverImage?.large);
        if (!fanart && isUsableArtUrl(media?.bannerImage)) fanart = media!.bannerImage!;
      }
    } catch {
      // ignore AniList lookup error
    }

    if ((typeof kitsuId === 'number' && kitsuId > 0) || searchTitle) {
      try {
        const kitsuUrl =
          typeof kitsuId === 'number' && kitsuId > 0
            ? `https://kitsu.io/api/edge/anime/${kitsuId}`
            : `https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(
                (searchTitle || '').slice(0, 72)
              )}&page[limit]=1`;
        const kr = await fetch(kitsuUrl, {
          headers: { Accept: 'application/vnd.api+json', 'User-Agent': 'AnimeLoft/1.0' },
          signal: AbortSignal.timeout(3500)
        });
        if (kr.ok) {
          const kj = (await kr.json()) as {
            data?:
              | { attributes?: { posterImage?: { original?: string; large?: string }; coverImage?: { original?: string; large?: string } } }
              | Array<{ attributes?: { posterImage?: { original?: string; large?: string }; coverImage?: { original?: string; large?: string } } }>;
          };
          const item = Array.isArray(kj.data) ? kj.data[0] : kj.data;
          const attr = item?.attributes;
          // Prioritize Kitsu original portrait poster as primary or crisp fallback (typically 720p-1080p portrait)
          const kPoster = attr?.posterImage?.original || attr?.posterImage?.large;
          const kBanner = attr?.coverImage?.original || attr?.coverImage?.large;
          pushPosterCandidate(kPoster, !poster);
          if (isUsableArtUrl(kBanner) && !fanart) {
            fanart = kBanner;
          }
        }
      } catch {
        // ignore secondary kitsu timeout
      }
    }
  } catch {
    // serve clean null fallbacks
  }

  if (posterCache.size > 400) {
    const oldest = posterCache.keys().next().value;
    if (oldest !== undefined) posterCache.delete(oldest);
  }

  posterCache.set(anilistId, {
    poster,
    fanart,
    candidates,
    expiresAt: Date.now() + 12 * 60 * 60 * 1000
  });

  return Response.json(
    { poster, fanart, candidates },
    { headers: { 'Cache-Control': 'public, max-age=43200' } }
  );
}
