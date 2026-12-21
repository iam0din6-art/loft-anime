import { BookOpen, ChevronRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { type MangaMedia } from '@/lib/anilist';
import { MangaCard } from './manga-card';
import { RailScroller } from './rail-scroller';

export async function MangaRow({
  title,
  items,
  href = '/manga'
}: {
  title: string;
  items: MangaMedia[];
  href?: string;
}) {
  if (!items.length) return null;
  const t = await getTranslations('rows');

  return (
    <section className="wrap mt-9 md:mt-11">
      <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-line/10 pb-2.5">
        <h2 className="flex items-center gap-2.5 text-lg font-semibold tracking-tight text-text md:text-2xl">
          <BookOpen className="h-5 w-5 shrink-0 text-accent-hi" aria-hidden="true" />
          <span>{title}</span>
        </h2>
        <Link
          href={href}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-accent-hi transition-colors hover:text-accent md:text-sm"
        >
          <span>{t('seeAll')}</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <RailScroller>
        {items.slice(0, 18).map((m) => (
          <div key={m.id} className="w-[148px] shrink-0 snap-start sm:w-[172px] md:w-[188px] lg:w-[196px]">
            <MangaCard media={m} />
          </div>
        ))}
      </RailScroller>
    </section>
  );
}
