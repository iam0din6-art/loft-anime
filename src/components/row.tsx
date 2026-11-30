import { ChevronRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Media } from '@/lib/anilist';
import { AnimeCard } from './anime-card';
import { RailScroller } from './rail-scroller';

export async function Row({
  title,
  items,
  locale,
  href = '/browse',
  ranked = false
}: {
  title: string;
  items: Media[];
  locale: string;
  href?: string;
  ranked?: boolean;
}) {
  if (!items.length) return null;
  const t = await getTranslations('rows');
  const displayItems = ranked ? items.slice(0, 10) : items;

  return (
    <section className="wrap mt-9 md:mt-11">
      <div className="mb-3.5 flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-semibold tracking-tight text-text md:text-2xl">{title}</h2>
        <Link
          href={href}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-accent-hi transition-colors hover:text-accent md:text-sm"
        >
          <span>{t('seeAll')}</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <RailScroller>
        {displayItems.map((m, idx) =>
          ranked ? (
            <div key={m.id} className="flex shrink-0 snap-start items-end gap-0">
              <span
                aria-hidden="true"
                className="rank-num select-none font-display text-[4.5rem] leading-[0.82] tracking-tighter sm:text-[5.5rem] -me-2 z-0"
              >
                {idx + 1}
              </span>
              <div className="relative z-10 w-[140px] sm:w-[164px] md:w-[180px]">
                <AnimeCard media={m} locale={locale} />
              </div>
            </div>
          ) : (
            <div key={m.id} className="w-[148px] shrink-0 snap-start sm:w-[172px] md:w-[188px] lg:w-[196px]">
              <AnimeCard media={m} locale={locale} />
            </div>
          )
        )}
      </RailScroller>
    </section>
  );
}