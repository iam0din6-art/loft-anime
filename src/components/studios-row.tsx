import { ChevronRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { POPULAR_STUDIOS } from '@/lib/studios';

const STUDIO_ACCENTS: Record<number, string> = {
  569: '#ef4444', // MAPPA
  43: '#38bdf8', // ufotable
  2: '#fb7185', // Kyoto Animation
  11: '#f59e0b', // MADHOUSE
  4: '#22c55e', // Bones
  858: '#06b6d4', // Wit Studio
  561: '#a855f7', // A-1 Pictures
  21: '#10b981', // Studio Ghibli
  6222: '#ec4899', // CloverWorks
  803: '#f97316', // TRIGGER
  10: '#6366f1', // Production I.G
  44: '#e11d48' // Shaft
};

export async function StudiosRow({ title }: { title: string }) {
  const t = await getTranslations('rows');
  const featured = POPULAR_STUDIOS.slice(0, 12);

  return (
    <section className="wrap mt-12 md:mt-14">
      <div className="loft-section-head mb-5">
        <h2 className="text-lg font-semibold tracking-tight text-text md:text-2xl">
          {title}
        </h2>
        <Link
          href="/browse"
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium text-muted transition-colors duration-150 hover:text-text md:text-sm"
        >
          <span>{t('seeAll')}</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {featured.map((studio) => {
          const hex = STUDIO_ACCENTS[studio.id] || '#0193e9';
          return (
            <Link
              key={studio.id}
              href={`/browse?studio=${studio.id}`}
              className="group relative flex min-h-[54px] items-center justify-between gap-2 overflow-hidden rounded-xl border border-text/[0.08] bg-surface/65 px-4 py-3 transition-colors duration-150 hover:border-text/[0.2] hover:bg-raised/80"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-12"
                style={{ background: `radial-gradient(circle at 95% 50%, ${hex}, transparent 70%)` }}
              />
              <span className="relative truncate text-sm font-medium tracking-tight text-text/90 transition-colors group-hover:text-text">
                {studio.name}
              </span>
              <ChevronRight
                className="relative h-3.5 w-3.5 shrink-0 text-muted opacity-0 transition-[opacity,transform,color] duration-150 group-hover:translate-x-0.5 group-hover:text-text group-hover:opacity-100"
                aria-hidden="true"
              />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
