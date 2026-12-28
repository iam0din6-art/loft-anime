import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { FilterBar, FilterState } from '@/components/filter-bar';
import { AnimeCard } from '@/components/anime-card';
import { BrowseClientFallback } from '@/components/browse-client-fallback';
import { ADULT_STUDIOS, getBrowse, getGenres, POPULAR_STUDIOS, sanitizeAdultTag, serverAdultEnabled } from '@/lib/anilist';
import { resolveAdultMode } from '@/lib/hentai-filter';
import { ALL_ANILIST_GENRES } from '@/lib/anilist-helpers';
import { getDubLanguage, normalizeDubFilter } from '@/lib/dubs';
import { Link } from '@/i18n/navigation';

export const dynamic = 'force-dynamic';

export default async function BrowsePage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { locale } = await params;
  const sp = (await searchParams) || {};
  setRequestLocale(locale);
  const t = await getTranslations('browse');
  const adultEnabled = await serverAdultEnabled();
  const requestedAdult = sp.adult === '1' || sp.genre === 'Hentai';
  const isAdultOn = adultEnabled && requestedAdult;
  const deferAdultToClient = requestedAdult && !adultEnabled;

  const normAudio = normalizeDubFilter(sp.audio, sp.dubLang);
  const resolvedAdultMode = isAdultOn ? resolveAdultMode(true, sp.adultMode || sp.mode, sp.genre) : undefined;
  const value: FilterState = {
    year: sp.year || '',
    season: sp.season || '',
    format: sp.format || '',
    genre: isAdultOn && !sp.genre ? (resolvedAdultMode === 'ecchi' ? 'Ecchi' : 'Hentai') : sp.genre || '',
    tag: isAdultOn ? sanitizeAdultTag(sp.tag) || '' : '',
    studio: sp.studio || '',
    audio: normAudio.audio || '',
    dubLang: normAudio.dubLang || '',
    status: sp.status || '',
    minScore: sp.minScore || '',
    length: sp.length || '',
    sort: sp.sort || 'POPULARITY_DESC',
    adult: isAdultOn ? '1' : '',
    adultMode: isAdultOn && resolvedAdultMode === 'ecchi' ? 'ecchi' : ''
  };
  const requestedMode = resolveAdultMode(true, sp.adultMode || sp.mode, sp.genre);
  const requestedFilter: FilterState = deferAdultToClient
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
  let result = { media: [], hasNext: false, total: 0 } as Awaited<ReturnType<typeof getBrowse>>;
  let failed = deferAdultToClient;
  try {
    if (deferAdultToClient) {
      genres = await getGenres();
    } else {
      [genres, result] = await Promise.all([
        getGenres(),
        getBrowse({
          page,
          season: value.season || null,
          year: value.year ? Number(value.year) : null,
          format: value.format || null,
          genre: value.genre || null,
          tag: value.tag || null,
          studio: value.studio ? Number(value.studio) : null,
          audio: normAudio.audio,
          dubLang: normAudio.dubLang,
          status: value.status || null,
          minScore: value.minScore ? Number(value.minScore) : null,
          length: value.length || null,
          search: sp.q?.trim() || null,
          sort: value.sort,
          adultOnly: value.adult === '1',
          adultMode: value.adult === '1' ? resolvedAdultMode : null
        }, locale)
      ]);
    }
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

  const studioPool = value.adult === '1' ? ADULT_STUDIOS : [...POPULAR_STUDIOS, ...ADULT_STUDIOS];
  const activeStudioName = value.studio
    ? studioPool.find((s) => String(s.id) === value.studio)?.name ?? null
    : null;
  const activeDubObj = getDubLanguage(value.dubLang);
  const activeSummary = [
    value.adult === '1'
      ? value.adultMode === 'ecchi'
        ? '+18 / Ecchi'
        : '+18 / Hentai'
      : null,
    activeDubObj
      ? `${t('audioDub')} (${activeDubObj.badge})`
      : value.audio === 'dub'
        ? t('audioDub')
        : value.audio === 'sub'
          ? t('audioSub')
          : null,
    activeStudioName,
    value.tag,
    value.genre,
    value.format ? value.format.replace('_', ' ') : null,
    value.status === 'RELEASING'
      ? t('statusReleasing')
      : value.status === 'FINISHED'
        ? t('statusFinished')
        : value.status === 'NOT_YET_RELEASED'
          ? t('statusUpcoming')
          : null,
    value.minScore ? `★ ${(Number(value.minScore) / 10).toFixed(1)}+` : null,
    value.year
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap py-4 md:py-6">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3 border-b border-text/[0.08] pb-4">
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-bold tracking-tight text-text md:text-4xl">{t('title')}</h1>
              {activeSummary && (
                <p className="mt-1 truncate text-xs font-medium text-muted md:text-sm">{activeSummary}</p>
              )}
            </div>
            {result.total > 0 && (
              <span className="font-mono text-xs tabular-nums text-muted md:text-sm">
                {t('titles', { n: result.total.toLocaleString() })}
              </span>
            )}
          </div>

          <div className="no-scrollbar mb-5 flex items-center gap-1.5 overflow-x-auto pb-1">
            {[
              { href: '/browse', label: t('title'), active: !value.audio && !value.length && !value.format && !value.status && value.sort === 'POPULARITY_DESC' && !value.genre && !value.year },
              { href: '/browse?sort=TRENDING_DESC', label: locale.startsWith('pt') ? 'Em Alta' : locale.startsWith('es') ? 'Tendencias' : 'Trending', active: value.sort === 'TRENDING_DESC' && !value.format && !value.audio },
              { href: '/browse?audio=dub&dubLang=pt&sort=POPULARITY_DESC', label: `${t('audioDub')} PT-BR`, active: value.audio === 'dub' && value.dubLang === 'pt' },
              { href: '/browse?audio=dub&dubLang=en&sort=POPULARITY_DESC', label: `${t('audioDub')} EN`, active: value.audio === 'dub' && value.dubLang === 'en' },
              { href: '/browse?audio=dub&dubLang=es&sort=POPULARITY_DESC', label: `${t('audioDub')} ES`, active: value.audio === 'dub' && value.dubLang === 'es' },
              { href: '/browse?audio=dub&sort=POPULARITY_DESC', label: t('audioDub'), active: value.audio === 'dub' && !value.dubLang },
              { href: '/browse?status=RELEASING&sort=TRENDING_DESC', label: t('statusReleasing'), active: value.status === 'RELEASING' },
              { href: '/browse?length=short&sort=SCORE_DESC', label: locale.startsWith('pt') ? 'Curtos (≤12)' : locale.startsWith('es') ? 'Cortos (≤12)' : 'Short (≤12)', active: value.length === 'short' },
              { href: '/browse?format=MOVIE&sort=SCORE_DESC', label: locale.startsWith('pt') ? 'Filmes' : locale.startsWith('es') ? 'Películas' : 'Movies', active: value.format === 'MOVIE' },
              { href: '/browse?sort=SCORE_DESC', label: locale.startsWith('pt') ? 'Melhor Nota' : locale.startsWith('es') ? 'Mejor Nota' : 'Top Rated', active: value.sort === 'SCORE_DESC' && !value.format && !value.length }
            ].map((preset) => (
              <Link
                key={preset.href}
                href={preset.href}
                className={`inline-flex min-h-[38px] shrink-0 items-center whitespace-nowrap rounded-lg border px-3.5 text-xs font-medium transition-colors duration-150 ${
                  preset.active
                    ? 'border-accent/60 bg-accent text-white'
                    : 'border-text/[0.08] bg-surface/65 text-muted hover:border-text/[0.2] hover:bg-raised hover:text-text'
                }`}
              >
                {preset.label}
              </Link>
            ))}
          </div>

          <FilterBar
            genres={genres.length ? genres : adultEnabled ? ALL_ANILIST_GENRES : ALL_ANILIST_GENRES.filter((g) => g !== 'Hentai')}
            studios={POPULAR_STUDIOS}
            value={deferAdultToClient ? requestedFilter : value}
            adultEnabled={adultEnabled}
          />

          {failed ? (
            <BrowseClientFallback
              locale={locale}
              page={page}
              filter={deferAdultToClient ? requestedFilter : value}
              adultEnabled={adultEnabled}
              retryHref={pageHref(page)}
            />
          ) : result.media.length ? (
            <>
              <div className="card-grid mt-6 grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 md:gap-4 lg:grid-cols-5 lg:gap-5 xl:grid-cols-6">
                {result.media.map((m) => (
                  <AnimeCard
                    key={m.id}
                    media={m}
                    locale={locale}
                    activeDubLang={normAudio.audio === 'dub' ? normAudio.dubLang || undefined : undefined}
                  />
                ))}
              </div>
              {(page > 1 || result.hasNext) && (
                <div className="mt-10 flex items-center justify-center gap-3">
                  {page > 1 && (
                    <Link href={pageHref(page - 1)} className="loft-btn loft-btn-secondary">
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      {t('prevPage')}
                    </Link>
                  )}
                  <span className="px-3 font-mono text-sm font-semibold tabular-nums text-muted">
                    {t('pageNum', { page })}
                  </span>
                  {result.hasNext && (
                    <Link href={pageHref(page + 1)} className="loft-btn loft-btn-secondary">
                      {t('nextPage')}
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="py-20 text-center text-muted">
              <p className="mb-2 text-base font-medium text-text">{t('noMatch')}</p>
              {value.audio === 'dub' && value.dubLang === 'pt' && value.year && (
                <p className="mx-auto mb-5 max-w-md text-xs text-muted">
                  {locale.startsWith('pt')
                    ? `Nenhum anime de ${value.year} corresponde a esta combinação com dublagem PT-BR confirmada no momento.`
                    : locale.startsWith('es')
                      ? `Ningún anime de ${value.year} coincide con esta combinación con doblaje PT-BR confirmado por ahora.`
                      : `No ${value.year} anime matches this filter combination with a confirmed PT-BR dub yet.`}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {value.audio === 'dub' && value.dubLang === 'pt' && value.year && (
                  <Link href={`/browse?year=${encodeURIComponent(value.year)}`} className="loft-btn loft-btn-primary">
                    {locale.startsWith('pt')
                      ? `Ver todos de ${value.year}`
                      : locale.startsWith('es')
                        ? `Ver todos de ${value.year}`
                        : `View all ${value.year}`}
                  </Link>
                )}
                {value.audio === 'dub' && value.dubLang === 'pt' && (value.year || value.genre || value.format || value.status) && (
                  <Link href="/browse?audio=dub&dubLang=pt" className="loft-btn loft-btn-secondary">
                    {locale.startsWith('pt')
                      ? 'Todos dublados PT-BR'
                      : locale.startsWith('es')
                        ? 'Todos doblados PT-BR'
                        : 'All PT-BR Dubs'}
                  </Link>
                )}
                <Link href="/browse" className="loft-btn loft-btn-secondary">
                  {t('reset')}
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}