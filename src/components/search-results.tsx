'use client';

import { useState, type ReactNode } from 'react';
import { BookOpen, SlidersHorizontal, Tv, Users } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import type { MangaMedia, StaffSearchItem } from '@/lib/anilist';
import { MangaCard } from './manga-card';

export function SearchResults({
  query = '',
  animeCount,
  animeGrid,
  mangaList,
  peopleList = [],
  adultEnabled
}: {
  query?: string;
  animeCount: number;
  animeGrid: ReactNode;
  mangaList: MangaMedia[];
  peopleList?: StaffSearchItem[];
  adultEnabled: boolean;
}) {
  const locale = useLocale();
  const tAl = useTranslations('anilistSync');
  const tSearch = useTranslations('search');

  const peopleLabel = locale.startsWith('pt')
    ? 'Pessoas & Dubladores'
    : locale.startsWith('es')
      ? 'Personas y Actores'
      : 'People & Cast';

  const refineLabel = locale.startsWith('pt')
    ? 'Filtrar no Explorar:'
    : locale.startsWith('es')
      ? 'Filtrar en Explorar:'
      : 'Filter in Explore:';

  const [tab, setTab] = useState<'anime' | 'manga' | 'people'>(
    animeCount > 0 ? 'anime' : mangaList.length > 0 ? 'manga' : peopleList.length > 0 ? 'people' : 'anime'
  );

  const encodedQ = query.trim() ? `&q=${encodeURIComponent(query.trim())}` : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        {/* Unified Anime / Manga / People Search Segmented Bar */}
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

          {peopleList.length > 0 && (
            <button
              type="button"
              data-active={tab === 'people'}
              onClick={() => setTab('people')}
              className="loft-seg-item"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>{peopleLabel}</span>
              <span className="font-mono text-xs tabular-nums opacity-80">· {peopleList.length}</span>
            </button>
          )}
        </div>

        {/* Quick cross-links into filtered Browse */}
        {query.trim() && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-muted">
            <span className="inline-flex items-center gap-1 font-medium">
              <SlidersHorizontal className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
              {refineLabel}
            </span>
            <Link
              href={`/browse?audio=dub&dubLang=pt${encodedQ}`}
              className="rounded-lg border border-line/20 bg-surface/80 px-2.5 py-1 font-semibold text-text transition-colors hover:border-accent-hi/60 hover:text-accent-hi"
            >
              Dublado PT-BR
            </Link>
            <Link
              href={`/browse?audio=dub&dubLang=en${encodedQ}`}
              className="rounded-lg border border-line/20 bg-surface/80 px-2.5 py-1 font-semibold text-text transition-colors hover:border-accent-hi/60 hover:text-accent-hi"
            >
              Dublado EN
            </Link>
            <Link
              href={`/browse?audio=dub&dubLang=es${encodedQ}`}
              className="rounded-lg border border-line/20 bg-surface/80 px-2.5 py-1 font-semibold text-text transition-colors hover:border-accent-hi/60 hover:text-accent-hi"
            >
              Dublado ES
            </Link>
          </div>
        )}
      </div>

      {tab === 'anime' ? (
        animeCount > 0 ? (
          animeGrid
        ) : (
          <div className="py-16 text-center text-muted">{tSearch('noResults')}</div>
        )
      ) : tab === 'manga' ? (
        mangaList.length ? (
          <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {mangaList.map((m) => (
              <MangaCard key={m.id} media={m} adultEnabled={adultEnabled} />
            ))}
          </div>
        ) : (
          <div className="py-16 text-center text-muted">{tSearch('noResults')}</div>
        )
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {peopleList.map((p) => (
            <Link
              key={p.id}
              href={`/people/${p.id}`}
              data-nav-card="true"
              className="group flex flex-col overflow-hidden rounded-2xl border border-line/15 bg-surface/80 transition-all hover:border-accent-hi/50 hover:bg-raised/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
            >
              <div className="relative aspect-[3/4] w-full overflow-hidden bg-card">
                {p.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={p.image}
                    alt={p.name}
                    loading="lazy"
                    className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="grid h-full w-full place-items-center text-muted">
                    <Users className="h-8 w-8 opacity-50" aria-hidden="true" />
                  </div>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-0.5 p-3">
                <p className="line-clamp-1 font-display text-sm font-semibold text-text group-hover:text-accent-hi">
                  {p.name}
                </p>
                {p.nativeName && (
                  <p className="line-clamp-1 text-[11px] text-muted">{p.nativeName}</p>
                )}
                {p.primaryOccupations.length > 0 && (
                  <p className="mt-1 line-clamp-1 text-[11px] font-medium text-accent-hi/90">
                    {p.primaryOccupations.join(' · ')}
                  </p>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
