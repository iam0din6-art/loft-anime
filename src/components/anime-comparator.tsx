'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import {
  Check,
  Clock,
  Film,
  Loader2,
  Play,
  Plus,
  Scale,
  Search,
  Star,
  Trash2,
  Volume2,
  X
} from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { hasConfirmedPtBrDub } from '@/lib/dubs';
import { CoverImage } from './cover-image';
import type { CollageCandidate } from './collage-maker';

interface ComparedAnime {
  id: number;
  title: string;
  cover: string;
  format: string | null;
  status: string | null;
  year: number | null;
  episodes: number | null;
  durationMinutes: number | null;
  score: number | null;
  genres: string[];
  studio: string | null;
  hasPtDub: boolean;
}

interface SearchApiItem {
  id: number;
  title?: { preferred?: string; english?: string; romaji?: string };
  cover?: string;
  format?: string | null;
  year?: number | null;
  score?: number | null;
}

interface AnimeDetailApiResponse {
  id: number;
  title?: { preferred?: string; english?: string; romaji?: string };
  cover?: string;
  format?: string | null;
  status?: string | null;
  year?: number | null;
  episodes?: number | null;
  durationMinutes?: number | null;
  score?: number | null;
  genres?: string[];
  studios?: { id: number | null; name: string }[];
}

interface AnimeComparatorProps {
  open: boolean;
  onClose: () => void;
  candidates: CollageCandidate[];
}

