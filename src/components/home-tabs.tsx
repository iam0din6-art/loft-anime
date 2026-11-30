'use client';

import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CalendarClock, Flame, Film, LayoutGrid, Radio, Trophy } from 'lucide-react';

type TabId = 'all' | 'trending' | 'airing' | 'movies' | 'top10' | 'upcoming';

export function HomeTabs({
  labels,
  continueSection,
  trendingSection,
  seasonSection,
  airingSection,
  top10Section,
  moviesSection,
  upcomingSection,
  genreSection
}: {
  labels: Record<TabId, string>;
  continueSection: React.ReactNode;
  trendingSection: React.ReactNode;
  seasonSection: React.ReactNode;
  airingSection: React.ReactNode;
  top10Section: React.ReactNode;
  moviesSection: React.ReactNode;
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
    { id: 'upcoming', Icon: CalendarClock }
  ];

  return (
    <>
      <div className="wrap mt-6">
        <div className="rounded-2xl border border-line/20 bg-surface/80 p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.28)] backdrop-blur-xl">
          <div
            role="tablist"
            aria-label="Streaming categories"
            className="no-scrollbar flex items-center gap-1 overflow-x-auto"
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
                  className={`relative inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                    active ? 'text-white' : 'text-muted hover:text-text'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="home-tab-pill"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0.1 }
                          : { type: 'spring', stiffness: 380, damping: 32 }
                      }
                      className="absolute inset-0 rounded-xl bg-accent shadow-[0_4px_16px_rgb(var(--c-accent)/0.4)]"
                    />
                  )}
                  <Icon className="relative z-10 h-4 w-4" aria-hidden="true" />
                  <span className="relative z-10">{labels[id]}</span>
                </button>
              );
            })}
          </div>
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
          {trendingSection}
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
