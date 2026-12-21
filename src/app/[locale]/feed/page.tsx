import { setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { FeedHub } from '@/components/feed-hub';
import { coverOf, getWeeklySchedule } from '@/lib/anilist';

export const dynamic = 'force-dynamic';

export default async function FeedPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  let initialItems: {
    id: number;
    mediaId: number;
    title: string;
    episode: number;
    airingAt: number;
    airingIso: string;
    link: string;
    cover: string;
    format: string | null;
    score: number | null;
  }[] = [];

  try {
    const entries = await getWeeklySchedule();
    initialItems = entries
      .slice()
      .sort((a, b) => a.airingAt - b.airingAt)
      .map((item) => ({
        id: item.id,
        mediaId: item.media.id,
        title: item.media.title.english || item.media.title.romaji || item.media.title.native || 'Untitled',
        episode: item.episode,
        airingAt: item.airingAt,
        airingIso: new Date(item.airingAt * 1000).toISOString(),
        link: `/watch/${item.media.id}?ep=${item.episode}`,
        cover: coverOf(item.media),
        format: item.media.format,
        score: item.media.averageScore
      }));
  } catch {
    initialItems = [];
  }

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <FeedHub initialItems={initialItems} />
      </main>
      <Footer />
    </>
  );
}
