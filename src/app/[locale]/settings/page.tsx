import { setRequestLocale, getTranslations } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { Settings } from '@/components/settings';
import { LocalProfilesPanel } from '@/components/local-profiles-panel';

export const dynamic = 'force-dynamic';

export default async function SettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('nav');
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap pb-12">
          <h1 className="mb-6 text-2xl font-semibold md:text-3xl">{t('settings')}</h1>
          <Settings />
          <LocalProfilesPanel />
        </div>
      </main>
      <Footer />
    </>
  );
}