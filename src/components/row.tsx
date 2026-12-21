import { ChevronRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Media } from '@/lib/anilist';
import { AnimeCard } from './anime-card';
import { RailScroller } from './rail-scroller';

function RankBadgeNumber({ rank }: { rank: number }) {
  const isTop3 = rank <= 3;
  const isDouble = rank >= 10;
  const viewWidth = isDouble ? 104 : 68;
  const strokeColor = isTop3 ? '#f5b041' : 'rgb(var(--c-accent-hi))';

  return (
    <div
      className={`flex h-[216px] shrink-0 items-end justify-end pb-0.5 sm:h-[252px] md:h-[276px] ${
        isDouble ? 'w-14 sm:w-[68px] md:w-[76px]' : 'w-10 sm:w-12 md:w-14'
      }`}
      aria-hidden="true"
    >
      <svg
        viewBox={`0 0 ${viewWidth} 110`}
        className="h-[74px] w-full overflow-visible sm:h-[88px] md:h-[96px]"
        style={{
          filter: isTop3
            ? 'drop-shadow(0 6px 14px rgba(245, 176, 65, 0.28))'
            : 'drop-shadow(0 6px 14px rgb(var(--c-accent) / 0.26))'
        }}
      >
        <text
          x={viewWidth - 3}
          y="98"
          textAnchor="end"
          fill="rgb(var(--c-card) / 0.9)"
          stroke={strokeColor}
          strokeWidth="3.2"
          strokeLinejoin="round"
          paintOrder="stroke fill"
          className="font-display font-black"
          style={{
            fontSize: isDouble ? '82px' : '96px',
            letterSpacing: isDouble ? '-0.06em' : '-0.02em'
          }}
        >
          {rank}
        </text>
      </svg>
    </div>
  );
}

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
      <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-line/10 pb-2.5">
        <h2 className="text-lg font-semibold tracking-tight text-text md:text-2xl">
          {ranked ? (
            <span className="inline-flex items-baseline gap-2.5">
              <span>{title}</span>
              <span className="font-mono text-xs font-semibold text-amber-400">Top 10</span>
            </span>
          ) : (
            title
          )}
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
        {displayItems.map((m, idx) =>
          ranked ? (
            <div key={m.id} className="flex shrink-0 snap-start items-start gap-1.5 sm:gap-2">
              <RankBadgeNumber rank={idx + 1} />
              <div className="w-[144px] sm:w-[168px] md:w-[184px]">
                <AnimeCard media={m} locale={locale} airingLabel={t('airing')} />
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