import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { Hero } from '@/components/hero';
import { Row } from '@/components/row';
import { ContinueWatching } from '@/components/continue-watching';
import { GenreRow } from '@/components/genre-row';
import { HomeTabs } from '@/components/home-tabs';
import { MangaRow } from '@/components/manga-row';
import { StudiosRow } from '@/components/studios-row';
import { HomeSpotlightStrip } from '@/components/home-spotlight-strip';
import { HomeClientFallback } from '@/components/home-client-fallback';
import { ContinueReadingManga } from '@/components/continue-reading-manga';
import { LaunchStrip } from '@/components/launch-strip';
import { CuratedShelves } from '@/components/curated-shelves';
import { getDailySpotlight, getHomeData, getMangaBrowse, HomeData, MangaMedia, Media } from '@/lib/anilist';

export const dynamic = 'force-dynamic';

function isEmpty(d: HomeData | null): boolean {
  return !d || (!d.trending.length && !d.season.length && !d.airing.length && !d.top.length);
}

function pickMidSpotlight(data: HomeData, heroIds: Set<number>): Media | null {
  const pool = [...data.top, ...data.classics, ...data.movies, ...data.trending];
  const withBanner = pool.find((m) => !heroIds.has(m.id) && Boolean(m.bannerImage));
  return withBanner || pool.find((m) => !heroIds.has(m.id)) || pool[0] || null;
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, tt, tTabs, tNav, homeAndManga] = await Promise.all([
    getTranslations('rows'),
    getTranslations(),
    getTranslations('tabs'),
    getTranslations('nav'),
    Promise.all([
      getHomeData(locale),
      Promise.race([
        getMangaBrowse({ sort: 'TRENDING_DESC', page: 1 }).catch(() => ({ media: [] as MangaMedia[] })),
        new Promise<{ media: MangaMedia[] }>((resolve) => setTimeout(() => resolve({ media: [] }), 1200))
      ])
    ]).catch(() => null)
  ]);

  let data: HomeData | null = null;
  let trendingManga: MangaMedia[] = [];
  if (homeAndManga) {
    const [fetched, mangaRes] = homeAndManga;
    data = isEmpty(fetched) ? null : fetched;
    trendingManga = mangaRes.media ?? [];
  }

  const heroItems = data ? getDailySpotlight(data) : [];
  const heroIds = new Set(heroItems.map((m) => m.id));
  const midSpotlightItem = data ? pickMidSpotlight(data, heroIds) : null;

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        {data ? (
          <>
            <Hero items={heroItems} locale={locale} />
            <LaunchStrip />
            <HomeTabs
              labels={{
                all: tTabs('all'),
                trending: tTabs('trending'),
                airing: tTabs('airing'),
                movies: tTabs('movies'),
                top10: tTabs('top10'),
                classics: tTabs('classics'),
                upcoming: tTabs('upcoming'),
                manga: tNav('manga')
              }}
              continueSection={<ContinueWatching />}
              continueReadingSection={<ContinueReadingManga className="wrap mt-8 md:mt-10" />}
              curatedSection={<CuratedShelves />}
              trendingSection={<Row title={t('trending')} items={data.trending} locale={locale} href="/browse?sort=TRENDING_DESC" ranked />}
              seasonSection={<Row title={t('season')} items={data.season} locale={locale} href="/browse?sort=POPULARITY_DESC" />}
              airingSection={<Row title={t('airing')} items={data.airing} locale={locale} href="/browse?sort=TRENDING_DESC" />}
              mangaSection={<MangaRow title={t('trendingManga')} items={trendingManga} />}
              studiosSection={<StudiosRow title={t('featuredStudios')} />}
              top10Section={<Row title={t('top10')} items={data.top} locale={locale} href="/browse?sort=SCORE_DESC" ranked />}
              moviesSection={<Row title={t('movies')} items={data.movies} locale={locale} href="/browse?format=MOVIE" />}
              spotlightSection={<HomeSpotlightStrip item={midSpotlightItem} locale={locale} />}
              classicsSection={<Row title={t('classics')} items={data.classics} locale={locale} href="/browse?sort=SCORE_DESC" />}
              upcomingSection={<Row title={t('upcoming')} items={data.upcoming} locale={locale} href="/schedule" />}
              genreSection={<GenreRow title={t('genres')} />}
            />
          </>
        ) : (
          <HomeClientFallback locale={locale} />
        )}

        <section className="wrap py-20">
          <p className="mx-auto max-w-2xl text-balance text-center text-2xl font-semibold leading-tight text-muted md:text-3xl">
            {tt('tagline')}
          </p>
        </section>
      </main>
      <Footer />
    </>
  );
}