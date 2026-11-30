import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { Link } from '@/i18n/navigation';
import { getMedia, coverOf, titleOf } from '@/lib/anilist';
import { FavoriteButton } from '@/components/favorite-button';

export const dynamic = 'force-dynamic';

function strip(html: string | null): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function generateMetadata({
  params: { locale, id }
}: {
  params: { locale: string; id: string };
}): Promise<Metadata> {
  const m = await getMedia(Number(id));
  if (!m) return { title: 'Anime not found — Anime Loft' };
  const title = titleOf(m, locale);
  const desc = strip(m.description).slice(0, 160);
  return {
    title: `${title} — Anime Loft`,
    description: desc || `Watch ${title} on Anime Loft.`,
    openGraph: {
      title: `${title} — Anime Loft`,
      description: desc || undefined,
      images: [{ url: coverOf(m) }]
    }
  };
}

export default async function AnimePage({
  params: { locale, id }
}: {
  params: { locale: string; id: string };
}) {
  unstable_setRequestLocale(locale);
  const t = await getTranslations('hero');
  const tt = await getTranslations();
  const m = await getMedia(Number(id));
  if (!m) notFound();

  const title = titleOf(m, locale);
  const desc = strip(m.description);
  const studio = m.studios?.nodes?.[0]?.name;
  const score = m.averageScore ? (m.averageScore / 10).toFixed(1) : null;
  const banner = m.bannerImage || coverOf(m);

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen pt-24">
        <div className="wrap">
          <div className="relative overflow-hidden rounded-3xl border border-line/15">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={banner} alt="" className="h-[220px] w-full object-cover md:h-[340px]" />
            <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/50 to-transparent" />
          </div>

          <div className="relative z-10 -mt-16 flex flex-col gap-6 md:-mt-24 md:flex-row md:items-end">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverOf(m)}
              alt={title}
              className="aspect-[2/3] w-32 rounded-2xl border border-line/30 object-cover shadow-2xl md:w-44"
            />
            <div className="flex flex-1 flex-col gap-3 pb-2">
              <div className="flex flex-wrap gap-2">
                {m.status && <span className="rounded-md bg-raised px-2 py-0.5 text-xs font-semibold">{m.status}</span>}
                {m.format && <span className="rounded-md bg-raised px-2 py-0.5 text-xs font-semibold">{m.format}</span>}
                {score && <span className="rounded-md bg-raised px-2 py-0.5 text-xs font-semibold">★ {score}</span>}
                {m.isAdult && <span className="rounded-md bg-red-500 px-2 py-0.5 text-xs font-bold text-white">18+</span>}
              </div>
              <h1 className="text-balance text-2xl font-semibold md:text-4xl">{title}</h1>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                {m.seasonYear && <span>{m.seasonYear}</span>}
                {m.episodes && <span>{tt('common.episodes', { n: m.episodes })}</span>}
                {m.duration && <span>{m.duration} min</span>}
                {studio && <span>{studio}</span>}
              </div>
              <div className="mt-1 flex flex-wrap gap-3">
                <Link
                  href={`/watch/${m.id}`}
                  className="rounded-xl bg-accent px-5 py-2.5 font-semibold text-white shadow-lg transition-transform hover:-translate-y-0.5 hover:bg-accent-hi"
                >
                  ▶ {t('watchNow')}
                </Link>
                <FavoriteButton id={m.id} title={title} cover={coverOf(m)} />
                {m.trailer?.site === 'youtube' && m.trailer.id && (
                  <a
                    href={`https://www.youtube-nocookie.com/embed/${m.trailer.id}?autoplay=1`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl bg-raised px-5 py-2.5 font-semibold text-text transition-colors hover:bg-card"
                  >
                    {tt('detail.trailer')}
                  </a>
                )}
              </div>
            </div>
          </div>

          {desc && (
            <div className="mt-8 rounded-2xl border border-line/15 bg-surface/50 p-5">
              <p className="whitespace-pre-line text-pretty text-muted">{desc}</p>
            </div>
          )}

          {!!m.genres?.length && (
            <div className="mt-6 flex flex-wrap gap-2">
              {m.genres.map((g) => (
                <span key={g} className="rounded-full border border-line/25 bg-surface px-3 py-1 text-xs font-semibold text-muted">
                  {g}
                </span>
              ))}
            </div>
          )}

          {!!m.episodes && m.episodes > 1 && (
            <section className="mt-8">
              <h2 className="mb-3 flex items-center gap-3 text-lg font-semibold md:text-xl">
                <span className="inline-block h-5 w-1.5 rounded-full bg-accent" />
                {tt('episodes')}
              </h2>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
                {Array.from({ length: Math.min(m.episodes, 200) }, (_, i) => i + 1).map((n) => (
                  <Link
                    key={n}
                    href={`/watch/${m.id}?ep=${n}`}
                    className="rounded-lg border border-line/20 bg-surface py-2 text-center text-sm font-semibold text-muted transition-colors hover:border-accent-hi hover:text-text"
                  >
                    {n}
                  </Link>
                ))}
              </div>
              {m.episodes > 200 && (
                <p className="mt-2 text-xs text-muted">{tt('detail.episodesLimit')}</p>
              )}
            </section>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}