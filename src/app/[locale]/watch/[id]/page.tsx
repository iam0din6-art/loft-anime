import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { unstable_setRequestLocale } from 'next-intl/server';
import { Player, type PlayerEpisodeMeta } from '@/components/player';
import { getMedia, titleOf, coverOf, resolveHighResArtwork, serverAdultEnabled } from '@/lib/anilist';
import { getEpisodeMetadataMap } from '@/lib/episodes';
import { discoverAdultEpisodeCount } from '@/lib/anime-api';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params: { locale, id }
}: {
  params: { locale: string; id: string };
}): Promise<Metadata> {
  const m = await getMedia(Number(id));
  if (!m || (m.isAdult && !serverAdultEnabled())) {
    return { title: 'Anime Loft', robots: { index: false, follow: false } };
  }
  const title = titleOf(m, locale);
  return {
    title: `Watch ${title} — Anime Loft`,
    robots: { index: false, follow: false }
  };
}

export default async function WatchPage({
  params: { locale, id },
  searchParams
}: {
  params: { locale: string; id: string };
  searchParams: Record<string, string | undefined>;
}) {
  unstable_setRequestLocale(locale);
  const m = await getMedia(Number(id));
  if (!m || (m.isAdult && !serverAdultEnabled())) notFound();

  const initialEp = Number(searchParams.ep) || 1;
  const altTitles = Array.from(
    new Set([m.title.romaji, m.title.english].filter((x): x is string => Boolean(x?.trim())))
  );
  const [episodeMetaMap, artwork, discoveredAdultCount] = await Promise.all([
    getEpisodeMetadataMap(
      m.id,
      locale,
      m.streamingEpisodes,
      m.title.romaji || m.title.english || undefined
    ),
    resolveHighResArtwork(m.id, coverOf(m), m.bannerImage, m.title.romaji || m.title.english, m.isAdult),
    m.isAdult && !m.episodes
      ? discoverAdultEpisodeCount(titleOf(m, locale), altTitles)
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
        format: m.format,
        isAdult: m.isAdult
      }}
      episodes={resolvedEpisodes}
      initialEp={initialEp}
      unknownEpisodes={!m.episodes && !discoveredAdultCount}
      episodeMeta={episodeMeta}
    />
  );
}