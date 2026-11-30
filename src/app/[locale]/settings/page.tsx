import { unstable_setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { Settings } from '@/components/settings';

export const dynamic = 'force-dynamic';

export default async function SettingsPage({ params: { locale } }: { params: { locale: string } }) {
  unstable_setRequestLocale(locale);
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen pt-24">
        <div className="wrap">
          <h1 className="mb-6 text-2xl font-semibold md:text-3xl">Settings</h1>
          <Settings />
        </div>
      </main>
      <Footer />
    </>
  );
}