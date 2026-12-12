import { BookOpen, ChevronLeft, ChevronRight } from 'lucide-react';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { MangaCard } from '@/components/manga-card';
import { MangaFilters, type MangaFilterState } from '@/components/manga-filters';
import { getGenres, getMangaBrowse, sanitizeAdultTag, serverAdultEnabled } from '@/lib/anilist';
import { Link } from '@/i18n/navigation';

export const dynamic = 'force-dynamic';

export default async function MangaBrowsePage({
  params: { locale },
  searchParams
}: {
  params: { locale: string };
  searchParams: Record<string, string | undefined>;
}) {
  unstable_setRequestLocale(locale);
  const t = await getTranslations('manga');
  const tb = await getTranslations('browse');
  const adultEnabled = serverAdultEnabled();
  const isAdultOn = adultEnabled && searchParams.adult === '1';

  const value: MangaFilterState = {
    country: searchParams.country || '',
    format: searchParams.format || '',
    genre: searchParams.genre || '',
    tag: isAdultOn ? sanitizeAdultTag(searchParams.tag) || '' : '',
    lang: searchParams.lang || '',
    year: searchParams.year || '',
    status: searchParams.status || '',
    sort: searchParams.sort || 'POPULARITY_DESC',
    q: searchParams.q || '',
    adult: isAdultOn ? '1' : ''
  };
  const page = Math.max(1, Number(searchParams.page) || 1);

  let genres: string[] = [];
  let result = { media: [], hasNext: false, total: 0 } as Awaited<ReturnType<typeof getMangaBrowse>>;
  let failed = false;

  try {
    [genres, result] = await Promise.all([
      getGenres(),
      getMangaBrowse({
        page,
        country: value.country || null,
        format: value.format || null,
        genre: value.genre || null,
        tag: value.tag || null,
        lang: value.lang || null,
        year: value.year || null,
        status: value.status || null,
        sort: value.sort,
        search: value.q || null,
        adultOnly: value.adult === '1'
      })
    ]);
  } catch {
    failed = true;
  }

  function pageHref(p: number) {
    const params = new URLSearchParams();
    (Object.keys(value) as (keyof MangaFilterState)[]).forEach((k) => {
      if (value[k]) params.set(k, value[k] as string);
    });
    if (p > 1) params.set('page', String(p));
    const qs = params.toString();
    return qs ? `/manga?${qs}` : '/manga';
  }

  const detailQuery = value.lang ? `?lang=${encodeURIComponent(value.lang)}` : '';
  const activeSummary = [
    value.adult === '1' ? '+18 / Hentai' : null,
    value.tag || null,
    value.country || null,
    value.genre || null,
    value.format ? value.format.replace('_', ' ') : null,
    value.year || null
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight md:text-3xl">
                <BookOpen className="h-7 w-7 text-accent-hi" aria-hidden="true" />
                <span>{t('title')}</span>
              </h1>
              <p className="mt-1 text-sm text-muted">{t('subtitle')}</p>
              {activeSummary && (
                <p className="mt-1 truncate font-mono text-xs font-medium text-accent-hi">{activeSummary}</p>
              )}
            </div>
            {result.total > 0 && (
              <span className="font-mono text-sm tabular-nums text-muted">
                {tb('titles', { n: result.total.toLocaleString() })}
              </span>
            )}
          </div>

          <MangaFilters genres={genres} value={value} adultEnabled={adultEnabled} />

          {failed ? (
            <div className="py-20 text-center text-muted">
              <p className="mb-4">{tb('failed')}</p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link href={pageHref(page)} className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 py-2.5 font-semibold text-white transition-colors hover:bg-accent-hi">
                  {tb('retry')}
                </Link>
                <Link href="/manga" className="inline-flex min-h-[44px] items-center rounded-xl border border-line/20 bg-raised px-5 py-2.5 font-semibold text-text transition-colors hover:bg-card">
                  {tb('reset')}
                </Link>
              </div>
            </div>
          ) : result.media.length ? (
            <>
              <div className="card-grid mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {result.media.map((m) => (
                  <MangaCard
                    key={m.id}
                    media={m}
                    adultEnabled={adultEnabled}
                    hrefSuffix={detailQuery}
                  />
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
                      {tb('prevPage')}
                    </Link>
                  )}
                  <span className="px-3 font-mono text-sm font-semibold tabular-nums text-muted">
                    {tb('pageNum', { page })}
                  </span>
                  {result.hasNext && (
                    <Link
                      href={pageHref(page + 1)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-raised px-5 py-2.5 font-semibold text-text transition-colors hover:bg-card"
                    >
                      {tb('nextPage')}
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="py-20 text-center text-muted">
              <p className="mb-4">{tb('noMatch')}</p>
              <Link href="/manga" className="inline-flex min-h-[44px] items-center rounded-xl border border-line/20 bg-raised px-5 py-2.5 font-semibold text-text transition-colors hover:bg-card">
                {tb('reset')}
              </Link>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
