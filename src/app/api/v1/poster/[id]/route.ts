import { NextRequest } from 'next/server';
import { queryAniList, serverAdultEnabled } from '@/lib/anilist';
import { fetchAniZipRaw, isSafeExternalHttpsUrl } from '@/lib/anime-api';

export const dynamic = 'force-dynamic';

interface PosterBundle {
  poster: string | null;
  fanart: string | null;
  candidates: string[];
  expiresAt: number;
}

const g = globalThis as typeof globalThis & {
  __loftPosterCache?: Map<string, PosterBundle>;
};
const posterCache = g.__loftPosterCache ?? (g.__loftPosterCache = new Map());

function isUsableArtUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!isSafeExternalHttpsUrl(trimmed)) return false;
  if (trimmed.includes('/banners/blank/') || trimmed.endsWith('/default.jpg')) return false;
  return true;
}

function normTitle(raw?: string | null): string {
  return (raw || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

interface KitsuAttr {
  canonicalTitle?: string;
  titles?: Record<string, string | undefined>;
  nsfw?: boolean;
  posterImage?: { original?: string; large?: string };
  coverImage?: { original?: string; large?: string };
}

function kitsuTitleMatches(attr: KitsuAttr | undefined, targetTitle: string): boolean {
  if (!attr || attr.nsfw) return false;
  const target = normTitle(targetTitle);
  if (!target) return false;
  const all = [attr.canonicalTitle, ...(Object.values(attr.titles || {}))]
    .map((x) => normTitle(x))
    .filter(Boolean);
  for (const cand of all) {
    if (cand === target || cand.startsWith(`${target} `) || target.startsWith(`${cand} `)) {
      return true;
    }
    const tWords = target.split(' ').filter((w) => w.length > 2);
    const cSet = new Set(cand.split(' '));
    if (tWords.length > 0 && tWords.filter((w) => cSet.has(w)).length / tWords.length >= 0.75) {
      return true;
    }
  }
  return false;
}

async function resolveMangaPosterBundle(anilistId: number, allowAdult: boolean): Promise<PosterBundle> {
  let poster: string | null = null;
  let fanart: string | null = null;
  const candidates: string[] = [];

  const pushCandidate = (url: string | null | undefined, prioritize = false) => {
    if (!url) return;
    if (prioritize) {
      poster = url;
      if (!candidates.includes(url)) candidates.unshift(url);
    } else {
      if (!poster) poster = url;
      if (!candidates.includes(url)) candidates.push(url);
    }
  };

  let searchTitle: string | null = null;
  let isAdult = false;

  try {
    const alJson = await queryAniList<{
      Media?: {
        isAdult?: boolean;
        title?: { romaji?: string | null; english?: string | null };
        coverImage?: { extraLarge?: string | null; large?: string | null };
        bannerImage?: string | null;
      };
    }>(
      'query($id:Int){Media(id:$id,type:MANGA){isAdult title{romaji english} coverImage{extraLarge large} bannerImage}}',
      { id: anilistId }
    );
    const media = alJson?.Media;
    isAdult = Boolean(media?.isAdult);
    if (isAdult && !allowAdult) {
      return { poster: null, fanart: null, candidates: [], expiresAt: Date.now() + 300_000 };
    }
    searchTitle = media?.title?.english || media?.title?.romaji || null;
    if (isUsableArtUrl(media?.coverImage?.extraLarge)) pushCandidate(media!.coverImage!.extraLarge!);
    if (isUsableArtUrl(media?.coverImage?.large)) pushCandidate(media!.coverImage!.large!);
    if (isUsableArtUrl(media?.bannerImage)) fanart = media!.bannerImage!;
  } catch {
    // ignore AniList lookup error
  }

  // Strictly preserve AniList artwork on adult (+18) manga unless no cover existed
  if (isAdult && poster) {
    return {
      poster,
      fanart: fanart || poster,
      candidates,
      expiresAt: Date.now() + 12 * 60 * 60 * 1000
    };
  }

  if (searchTitle) {
    const [kitsuResult, mdResult] = await Promise.allSettled([
      isAdult
        ? Promise.resolve(null)
        : fetch(
            `https://kitsu.io/api/edge/manga?filter[text]=${encodeURIComponent(searchTitle.slice(0, 72))}&page[limit]=3`,
            {
              headers: { Accept: 'application/vnd.api+json', 'User-Agent': 'AnimeLoft/1.0' },
              signal: AbortSignal.timeout(3500)
            }
          ).then((r) => (r.ok ? r.json() : null)),
      fetch(
        `https://api.mangadex.org/manga?title=${encodeURIComponent(searchTitle.slice(0, 80))}&includes[]=cover_art&limit=5`,
        {
          headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/1.0' },
          signal: AbortSignal.timeout(3500)
        }
      ).then((r) => (r.ok ? r.json() : null))
    ]);

    if (kitsuResult.status === 'fulfilled' && kitsuResult.value) {
      const kj = kitsuResult.value as { data?: Array<{ attributes?: KitsuAttr }> };
      const matchItem = (kj.data || []).find((item) => kitsuTitleMatches(item.attributes, searchTitle!));
      const attr = matchItem?.attributes;
      const kPoster = attr?.posterImage?.original || attr?.posterImage?.large;
      const kBanner = attr?.coverImage?.original || attr?.coverImage?.large;
      if (isUsableArtUrl(kPoster)) pushCandidate(kPoster);
      if (!fanart && isUsableArtUrl(kBanner)) fanart = kBanner!;
    }

    if (mdResult.status === 'fulfilled' && mdResult.value) {
      const mj = mdResult.value as {
        data?: Array<{
          id?: string;
          attributes?: { contentRating?: string; links?: { al?: string } };
          relationships?: Array<{ type?: string; attributes?: { fileName?: string } }>;
        }>;
      };
      const items = Array.isArray(mj.data) ? mj.data : [];
      const exact = isAdult
        ? items.find((x) => x.attributes?.links?.al === String(anilistId))
        : items.find((x) => x.attributes?.links?.al === String(anilistId)) ||
          items.find((x) => x.attributes?.contentRating !== 'pornographic');
      if (exact?.id && (allowAdult || exact.attributes?.contentRating !== 'pornographic')) {
        const coverRel = exact.relationships?.find((r) => r.type === 'cover_art');
        const fileName = coverRel?.attributes?.fileName;
        if (fileName) {
          const mdCover = `https://uploads.mangadex.org/covers/${exact.id}/${fileName}.512.jpg`;
          if (isUsableArtUrl(mdCover)) {
            pushCandidate(`/api/v1/manga/image?url=${encodeURIComponent(mdCover)}`);
          }
        }
      }
    }
  }

  return {
    poster,
    fanart,
    candidates,
    expiresAt: Date.now() + 12 * 60 * 60 * 1000
  };
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params;
  const anilistId = Number(rawId);
  if (!Number.isInteger(anilistId) || anilistId <= 0) {
    return Response.json({ error: 'Invalid media ID' }, { status: 400 });
  }

  const mediaType = req.nextUrl.searchParams.get('type') === 'manga' ? 'manga' : 'anime';
  const allowAdult = await serverAdultEnabled();
  const cacheKey = `poster-v2:${mediaType}:${allowAdult ? 'nsfw' : 'sfw'}:${anilistId}`;

  const cached = posterCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return Response.json(
      { poster: cached.poster, fanart: cached.fanart, candidates: cached.candidates },
      { headers: { 'Cache-Control': allowAdult ? 'private, max-age=3600' : 'public, max-age=43200' } }
    );
  }

  if (mediaType === 'manga') {
    const bundle = await resolveMangaPosterBundle(anilistId, allowAdult);
    if (posterCache.size > 400) {
      const oldest = posterCache.keys().next().value;
      if (oldest !== undefined) posterCache.delete(oldest);
    }
    posterCache.set(cacheKey, bundle);
    return Response.json(
      { poster: bundle.poster, fanart: bundle.fanart, candidates: bundle.candidates },
      { headers: { 'Cache-Control': allowAdult ? 'private, max-age=3600' : 'public, max-age=43200' } }
    );
  }

  let poster: string | null = null;
  let fanart: string | null = null;
  const candidates: string[] = [];

  const pushPosterCandidate = (url: string | null | undefined, prioritize = false) => {
    if (!isUsableArtUrl(url)) return;
    if (prioritize) {
      poster = url;
      if (!candidates.includes(url)) candidates.unshift(url);
    } else {
      if (!poster) poster = url;
      if (!candidates.includes(url)) candidates.push(url);
    }
  };

  let searchTitle: string | null = null;
  let isAdult = false;

  try {
    const alJson = await queryAniList<{
      Media?: {
        isAdult?: boolean;
        title?: { romaji?: string | null; english?: string | null };
        coverImage?: { extraLarge?: string | null; large?: string | null };
        bannerImage?: string | null;
      };
    }>(
      'query($id:Int){Media(id:$id,type:ANIME){isAdult title{romaji english} coverImage{extraLarge large} bannerImage}}',
      { id: anilistId }
    );
    const media = alJson?.Media;
    isAdult = Boolean(media?.isAdult);
    if (isAdult && !allowAdult) {
      return Response.json({ poster: null, fanart: null, candidates: [] });
    }
    searchTitle = media?.title?.romaji || media?.title?.english || null;
    pushPosterCandidate(media?.coverImage?.extraLarge, true);
    pushPosterCandidate(media?.coverImage?.large);
    if (isUsableArtUrl(media?.bannerImage)) fanart = media!.bannerImage!;
  } catch {
    // ignore AniList lookup error
  }

  // Strictly lock +18 / Hentai artwork to authentic AniList posters — never fetch SFW Kitsu/AniZip fuzzy replacements
  if (!isAdult) {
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

      const kitsuId = zip?.mappings?.kitsu_id;
      if ((typeof kitsuId === 'number' && kitsuId > 0) || searchTitle) {
        try {
          const kitsuUrl =
            typeof kitsuId === 'number' && kitsuId > 0
              ? `https://kitsu.io/api/edge/anime/${kitsuId}`
              : `https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(
                  (searchTitle || '').slice(0, 72)
                )}&page[limit]=3`;
          const kr = await fetch(kitsuUrl, {
            headers: { Accept: 'application/vnd.api+json', 'User-Agent': 'AnimeLoft/1.0' },
            signal: AbortSignal.timeout(3500)
          });
          if (kr.ok) {
            const kj = (await kr.json()) as {
              data?: { attributes?: KitsuAttr } | Array<{ attributes?: KitsuAttr }>;
            };
            const item = Array.isArray(kj.data)
              ? kj.data.find((x) => kitsuTitleMatches(x.attributes, searchTitle || ''))
              : kj.data;
            const attr = item?.attributes;
            if (attr && (kitsuId || kitsuTitleMatches(attr, searchTitle || ''))) {
              const kPoster = attr?.posterImage?.original || attr?.posterImage?.large;
              const kBanner = attr?.coverImage?.original || attr?.coverImage?.large;
              pushPosterCandidate(kPoster, !poster);
              if (isUsableArtUrl(kBanner) && !fanart) {
                fanart = kBanner;
              }
            }
          }
        } catch {
          // ignore secondary kitsu timeout
        }
      }
    } catch {
      // serve clean AniList fallbacks
    }
  }

  if (posterCache.size > 400) {
    const oldest = posterCache.keys().next().value;
    if (oldest !== undefined) posterCache.delete(oldest);
  }

  posterCache.set(cacheKey, {
    poster,
    fanart,
    candidates,
    expiresAt: Date.now() + 12 * 60 * 60 * 1000
  });

  return Response.json(
    { poster, fanart, candidates },
    { headers: { 'Cache-Control': allowAdult ? 'private, max-age=3600' : 'public, max-age=43200' } }
  );
}