export function AnimeComparator({ open, onClose, candidates }: AnimeComparatorProps) {
  const t = useTranslations('list');
  const animeCandidates = useMemo(() => {
    const seen = new Set<number>();
    return candidates.filter((c) => {
      if ((c.mediaType || 'anime') !== 'anime' || !c.id || seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });
  }, [candidates]);

  const [selectedIds, setSelectedIds] = useState<(number | null)[]>([null, null]);
  const [detailsMap, setDetailsMap] = useState<Record<number, ComparedAnime>>({});
  const [loadingIds, setLoadingIds] = useState<Record<number, boolean>>({});
  const [activePickerSlot, setActivePickerSlot] = useState<number>(0);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchApiItem[]>([]);
  const [searching, setSearching] = useState(false);

  // Seed initial 2 slots from user's anime library on first open
  useEffect(() => {
    if (!open) return;
    setSelectedIds((prev) => {
      if (prev.some((id) => id !== null)) return prev;
      return [animeCandidates[0]?.id ?? 154587, animeCandidates[1]?.id ?? 151807];
    });
  }, [open, animeCandidates]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Fetch metadata for any selected anime ID missing from cache
  useEffect(() => {
    if (!open) return;
    const missing = selectedIds.filter(
      (id): id is number => id !== null && !detailsMap[id] && !loadingIds[id]
    );
    if (!missing.length) return;

    let alive = true;
    for (const id of missing) {
      setLoadingIds((prev) => ({ ...prev, [id]: true }));
      fetch(`/api/v1/anime/${id}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: AnimeDetailApiResponse | null) => {
          if (!alive || !data) return;
          setDetailsMap((prev) => ({
            ...prev,
            [id]: {
              id: data.id,
              title:
                data.title?.preferred || data.title?.english || data.title?.romaji || `#${data.id}`,
              cover: data.cover || '',
              format: data.format || null,
              status: data.status || null,
              year: data.year || null,
              episodes: data.episodes ?? null,
              durationMinutes: data.durationMinutes ?? null,
              score: data.score ?? null,
              genres: Array.isArray(data.genres) ? data.genres : [],
              studio: data.studios?.[0]?.name || null,
              hasPtDub: hasConfirmedPtBrDub(data.id)
            }
          }));
        })
        .catch(() => {
          /* ignore */
        })
        .finally(() => {
          if (alive) {
            setLoadingIds((prev) => {
              const next = { ...prev };
              delete next[id];
              return next;
            });
          }
        });
    }
    return () => {
      alive = false;
    };
  }, [open, selectedIds, detailsMap, loadingIds]);

  useEffect(() => {
    if (!open) return;
    const clean = query.trim();
    if (!clean) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    let alive = true;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/v1/search?q=${encodeURIComponent(clean)}`);
        if (!res.ok) throw new Error('Search failed');
        const json = (await res.json()) as { results?: SearchApiItem[] };
        if (alive) setSearchResults((json.results || []).slice(0, 10));
      } catch {
        if (alive) setSearchResults([]);
      } finally {
        if (alive) setSearching(false);
      }
    }, 280);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query, open]);

  if (!open) return null;

  const loadedItems = selectedIds.map((id) => (id !== null ? detailsMap[id] || null : null));
  const maxScore = Math.max(
    0,
    ...loadedItems.map((it) => (typeof it?.score === 'number' ? it.score : 0))
  );

  const assignSlot = (animeId: number) => {
    setSelectedIds((prev) => {
      const next = [...prev];
      next[activePickerSlot] = animeId;
      return next;
    });
    setActivePickerSlot((prev) => (prev + 1) % selectedIds.length);
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-loft-modal="true"
      role="dialog"
      aria-modal="true"
      aria-label={t('compareTitle')}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-text/[0.12] bg-surface shadow-[0_24px_64px_rgba(0,0,0,0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-text/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent/15 text-accent-hi">
              <Scale className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-text">{t('compareTitle')}</h2>
              <p className="text-xs text-muted">{t('compareDesc')}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {selectedIds.length < 3 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedIds((prev) => [...prev, animeCandidates[2]?.id ?? 101922]);
                  setActivePickerSlot(selectedIds.length);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-text/[0.1] bg-raised px-3 text-xs font-semibold text-text transition-colors hover:border-accent-hi hover:bg-card"
              >
                <Plus className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                <span>{t('compareAddSlot')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t('closeModal')}
              className="grid h-10 w-10 place-items-center rounded-xl bg-raised text-muted transition-colors hover:bg-card hover:text-text"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Search & quick pick bar */}
          <div className="space-y-2.5 rounded-2xl border border-text/[0.08] bg-raised/45 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {selectedIds.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActivePickerSlot(idx)}
                    className={`min-h-[32px] rounded-lg px-3 text-xs font-bold transition-colors ${
                      activePickerSlot === idx
                        ? 'bg-accent text-white'
                        : 'bg-surface text-muted hover:text-text'
                    }`}
                  >
                    #{idx + 1}
                  </button>
                ))}
              </div>
              <label className="relative flex min-w-[220px] flex-1 items-center sm:max-w-xs">
                <Search
                  className="pointer-events-none absolute start-3 h-4 w-4 text-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('compareSearchPlaceholder')}
                  className="min-h-[38px] w-full rounded-xl border border-text/[0.1] bg-surface pe-3 ps-9 text-xs text-text placeholder:text-muted outline-none focus-visible:border-accent-hi"
                />
              </label>
            </div>

            {searching ? (
              <div className="flex items-center gap-2 py-2 text-xs text-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              </div>
            ) : (
              <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
                {(query.trim()
                  ? searchResults.map((r) => ({
                      id: r.id,
                      title: r.title?.preferred || r.title?.english || r.title?.romaji || `#${r.id}`,
                      cover: r.cover || ''
                    }))
                  : animeCandidates.slice(0, 14)
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => assignSlot(item.id)}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-2 rounded-xl border border-text/[0.1] bg-surface px-2.5 py-1 text-xs font-medium text-text transition-colors hover:border-accent-hi"
                  >
                    {item.cover && (
                      <span className="h-6 w-4 shrink-0 overflow-hidden rounded bg-card">
                        <CoverImage
                          src={item.cover}
                          animeId={item.id}
                          mediaType="anime"
                          preferHighRes={false}
                          alt={item.title}
                          fallbackTitle={item.title}
                          className="h-full w-full object-cover"
                        />
                      </span>
                    )}
                    <span className="max-w-[140px] truncate">{item.title}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Side-by-side cards */}
          <div
            className={`grid gap-4 ${
              selectedIds.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'
            }`}
          >
            {selectedIds.map((id, idx) => {
              const info = id !== null ? detailsMap[id] : null;
              const loading = id !== null && Boolean(loadingIds[id]);
              const isScoreWinner =
                Boolean(info?.score && maxScore > 0 && info.score === maxScore);
              const totalMinutes =
                info?.episodes && info?.durationMinutes
                  ? info.episodes * info.durationMinutes
                  : null;
              const runtimeLabel =
                totalMinutes && totalMinutes > 0
                  ? `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`
                  : '—';

              return (
                <div
                  key={`${idx}-${id ?? 'empty'}`}
                  className={`flex flex-col gap-3 rounded-2xl border p-4 transition-colors ${
                    activePickerSlot === idx
                      ? 'border-accent-hi/70 bg-raised/50'
                      : 'border-text/[0.1] bg-raised/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setActivePickerSlot(idx)}
                      className="text-xs font-semibold text-accent-hi"
                    >
                      #{idx + 1}
                    </button>
                    {selectedIds.length > 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedIds((prev) => prev.filter((_, i) => i !== idx));
                          setActivePickerSlot(0);
                        }}
                        aria-label={t('closeModal')}
                        className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-red-500/15 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {loading ? (
                    <div className="flex h-64 items-center justify-center">
                      <Loader2 className="h-6 w-6 animate-spin text-accent-hi" aria-hidden="true" />
                    </div>
                  ) : !info ? (
                    <div className="flex h-64 items-center justify-center text-xs text-muted">
                      {t('compareSelectHint')}
                    </div>
                  ) : (
                    <>
                      <div className="flex gap-3">
                        <Link
                          href={`/anime/${info.id}`}
                          className="h-28 w-20 shrink-0 overflow-hidden rounded-xl border border-text/[0.1] bg-card"
                        >
                          <CoverImage
                            src={info.cover}
                            animeId={info.id}
                            mediaType="anime"
                            alt={info.title}
                            fallbackTitle={info.title}
                            className="h-full w-full object-cover"
                          />
                        </Link>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <Link
                            href={`/anime/${info.id}`}
                            className="line-clamp-2 text-sm font-bold leading-snug text-text hover:text-accent-hi"
                          >
                            {info.title}
                          </Link>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-muted">
                            {info.format && <span>{info.format}</span>}
                            {info.year && <span>· {info.year}</span>}
                          </div>
                          {info.studio && (
                            <p className="truncate text-xs font-medium text-accent-hi">
                              {info.studio}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div
                          className={`rounded-xl border px-3 py-2 ${
                            isScoreWinner
                              ? 'border-emerald-500/40 bg-emerald-500/10'
                              : 'border-text/[0.08] bg-surface/70'
                          }`}
                        >
                          <p className="flex items-center gap-1 text-[11px] text-muted">
                            <Star className="h-3 w-3 text-amber-400" aria-hidden="true" />
                            <span>{t('compareScore')}</span>
                          </p>
                          <p className="mt-0.5 font-bold tabular-nums text-text">
                            {info.score ? `${(info.score / 10).toFixed(1)} / 10` : '—'}
                          </p>
                        </div>

                        <div className="rounded-xl border border-text/[0.08] bg-surface/70 px-3 py-2">
                          <p className="flex items-center gap-1 text-[11px] text-muted">
                            <Film className="h-3 w-3 text-accent-hi" aria-hidden="true" />
                            <span>{t('compareEpisodes')}</span>
                          </p>
                          <p className="mt-0.5 font-bold tabular-nums text-text">
                            {info.episodes ?? '—'}
                          </p>
                        </div>

                        <div className="rounded-xl border border-text/[0.08] bg-surface/70 px-3 py-2">
                          <p className="flex items-center gap-1 text-[11px] text-muted">
                            <Clock className="h-3 w-3 text-sky-400" aria-hidden="true" />
                            <span>{t('compareRuntime')}</span>
                          </p>
                          <p className="mt-0.5 font-bold tabular-nums text-text">{runtimeLabel}</p>
                        </div>

                        <div className="rounded-xl border border-text/[0.08] bg-surface/70 px-3 py-2">
                          <p className="flex items-center gap-1 text-[11px] text-muted">
                            <Volume2 className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                            <span>{t('compareDubPt')}</span>
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 font-bold text-text">
                            {info.hasPtDub ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                                <span>PT-BR</span>
                              </>
                            ) : (
                              <span>—</span>
                            )}
                          </p>
                        </div>
                      </div>

                      {info.genres.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {info.genres.slice(0, 5).map((g) => (
                            <span
                              key={g}
                              className="rounded-lg border border-text/[0.08] bg-surface/80 px-2 py-0.5 text-[11px] font-medium text-muted"
                            >
                              {g}
                            </span>
                          ))}
                        </div>
                      )}

                      <Link
                        href={`/watch/${info.id}?ep=1`}
                        className="mt-auto inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>EP 1</span>
                      </Link>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
