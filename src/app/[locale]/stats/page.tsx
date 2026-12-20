import { setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { WatchStatsHub } from '@/components/watch-stats-hub';

export const dynamic = 'force-dynamic';

export default async function StatsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <WatchStatsHub />
      </main>
      <Footer />
    </>
  );
}
