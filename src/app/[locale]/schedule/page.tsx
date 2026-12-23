import { CalendarDays } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { ScheduleView, SerializedScheduleItem } from '@/components/schedule-view';
import { coverOf, getWeeklyScheduleWithStatus, titleOf } from '@/lib/anilist';

export const dynamic = 'force-dynamic';

export default async function SchedulePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('schedule');
  const { entries, unavailable } = await getWeeklyScheduleWithStatus();

  const items: SerializedScheduleItem[] = entries.map((e) => ({
    id: e.id,
    mediaId: e.media.id,
    title: titleOf(e.media, locale),
    cover: coverOf(e.media),
    episode: e.episode,
    airingAt: e.airingAt,
    format: e.media.format,
    score: e.media.averageScore ? (e.media.averageScore / 10).toFixed(1) : null,
    isAdult: e.media.isAdult
  }));

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap py-2 md:py-4">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line/15 pb-4">
            <div className="min-w-0">
              <h1 className="flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight text-text md:text-4xl">
                <CalendarDays className="h-7 w-7 text-accent-hi" aria-hidden="true" />
                <span>{t('title')}</span>
              </h1>
              <p className="mt-1 text-sm text-muted">{t('subtitle')}</p>
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-muted">
              {items.length} · 7d
            </span>
          </div>
          <ScheduleView items={items} initialFailed={unavailable} />
        </div>
      </main>
      <Footer />
    </>
  );
}
