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
        <div className="wrap py-8 md:py-10">
          <div className="mb-7 border-b border-text/[0.08] pb-4">
            <h1 className="font-display text-2xl font-bold tracking-tight text-text md:text-4xl">
              {t('settings')}
            </h1>
          </div>
          <Settings />
          <LocalProfilesPanel />
        </div>
      </main>
      <Footer />
    </>
  );
}