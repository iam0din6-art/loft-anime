'use client';

import { BookOpen } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { type MangaMedia } from '@/lib/anilist';
import { coverOf } from '@/lib/anilist-helpers';
import { ContentRatingBadge } from './content-rating-badge';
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
  const locale = useLocale();
  const title = media.title.english || media.title.romaji || media.title.native || 'Untitled';
  const cover = coverOf(media);
  const score = media.averageScore ? (media.averageScore / 10).toFixed(1) : null;
  const originLabel =
    media.countryOfOrigin === 'KR'
      ? 'Manhwa'
      : media.countryOfOrigin === 'CN'
        ? 'Manhua'
        : t('formatManga');

  const metaItems = [
    originLabel,
    media.startDate?.year ? String(media.startDate.year) : null,
    media.chapters ? t('chapterCountShort', { n: media.chapters }) : null
  ].filter(Boolean);

  return (
    <Link
      href={`/manga/${media.id}${hrefSuffix}`}
      data-nav-card="true"
      className="group relative flex min-w-0 flex-col gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi focus-visible:ring-offset-2 focus-visible:ring-offset-bg md:rounded-2xl"
    >
      <div
        className="loft-card-cap relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-line/15 bg-card shadow-[0_8px_24px_rgba(0,0,0,0.24)] transition-all duration-300 group-hover:-translate-y-1 group-hover:border-accent-hi/70 group-focus-within:-translate-y-1 group-hover:shadow-[0_18px_40px_var(--card-aura,rgb(var(--c-accent)/0.25))] md:rounded-2xl"
        style={
          media.coverImage?.color
            ? ({
                backgroundColor: media.coverImage.color,
                '--card-aura': `${media.coverImage.color}4d`
              } as React.CSSProperties)
            : undefined
        }
      >
        <CoverImage
          src={cover}
          fallbackSrc={media.coverImage?.large || media.bannerImage}
          animeId={media.id}
          mediaType="manga"
          isAdult={media.isAdult}
          alt={title}
          fallbackTitle={title}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />

        {media.isAdult ? (
          adultEnabled && (
            <ContentRatingBadge
              isAdult={media.isAdult}
              genres={media.genres}
              tags={media.tags}
              locale={locale}
              size="xs"
              className="pointer-events-none absolute start-2 top-2 z-10"
            />
          )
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

        <div className="pointer-events-none absolute inset-0 z-10 hidden items-center justify-center bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100 md:flex">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-accent text-white shadow-[0_8px_28px_rgb(var(--c-accent)/0.6)] transition-transform duration-300 group-hover:scale-105">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </span>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-0.5">
        <h3 className="clamp-2 text-[13px] font-semibold leading-snug text-text transition-colors group-hover:text-accent-hi md:text-sm">
          {title}
        </h3>
        <p className="flex items-center gap-1 truncate font-mono text-[11px] font-medium tabular-nums text-muted md:text-xs">
          <span className="truncate">{metaItems.join(' · ')}</span>
          {score && (
            <>
              {metaItems.length > 0 && <span aria-hidden="true">·</span>}
              <span className="shrink-0 font-semibold text-amber-400">★ {score}</span>
            </>
          )}
        </p>
      </div>
    </Link>
  );
}
