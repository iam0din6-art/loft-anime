import { Link } from '@/i18n/navigation';
import { Media, coverOf, titleOf } from '@/lib/anilist';

export function AnimeCard({ media, locale }: { media: Media; locale: string }) {
  const title = titleOf(media, locale);
  const year = media.seasonYear;
  const score = media.averageScore ? (media.averageScore / 10).toFixed(1) : null;

  return (
    <Link
      href={`/anime/${media.id}`}
      className="group flex min-w-0 flex-col gap-1.5"
      aria-label={title}
    >
      <div
        className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card"
        style={media.coverImage.color ? { backgroundColor: media.coverImage.color } : undefined}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={coverOf(media)}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-x-1.5 top-1.5 flex justify-between">
          {score && (
            <span className="rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-white backdrop-blur">
              ★ {score}
            </span>
          )}
          <span />
        </div>
        <div className="absolute inset-0 grid place-items-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-accent text-white">▶</span>
        </div>
      </div>
      <span className="clamp-2 text-sm font-medium leading-snug">{title}</span>
      <span className="text-xs text-muted">{[media.format, year].filter(Boolean).join(' · ')}</span>
    </Link>
  );
}