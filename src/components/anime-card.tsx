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
        className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-line/20 bg-card transition-all duration-300 group-hover:-translate-y-1.5 group-hover:border-accent-hi/50 group-focus-within:-translate-y-1.5 group-hover:shadow-[0_18px_44px_rgba(0,0,0,0.5)]"
        style={media.coverImage.color ? { backgroundColor: media.coverImage.color } : undefined}
      >
        <Link
          href={`/anime/${media.id}`}
          aria-label={title}
          className="block h-full w-full focus-visible:outline-none"
        >
          <CoverImage
            src={cover}
            fallbackTitle={title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="pointer-events-none absolute inset-x-2 top-2 flex items-start justify-between gap-1">
            {score ? (
              <span className="rounded-lg bg-black/75 px-2 py-0.5 text-xs font-semibold tabular-nums text-white backdrop-blur-md">
                ★ {score}
              </span>
            ) : (
              <span />
            )}
            {media.isAdult && (
              <span className="rounded-lg bg-red-600 px-1.5 py-0.5 text-[11px] font-bold text-white shadow">
                18+
              </span>
            )}
          </div>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-gradient-to-t from-black/75 via-black/25 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-accent text-white shadow-[0_8px_24px_rgb(var(--c-accent)/0.55)] transition-transform duration-300 group-hover:scale-105">
              <Play className="h-5 w-5 fill-current ps-0.5" aria-hidden="true" />
            </span>
          </div>
        </Link>
        <CardFav id={media.id} title={title} cover={cover} />
      </div>

      <Link href={`/anime/${media.id}`} className="flex min-w-0 flex-col gap-0.5 rounded-md focus-visible:outline-none">
        <span className="clamp-2 text-sm font-medium leading-snug text-text transition-colors group-hover:text-accent-hi">
          {title}
        </span>
        <span className="text-xs text-muted tabular-nums">
          {[media.format, year].filter(Boolean).join(' · ')}
        </span>
      </Link>
    </div>
  );
}