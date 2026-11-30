import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Media } from '@/lib/anilist';
import { AnimeCard } from './anime-card';

export async function Row({ title, items, locale }: { title: string; items: Media[]; locale: string }) {
  if (!items.length) return null;
  const t = await getTranslations('rows');
  return (
    <section className="wrap mt-12">
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 className="flex items-center gap-3 text-xl font-semibold md:text-2xl">
          <span className="inline-block h-6 w-1.5 rounded-full bg-accent" />
          {title}
        </h2>
        <Link
          href="/browse"
          className="shrink-0 text-sm font-semibold text-accent-hi transition-colors hover:text-accent"
        >
          {t('seeAll')} →
        </Link>
      </div>
      <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {items.map((m) => (
          <AnimeCard key={m.id} media={m} locale={locale} />
        ))}
      </div>
    </section>
  );
}