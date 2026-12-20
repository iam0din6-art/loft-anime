import { setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { DownloadsHub } from '@/components/downloads-hub';

export const dynamic = 'force-dynamic';

export default async function DownloadsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <DownloadsHub />
      </main>
      <Footer />
    </>
  );
}
