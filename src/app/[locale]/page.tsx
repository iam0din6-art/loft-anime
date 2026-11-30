import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { Hero } from '@/components/hero';
import { Row } from '@/components/row';
import { ContinueWatching } from '@/components/continue-watching';
import { GenreRow } from '@/components/genre-row';
import { getHomeData, HomeData } from '@/lib/anilist';

export const dynamic = 'force-dynamic';

function isEmpty(d: HomeData | null): boolean {
  return !d || (!d.trending.length && !d.season.length && !d.airing.length && !d.top.length);
}

export default async function HomePage({ params: { locale } }: { params: { locale: string } }) {
  unstable_setRequestLocale(locale);
  const t = await getTranslations('rows');
  const tt = await getTranslations();

  let data: HomeData | null = null;
  try {
    const fetched = await getHomeData();
    data = isEmpty(fetched) ? null : fetched;
  } catch {
    data = null;
  }

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        {data ? (
          <>
            <Hero items={data.trending} locale={locale} />
            <ContinueWatching />
            <Row title={t('trending')} items={data.trending} locale={locale} />
            <Row title={t('season')} items={data.season} locale={locale} />
            <Row title={t('airing')} items={data.airing} locale={locale} />
            <Row title={t('top')} items={data.top} locale={locale} />
            <GenreRow title={tt('rows.genres')} />
          </>
        ) : (
          <div className="wrap py-20 text-center text-muted">
            <p className="mb-4">{tt('browse.failed')}</p>
            <a href="/" className="rounded-xl bg-accent px-4 py-2 font-semibold text-white">
              {tt('browse.retry')}
            </a>
          </div>
        )}

        <section className="wrap py-24">
          <p className="mx-auto max-w-2xl text-balance text-center text-3xl font-semibold leading-tight md:text-4xl">
            {tt('tagline')}
          </p>
        </section>
      </main>
      <Footer />
    </>
  );
}