'use client';

import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Film, GitBranch, Info, ListVideo, Play } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { ANILIST_STATUSES, useAuth } from './auth-provider';
import type { EpisodeMetaItem } from '@/lib/episodes';

type DetailTab = 'episodes' | 'franchise' | 'overview' | 'more';

const CHUNK_SIZE = 40;

export function AnimeDetailTabs({
  animeId,
  totalEpisodes,
  episodeMetaMap,
  hasOverview,
  hasFranchise = false,
  hasMoreLikeThis,
  overviewSection,
  franchiseSection,
  moreLikeThisSection
}: {
  animeId: number;
  totalEpisodes: number | null;
  episodeMetaMap?: Record<number, EpisodeMetaItem>;
  hasOverview: boolean;
  hasFranchise?: boolean;
  hasMoreLikeThis: boolean;
  overviewSection: React.ReactNode;
  franchiseSection?: React.ReactNode;
  moreLikeThisSection: React.ReactNode;
}) {
  const tt = useTranslations('tabs');
  const td = useTranslations('detail');
  const tp = useTranslations('player');
  const { continueMap, anilistLists } = useAuth();
  const prefersReducedMotion = useReducedMotion();

  const savedEntry = continueMap[animeId];
  const anilistProgress = useMemo(() => {
    let maxEp = 0;
    for (const st of ANILIST_STATUSES) {
      const hit = anilistLists[st]?.find((e) => e.mediaId === animeId);
      if (hit && typeof hit.progress === 'number') {
        maxEp = Math.max(maxEp, hit.progress);
      }
    }
    return maxEp;
  }, [anilistLists, animeId]);

  const watchedUpTo = Math.max(savedEntry?.ep ?? 0, anilistProgress);
  const hasMultipleEps = Boolean(totalEpisodes && totalEpisodes > 1);
  const cappedEps = Math.min(totalEpisodes ?? 0, 200);

  const [tab, setTab] = useState<DetailTab>(
    hasMultipleEps ? 'episodes' : hasOverview ? 'overview' : hasFranchise ? 'franchise' : 'more'
  );
  const [chunkIdx, setChunkIdx] = useState(0);

  const chunks = useMemo(() => {
    if (cappedEps <= CHUNK_SIZE) return [];
    const list: { label: string; start: number; end: number }[] = [];
    for (let start = 1; start <= cappedEps; start += CHUNK_SIZE) {
      const end = Math.min(cappedEps, start + CHUNK_SIZE - 1);
      list.push({ label: `${start}–${end}`, start, end });
    }
    return list;
  }, [cappedEps]);

  const activeChunk = chunks[chunkIdx] ?? { start: 1, end: cappedEps };
  const visibleEpisodes = useMemo(() => {
    if (!hasMultipleEps) return [];
    const arr: number[] = [];
    for (let n = activeChunk.start; n <= activeChunk.end; n++) {
      arr.push(n);
    }
    return arr;
  }, [hasMultipleEps, activeChunk.start, activeChunk.end]);

  const tabs: { id: DetailTab; label: string; Icon: typeof ListVideo; show: boolean }[] = [
    { id: 'episodes', label: tt('episodes'), Icon: ListVideo, show: hasMultipleEps },
    { id: 'franchise', label: td('watchOrder'), Icon: GitBranch, show: hasFranchise },
    { id: 'overview', label: tt('overview'), Icon: Info, show: hasOverview },
    { id: 'more', label: tt('moreLikeThis'), Icon: Film, show: hasMoreLikeThis }
  ];

  const visibleTabs = tabs.filter((item) => item.show);
  if (!visibleTabs.length) return null;

  return (
    <section className="mt-8 space-y-6">
      <div className="flex flex-col gap-3 border-b border-line/15 pb-1 sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label={tt('overview')} className="no-scrollbar flex items-center gap-1 overflow-x-auto">
          {visibleTabs.map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(id)}
                className={`relative inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                  active ? 'text-text' : 'text-muted hover:text-text'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-accent-hi' : ''}`} aria-hidden="true" />
                <span>{label}</span>
                {id === 'episodes' && totalEpisodes && (
                  <span className="text-xs tabular-nums text-muted">· {totalEpisodes}</span>
                )}
                {active && (
                  <motion.span
                    layoutId="detail-tab-underline"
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

        {(savedEntry || anilistProgress > 0) && (
          <Link
            href={`/watch/${animeId}?ep=${savedEntry?.ep || anilistProgress}`}
            className="inline-flex min-h-[38px] items-center gap-2 self-start rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent-hi sm:self-auto"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>{tt('resumeEp', { ep: savedEntry?.ep || anilistProgress })}</span>
          </Link>
        )}
      </div>

      {tab === 'episodes' && hasMultipleEps && (
        <div className="space-y-4">
          {chunks.length > 0 && (
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
              {chunks.map((c, idx) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => setChunkIdx(idx)}
                  className={`min-h-[38px] shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                    chunkIdx === idx
                      ? 'bg-accent text-white shadow-sm'
                      : 'border border-line/20 bg-surface text-muted hover:bg-raised hover:text-text'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleEpisodes.map((n) => {
              const isCurrent = watchedUpTo === n;
              const isWatched = watchedUpTo > 0 && n <= watchedUpTo;
              const meta = episodeMetaMap?.[n];
              return (
                <Link
                  key={n}
                  href={`/watch/${animeId}?ep=${n}`}
                  data-nav-card="true"
                  className={`group flex min-h-[72px] items-center gap-3 overflow-hidden rounded-xl border p-2.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${
                    isCurrent
                      ? 'border-accent-hi bg-accent/15 text-text shadow-sm'
                      : isWatched
                        ? 'border-line/15 bg-surface/50 text-muted/80 hover:border-accent-hi hover:bg-raised hover:text-text'
                        : 'border-line/20 bg-surface/80 text-muted hover:border-accent-hi hover:bg-raised hover:text-text'
                  }`}
                >
                  {meta?.thumbnail ? (
                    <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-card">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={meta.thumbnail}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-accent-hi">
                      <span>
                        {tp('episode')} {n}
                      </span>
                      {meta?.length && (
                        <span className="tabular-nums text-muted">· {meta.length}m</span>
                      )}
                      {isWatched && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-400">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          <span>{td('watched')}</span>
                        </span>
                      )}
                    </div>
                    {meta?.title && (
                      <span className="mt-0.5 block truncate text-xs font-semibold text-text">
                        {meta.title}
                      </span>
                    )}
                    {meta?.overview && (
                      <span className="mt-0.5 line-clamp-1 text-[11px] text-muted">
                        {meta.overview}
                      </span>
                    )}
                  </div>
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors ${
                      isCurrent
                        ? 'bg-accent text-white'
                        : isWatched
                          ? 'bg-emerald-500/20 text-emerald-400 group-hover:bg-accent group-hover:text-white'
                          : 'bg-raised text-muted group-hover:bg-accent group-hover:text-white'
                    }`}
                  >
                    {isWatched && !isCurrent ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    )}
                  </span>
                </Link>
              );
            })}
          </div>

          {totalEpisodes && totalEpisodes > 200 && (
            <p className="text-xs text-muted">{td('episodesLimit')}</p>
          )}
        </div>
      )}

      {tab === 'franchise' && hasFranchise && <div>{franchiseSection}</div>}

      {tab === 'overview' && hasOverview && <div>{overviewSection}</div>}

      {tab === 'more' && hasMoreLikeThis && <div>{moreLikeThisSection}</div>}
    </section>
  );
}
