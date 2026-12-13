'use client';

import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CalendarClock, Flame, Film, History, LayoutGrid, Radio, Trophy } from 'lucide-react';

type TabId = 'all' | 'trending' | 'airing' | 'movies' | 'top10' | 'classics' | 'upcoming';

export function HomeTabs({
  labels,
  continueSection,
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
    { id: 'top10', Icon: Trophy },
    { id: 'classics', Icon: History },
    { id: 'upcoming', Icon: CalendarClock }
  ];

  return (
    <>
      <div className="wrap mt-5">
        <div
          role="tablist"
          aria-label="Streaming categories"
          className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-line/15 pb-1"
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
                className={`relative inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                  active ? 'text-text' : 'text-muted hover:text-text'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-accent-hi' : ''}`} aria-hidden="true" />
                <span>{labels[id]}</span>
                {active && (
                  <motion.span
                    layoutId="home-tab-underline"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0.1 }
                        : { type: 'spring', stiffness: 380, damping: 32 }
                    }
                    className="absolute inset-x-2 -bottom-1 h-0.5 rounded-full bg-accent-hi"
                  />
                )}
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
          {mangaSection}
          {studiosSection}
          {top10Section}
          {moviesSection}
          {spotlightSection}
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
          {genreSection}
        </>
      )}

      {tab === 'top10' && (
        <>
          {top10Section}
          {classicsSection}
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
