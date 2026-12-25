import { Play } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Media, coverOf, titleOf } from '@/lib/anilist-helpers';
import { getDubLanguage, hasConfirmedPtBrDub } from '@/lib/dubs';
import { CardFav } from './card-fav';
import { CardMenu } from './card-menu';
import { ContentRatingBadge } from './content-rating-badge';
import { CoverImage } from './cover-image';

export function AnimeCard({
  media,
  locale,
  airingLabel,
  activeDubLang
}: {
  media: Media;
  locale: string;
  airingLabel?: string;
  activeDubLang?: string;
}) {
  const title = titleOf(media, locale);
  const year = media.seasonYear;
  const score = media.averageScore ? (media.averageScore / 10).toFixed(1) : null;
  const cover = coverOf(media);
  const activeDubInfo = activeDubLang ? getDubLanguage(activeDubLang) : null;
  const localeDub = getDubLanguage(locale);
  const badgeLanguage =
    activeDubInfo ||
    (localeDub &&
    (media.officialDubLangs?.includes(localeDub.code) ||
      (localeDub.code === 'pt' && hasConfirmedPtBrDub(media.id)))
      ? localeDub
      : null);
  const dubBadgeText = badgeLanguage ? `DUB ${badgeLanguage.code.toUpperCase()}` : null;

  return (
    <div className="group relative flex min-w-0 flex-col gap-2">
      <div
        className="loft-card-cap relative aspect-[2/3] overflow-hidden rounded-xl border border-line/15 bg-card shadow-[0_8px_24px_rgba(0,0,0,0.24)] transition-all duration-300 group-hover:-translate-y-1 group-hover:border-accent-hi/70 group-focus-within:-translate-y-1 group-hover:shadow-[0_18px_40px_var(--card-aura,rgb(var(--c-accent)/0.25))] md:rounded-2xl"
        style={
          media.coverImage.color
            ? ({
                backgroundColor: media.coverImage.color,
                '--card-aura': `${media.coverImage.color}4d`
              } as React.CSSProperties)
            : undefined
        }
      >
        <Link
          href={`/anime/${media.id}`}
          aria-label={title}
          data-nav-card="true"
          className="block h-full w-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi focus-visible:ring-offset-2 focus-visible:ring-offset-bg md:rounded-2xl"
        >
          <CoverImage
            src={cover}
            fallbackSrc={media.bannerImage}
            animeId={media.id}
            isAdult={media.isAdult}
            fallbackTitle={title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          {media.isAdult ? (
            <ContentRatingBadge
              isAdult={media.isAdult}
              genres={media.genres}
              tags={media.tags}
              locale={locale}
              size="xs"
              className="pointer-events-none absolute start-2 top-2 z-10"
            />
          ) : (
            <ContentRatingBadge
              isAdult={media.isAdult}
              genres={media.genres}
              tags={media.tags}
              locale={locale}
              size="xs"
              className="pointer-events-none absolute bottom-2 end-2 z-10 opacity-95"
            />
          )}
          {!media.isAdult && dubBadgeText && (
            <span className="pointer-events-none absolute start-2 top-2 z-10 rounded-md border border-sky-300/30 bg-sky-700/90 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wide text-white shadow backdrop-blur-sm">
              {dubBadgeText}
            </span>
          )}
          {airingLabel && media.status === 'RELEASING' && !media.isAdult && (
            <span className="pointer-events-none absolute bottom-2 start-2 z-10 max-w-[6rem] truncate rounded-md border border-emerald-300/25 bg-emerald-700/90 px-1.5 py-0.5 text-center text-[10px] font-bold leading-tight text-white shadow backdrop-blur-sm">
              {airingLabel}
            </span>
          )}
          <div className="pointer-events-none absolute inset-0 z-10 hidden items-center justify-center bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100 md:flex">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-accent text-white shadow-[0_8px_28px_rgb(var(--c-accent)/0.65)] transition-transform duration-300 group-hover:scale-105">
              <Play className="h-5 w-5 fill-current ps-0.5" aria-hidden="true" />
            </span>
          </div>
        </Link>

        {/* Top-end Quick Controls (Heart + 3-Dot Menu) */}
        <div className="absolute end-1.5 top-1.5 z-10 flex items-center gap-1 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
          <div className="hidden md:block [&_button]:static">
            <CardFav id={media.id} title={title} cover={cover} />
          </div>
          <CardMenu id={media.id} title={title} cover={cover} />
        </div>
      </div>

      <Link
        href={`/anime/${media.id}`}
        tabIndex={-1}
        className="flex min-w-0 flex-col gap-0.5 rounded-md focus-visible:outline-none"
      >
        <span className="clamp-2 text-[13px] font-semibold leading-snug text-text/95 transition-colors group-hover:text-accent-hi md:text-sm">
          {title}
        </span>
        <span className="flex items-center gap-1.5 truncate font-mono text-[11px] font-medium tabular-nums text-muted/90 md:text-xs">
          <span className="truncate">{[media.format?.replace(/_/g, ' '), year].filter(Boolean).join(' · ')}</span>
          {score && (
            <>
              {(media.format || year) && <span aria-hidden="true">·</span>}
              <span className="shrink-0 font-semibold text-amber-400">★ {score}</span>
            </>
          )}
        </span>
      </Link>
    </div>
  );
}