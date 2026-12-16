import { CalendarDays } from 'lucide-react';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { ScheduleView, SerializedScheduleItem } from '@/components/schedule-view';
import { coverOf, getWeeklyScheduleWithStatus, titleOf } from '@/lib/anilist';

export const dynamic = 'force-dynamic';

export default async function SchedulePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  unstable_setRequestLocale(locale);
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
        <div className="wrap">
          <div className="mb-6">
            <h1 className="flex items-center gap-2.5 text-2xl font-semibold md:text-3xl">
              <CalendarDays className="h-6 w-6 text-accent-hi" aria-hidden="true" />
              <span>{t('title')}</span>
            </h1>
            <p className="mt-1 text-sm text-muted">{t('subtitle')}</p>
          </div>
          <ScheduleView items={items} initialFailed={unavailable} />
        </div>
      </main>
      <Footer />
    </>
  );
}
