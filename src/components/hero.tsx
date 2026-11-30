import { getTranslations } from 'next-intl/server';
import { Media, coverOf, titleOf } from '@/lib/anilist';

export async function Hero({ items, locale }: { items: Media[]; locale: string }) {
  const t = await getTranslations('hero');
  if (!items.length) return null;
  const m = items[0];
  const bg = m.bannerImage || coverOf(m);

  return (
    <section className="wrap pt-6">
      <div className="relative h-[clamp(380px,60vh,600px)] overflow-hidden rounded-3xl bg-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={bg} alt="" className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/55 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex max-w-2xl flex-col gap-4 p-6 text-white md:p-10">
          <div className="flex flex-wrap gap-2">
            {m.format && <span className="rounded-md bg-white/15 px-2 py-0.5 text-xs font-semibold">{m.format}</span>}
            {m.seasonYear && <span className="rounded-md bg-white/15 px-2 py-0.5 text-xs font-semibold">{m.seasonYear}</span>}
            {!!m.averageScore && (
              <span className="rounded-md bg-white/15 px-2 py-0.5 text-xs font-semibold">★ {(m.averageScore / 10).toFixed(1)}</span>
            )}
          </div>
          <h1 className="clamp-2 text-3xl font-semibold leading-tight md:text-5xl">{titleOf(m, locale)}</h1>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="rounded-xl bg-accent px-4 py-2 font-semibold text-white hover:bg-accent-hi">
              ▶ {t('watchNow')}
            </button>
            <button type="button" className="rounded-xl bg-white/12 px-4 py-2 font-semibold text-white backdrop-blur hover:bg-white/20">
              {t('details')}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}