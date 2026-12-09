import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { FilterBar, FilterState } from '@/components/filter-bar';
import { AnimeCard } from '@/components/anime-card';
import { getBrowse, getGenres, POPULAR_STUDIOS, serverAdultEnabled } from '@/lib/anilist';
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
  const adultEnabled = serverAdultEnabled();

  const value: FilterState = {
    year: searchParams.year || '',
    season: searchParams.season || '',
    format: searchParams.format || '',
    genre: searchParams.genre || '',
    studio: searchParams.studio || '',
    audio: searchParams.audio === 'dub' || searchParams.audio === 'sub' ? searchParams.audio : '',
    sort: searchParams.sort || 'POPULARITY_DESC',
    adult: adultEnabled && searchParams.adult === '1' ? '1' : ''
  };
  const page = Math.max(1, Number(searchParams.page) || 1);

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
        studio: value.studio ? Number(value.studio) : null,
        audio: value.audio === 'dub' || value.audio === 'sub' ? value.audio : null,
        sort: value.sort,
        adultOnly: value.adult === '1'
      })
    ]);
  } catch {
    failed = true;
  }

  function pageHref(p: number) {
    const params = new URLSearchParams();
    (Object.keys(value) as (keyof FilterState)[]).forEach((k) => {
      if (value[k]) params.set(k, value[k] as string);
    });
    if (p > 1) params.set('page', String(p));
    const qs = params.toString();
    return qs ? `/browse?${qs}` : '/browse';
  }

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap">
          <div className="mb-6 flex items-end justify-between gap-4">
            <h1 className="text-2xl font-bold md:text-3xl">{t('title')}</h1>
            {result.total > 0 && (
              <span className="font-mono text-sm tabular-nums text-muted">{t('titles', { n: result.total.toLocaleString() })}</span>
            )}
          </div>

          <FilterBar genres={genres} studios={POPULAR_STUDIOS} value={value} adultEnabled={adultEnabled} />

          {failed ? (
            <div className="py-20 text-center text-muted">
              <p className="mb-4">{t('failed')}</p>
              <Link href="/browse" className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 py-2.5 font-semibold text-white">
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
              {(page > 1 || result.hasNext) && (
                <div className="mt-10 flex items-center justify-center gap-3">
                  {page > 1 && (
                    <Link
                      href={pageHref(page - 1)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-raised px-5 py-2.5 font-semibold text-text transition-colors hover:bg-card"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      {t('prevPage')}
                    </Link>
                  )}
                  <span className="px-3 text-sm font-semibold tabular-nums text-muted">
                    {t('pageNum', { page })}
                  </span>
                  {result.hasNext && (
                    <Link
                      href={pageHref(page + 1)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-raised px-5 py-2.5 font-semibold text-text transition-colors hover:bg-card"
                    >
                      {t('nextPage')}
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  )}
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