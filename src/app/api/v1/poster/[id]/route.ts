import { NextRequest } from 'next/server';
import { queryAniList, serverAdultEnabled } from '@/lib/anilist';
import { isPlaceholderCoverUrl, upgradeCoverUrl } from '@/lib/anilist-helpers';
import { fetchAniZipRaw, isSafeExternalHttpsUrl } from '@/lib/anime-api';
import { fetchWithTimeout } from '@/lib/edge-cache';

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
  if (isPlaceholderCoverUrl(trimmed)) return false;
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
  posterImage?: { original?: string; large?: string; medium?: string; small?: string };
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

async function fetchJikanPoster(
  type: 'anime' | 'manga',
  malId?: number | null,
  titleHint?: string | null
): Promise<string | null> {
  if (malId && Number.isInteger(malId) && malId > 0) {
    try {
      const r = await fetchWithTimeout(
        `https://api.jikan.moe/v4/${type}/${malId}`,
        { headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/1.0' } },
        3500
      );
      if (r.ok) {
        const j = (await r.json()) as {
          data?: { images?: { jpg?: { large_image_url?: string; image_url?: string }; webp?: { large_image_url?: string } } };
        };
        const url =
          j.data?.images?.jpg?.large_image_url ||
          j.data?.images?.webp?.large_image_url ||
          j.data?.images?.jpg?.image_url ||
          null;
        if (isUsableArtUrl(url)) return url;
      }
    } catch {
      // fall through to title search
    }
  }
  const cleanTitle = (titleHint || '').trim();
  if (!cleanTitle) return null;
  try {
    const r = await fetchWithTimeout(
      `https://api.jikan.moe/v4/${type}?q=${encodeURIComponent(cleanTitle.slice(0, 72))}&limit=3`,
      { headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/1.0' } },
      3500
    );
    if (!r.ok) return null;
    const j = (await r.json()) as {
      data?: Array<{
        title?: string;
        title_english?: string | null;
        images?: { jpg?: { large_image_url?: string; image_url?: string }; webp?: { large_image_url?: string } };
      }>;
    };
    const normTarget = normTitle(cleanTitle);
    const match = (j.data || []).find((item) => {
      const a = normTitle(item.title);
      const b = normTitle(item.title_english);
      return a === normTarget || b === normTarget || (normTarget.length >= 4 && (a.startsWith(normTarget) || b.startsWith(normTarget)));
    });
    const url =
      match?.images?.jpg?.large_image_url ||
      match?.images?.webp?.large_image_url ||
      match?.images?.jpg?.image_url ||
      null;
    return isUsableArtUrl(url) ? url : null;
  } catch {
    return null;
  }
}

async function resolveMangaPosterBundle(
  anilistId: number,
  allowAdult: boolean,
  titleHint?: string
): Promise<PosterBundle> {
  let poster: string | null = null;
  let fanart: string | null = null;
  const candidates: string[] = [];

  const pushCandidate = (url: string | null | undefined, prioritize = false) => {
    if (!url) return;
    const upgraded = upgradeCoverUrl(url) || url;
    if (prioritize) {
      poster = upgraded;
      if (!candidates.includes(upgraded)) candidates.unshift(upgraded);
    } else {
      if (!poster) poster = upgraded;
      if (!candidates.includes(upgraded)) candidates.push(upgraded);
    }
    if (upgraded !== url && !candidates.includes(url)) {
      candidates.push(url);
    }
  };

  let searchTitle: string | null = titleHint?.trim() || null;
  let malId: number | null = null;
  let isAdult = false;

  try {
    const alJson = await queryAniList<{
      Media?: {
        idMal?: number | null;
        isAdult?: boolean;
        title?: { romaji?: string | null; english?: string | null };
        coverImage?: { extraLarge?: string | null; large?: string | null; medium?: string | null };
        bannerImage?: string | null;
      };
    }>(
      'query($id:Int){Media(id:$id,type:MANGA){idMal isAdult title{romaji english} coverImage{extraLarge large medium} bannerImage}}',
      { id: anilistId }
    );
    const media = alJson?.Media;
    isAdult = Boolean(media?.isAdult);
    malId = media?.idMal ?? null;
    if (isAdult && !allowAdult) {
      return { poster: null, fanart: null, candidates: [], expiresAt: Date.now() + 300_000 };
    }
    searchTitle = media?.title?.english || media?.title?.romaji || searchTitle;
    if (isUsableArtUrl(media?.coverImage?.extraLarge)) pushCandidate(media!.coverImage!.extraLarge!, true);
    if (isUsableArtUrl(media?.coverImage?.large)) pushCandidate(media!.coverImage!.large!);
    if (!poster && isUsableArtUrl(media?.coverImage?.medium)) pushCandidate(media!.coverImage!.medium!);
    if (isUsableArtUrl(media?.bannerImage)) fanart = upgradeCoverUrl(media!.bannerImage!) || media!.bannerImage!;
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
    const shortStem = searchTitle.split(/\s*[:–—-]\s*/)[0]?.trim();
    const queryTitles =
      shortStem && shortStem.length >= 4 && shortStem !== searchTitle
        ? [searchTitle, shortStem]
        : [searchTitle];

    const [kitsuResult, mdResult] = await Promise.allSettled([
      isAdult
        ? Promise.resolve(null)
        : (async () => {
            for (const qt of queryTitles) {
              const r = await fetchWithTimeout(
                `https://kitsu.io/api/edge/manga?filter[text]=${encodeURIComponent(qt.slice(0, 72))}&page[limit]=4`,
                { headers: { Accept: 'application/vnd.api+json', 'User-Agent': 'AnimeLoft/2.9' } },
                3500
              );
              if (!r.ok) continue;
              const kj = (await r.json()) as { data?: Array<{ attributes?: KitsuAttr }> };
              if (kj.data?.length) return { kj, qt };
            }
            return null;
          })(),
      (async () => {
        for (const qt of queryTitles) {
          const r = await fetchWithTimeout(
            `https://api.mangadex.org/manga?title=${encodeURIComponent(qt.slice(0, 80))}&includes[]=cover_art&limit=5`,
            { headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/2.9' } },
            3500
          );
          if (!r.ok) continue;
          const mj = await r.json();
          if (Array.isArray(mj?.data) && mj.data.length > 0) return mj;
        }
        return null;
      })()
    ]);

    if (kitsuResult.status === 'fulfilled' && kitsuResult.value) {
      const { kj, qt } = kitsuResult.value;
      const matchItem = (kj.data || []).find(
        (item) => kitsuTitleMatches(item.attributes, searchTitle!) || kitsuTitleMatches(item.attributes, qt)
      );
      const attr = matchItem?.attributes;
      const kPoster = attr?.posterImage?.original || attr?.posterImage?.large || attr?.posterImage?.medium;
      const kBanner = attr?.coverImage?.original || attr?.coverImage?.large;
      if (isUsableArtUrl(kPoster)) pushCandidate(kPoster);
      if (isUsableArtUrl(kBanner)) fanart = upgradeCoverUrl(kBanner) || kBanner;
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
          const mdCoverFull = `https://uploads.mangadex.org/covers/${exact.id}/${fileName}`;
          const mdCover512 = `${mdCoverFull}.512.jpg`;
          if (isUsableArtUrl(mdCover512)) {
            pushCandidate(`/api/v1/manga/image?url=${encodeURIComponent(mdCover512)}`);
          }
          if (isUsableArtUrl(mdCoverFull)) {
            pushCandidate(`/api/v1/manga/image?url=${encodeURIComponent(mdCoverFull)}`);
          }
        }
      }
    }
  }

  if ((!poster || candidates.length < 2) && (malId || searchTitle) && !isAdult) {
    const jikanPoster = await fetchJikanPoster('manga', malId, !poster ? searchTitle : null);
    if (jikanPoster) pushCandidate(jikanPoster);
  }

  return {
    poster,
    fanart,
    candidates,
    expiresAt: Date.now() + (poster ? 12 * 60 * 60 * 1000 : 60 * 1000)
  };
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params;
  const anilistId = Number(rawId);
  if (!Number.isInteger(anilistId) || anilistId <= 0) {
    return Response.json({ error: 'Invalid media ID' }, { status: 400 });
  }

  const mediaType = req.nextUrl.searchParams.get('type') === 'manga' ? 'manga' : 'anime';
  const titleHint = (req.nextUrl.searchParams.get('title') || '').trim().slice(0, 120);
  const allowAdult = await serverAdultEnabled();
  const cacheKey = `poster-v6:${mediaType}:${allowAdult ? 'nsfw' : 'sfw'}:${anilistId}`;

  const cached = posterCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt && (cached.poster || !titleHint)) {
    return Response.json(
      { poster: cached.poster, fanart: cached.fanart, candidates: cached.candidates },
      { headers: { 'Cache-Control': allowAdult ? 'private, max-age=3600' : 'public, max-age=43200' } }
    );
  }

  if (mediaType === 'manga') {
    const bundle = await resolveMangaPosterBundle(anilistId, allowAdult, titleHint);
    if (posterCache.size > 400) {
      const oldest = posterCache.keys().next().value;
      if (oldest !== undefined) posterCache.delete(oldest);
    }
    posterCache.set(cacheKey, bundle);
    return Response.json(
      { poster: bundle.poster, fanart: bundle.fanart, candidates: bundle.candidates },
      {
        headers: {
          'Cache-Control': !bundle.poster
            ? 'no-store'
            : allowAdult
              ? 'private, max-age=3600'
              : 'public, max-age=43200'
        }
      }
    );
  }

  let poster: string | null = null;
  let fanart: string | null = null;
  const candidates: string[] = [];

  const pushPosterCandidate = (url: string | null | undefined, prioritize = false) => {
    if (!isUsableArtUrl(url)) return;
    const upgraded = upgradeCoverUrl(url) || url;
    if (prioritize) {
      poster = upgraded;
      if (!candidates.includes(upgraded)) candidates.unshift(upgraded);
    } else {
      if (!poster) poster = upgraded;
      if (!candidates.includes(upgraded)) candidates.push(upgraded);
    }
    if (upgraded !== url && isUsableArtUrl(url) && !candidates.includes(url)) {
      candidates.push(url);
    }
  };

  let searchTitle: string | null = titleHint || null;
  let malId: number | null = null;
  let isAdult = false;

  try {
    const alJson = await queryAniList<{
      Media?: {
        idMal?: number | null;
        isAdult?: boolean;
        title?: { romaji?: string | null; english?: string | null };
        coverImage?: { extraLarge?: string | null; large?: string | null; medium?: string | null };
        bannerImage?: string | null;
      };
    }>(
      'query($id:Int){Media(id:$id,type:ANIME){idMal isAdult title{romaji english} coverImage{extraLarge large medium} bannerImage}}',
      { id: anilistId }
    );
    const media = alJson?.Media;
    isAdult = Boolean(media?.isAdult);
    malId = media?.idMal ?? null;
    if (isAdult && !allowAdult) {
      return Response.json({ poster: null, fanart: null, candidates: [] });
    }
    searchTitle = media?.title?.romaji || media?.title?.english || searchTitle;
    pushPosterCandidate(media?.coverImage?.extraLarge, true);
    pushPosterCandidate(media?.coverImage?.large);
    if (!poster) pushPosterCandidate(media?.coverImage?.medium);
    if (isUsableArtUrl(media?.bannerImage)) fanart = upgradeCoverUrl(media!.bannerImage!) || media!.bannerImage!;
  } catch {
    // ignore AniList lookup error
  }

  // Strictly lock +18 / Hentai artwork to authentic AniList posters — never fetch SFW Kitsu/AniZip fuzzy replacements
  if (!isAdult) {
    let hdFanartFound = false;
    let kitsuBannerFound = false;
    try {
      const zip = (await fetchAniZipRaw(anilistId)) as
        | (Awaited<ReturnType<typeof fetchAniZipRaw>> & {
            images?: Array<{ coverType?: string; url?: string }>;
          })
        | null;

      malId = malId ?? zip?.mappings?.mal_id ?? null;
      const images = Array.isArray(zip?.images) ? zip.images : [];
      for (const img of images) {
        if (!isUsableArtUrl(img.url)) continue;
        if (img.coverType === 'Poster') {
          pushPosterCandidate(img.url);
        } else if (img.coverType === 'Fanart' && !hdFanartFound) {
          // Always prioritize crisp 16:9 TVDB/AniZip Fanart over thin/cropped AniList banners
          fanart = upgradeCoverUrl(img.url) || img.url;
          hdFanartFound = true;
        } else if (img.coverType === 'Banner' && !hdFanartFound && !fanart) {
          fanart = upgradeCoverUrl(img.url) || img.url;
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
          const kr = await fetchWithTimeout(
            kitsuUrl,
            { headers: { Accept: 'application/vnd.api+json', 'User-Agent': 'AnimeLoft/1.0' } },
            3500
          );
          if (kr.ok) {
            const kj = (await kr.json()) as {
              data?: { attributes?: KitsuAttr } | Array<{ attributes?: KitsuAttr }>;
            };
            const item = Array.isArray(kj.data)
              ? kj.data.find((x) => kitsuTitleMatches(x.attributes, searchTitle || ''))
              : kj.data;
            const attr = item?.attributes;
            if (attr && (kitsuId || kitsuTitleMatches(attr, searchTitle || ''))) {
              const kPoster = attr?.posterImage?.original || attr?.posterImage?.large || attr?.posterImage?.medium;
              const kBanner = attr?.coverImage?.original || attr?.coverImage?.large;
              pushPosterCandidate(kPoster, !poster);
              if (isUsableArtUrl(kBanner) && (!hdFanartFound || !kitsuBannerFound)) {
                const upBanner = upgradeCoverUrl(kBanner) || kBanner;
                if (!hdFanartFound) {
                  fanart = upBanner;
                  kitsuBannerFound = true;
                }
              }
            }
          }
        } catch {
          // ignore secondary kitsu timeout
        }
      }

      if (!poster && (malId || searchTitle)) {
        const jikanPoster = await fetchJikanPoster('anime', malId, searchTitle);
        if (jikanPoster) pushPosterCandidate(jikanPoster, true);
      }
    } catch {
      // serve clean fallbacks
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
    expiresAt: Date.now() + (poster ? 12 * 60 * 60 * 1000 : 60 * 1000)
  });

  return Response.json(
    { poster, fanart, candidates },
    {
      headers: {
        'Cache-Control': !poster
          ? 'no-store'
          : allowAdult
            ? 'private, max-age=3600'
            : 'public, max-age=43200'
      }
    }
  );
}
