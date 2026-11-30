import { unstable_setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { AnimeCard } from '@/components/anime-card';
import { getSearch } from '@/lib/anilist';
import { Link } from '@/i18n/navigation';

export const dynamic = 'force-dynamic';

export default async function SearchPage({
  params: { locale },
  searchParams
}: {
  params: { locale: string };
  searchParams: Record<string, string | undefined>;
}) {
  unstable_setRequestLocale(locale);
  const q = (searchParams.q || '').trim();

  let media: Awaited<ReturnType<typeof getSearch>> = [];
  let failed = false;
  if (q) {
    try {
      media = await getSearch(q);
    } catch {
      failed = true;
    }
  }

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen pt-24">
        <div className="wrap">
          <h1 className="mb-6 text-2xl font-semibold md:text-3xl">{q ? `Results for “${q}”` : 'Search'}</h1>

          {!q ? (
            <div className="py-20 text-center text-muted">Type something in the search bar above.</div>
          ) : failed ? (
            <div className="py-20 text-center text-muted">
              <p className="mb-4">Could not reach AniList.</p>
              <Link href="/search" className="rounded-xl bg-accent px-4 py-2 font-semibold text-white">
                Retry
              </Link>
            </div>
          ) : media.length ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {media.map((m) => (
                <AnimeCard key={m.id} media={m} locale={locale} />
              ))}
            </div>
          ) : (
            <div className="py-20 text-center text-muted">Nothing found. Check the spelling or try the Japanese title.</div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}