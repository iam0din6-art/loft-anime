import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { unstable_setRequestLocale } from 'next-intl/server';
import { Player, type PlayerEpisodeMeta } from '@/components/player';
import { getMedia, titleOf, coverOf, resolveHighResArtwork, serverAdultEnabled } from '@/lib/anilist';
import { getEpisodeMetadataMap } from '@/lib/episodes';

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
  const [episodeMetaMap, artwork] = await Promise.all([
    getEpisodeMetadataMap(
      m.id,
      locale,
      m.streamingEpisodes,
      m.title.romaji || m.title.english || undefined
    ),
    resolveHighResArtwork(m.id, coverOf(m), m.bannerImage, m.title.romaji || m.title.english)
  ]);
  const episodeMeta: Record<number, PlayerEpisodeMeta> = {};
  for (const [num, info] of Object.entries(episodeMetaMap)) {
    episodeMeta[Number(num)] = {
      title: info.title,
      thumbnail: info.thumbnail,
      length: info.length
    };
  }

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
      episodes={m.episodes || 1}
      initialEp={initialEp}
      unknownEpisodes={!m.episodes}
      episodeMeta={episodeMeta}
    />
  );
}