import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { FilterBar, FilterState } from '@/components/filter-bar';
import { AnimeCard } from '@/components/anime-card';
import { getBrowse, getGenres } from '@/lib/anilist';
import { Link } from '@/i18n/navigation';

export const dynamic = 'force-dynamic';

export default async function BrowsePage({
  params: { locale },
  searchParams
}: {
  params: { locale: string };
  searchParams: Record<string, string | undefined>;
}) {
  unstable_setRequestLocale(locale);
  const t = await getTranslations('browse');

  const value: FilterState = {
    year: searchParams.year || '',
    season: searchParams.season || '',
    format: searchParams.format || '',
    genre: searchParams.genre || '',
    sort: searchParams.sort || 'POPULARITY_DESC'
  };
  const page = Number(searchParams.page) || 1;

  let genres: string[] = [];
  let result = { media: [], hasNext: false, total: 0 } as Awaited<ReturnType<typeof getBrowse>>;
  let failed = false;
  try {
    [genres, result] = await Promise.all([
      getGenres(),
      getBrowse({
        page,
        season: value.season || null,
        year: value.year ? Number(value.year) : null,
        format: value.format || null,
        genre: value.genre || null,
        sort: value.sort
      })
    ]);
  } catch {
    failed = true;
  }

  function pageHref(p: number) {
    const params = new URLSearchParams();
    (Object.keys(value) as (keyof FilterState)[]).forEach((k) => {
      if (value[k]) params.set(k, value[k]);
    });
    if (p > 1) params.set('page', String(p));
    const qs = params.toString();
    return qs ? `/browse?${qs}` : '/browse';
  }

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen pt-24">
        <div className="wrap">
          <div className="mb-6 flex items-end justify-between gap-4">
            <h1 className="text-2xl font-semibold md:text-3xl">{t('title')}</h1>
            {result.total > 0 && <span className="text-sm text-muted">{t('titles', { n: result.total.toLocaleString() })}</span>}
          </div>

          <FilterBar genres={genres} value={value} />

          {failed ? (
            <div className="py-20 text-center text-muted">
              <p className="mb-4">{t('failed')}</p>
              <Link href="/browse" className="rounded-xl bg-accent px-4 py-2 font-semibold text-white">
                {t('retry')}
              </Link>
            </div>
          ) : result.media.length ? (
            <>
              <div className="card-grid mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {result.media.map((m) => (
                  <AnimeCard key={m.id} media={m} locale={locale} />
                ))}
              </div>
              {result.hasNext && (
                <div className="mt-10 flex justify-center">
                  <Link
                    href={pageHref(page + 1)}
                    className="rounded-xl bg-raised px-5 py-2.5 font-semibold text-text hover:bg-card"
                  >
                    {t('loadMore')}
                  </Link>
                </div>
              )}
            </>
          ) : (
            <div className="py-20 text-center text-muted">{t('noMatch')}</div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}