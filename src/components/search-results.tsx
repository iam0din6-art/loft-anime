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
      <div className="loft-seg">
        <button
          type="button"
          data-active={tab === 'anime'}
          onClick={() => setTab('anime')}
          className="loft-seg-item"
        >
          <Tv className="h-4 w-4" aria-hidden="true" />
          <span>{tAl('animeTab')}</span>
          <span className="font-mono text-xs tabular-nums opacity-80">· {animeCount}</span>
        </button>

        <button
          type="button"
          data-active={tab === 'manga'}
          onClick={() => setTab('manga')}
          className="loft-seg-item"
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>{tAl('mangaTab')}</span>
          <span className="font-mono text-xs tabular-nums opacity-80">· {mangaList.length}</span>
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
