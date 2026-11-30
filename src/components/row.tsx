import { Media } from '@/lib/anilist';
import { AnimeCard } from './anime-card';

export function Row({ title, items, locale }: { title: string; items: Media[]; locale: string }) {
  if (!items.length) return null;
  return (
    <section className="wrap mt-10">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-xl font-semibold md:text-2xl">{title}</h2>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {items.map((m) => (
          <AnimeCard key={m.id} media={m} locale={locale} />
        ))}
      </div>
    </section>
  );
}