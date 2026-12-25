import { setRequestLocale, getTranslations } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { AnimeCard } from '@/components/anime-card';
import { SearchClientFallback } from '@/components/search-client-fallback';
import { SearchEmptyHub, SearchInlineBar } from '@/components/search-empty-hub';
import { SearchResults } from '@/components/search-results';
import {
  getMangaBrowse,
  getSearch,
  getStaffSearch,
  serverAdultEnabled,
  type MangaMedia,
  type Media,
  type StaffSearchItem
} from '@/lib/anilist';

export const dynamic = 'force-dynamic';

export default async function SearchPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { locale } = await params;
  const sp = (await searchParams) || {};
  setRequestLocale(locale);
  const t = await getTranslations('search');
  const tb = await getTranslations('browse');
  const q = (sp.q || '').trim();
  const adultEnabled = await serverAdultEnabled();

  let animeList: Media[] = [];
  let mangaList: MangaMedia[] = [];
  let peopleList: StaffSearchItem[] = [];
  let failed = false;

  if (q) {
    const [animeRes, mangaRes, peopleRes] = await Promise.allSettled([
      getSearch(q, locale),
      getMangaBrowse({ search: q, page: 1 }),
      getStaffSearch(q)
    ]);
    if (animeRes.status === 'fulfilled') animeList = animeRes.value;
    if (mangaRes.status === 'fulfilled') mangaList = mangaRes.value.media;
    if (peopleRes.status === 'fulfilled') peopleList = peopleRes.value;
    if (
      animeRes.status === 'rejected' &&
      mangaRes.status === 'rejected' &&
      peopleRes.status === 'rejected'
    ) {
      failed = true;
    }
  }

  const totalCount = animeList.length + mangaList.length + peopleList.length;

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap py-8 md:py-10">
          <div className="mb-7 space-y-4 border-b border-line/15 pb-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h1 className="font-display text-2xl font-bold tracking-tight text-text md:text-3xl">
                {q ? t('results', { q }) : t('title')}
              </h1>
              {q && totalCount > 0 && (
                <span className="font-mono text-xs font-semibold tabular-nums text-muted md:text-sm">
                  {tb('titles', { n: totalCount })}
                </span>
              )}
            </div>
            <SearchInlineBar initialQuery={q} />
          </div>

          {!q ? (
            <SearchEmptyHub />
          ) : failed ? (
            <SearchClientFallback query={q} locale={locale} adultEnabled={adultEnabled} />
          ) : totalCount > 0 ? (
            <SearchResults
              query={q}
              animeCount={animeList.length}
              animeGrid={
                <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                  {animeList.map((m) => (
                    <AnimeCard key={m.id} media={m} locale={locale} />
                  ))}
                </div>
              }
              mangaList={mangaList}
              peopleList={peopleList}
              adultEnabled={adultEnabled}
            />
          ) : (
            <div className="space-y-4">
              <p className="text-base font-medium text-muted">{t('noResults')}</p>
              <SearchEmptyHub hasNoMatches />
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}