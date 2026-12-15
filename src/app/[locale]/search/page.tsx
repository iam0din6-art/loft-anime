import { unstable_setRequestLocale, getTranslations } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { AnimeCard } from '@/components/anime-card';
import { SearchResults } from '@/components/search-results';
import { getMangaBrowse, getSearch, serverAdultEnabled, type MangaMedia, type Media } from '@/lib/anilist';
import { Link } from '@/i18n/navigation';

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
  unstable_setRequestLocale(locale);
  const t = await getTranslations('search');
  const tb = await getTranslations('browse');
  const q = (sp.q || '').trim();
  const adultEnabled = await serverAdultEnabled();

  let animeList: Media[] = [];
  let mangaList: MangaMedia[] = [];
  let failed = false;

  if (q) {
    const [animeRes, mangaRes] = await Promise.allSettled([
      getSearch(q),
      getMangaBrowse({ search: q, page: 1 })
    ]);
    if (animeRes.status === 'fulfilled') animeList = animeRes.value;
    if (mangaRes.status === 'fulfilled') mangaList = mangaRes.value.media;
    if (animeRes.status === 'rejected' && mangaRes.status === 'rejected') {
      failed = true;
    }
  }

  const totalCount = animeList.length + mangaList.length;

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <h1 className="text-2xl font-semibold md:text-3xl">{q ? t('results', { q }) : t('title')}</h1>
            {q && totalCount > 0 && (
              <span className="text-sm tabular-nums text-muted">{tb('titles', { n: totalCount })}</span>
            )}
          </div>

          {!q ? (
            <div className="py-20 text-center text-muted">{t('empty')}</div>
          ) : failed ? (
            <div className="py-20 text-center text-muted">
              <p className="mb-4">{t('failed')}</p>
              <Link href="/search" className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 py-2.5 font-semibold text-white">
                {t('retry')}
              </Link>
            </div>
          ) : totalCount > 0 ? (
            <SearchResults
              animeCount={animeList.length}
              animeGrid={
                <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                  {animeList.map((m) => (
                    <AnimeCard key={m.id} media={m} locale={locale} />
                  ))}
                </div>
              }
              mangaList={mangaList}
              adultEnabled={adultEnabled}
            />
          ) : (
            <div className="py-20 text-center text-muted">{t('noResults')}</div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}