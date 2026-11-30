import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Media, coverOf, titleOf } from '@/lib/anilist';

export async function Hero({ items, locale }: { items: Media[]; locale: string }) {
  const t = await getTranslations('hero');
  if (!items.length) return null;
  const m = items[0];
  const bg = m.bannerImage || coverOf(m);

  return (
    <section className="wrap pt-4">
      <div className="group relative h-[clamp(360px,58vh,640px)] overflow-hidden rounded-3xl border border-line/15 bg-card shadow-[0_30px_80px_rgba(0,0,0,0.5)] supports-[height:100svh]:h-[clamp(360px,58svh,640px)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={bg}
          alt=""
          className="h-full w-full object-cover transition-transform duration-[6000ms] group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/45 to-black/5" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />

        <div className="absolute inset-x-0 bottom-0 flex max-w-2xl flex-col gap-4 p-6 text-white md:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide">
              {t('featured')}
            </span>
            {m.format && <span className="rounded-md bg-white/15 px-2 py-0.5 text-xs font-semibold backdrop-blur">{m.format}</span>}
            {m.seasonYear && <span className="rounded-md bg-white/15 px-2 py-0.5 text-xs font-semibold backdrop-blur">{m.seasonYear}</span>}
            {!!m.averageScore && (
              <span className="rounded-md bg-white/15 px-2 py-0.5 text-xs font-semibold backdrop-blur">★ {(m.averageScore / 10).toFixed(1)}</span>
            )}
          </div>

          <h1 className="clamp-2 text-balance text-3xl font-semibold leading-tight drop-shadow md:text-5xl">
            {titleOf(m, locale)}
          </h1>

          <div className="flex flex-wrap gap-3">
            <Link
              href={`/watch/${m.id}`}
              className="rounded-xl bg-accent px-5 py-2.5 font-semibold text-white shadow-lg transition-transform hover:-translate-y-0.5 hover:bg-accent-hi"
            >
              ▶ {t('watchNow')}
            </Link>
            <Link
              href={`/anime/${m.id}`}
              className="rounded-xl bg-white/12 px-5 py-2.5 font-semibold text-white backdrop-blur transition-colors hover:bg-white/20"
            >
              {t('details')}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}