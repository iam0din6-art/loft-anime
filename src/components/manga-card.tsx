'use client';

import { BookOpen } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { type MangaMedia } from '@/lib/anilist';
import { CoverImage } from './cover-image';

export function MangaCard({
  media,
  adultEnabled = false,
  hrefSuffix = ''
}: {
  media: MangaMedia;
  adultEnabled?: boolean;
  hrefSuffix?: string;
}) {
  const t = useTranslations('manga');
  const title = media.title.english || media.title.romaji || media.title.native || 'Untitled';
  const cover =
    media.coverImage?.extraLarge || media.coverImage?.large || media.bannerImage || '';
  const score = media.averageScore ? (media.averageScore / 10).toFixed(1) : null;
  const originLabel =
    media.countryOfOrigin === 'KR'
      ? 'Manhwa'
      : media.countryOfOrigin === 'CN'
        ? 'Manhua'
        : t('formatManga');

  return (
    <Link
      href={`/manga/${media.id}${hrefSuffix}`}
      data-nav-card="true"
      className="group relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-line/20 bg-card transition-all duration-200 hover:-translate-y-1 hover:border-accent-hi/70 hover:bg-raised hover:shadow-[0_14px_34px_rgba(0,0,0,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi md:rounded-2xl"
    >
      <div
        className="loft-card-cap relative aspect-[2/3] w-full overflow-hidden bg-surface"
        style={media.coverImage?.color ? { backgroundColor: media.coverImage.color } : undefined}
      >
        <CoverImage
          src={cover}
          fallbackSrc={media.coverImage?.large || media.bannerImage}
          animeId={media.id}
          mediaType="manga"
          alt={title}
          fallbackTitle={title}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
        />

        <div className="pointer-events-none absolute start-2 top-2 z-10 flex items-center gap-1">
          {score && (
            <span className="inline-flex items-center gap-0.5 rounded-md border border-white/15 bg-black/80 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-amber-400 shadow backdrop-blur-sm">
              ★ {score}
            </span>
          )}
          {adultEnabled && media.isAdult && (
            <span className="rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
              18+
            </span>
          )}
        </div>

        <div className="pointer-events-none absolute inset-0 hidden items-center justify-center bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100 md:flex">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-accent text-white shadow-[0_8px_28px_rgb(var(--c-accent)/0.6)] transition-transform duration-300 group-hover:scale-105">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-2.5">
        <h3 className="clamp-2 text-[13px] font-semibold leading-snug text-text transition-colors group-hover:text-accent-hi md:text-sm">
          {title}
        </h3>
        <p className="mt-1 truncate font-mono text-[11px] tabular-nums text-muted md:text-xs">
          {[
            originLabel,
            media.startDate?.year ? String(media.startDate.year) : null,
            media.chapters ? t('chapterCountShort', { n: media.chapters }) : null
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
    </Link>
  );
}
