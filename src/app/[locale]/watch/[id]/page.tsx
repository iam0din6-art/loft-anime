import { notFound } from 'next/navigation';
import { unstable_setRequestLocale } from 'next-intl/server';
import { Player } from '@/components/player';
import { getMedia, titleOf, coverOf } from '@/lib/anilist';

export const dynamic = 'force-dynamic';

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

  return (
    <Player
      anime={{ id: m.id, idMal: m.idMal, title: titleOf(m, locale), cover: coverOf(m) }}
      episodes={m.episodes || 1}
      initialEp={initialEp}
    />
  );
}