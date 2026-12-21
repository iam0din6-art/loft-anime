import { BookOpen, ChevronLeft, ChevronRight } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { MangaCard } from '@/components/manga-card';
import { MangaClientFallback } from '@/components/manga-client-fallback';
import { MangaFilters, type MangaFilterState } from '@/components/manga-filters';
import { ContinueReadingManga } from '@/components/continue-reading-manga';
import { getGenres, getMangaBrowse, sanitizeAdultTag, serverAdultEnabled } from '@/lib/anilist';
import { resolveAdultMode } from '@/lib/hentai-filter';
import { ALL_ANILIST_GENRES } from '@/lib/anilist-helpers';
import { Link } from '@/i18n/navigation';

export const dynamic = 'force-dynamic';

export default async function MangaBrowsePage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { locale } = await params;
  const sp = (await searchParams) || {};
  setRequestLocale(locale);
  const t = await getTranslations('manga');
  const tb = await getTranslations('browse');
  const adultEnabled = await serverAdultEnabled();
  const requestedAdult = sp.adult === '1' || sp.genre === 'Hentai';
  const isAdultOn = adultEnabled && requestedAdult;
  const deferAdultToClient = requestedAdult && !adultEnabled;

  const resolvedAdultMode = isAdultOn ? resolveAdultMode(true, sp.adultMode || sp.mode, sp.genre) : undefined;
  const value: MangaFilterState = {
    country: sp.country || '',
    format: sp.format || '',
    genre: isAdultOn && !sp.genre ? (resolvedAdultMode === 'ecchi' ? 'Ecchi' : 'Hentai') : sp.genre || '',
    tag: isAdultOn ? sanitizeAdultTag(sp.tag) || '' : '',
    lang: sp.lang || '',
    year: sp.year || '',
    status: sp.status || '',
    sort: sp.sort || 'POPULARITY_DESC',
    q: sp.q || '',
    adult: isAdultOn ? '1' : '',
    adultMode: isAdultOn && resolvedAdultMode === 'ecchi' ? 'ecchi' : ''
  };
  const requestedMode = resolveAdultMode(true, sp.adultMode || sp.mode, sp.genre);
  const requestedFilter: MangaFilterState = deferAdultToClient
    ? {
        ...value,
        adult: '1',
        adultMode: requestedMode === 'ecchi' ? 'ecchi' : '',
        genre: sp.genre || (requestedMode === 'ecchi' ? 'Ecchi' : 'Hentai'),
        tag: sanitizeAdultTag(sp.tag) || ''
      }
    : value;
  const page = Math.max(1, Number(sp.page) || 1);

  let genres: string[] = [];
  let result = { media: [], hasNext: false, total: 0 } as Awaited<ReturnType<typeof getMangaBrowse>>;
  let failed = deferAdultToClient;

  try {
    if (deferAdultToClient) {
      genres = await getGenres();
    } else {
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
          adultOnly: value.adult === '1',
          adultMode: value.adult === '1' ? resolvedAdultMode : null
        })
      ]);
    }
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
    value.adult === '1'
      ? value.adultMode === 'ecchi'
        ? '+18 / Ecchi'
        : '+18 / Hentai'
      : null,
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
        <div className="wrap py-2 md:py-4">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-line/15 pb-4">
            <div className="min-w-0">
              <h1 className="flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight text-text md:text-4xl">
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

          <div className="no-scrollbar mb-6 flex items-center gap-1.5 overflow-x-auto pb-1">
            {[
              { href: '/manga', label: t('originAll'), active: !value.country && !value.format && value.sort === 'POPULARITY_DESC' && !value.genre && !value.q },
              { href: '/manga?sort=TRENDING_DESC', label: locale.startsWith('pt') ? 'Em Alta' : locale.startsWith('es') ? 'Tendencias' : 'Trending', active: value.sort === 'TRENDING_DESC' && !value.country && !value.format },
              { href: '/manga?country=JP&sort=POPULARITY_DESC', label: t('originJP'), active: value.country === 'JP' },
              { href: '/manga?country=KR&sort=TRENDING_DESC', label: t('originKR'), active: value.country === 'KR' },
              { href: '/manga?country=CN&sort=TRENDING_DESC', label: t('originCN'), active: value.country === 'CN' },
              { href: '/manga?format=NOVEL&sort=POPULARITY_DESC', label: 'Novels', active: value.format === 'NOVEL' },
              { href: '/manga?sort=SCORE_DESC', label: locale.startsWith('pt') ? 'Melhor Nota' : locale.startsWith('es') ? 'Mejor Nota' : 'Top Rated', active: value.sort === 'SCORE_DESC' && !value.country && !value.format }
            ].map((preset) => (
              <Link
                key={preset.href}
                href={preset.href}
                className={`inline-flex min-h-[38px] shrink-0 items-center whitespace-nowrap rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  preset.active
                    ? 'border-accent-hi bg-accent text-white shadow-sm'
                    : 'border-line/15 bg-surface/80 text-muted hover:border-accent-hi/50 hover:text-text'
                }`}
              >
                {preset.label}
              </Link>
            ))}
          </div>

          <ContinueReadingManga className="mb-8" />

          <MangaFilters
            genres={genres.length ? genres : adultEnabled ? ALL_ANILIST_GENRES : ALL_ANILIST_GENRES.filter((g) => g !== 'Hentai')}
            value={deferAdultToClient ? requestedFilter : value}
            adultEnabled={adultEnabled}
          />

          {failed ? (
            <MangaClientFallback page={page} filter={deferAdultToClient ? requestedFilter : value} adultEnabled={adultEnabled} />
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
