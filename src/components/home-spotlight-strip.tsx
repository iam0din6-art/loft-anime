import { BookOpen, CalendarClock, ChevronRight, Play, Star, Zap } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Media, coverOf, resolveHighResArtwork, titleOf } from '@/lib/anilist';
import { CoverImage } from './cover-image';

function cleanDescription(html?: string | null): string {
  if (!html) return '';
  const clean = html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  if (clean.length <= 135) return clean;
  const cut = clean.slice(0, 135);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 75 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

export async function HomeSpotlightStrip({
  item,
  locale
}: {
  item: Media | null;
  locale: string;
}) {
  const t = await getTranslations('rows');
  const th = await getTranslations('hero');

  if (!item) return null;

  const baseCover = coverOf(item);
  const fallbackArt = { poster: baseCover, fanart: item.bannerImage || baseCover };
  const art = await Promise.race([
    resolveHighResArtwork(
      item.id,
      baseCover,
      item.bannerImage || null,
      item.title.romaji || item.title.english,
      item.isAdult
    ).catch(() => fallbackArt),
    new Promise<{ poster: string; fanart: string }>((resolve) =>
      setTimeout(() => resolve(fallbackArt), 2500)
    )
  ]);
  const backdrop = (art.fanart && art.fanart !== baseCover ? art.fanart : null) || item.bannerImage || art.poster || baseCover;
  const title = titleOf(item, locale);
  const score = item.averageScore ? (item.averageScore / 10).toFixed(1) : null;
  const metaParts = [item.format?.replace('_', ' '), item.seasonYear, score ? `★ ${score}` : null].filter(Boolean);
  const summary = cleanDescription(item.description);

  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');
  const quickCards = [
    {
      href: '/browse?minScore=80&sort=SCORE_DESC',
      title: isPt ? 'Aclamados (8.0+)' : isEs ? 'Aclamados (8.0+)' : 'Top Rated (8.0+)',
      sub: isPt ? 'Os favoritos da crítica' : isEs ? 'Los mejor puntuados' : 'Highest-scored series & films',
      Icon: Star
    },
    {
      href: '/browse?length=short&sort=SCORE_DESC',
      title: t('quickShortTitle'),
      sub: t('quickShortSub'),
      Icon: Zap
    },
    {
      href: '/schedule',
      title: t('quickScheduleTitle'),
      sub: t('quickScheduleSub'),
      Icon: CalendarClock
    },
    {
      href: '/manga?sort=TRENDING_DESC',
      title: t('quickMangaTitle'),
      sub: t('quickMangaSub'),
      Icon: BookOpen
    }
  ] as const;

  return (
    <section className="wrap mt-12 md:mt-16" aria-label={t('midSpotlightEyebrow')}>
      <div className="grid gap-4 lg:grid-cols-12 lg:items-stretch">
        <article className="group relative flex min-h-[250px] flex-col justify-end overflow-hidden rounded-2xl border border-text/[0.08] bg-surface p-6 sm:min-h-[280px] sm:p-7 lg:col-span-7">
          {backdrop && (
            <div className="pointer-events-none absolute inset-0">
              <CoverImage
                src={backdrop}
                fallbackSrc={baseCover}
                animeId={item.id}
                isAdult={item.isAdult}
                alt={title}
                fallbackTitle={title}
                imageRole="banner"
                preferHighRes
                className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
              />
            </div>
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/60 to-black/20"
          />

          <div className="relative z-10 max-w-xl space-y-2.5">
            <p className="text-xs font-semibold tracking-wide text-accent-hi">{t('midSpotlightEyebrow')}</p>
            <h2 className="text-balance font-display text-2xl font-bold leading-tight text-white sm:text-3xl">
              {title}
            </h2>
            {metaParts.length > 0 && (
              <p className="text-xs font-medium tabular-nums text-white/80">{metaParts.join(' · ')}</p>
            )}
            {summary && <p className="line-clamp-2 text-xs leading-relaxed text-white/80 sm:text-sm">{summary}</p>}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                href={`/watch/${item.id}`}
                className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-accent px-5 py-2 text-xs font-bold text-white shadow-md transition-colors hover:bg-accent-hi sm:text-sm"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>{th('watchNow')}</span>
              </Link>
              <Link
                href={`/anime/${item.id}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/25 bg-black/45 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/15 sm:text-sm"
              >
                <span>{th('details')}</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </article>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5">
          {quickCards.map(({ href, title: cardTitle, sub, Icon }) => (
            <Link
              key={href}
              href={href}
              className="group flex min-h-[118px] flex-col justify-between gap-2 rounded-2xl border border-text/[0.08] bg-surface/75 p-4 transition-colors duration-150 hover:border-text/[0.2] hover:bg-raised/80"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-raised text-accent-hi transition-colors duration-150 group-hover:bg-accent group-hover:text-white">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <ChevronRight
                  className="h-4 w-4 text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-text"
                  aria-hidden="true"
                />
              </div>
              <div className="space-y-0.5">
                <h3 className="truncate text-sm font-semibold text-text">{cardTitle}</h3>
                <p className="line-clamp-2 text-xs leading-relaxed text-muted">{sub}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
