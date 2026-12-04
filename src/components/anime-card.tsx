import { Play } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Media, coverOf, titleOf } from '@/lib/anilist';
import { CardFav } from './card-fav';
import { CardMenu } from './card-menu';
import { CoverImage } from './cover-image';

export function AnimeCard({
  media,
  locale,
  airingLabel
}: {
  media: Media;
  locale: string;
  airingLabel?: string;
}) {
  const title = titleOf(media, locale);
  const year = media.seasonYear;
  const score = media.averageScore ? (media.averageScore / 10).toFixed(1) : null;
  const cover = coverOf(media);

  return (
    <div className="group relative flex min-w-0 flex-col gap-2">
      <div
        className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card transition-all duration-300 group-hover:-translate-y-1 group-hover:border-accent-hi/70 group-focus-within:-translate-y-1 group-hover:shadow-[0_18px_40px_rgb(var(--c-accent)/0.22)] md:rounded-2xl"
        style={media.coverImage.color ? { backgroundColor: media.coverImage.color } : undefined}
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
            fallbackTitle={title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="pointer-events-none absolute start-2 top-2 z-10 flex items-center gap-1">
            {score && (
              <span className="inline-flex items-center gap-0.5 rounded-md border border-white/15 bg-black/80 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-400 shadow backdrop-blur-sm">
                ★ {score}
              </span>
            )}
            {media.isAdult && (
              <span className="rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
                18+
              </span>
            )}
          </div>
          {airingLabel && media.status === 'RELEASING' && !media.isAdult && (
            <span className="pointer-events-none absolute end-2 top-2 z-10 max-w-[4.5rem] truncate rounded-md border border-emerald-300/20 bg-emerald-700/85 px-1.5 py-0.5 text-center text-[10px] font-bold leading-tight text-white shadow backdrop-blur-sm transition-opacity md:group-hover:opacity-0 md:group-focus-within:opacity-0">
              {airingLabel}
            </span>
          )}
          <div className="pointer-events-none absolute inset-0 hidden items-center justify-center bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100 md:flex">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-accent text-white shadow-[0_8px_28px_rgb(var(--c-accent)/0.6)] transition-transform duration-300 group-hover:scale-105">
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
        <span className="clamp-2 text-[13px] font-semibold leading-snug text-text transition-colors group-hover:text-accent-hi md:text-sm">
          {title}
        </span>
        <span className="truncate font-mono text-[11px] font-medium text-muted tabular-nums md:text-xs">
          {[media.format, year, score ? `★ ${score}` : null].filter(Boolean).join(' · ')}
        </span>
      </Link>
    </div>
  );
}