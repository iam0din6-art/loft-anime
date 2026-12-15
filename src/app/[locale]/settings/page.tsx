import { unstable_setRequestLocale, getTranslations } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { Settings } from '@/components/settings';

export const dynamic = 'force-dynamic';

export default async function SettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  unstable_setRequestLocale(locale);
  const t = await getTranslations('nav');
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap">
          <h1 className="mb-6 text-2xl font-semibold md:text-3xl">{t('settings')}</h1>
          <Settings />
        </div>
      </main>
      <Footer />
    </>
  );
}