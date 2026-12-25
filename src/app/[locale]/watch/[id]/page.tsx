import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { Player, type PlayerEpisodeMeta } from '@/components/player';
import { WatchClientFallback } from '@/components/watch-client-fallback';
import { getMedia, getMediaStatus, titleOf, coverOf, resolveHighResArtwork, serverAdultEnabled } from '@/lib/anilist';
import { getEpisodeMetadataMap } from '@/lib/episodes';
import { discoverAdultEpisodeCount } from '@/lib/anime-api';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale, id } = await params;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) {
    return { title: 'Anime Loft', robots: { index: false, follow: false } };
  }
  const [m, allowAdult] = await Promise.all([getMedia(numId), serverAdultEnabled()]);
  if (!m || (m.isAdult && !allowAdult)) {
    return { title: 'Anime Loft', robots: { index: false, follow: false } };
  }
  const title = titleOf(m, locale);
  return {
    title: `Watch ${title} — Anime Loft`,
    robots: { index: false, follow: false }
  };
}

export default async function WatchPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { locale, id } = await params;
  const sp = (await searchParams) || {};
  setRequestLocale(locale);
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) notFound();
  const parsedEp = Number(sp.ep);
  const initialEp = Number.isFinite(parsedEp) && parsedEp >= 1 ? Math.min(5000, Math.floor(parsedEp)) : 1;
  const [{ media: m, unavailable }, allowAdult] = await Promise.all([
    getMediaStatus(numId),
    serverAdultEnabled()
  ]);

  if (!m) {
    if (!unavailable) notFound();
    return <WatchClientFallback id={numId} locale={locale} initialEp={initialEp} allowAdult={allowAdult} />;
  }
  if (m.isAdult && !allowAdult) notFound();

  const baseCover = coverOf(m);
  const fallbackArt = { poster: baseCover, fanart: m.bannerImage || baseCover };
  const altTitles = Array.from(
    new Set([m.title.romaji, m.title.english].filter((x): x is string => Boolean(x?.trim())))
  );
  const [episodeMetaMap, artwork, discoveredAdultCount] = await Promise.all([
    Promise.race([
      getEpisodeMetadataMap(
        m.id,
        locale,
        m.streamingEpisodes,
        m.title.romaji || m.title.english || undefined
      ).catch(() => ({})),
      new Promise<Record<number, { title?: string; thumbnail?: string; length?: number }>>((resolve) =>
        setTimeout(() => resolve({}), 350)
      )
    ]),
    Promise.race([
      resolveHighResArtwork(m.id, baseCover, m.bannerImage, m.title.romaji || m.title.english, m.isAdult).catch(() => fallbackArt),
      new Promise<{ poster: string; fanart: string }>((resolve) => setTimeout(() => resolve(fallbackArt), 350))
    ]),
    m.isAdult && !m.episodes
      ? discoverAdultEpisodeCount(titleOf(m, locale), altTitles).catch(() => 0)
      : Promise.resolve(0)
  ]);
  const episodeMeta: Record<number, PlayerEpisodeMeta> = {};
  for (const [num, info] of Object.entries(episodeMetaMap)) {
    episodeMeta[Number(num)] = {
      title: info.title,
      thumbnail: info.thumbnail,
      length: info.length
    };
  }
  const resolvedEpisodes = m.episodes || discoveredAdultCount || 1;

  return (
    <Player
      anime={{
        id: m.id,
        idMal: m.idMal,
        title: titleOf(m, locale),
        cover: artwork.poster || coverOf(m),
        banner: artwork.fanart || m.bannerImage || null,
        format: m.format,
        year: m.seasonYear,
        score: m.averageScore,
        genres: m.genres,
        tags: m.tags,
        isAdult: m.isAdult
      }}
      episodes={resolvedEpisodes}
      initialEp={initialEp}
      unknownEpisodes={!m.episodes && !discoveredAdultCount}
      episodeMeta={episodeMeta}
    />
  );
}