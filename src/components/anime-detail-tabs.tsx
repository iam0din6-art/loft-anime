'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  HardDriveDownload,
  LayoutGrid,
  LayoutList,
  MoreVertical,
  Play,
  Search,
  Share2,
  Shield,
  ShieldAlert
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { listOfflineEpisodesForAnime } from '@/lib/offline-episodes';
import { countCanonEpisodes, hasFillerGuide, isFillerEpisode } from '@/lib/fillers';
import { ANILIST_STATUSES, type AniListStatus, useAuth } from './auth-provider';
import { EpisodeNotesPanel } from './episode-notes-panel';
import type { EpisodeMetaItem } from '@/lib/episodes';

const CHUNK_SIZE = 100;
const QUICK_STATUSES: AniListStatus[] = ['CURRENT', 'PLANNING', 'PAUSED', 'COMPLETED'];

function formatHoursMinutes(totalMins: number): string {
  const clean = Math.max(0, Math.round(totalMins));
  const h = Math.floor(clean / 60);
  const m = clean % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export function AnimeDetailTabs({
  animeId,
  animeTitle = '',
  totalEpisodes,
  durationMin = null,
  animeCover,
  animeBanner,
  nextEpLabel,
  episodeMetaMap,
  hasOverview,
  hasFranchise = false,
  hasMoreLikeThis,
  overviewSection,
  franchiseSection,
  moreLikeThisSection
}: {
  animeId: number;
  animeTitle?: string;
  totalEpisodes: number | null;
  durationMin?: number | null;
  animeCover?: string;
  animeBanner?: string | null;
  nextEpLabel?: string | null;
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
  const tAl = useTranslations('anilistSync');
  const {
    continueMap,
    anilistLists,
    saveContinue,
    syncAniListProgress,
    getAnimeStatus,
    setAnimeStatus
  } = useAuth();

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
  const activeStatus = getAnimeStatus(animeId);
  const maxMetaEp = useMemo(() => {
    if (!episodeMetaMap) return 0;
    let m = 0;
    for (const k of Object.keys(episodeMetaMap)) {
      const n = Number(k);
      if (Number.isFinite(n) && n > m) m = n;
    }
    return m;
  }, [episodeMetaMap]);
  const effectiveTotal = Math.max(totalEpisodes ?? 0, maxMetaEp, 0);
  const hasMultipleEps = effectiveTotal >= 1;
  const maxRenderEps = Math.min(effectiveTotal, 1500);

  const [epView, setEpView] = useState<'grid' | 'list'>('list');
  const [chunkIdx, setChunkIdx] = useState(0);
  const [epQuery, setEpQuery] = useState('');
  const [canonOnly, setCanonOnly] = useState(false);
  const [spoilerShield, setSpoilerShield] = useState(false);
  const [offlineEpSet, setOfflineEpSet] = useState<Set<number>>(new Set());
  const [openMenuEp, setOpenMenuEp] = useState<number | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const showFillerGuide = useMemo(() => hasFillerGuide(animeId), [animeId]);
  const canonCount = useMemo(
    () => (showFillerGuide ? countCanonEpisodes(animeId, maxRenderEps) : maxRenderEps),
    [showFillerGuide, animeId, maxRenderEps]
  );

  const avgEpMinutes = durationMin && durationMin > 0 ? durationMin : 24;
  const totalMarathonLabel = useMemo(
    () => (effectiveTotal > 0 ? formatHoursMinutes(effectiveTotal * avgEpMinutes) : ''),
    [effectiveTotal, avgEpMinutes]
  );
  const remainingEps = Math.max(0, effectiveTotal - watchedUpTo);
  const remainingMarathonLabel = useMemo(
    () => (watchedUpTo > 0 && remainingEps > 0 ? formatHoursMinutes(remainingEps * avgEpMinutes) : ''),
    [watchedUpTo, remainingEps, avgEpMinutes]
  );

  useEffect(() => {
    try {
      setSpoilerShield(localStorage.getItem('loft_spoiler_shield') === '1');
    } catch {
      // ignore storage errors
    }
    function onSpoilerEvent(e: Event) {
      const next = (e as CustomEvent<boolean>).detail;
      if (typeof next === 'boolean') setSpoilerShield(next);
    }
    window.addEventListener('loft:spoiler-shield', onSpoilerEvent);
    return () => window.removeEventListener('loft:spoiler-shield', onSpoilerEvent);
  }, []);

  useEffect(() => {
    let active = true;
    listOfflineEpisodesForAnime(animeId)
      .then((rows) => {
        if (!active) return;
        setOfflineEpSet(new Set(rows.filter((r) => r.hasVideo).map((r) => r.ep)));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [animeId]);

  useEffect(() => {
    if (openMenuEp === null) return;
    function onDocClick(e: MouseEvent) {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuEp(null);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpenMenuEp(null);
    }
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenuEp]);

  const chunks = useMemo(() => {
    if (maxRenderEps <= CHUNK_SIZE) return [];
    const list: { label: string; start: number; end: number }[] = [];
    for (let start = 1; start <= maxRenderEps; start += CHUNK_SIZE) {
      const end = Math.min(maxRenderEps, start + CHUNK_SIZE - 1);
      list.push({ label: `${start}–${end}`, start, end });
    }
    return list;
  }, [maxRenderEps]);

  const activeChunk = chunks[chunkIdx] ?? { start: 1, end: maxRenderEps };
  const visibleEpisodes = useMemo(() => {
    if (!hasMultipleEps) return [];
    const q = epQuery.trim().toLowerCase();
    if (q) {
      const matched: number[] = [];
      for (let n = 1; n <= maxRenderEps; n++) {
        if (canonOnly && isFillerEpisode(animeId, n)) continue;
        const metaTitle = episodeMetaMap?.[n]?.title?.toLowerCase() || '';
        if (String(n).includes(q) || (metaTitle && metaTitle.includes(q))) {
          matched.push(n);
          if (matched.length >= 120) break;
        }
      }
      return matched;
    }
    const arr: number[] = [];
    for (let n = activeChunk.start; n <= activeChunk.end; n++) {
      if (canonOnly && isFillerEpisode(animeId, n)) continue;
      arr.push(n);
    }
    return arr;
  }, [hasMultipleEps, activeChunk.start, activeChunk.end, epQuery, maxRenderEps, episodeMetaMap, canonOnly, animeId]);

  const resumeEp = savedEntry?.ep || anilistProgress;
  const nextToWatchEp =
    watchedUpTo > 0 && watchedUpTo < effectiveTotal && watchedUpTo + 1 !== resumeEp
      ? watchedUpTo + 1
      : 0;

  const fallbackThumb = animeBanner || animeCover || '';

  function markWatchedUpTo(epNum: number) {
    saveContinue({
      id: animeId,
      title: animeTitle || `Anime #${animeId}`,
      cover: animeCover || '',
      ep: epNum,
      totalEpisodes: totalEpisodes ?? undefined,
      epTitle: episodeMetaMap?.[epNum]?.title || undefined,
      updated: Date.now()
    });
    syncAniListProgress(animeId, epNum).catch(() => {});
    setOpenMenuEp(null);
  }

  function handleShareAnime() {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    if (!url) return;
    navigator.clipboard?.writeText(url).then(() => {
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1800);
    }).catch(() => {});
  }

  function changeAnimeStatus(st: AniListStatus, epNum: number) {
    setAnimeStatus({
      mediaId: animeId,
      status: st,
      title: animeTitle || `Anime #${animeId}`,
      cover: animeCover || '',
      ep: Math.max(watchedUpTo, epNum),
      totalEpisodes
    });
    setOpenMenuEp(null);
  }

  return (
    <div ref={menuContainerRef} className="mt-7 space-y-10">
      {/* Directly visible Synopsis + Genres */}
      {hasOverview && <section>{overviewSection}</section>}

      {/* Visual Episode Cover Cards (Default) + Compact Number Grid */}
      {hasMultipleEps && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/10 pb-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-lg font-bold tracking-tight text-text md:text-xl">{tt('episodes')}</h2>
              {totalMarathonLabel && (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-3 py-1.5 text-xs font-medium tabular-nums text-muted">
                  <Clock className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                  <span>
                    {remainingMarathonLabel
                      ? td('marathonRemaining', { total: totalMarathonLabel, remaining: remainingMarathonLabel })
                      : td('marathonTotal', { total: totalMarathonLabel })}
                  </span>
                </span>
              )}
              {(savedEntry || anilistProgress > 0) && (
                <Link
                  href={`/watch/${animeId}?ep=${resumeEp}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-accent px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent-hi"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>{tt('resumeEp', { ep: resumeEp })}</span>
                </Link>
              )}
              {nextToWatchEp > 0 && (
                <Link
                  href={`/watch/${animeId}?ep=${nextToWatchEp}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-accent-hi/40 bg-accent/15 px-3.5 py-1.5 text-xs font-semibold text-accent-hi transition-colors hover:bg-accent hover:text-white"
                >
                  <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                  <span>{td('nextUpEp', { ep: nextToWatchEp })}</span>
                </Link>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleShareAnime}
                title="Share"
                aria-label="Share"
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-line/25 bg-surface px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:border-accent-hi/50 hover:text-text"
              >
                {shareCopied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !spoilerShield;
                  setSpoilerShield(next);
                  try {
                    localStorage.setItem('loft_spoiler_shield', next ? '1' : '0');
                  } catch {
                    // ignore
                  }
                  window.dispatchEvent(new CustomEvent('loft:spoiler-shield', { detail: next }));
                }}
                aria-pressed={spoilerShield}
                title={td('spoilerShieldToggle')}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  spoilerShield
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                    : 'border-line/25 bg-surface text-muted hover:border-accent-hi/50 hover:text-text'
                }`}
              >
                {spoilerShield ? (
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                ) : (
                  <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{td('spoilerShieldToggle')}</span>
              </button>

              {showFillerGuide && (
                <button
                  type="button"
                  onClick={() => setCanonOnly((v) => !v)}
                  aria-pressed={canonOnly}
                  className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    canonOnly
                      ? 'border-accent-hi bg-accent text-white shadow-sm'
                      : 'border-line/25 bg-surface text-muted hover:border-accent-hi/50 hover:text-text'
                  }`}
                >
                  {td('canonOnly', { canon: canonCount, total: maxRenderEps })}
                </button>
              )}

              {maxRenderEps >= 10 && (
                <label className="relative inline-flex min-h-[40px] items-center">
                  <Search className="pointer-events-none absolute start-2.5 h-3.5 w-3.5 text-muted" aria-hidden="true" />
                  <input
                    type="search"
                    value={epQuery}
                    onChange={(e) => setEpQuery(e.target.value)}
                    placeholder={td('filterEpisode')}
                    aria-label={td('filterEpisode')}
                    className="min-h-[40px] w-36 rounded-xl border border-line/25 bg-surface pe-2.5 ps-8 text-xs text-text placeholder:text-muted outline-none focus-visible:border-accent-hi focus-visible:ring-2 focus-visible:ring-accent-hi sm:w-44"
                  />
                </label>
              )}

              {chunks.length > 0 && !epQuery.trim() && (
                <select
                  value={chunkIdx}
                  onChange={(e) => setChunkIdx(Number(e.target.value))}
                  aria-label={tt('episodes')}
                  className="loft-select min-h-[40px] rounded-xl border border-line/25 bg-surface px-3 py-1 text-xs font-semibold tabular-nums text-text outline-none hover:border-accent-hi/50"
                >
                  {chunks.map((c, idx) => (
                    <option key={c.label} value={idx} className="bg-surface text-text">
                      {c.label}
                    </option>
                  ))}
                </select>
              )}

              {nextEpLabel && (
                <span className="text-xs font-medium tabular-nums text-muted">{nextEpLabel}</span>
              )}

              <div className="inline-flex overflow-hidden rounded-xl border border-line/20 bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setEpView('list')}
                  aria-label="List"
                  aria-pressed={epView === 'list'}
                  className={`grid h-10 w-10 place-items-center rounded-lg transition-colors ${
                    epView === 'list' ? 'bg-accent text-white' : 'text-muted hover:text-text'
                  }`}
                >
                  <LayoutList className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setEpView('grid')}
                  aria-label="Grid"
                  aria-pressed={epView === 'grid'}
                  className={`grid h-10 w-10 place-items-center rounded-lg transition-colors ${
                    epView === 'grid' ? 'bg-accent text-white' : 'text-muted hover:text-text'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <EpisodeNotesPanel
            animeId={animeId}
            totalEpisodes={effectiveTotal}
            watchedUpTo={watchedUpTo}
            durationMin={durationMin}
          />

          {epView === 'grid' ? (
            <div className="grid grid-cols-5 gap-2 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12">
              {visibleEpisodes.map((n) => {
                const isCurrent = watchedUpTo === n;
                const isWatched = watchedUpTo > 0 && n <= watchedUpTo;
                const isOffline = offlineEpSet.has(n);
                const isFiller = showFillerGuide && isFillerEpisode(animeId, n);
                const meta = episodeMetaMap?.[n];
                const isSpoilerMasked = spoilerShield && !isWatched && n > watchedUpTo;
                return (
                  <Link
                    key={n}
                    href={`/watch/${animeId}?ep=${n}`}
                    data-nav-card="true"
                    title={
                      `${
                        isSpoilerMasked
                          ? td('spoilerHiddenTitle')
                          : meta?.title
                            ? `EP ${n}: ${meta.title}`
                            : `${tp('episode')} ${n}`
                      }${isFiller ? ` (${td('fillerBadge')})` : ''}`
                    }
                    className={`group relative flex min-h-[44px] items-center justify-center gap-1 rounded-xl border font-mono text-xs font-bold tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi ${
                      isCurrent
                        ? 'border-accent-hi bg-accent text-white shadow-md'
                        : isFiller
                          ? 'border-amber-500/35 bg-amber-500/10 text-amber-300 hover:border-amber-400'
                          : isWatched
                            ? 'border-line/15 bg-card/65 text-muted hover:border-accent-hi hover:bg-raised hover:text-text'
                            : 'border-line/20 bg-surface/90 text-text hover:border-accent-hi hover:bg-raised'
                    }`}
                  >
                    <span>{n}</span>
                    {isOffline && (
                      <HardDriveDownload
                        className={`h-2.5 w-2.5 ${isCurrent ? 'text-white' : 'text-emerald-400'}`}
                        aria-hidden="true"
                      />
                    )}
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visibleEpisodes.map((n) => {
                const isCurrent = watchedUpTo === n;
                const isWatched = watchedUpTo > 0 && n <= watchedUpTo;
                const isOffline = offlineEpSet.has(n);
                const isFiller = showFillerGuide && isFillerEpisode(animeId, n);
                const meta = episodeMetaMap?.[n];
                const thumbSrc = meta?.thumbnail || fallbackThumb;
                const menuOpen = openMenuEp === n;
                const isSpoilerMasked = spoilerShield && !isWatched && n > watchedUpTo;

                return (
                  <div
                    key={n}
                    className={`group relative flex min-h-[82px] items-center gap-2 rounded-xl border p-2.5 transition-all ${
                      isCurrent
                        ? 'border-accent-hi bg-accent/15 text-text shadow-sm'
                        : isWatched
                          ? 'border-line/15 bg-surface/65 text-muted hover:border-accent-hi hover:bg-raised hover:text-text'
                          : 'border-line/20 bg-surface/90 text-muted hover:border-accent-hi hover:bg-raised hover:text-text'
                    }`}
                  >
                    <Link
                      href={`/watch/${animeId}?ep=${n}`}
                      data-nav-card="true"
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                    >
                      <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-card ring-1 ring-line/15 sm:w-32">
                        {thumbSrc && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={thumbSrc}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (animeCover && img.src !== animeCover) {
                                img.src = animeCover;
                              } else {
                                img.style.display = 'none';
                              }
                            }}
                            className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                              isSpoilerMasked
                                ? 'scale-110 blur-md brightness-50'
                                : meta?.thumbnail
                                  ? ''
                                  : 'opacity-75'
                            }`}
                          />
                        )}
                        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                        <span className="pointer-events-none absolute bottom-1 start-1.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-white backdrop-blur-sm">
                          EP {String(n).padStart(2, '0')}
                        </span>
                        <span className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
                          <span className="grid h-7 w-7 place-items-center rounded-full bg-accent text-white shadow-lg">
                            <Play className="h-3.5 w-3.5 fill-current ps-0.5" aria-hidden="true" />
                          </span>
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-accent-hi">
                          <span>
                            {tp('episode')} {n}
                          </span>
                          {meta?.length && <span className="tabular-nums text-muted">· {meta.length}m</span>}
                          {isFiller && (
                            <span className="font-mono text-[10px] font-bold text-amber-400">
                              · {td('fillerBadge')}
                            </span>
                          )}
                          {isWatched && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-400">
                              <Check className="h-3 w-3" aria-hidden="true" />
                              <span>{td('watched')}</span>
                            </span>
                          )}
                          {isOffline && <HardDriveDownload className="h-3 w-3 text-emerald-400" aria-hidden="true" />}
                        </div>
                        <span className="mt-0.5 block truncate text-xs font-semibold text-text">
                          {isSpoilerMasked ? td('spoilerHiddenTitle') : meta?.title || `${tp('episode')} ${n}`}
                        </span>
                        {isSpoilerMasked ? (
                          <span className="mt-0.5 line-clamp-1 text-[11px] italic text-amber-300/80">
                            {td('spoilerHiddenDesc')}
                          </span>
                        ) : (
                          meta?.overview && (
                            <span className="mt-0.5 line-clamp-1 text-[11px] text-muted">{meta.overview}</span>
                          )
                        )}
                      </div>
                    </Link>

                    {/* Independent 3-Dot Episode Quick-Action Menu */}
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => setOpenMenuEp((cur) => (cur === n ? null : n))}
                        aria-label={td('episodeActions')}
                        aria-expanded={menuOpen}
                        aria-haspopup="menu"
                        className="grid h-10 w-10 place-items-center rounded-xl text-muted transition-colors hover:bg-card hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                      >
                        <MoreVertical className="h-4 w-4" aria-hidden="true" />
                      </button>

                      {menuOpen && (
                        <div
                          role="menu"
                          className="absolute end-0 top-[calc(100%+6px)] z-40 w-56 rounded-2xl border border-line/25 bg-surface/95 p-1.5 text-text shadow-2xl backdrop-blur-xl"
                        >
                          <Link
                            href={`/watch/${animeId}?ep=${n}`}
                            role="menuitem"
                            onClick={() => setOpenMenuEp(null)}
                            className="flex min-h-[40px] items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-text transition-colors hover:bg-accent hover:text-white"
                          >
                            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                            <span>
                              {tp('episode')} {n}
                            </span>
                          </Link>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => markWatchedUpTo(n)}
                            className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-xs font-semibold text-emerald-400 transition-colors hover:bg-emerald-500/15"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{td('markWatchedUpTo', { ep: n })}</span>
                          </button>

                          <div className="my-1 border-t border-line/15 pt-1">
                            <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-muted">
                              {td('statusLabel')}
                            </p>
                            {QUICK_STATUSES.map((st) => (
                              <button
                                key={st}
                                type="button"
                                role="menuitem"
                                onClick={() => changeAnimeStatus(st, n)}
                                className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                                  activeStatus === st
                                    ? 'bg-accent/20 font-semibold text-accent-hi'
                                    : 'text-text/90 hover:bg-raised'
                                }`}
                              >
                                <span>{tAl(`statuses.${st}`)}</span>
                                {activeStatus === st && <Check className="h-3 w-3" aria-hidden="true" />}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {effectiveTotal > 1500 && <p className="text-xs text-muted">{td('episodesLimit')}</p>}
        </section>
      )}

      {/* Watch Order / Related Franchise Section */}
      {hasFranchise && (
        <section id="watch-order" className="space-y-3 pt-2">
          <h2 className="text-lg font-bold text-text md:text-xl">{td('watchOrder')}</h2>
          {franchiseSection}
        </section>
      )}

      {/* More Like This Recommendations Rail */}
      {hasMoreLikeThis && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-text md:text-xl">{tt('moreLikeThis')}</h2>
          {moreLikeThisSection}
        </section>
      )}
    </div>
  );
}
