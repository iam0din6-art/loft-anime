import { setRequestLocale, getTranslations } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { MyList } from '@/components/my-list';

export const dynamic = 'force-dynamic';

export default async function ListPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('nav');
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap py-2 md:py-4">
          <div className="mb-6 border-b border-text/[0.08] pb-4">
            <h1 className="font-display text-2xl font-bold tracking-tight text-text md:text-4xl">{t('myList')}</h1>
          </div>
          <MyList />
        </div>
      </main>
      <Footer />
    </>
  );
}