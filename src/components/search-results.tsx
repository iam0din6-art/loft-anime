'use client';

import { useState, type ReactNode } from 'react';
import { BookOpen, Tv } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import type { MangaMedia } from '@/lib/anilist';
import { CoverImage } from './cover-image';

export function SearchResults({
  animeCount,
  animeGrid,
  mangaList,
  adultEnabled
}: {
  animeCount: number;
  animeGrid: ReactNode;
  mangaList: MangaMedia[];
  adultEnabled: boolean;
}) {
  const tAl = useTranslations('anilistSync');
  const tManga = useTranslations('manga');
  const tSearch = useTranslations('search');

  const [tab, setTab] = useState<'anime' | 'manga'>(
    animeCount === 0 && mangaList.length > 0 ? 'manga' : 'anime'
  );

  return (
    <div className="space-y-6">
      {/* Unified Anime / Manga Search Segmented Bar */}
      <div className="inline-flex items-center gap-1 rounded-2xl border border-line/20 bg-surface/80 p-1">
        <button
          type="button"
          onClick={() => setTab('anime')}
          className={`inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
            tab === 'anime' ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-text'
          }`}
        >
          <Tv className="h-4 w-4" aria-hidden="true" />
          <span>{tAl('animeTab')}</span>
          <span className={`text-xs tabular-nums ${tab === 'anime' ? 'text-white/85' : 'text-muted'}`}>
            · {animeCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab('manga')}
          className={`inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
            tab === 'manga' ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-text'
          }`}
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>{tAl('mangaTab')}</span>
          <span className={`text-xs tabular-nums ${tab === 'manga' ? 'text-white/85' : 'text-muted'}`}>
            · {mangaList.length}
          </span>
        </button>
      </div>

      {tab === 'anime' ? (
        animeCount > 0 ? (
          animeGrid
        ) : (
          <div className="py-16 text-center text-muted">{tSearch('noResults')}</div>
        )
      ) : mangaList.length ? (
        <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {mangaList.map((m) => {
            const title = m.title.english || m.title.romaji || m.title.native || 'Untitled';
            const cover = m.coverImage?.extraLarge || m.coverImage?.large || m.bannerImage || '';
            return (
              <Link
                key={m.id}
                href={`/manga/${m.id}`}
                data-nav-card="true"
                className="group relative flex flex-col overflow-hidden rounded-xl border border-line/20 bg-card transition-all duration-200 hover:-translate-y-1 hover:border-accent-hi/70 hover:bg-raised hover:shadow-[0_14px_34px_rgba(0,0,0,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
              >
                <div className="loft-card-cap relative aspect-[2/3] w-full overflow-hidden bg-surface">
                  <CoverImage
                    src={cover}
                    fallbackSrc={m.coverImage?.large || m.bannerImage}
                    preferHighRes={false}
                    alt={title}
                    fallbackTitle={title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                  />
                  {adultEnabled && m.isAdult && (
                    <span className="absolute bottom-2 start-2 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                      18+
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col justify-between p-2.5">
                  <h3 className="clamp-2 text-[13px] font-semibold leading-snug text-text transition-colors group-hover:text-accent-hi">
                    {title}
                  </h3>
                  <p className="mt-1 truncate font-mono text-[11px] tabular-nums text-muted">
                    {[
                      m.countryOfOrigin === 'KR'
                        ? 'Manhwa'
                        : m.countryOfOrigin === 'CN'
                          ? 'Manhua'
                          : tManga('formatManga'),
                      m.startDate?.year ? String(m.startDate.year) : null,
                      m.chapters ? `${m.chapters} cap.` : null
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="py-16 text-center text-muted">{tSearch('noResults')}</div>
      )}
    </div>
  );
}
