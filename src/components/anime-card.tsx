import { Link } from '@/i18n/navigation';
import { Media, coverOf, titleOf } from '@/lib/anilist';
import { CardFav } from './card-fav';

export function AnimeCard({ media, locale }: { media: Media; locale: string }) {
  const title = titleOf(media, locale);
  const year = media.seasonYear;
  const score = media.averageScore ? (media.averageScore / 10).toFixed(1) : null;
  const cover = coverOf(media);

  return (
    <div className="group relative flex min-w-0 flex-col gap-1.5">
      <Link href={`/anime/${media.id}`} className="absolute inset-0 z-0 rounded-xl" aria-label={title} />
      <div
        className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card transition-transform duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_16px_40px_rgba(0,0,0,0.45)]"
        style={media.coverImage.color ? { backgroundColor: media.coverImage.color } : undefined}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={cover}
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
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-accent text-white">▶</span>
        </div>
        {media.isAdult && (
          <span className="absolute top-1.5 end-1.5 rounded-md bg-red-500 px-1.5 py-0.5 text-[11px] font-bold text-white">
            18+
          </span>
        )}
        <CardFav id={media.id} title={title} cover={cover} />
      </div>
      <span className="clamp-2 text-sm font-medium leading-snug">{title}</span>
      <span className="text-xs text-muted">{[media.format, year].filter(Boolean).join(' · ')}</span>
    </div>
  );
}