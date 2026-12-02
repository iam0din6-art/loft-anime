import { Play } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Media, coverOf, titleOf } from '@/lib/anilist';
import { CardFav } from './card-fav';
import { CoverImage } from './cover-image';

export function AnimeCard({ media, locale }: { media: Media; locale: string }) {
  const title = titleOf(media, locale);
  const year = media.seasonYear;
  const score = media.averageScore ? (media.averageScore / 10).toFixed(1) : null;
  const cover = coverOf(media);

  return (
    <div className="group relative flex min-w-0 flex-col gap-2">
      <div
        className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/15 bg-card transition-all duration-300 group-hover:-translate-y-1 group-hover:border-accent-hi/50 group-focus-within:-translate-y-1 group-hover:shadow-[0_16px_38px_rgba(0,0,0,0.45)] md:rounded-2xl"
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
            fallbackTitle={title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          {media.isAdult && (
            <span className="pointer-events-none absolute start-2 top-2 rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
              18+
            </span>
          )}
          <div className="pointer-events-none absolute inset-0 hidden items-center justify-center bg-gradient-to-t from-black/75 via-black/20 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100 md:flex">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-accent text-white shadow-[0_8px_24px_rgb(var(--c-accent)/0.55)] transition-transform duration-300 group-hover:scale-105">
              <Play className="h-5 w-5 fill-current ps-0.5" aria-hidden="true" />
            </span>
          </div>
        </Link>
        <div className="hidden md:block">
          <CardFav id={media.id} title={title} cover={cover} />
        </div>
      </div>

      <Link
        href={`/anime/${media.id}`}
        tabIndex={-1}
        className="flex min-w-0 flex-col gap-0.5 rounded-md focus-visible:outline-none"
      >
        <span className="clamp-2 text-[13px] font-medium leading-snug text-text transition-colors group-hover:text-accent-hi md:text-sm">
          {title}
        </span>
        <span className="truncate text-[11px] text-muted tabular-nums md:text-xs">
          {[media.format, year, score ? `★ ${score}` : null].filter(Boolean).join(' · ')}
        </span>
      </Link>
    </div>
  );
}