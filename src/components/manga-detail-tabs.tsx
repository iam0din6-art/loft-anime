'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, GitBranch, Sparkles, Users } from 'lucide-react';
import { useLocale } from 'next-intl';

export type MangaDetailTabId = 'chapters' | 'similar' | 'relations' | 'authors';

const HASH_TO_TAB: Record<string, MangaDetailTabId> = {
  chapters: 'chapters',
  capitulos: 'chapters',
  similar: 'similar',
  recommendations: 'similar',
  semelhantes: 'similar',
  relations: 'relations',
  relacionados: 'relations',
  authors: 'authors',
  autores: 'authors'
};

export function MangaDetailTabs({
  mangaTitle,
  hasSimilar,
  similarCount = 0,
  hasRelations,
  relationsCount = 0,
  hasAuthors,
  authorsCount = 0,
  chaptersSection,
  similarSection,
  relationsSection,
  authorsSection
}: {
  mangaTitle: string;
  hasSimilar: boolean;
  similarCount?: number;
  hasRelations: boolean;
  relationsCount?: number;
  hasAuthors: boolean;
  authorsCount?: number;
  chaptersSection: React.ReactNode;
  similarSection?: React.ReactNode;
  relationsSection?: React.ReactNode;
  authorsSection?: React.ReactNode;
}) {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');

  const tabs = useMemo(() => {
    const list: Array<{
      id: MangaDetailTabId;
      label: string;
      count?: number;
      Icon: typeof BookOpen;
    }> = [
      {
        id: 'chapters',
        label: isPt ? 'Capítulos' : isEs ? 'Capítulos' : 'Chapters',
        Icon: BookOpen
      }
    ];
    if (hasSimilar) {
      list.push({
        id: 'similar',
        label: isPt ? 'Títulos semelhantes' : isEs ? 'Títulos similares' : 'Similar titles',
        count: similarCount > 0 ? Math.min(12, similarCount) : undefined,
        Icon: Sparkles
      });
    }
    if (hasRelations) {
      list.push({
        id: 'relations',
        label: isPt ? 'Relacionados' : isEs ? 'Relacionados' : 'Related',
        count: relationsCount || undefined,
        Icon: GitBranch
      });
    }
    if (hasAuthors) {
      list.push({
        id: 'authors',
        label: isPt ? 'Autor & Obras' : isEs ? 'Autor y obras' : 'Author & Works',
        count: authorsCount || undefined,
        Icon: Users
      });
    }
    return list;
  }, [hasSimilar, similarCount, hasRelations, relationsCount, hasAuthors, authorsCount, isPt, isEs]);

  const [activeTab, setActiveTab] = useState<MangaDetailTabId>('chapters');
  const tabsAnchorRef = useRef<HTMLDivElement>(null);

  const selectTab = useCallback(
    (tabId: MangaDetailTabId, shouldScroll = false) => {
      if (!tabs.some((t) => t.id === tabId)) return;
      setActiveTab(tabId);
      try {
        window.history.replaceState(null, '', `#${tabId}`);
      } catch {
        // ignore history error
      }
      if (shouldScroll && tabsAnchorRef.current) {
        const y = tabsAnchorRef.current.getBoundingClientRect().top + window.scrollY - 88;
        window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      }
    },
    [tabs]
  );

  useEffect(() => {
    function applyHash(shouldScroll: boolean) {
      const raw = (window.location.hash || '').replace(/^#/, '').toLowerCase();
      const mapped = HASH_TO_TAB[raw];
      if (mapped && tabs.some((t) => t.id === mapped)) {
        setActiveTab(mapped);
        if (shouldScroll && tabsAnchorRef.current) {
          const y = tabsAnchorRef.current.getBoundingClientRect().top + window.scrollY - 88;
          window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
        }
      }
    }
    applyHash(false);
    const onHash = () => applyHash(true);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [tabs]);

  return (
    <div className="min-w-0 space-y-6">
      <div
        ref={tabsAnchorRef}
        className="no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-text/[0.08]"
        role="tablist"
        aria-label={mangaTitle}
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => selectTab(tab.id)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi ${
                isActive
                  ? 'border-accent-hi text-accent-hi'
                  : 'border-transparent text-muted hover:text-text'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && tab.count > 0 && (
                <span className="font-mono text-[11px] font-medium tabular-nums text-muted">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === 'chapters' && <div className="space-y-8">{chaptersSection}</div>}

      {activeTab === 'similar' && hasSimilar && (
        <section id="similar" className="space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-text/[0.08] pb-3">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-tight text-text md:text-xl">
              <Sparkles className="h-5 w-5 text-accent-hi" aria-hidden="true" />
              <span>{isPt ? 'Títulos semelhantes' : isEs ? 'Títulos similares' : 'Similar titles'}</span>
              {similarCount > 0 && (
                <span className="font-mono text-sm font-medium tabular-nums text-muted">
                  {Math.min(12, similarCount)}
                </span>
              )}
            </h2>
          </div>
          {similarSection}
        </section>
      )}

      {activeTab === 'relations' && hasRelations && (
        <section id="relations" className="space-y-4">
          {relationsSection}
        </section>
      )}

      {activeTab === 'authors' && hasAuthors && (
        <section id="authors" className="space-y-8">
          {authorsSection}
        </section>
      )}
    </div>
  );
}
