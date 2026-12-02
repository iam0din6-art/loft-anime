import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { unstable_setRequestLocale } from 'next-intl/server';
import { Player, type PlayerEpisodeMeta } from '@/components/player';
import { getMedia, titleOf, coverOf } from '@/lib/anilist';
import { getEpisodeMetadataMap } from '@/lib/episodes';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params: { locale, id }
}: {
  params: { locale: string; id: string };
}): Promise<Metadata> {
  const m = await getMedia(Number(id));
  const title = m ? titleOf(m, locale) : 'Anime';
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
  if (!m) notFound();

  const initialEp = Number(searchParams.ep) || 1;
  const episodeMetaMap = await getEpisodeMetadataMap(
    m.id,
    locale,
    m.streamingEpisodes,
    m.title.romaji || m.title.english || undefined
  );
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
        cover: coverOf(m),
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