'use client';

import { useMemo, useState } from 'react';
import { Film, Info, ListVideo, Play } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useAuth } from './auth-provider';

type DetailTab = 'episodes' | 'overview' | 'more';

const CHUNK_SIZE = 40;

export interface EpisodeMeta {
  title: string | null;
  thumbnail: string | null;
}

export function AnimeDetailTabs({
  animeId,
  totalEpisodes,
  episodeMeta,
  hasOverview,
  hasMoreLikeThis,
  overviewSection,
  moreLikeThisSection
}: {
  animeId: number;
  totalEpisodes: number | null;
  episodeMeta?: EpisodeMeta[];
  hasOverview: boolean;
  hasMoreLikeThis: boolean;
  overviewSection: React.ReactNode;
  moreLikeThisSection: React.ReactNode;
}) {
  const tt = useTranslations('tabs');
  const td = useTranslations('detail');
  const tp = useTranslations('player');
  const { continueMap } = useAuth();

  const savedEntry = continueMap[animeId];
  const hasMultipleEps = Boolean(totalEpisodes && totalEpisodes > 1);
  const cappedEps = Math.min(totalEpisodes ?? 0, 200);

  const [tab, setTab] = useState<DetailTab>(
    hasMultipleEps ? 'episodes' : hasOverview ? 'overview' : 'more'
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
    { id: 'overview', label: tt('overview'), Icon: Info, show: hasOverview },
    { id: 'more', label: tt('moreLikeThis'), Icon: Film, show: hasMoreLikeThis }
  ];

  const visibleTabs = tabs.filter((item) => item.show);
  if (!visibleTabs.length) return null;

  return (
    <section className="mt-8 space-y-6">
      {/* Resume watching callout + Crunchyroll-style underlined tab bar */}
      <div className="flex flex-col gap-4 border-b border-line/15 sm:flex-row sm:items-center sm:justify-between">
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
                className={`relative inline-flex min-h-[46px] shrink-0 items-center gap-2 whitespace-nowrap px-4 py-2.5 text-sm font-semibold transition-colors ${
                  active ? 'text-text' : 'text-muted hover:text-text'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-accent-hi' : ''}`} aria-hidden="true" />
                <span>{label}</span>
                {id === 'episodes' && totalEpisodes && (
                  <span className="rounded-md bg-raised px-1.5 py-0.5 text-[11px] tabular-nums text-muted">
                    {totalEpisodes}
                  </span>
                )}
                {active && (
                  <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-accent-hi" />
                )}
              </button>
            );
          })}
        </div>

        {savedEntry && (
          <Link
            href={`/watch/${animeId}?ep=${savedEntry.ep}`}
            className="mb-2 inline-flex min-h-[40px] items-center gap-2 self-start rounded-xl bg-accent/15 px-3.5 py-1.5 text-xs font-semibold text-accent-hi ring-1 ring-accent/30 transition-colors hover:bg-accent hover:text-white sm:mb-1 sm:self-auto"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>{tt('resumeEp', { ep: savedEntry.ep })}</span>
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {visibleEpisodes.map((n) => {
              const isCurrent = savedEntry?.ep === n;
              const meta = episodeMeta?.[n - 1];
              return (
                <Link
                  key={n}
                  href={`/watch/${animeId}?ep=${n}`}
                  className={`group flex min-h-[60px] items-center gap-3 overflow-hidden rounded-xl border p-2.5 transition-all ${
                    isCurrent
                      ? 'border-accent-hi bg-accent/15 text-text shadow-sm'
                      : 'border-line/20 bg-surface/80 text-muted hover:border-accent-hi hover:bg-raised hover:text-text'
                  }`}
                >
                  {meta?.thumbnail ? (
                    <div className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-card">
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
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-accent-hi">
                      {tp('episode')} {n}
                    </span>
                    {meta?.title && (
                      <span className="mt-0.5 block truncate text-xs font-medium text-text">
                        {meta.title}
                      </span>
                    )}
                  </div>
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors ${
                      isCurrent
                        ? 'bg-accent text-white'
                        : 'bg-raised text-muted group-hover:bg-accent group-hover:text-white'
                    }`}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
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

      {tab === 'overview' && hasOverview && <div>{overviewSection}</div>}

      {tab === 'more' && hasMoreLikeThis && <div>{moreLikeThisSection}</div>}
    </section>
  );
}
