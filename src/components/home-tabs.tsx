'use client';

import { useState } from 'react';
import { Flame, Film, LayoutGrid, Radio, Trophy } from 'lucide-react';

type TabId = 'all' | 'trending' | 'airing' | 'movies' | 'top10';

export function HomeTabs({
  labels,
  continueSection,
  trendingSection,
  seasonSection,
  airingSection,
  top10Section,
  moviesSection,
  genreSection
}: {
  labels: Record<TabId, string>;
  continueSection: React.ReactNode;
  trendingSection: React.ReactNode;
  seasonSection: React.ReactNode;
  airingSection: React.ReactNode;
  top10Section: React.ReactNode;
  moviesSection: React.ReactNode;
  genreSection: React.ReactNode;
}) {
  const [tab, setTab] = useState<TabId>('all');

  const tabs: { id: TabId; Icon: typeof LayoutGrid }[] = [
    { id: 'all', Icon: LayoutGrid },
    { id: 'trending', Icon: Flame },
    { id: 'airing', Icon: Radio },
    { id: 'movies', Icon: Film },
    { id: 'top10', Icon: Trophy }
  ];

  return (
    <>
      <div className="wrap mt-6">
        <div
          role="tablist"
          aria-label="Streaming categories"
          className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1"
        >
          {tabs.map(({ id, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(id)}
                className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-accent text-white shadow-md'
                    : 'border border-line/15 bg-surface/80 text-muted hover:bg-raised hover:text-text'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{labels[id]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'all' && (
        <>
          {continueSection}
          {trendingSection}
          {seasonSection}
          {airingSection}
          {top10Section}
          {moviesSection}
          {genreSection}
        </>
      )}

      {tab === 'trending' && (
        <>
          {trendingSection}
          {seasonSection}
          {genreSection}
        </>
      )}

      {tab === 'airing' && (
        <>
          {continueSection}
          {airingSection}
          {seasonSection}
        </>
      )}

      {tab === 'movies' && (
        <>
          {moviesSection}
          {genreSection}
        </>
      )}

      {tab === 'top10' && (
        <>
          {top10Section}
          {trendingSection}
        </>
      )}
    </>
  );
}
