import { BookOpen, ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { CoverImage } from '@/components/cover-image';
import { MangaFilters, type MangaFilterState } from '@/components/manga-filters';
import { coverOf, getGenres, getMangaBrowse, serverAdultEnabled, titleOf } from '@/lib/anilist';
import { Link } from '@/i18n/navigation';

export const dynamic = 'force-dynamic';

function originBadge(country: string | null): string {
  if (country === 'KR') return 'Manhwa';
  if (country === 'CN') return 'Manhua';
  return 'Mangá';
}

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

  const value: MangaFilterState = {
    country: searchParams.country || '',
    format: searchParams.format || '',
    genre: searchParams.genre || '',
    lang: searchParams.lang || '',
    sort: searchParams.sort || 'POPULARITY_DESC',
    q: searchParams.q || '',
    adult: adultEnabled && searchParams.adult === '1' ? '1' : ''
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
        lang: value.lang || null,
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
      if (value[k]) params.set(k, value[k]);
    });
    if (p > 1) params.set('page', String(p));
    const qs = params.toString();
    return qs ? `/manga?${qs}` : '/manga';
  }

  const detailQuery = value.lang ? `?lang=${encodeURIComponent(value.lang)}` : '';

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="flex items-center gap-2.5 text-2xl font-bold md:text-3xl">
                <BookOpen className="h-7 w-7 text-accent-hi" aria-hidden="true" />
                <span>{t('title')}</span>
              </h1>
              <p className="mt-1 text-sm text-muted">{t('subtitle')}</p>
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
              <Link href="/manga" className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 py-2.5 font-semibold text-white">
                {tb('retry')}
              </Link>
            </div>
          ) : result.media.length ? (
            <>
              <div className="card-grid mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {result.media.map((m) => {
                  const title = titleOf(m, locale);
                  const cover = coverOf(m);
                  const score = m.averageScore ? (m.averageScore / 10).toFixed(1) : null;
                  return (
                    <Link
                      key={m.id}
                      href={`/manga/${m.id}${detailQuery}`}
                      className="group relative flex flex-col overflow-hidden rounded-xl border border-line/20 bg-card transition-all duration-200 hover:-translate-y-1 hover:border-accent-hi/70 hover:bg-raised hover:shadow-[0_14px_34px_rgba(0,0,0,0.45)]"
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden bg-surface">
                        <CoverImage
                          src={cover}
                          fallbackSrc={m.coverImage?.large || m.bannerImage}
                          preferHighRes={false}
                          alt={title}
                          fallbackTitle={title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                        />

                        <span className="absolute start-2 top-2 rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                          {originBadge(m.countryOfOrigin)}
                        </span>

                        {m.isAdult && (
                          <span className="absolute bottom-2 start-2 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                            18+
                          </span>
                        )}

                        {score && (
                          <span className="absolute bottom-2 end-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-white backdrop-blur-sm">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                            <span>{score}</span>
                          </span>
                        )}
                      </div>
                      <div className="flex flex-1 flex-col justify-between p-2.5">
                        <h3 className="clamp-2 text-[13px] font-semibold leading-snug text-text transition-colors group-hover:text-accent-hi">
                          {title}
                        </h3>
                        <p className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-muted">
                          {m.startDate?.year && <span>{m.startDate.year}</span>}
                          {m.chapters ? <span>· {m.chapters} cap.</span> : null}
                        </p>
                      </div>
                    </Link>
                  );
                })}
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
            <div className="py-20 text-center text-muted">{tb('noMatch')}</div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
