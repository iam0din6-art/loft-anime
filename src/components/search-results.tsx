'use client';

import { useState, type ReactNode } from 'react';
import { BookOpen, Tv } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { MangaMedia } from '@/lib/anilist';
import { MangaCard } from './manga-card';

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
          {mangaList.map((m) => (
            <MangaCard key={m.id} media={m} adultEnabled={adultEnabled} />
          ))}
        </div>
      ) : (
        <div className="py-16 text-center text-muted">{tSearch('noResults')}</div>
      )}
    </div>
  );
}
