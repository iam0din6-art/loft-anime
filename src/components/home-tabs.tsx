'use client';

import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { BookOpen, CalendarClock, Flame, Film, History, LayoutGrid, Radio, Search, Trophy } from 'lucide-react';

type TabId = 'all' | 'trending' | 'airing' | 'movies' | 'manga' | 'top10' | 'classics' | 'upcoming';

export function HomeTabs({
  labels,
  continueSection,
  continueReadingSection,
  curatedSection,
  moodSection,
  trendingSection,
  seasonSection,
  airingSection,
  mangaSection,
  studiosSection,
  top10Section,
  moviesSection,
  spotlightSection,
  classicsSection,
  upcomingSection,
  genreSection
}: {
  labels: Record<TabId, string>;
  continueSection: React.ReactNode;
  continueReadingSection?: React.ReactNode;
  curatedSection?: React.ReactNode;
  moodSection?: React.ReactNode;
  trendingSection: React.ReactNode;
  seasonSection: React.ReactNode;
  airingSection: React.ReactNode;
  mangaSection?: React.ReactNode;
  studiosSection?: React.ReactNode;
  top10Section: React.ReactNode;
  moviesSection: React.ReactNode;
  spotlightSection?: React.ReactNode;
  classicsSection: React.ReactNode;
  upcomingSection: React.ReactNode;
  genreSection: React.ReactNode;
}) {
  const [tab, setTab] = useState<TabId>('all');
  const prefersReducedMotion = useReducedMotion();

  const tabs: { id: TabId; Icon: typeof LayoutGrid }[] = [
    { id: 'all', Icon: LayoutGrid },
    { id: 'trending', Icon: Flame },
    { id: 'airing', Icon: Radio },
    { id: 'movies', Icon: Film },
    { id: 'manga', Icon: BookOpen },
    { id: 'top10', Icon: Trophy },
    { id: 'classics', Icon: History },
    { id: 'upcoming', Icon: CalendarClock }
  ];

  return (
    <>
      <div className="wrap mt-6">
        <div className="flex items-center justify-between gap-4 border-b border-line/15">
          <div
            role="tablist"
            aria-label="Streaming categories"
            className="no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto pb-px"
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
                  className={`relative inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                    active ? 'text-text' : 'text-muted hover:text-text'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-accent-hi' : 'opacity-75'}`} aria-hidden="true" />
                  <span>{labels[id]}</span>
                  {active && (
                    <motion.span
                      layoutId="home-tab-underline"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0.1 }
                          : { type: 'spring', stiffness: 400, damping: 34 }
                      }
                      className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-full bg-accent-hi shadow-[0_0_12px_rgb(var(--c-accent-hi)/0.55)]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('loft:open-command'))}
            className="loft-btn loft-btn-secondary loft-btn-sm mb-1.5 hidden shrink-0 lg:inline-flex"
          >
            <Search className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
            <span className="font-mono text-[11px] tracking-wide">Ctrl+K</span>
          </button>
        </div>
      </div>

      {tab === 'all' && (
        <>
          {continueSection}
          {continueReadingSection}
          {curatedSection}
          {moodSection}
          {trendingSection}
          {seasonSection}
          {airingSection}
          {mangaSection}
          {spotlightSection}
          {top10Section}
          {moviesSection}
          {studiosSection}
          {classicsSection}
          {upcomingSection}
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
          {studiosSection}
          {genreSection}
        </>
      )}

      {tab === 'manga' && (
        <>
          {continueReadingSection}
          {mangaSection}
          {genreSection}
        </>
      )}

      {tab === 'top10' && (
        <>
          {top10Section}
          {classicsSection}
          {studiosSection}
        </>
      )}

      {tab === 'classics' && (
        <>
          {classicsSection}
          {top10Section}
        </>
      )}

      {tab === 'upcoming' && (
        <>
          {upcomingSection}
          {seasonSection}
        </>
      )}
    </>
  );
}
