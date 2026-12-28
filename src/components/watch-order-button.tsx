'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, CheckCircle2, ListOrdered, Loader2, Play, Sparkles, Star, X } from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { ANILIST_STATUSES, useAuth } from './auth-provider';
import { CoverImage } from './cover-image';

interface ChronologyItem {
  id: number;
  title: string;
  romaji: string | null;
  format: string | null;
  status: string | null;
  seasonYear: number | null;
  startDate: { year: number | null; month: number | null; day: number | null };
  episodes: number | null;
  averageScore: number | null;
  cover: string;
  isAdult: boolean;
  isMain: boolean;
  isCurrent: boolean;
  relationTag: 'MAIN' | 'MOVIE' | 'SIDE_STORY' | 'SPIN_OFF' | 'ALTERNATIVE' | 'SUMMARY' | 'EXTRA';
  step: number;
}

const chronologyClientCache = new Map<number, ChronologyItem[]>();

export function WatchOrderButton({
  animeId,
  label,
  compact = false,
  className = ''
}: {
  animeId: number;
  label?: string;
  compact?: boolean;
  className?: string;
}) {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');

  const { anilistLists, localStatuses, continueMap } = useAuth();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [items, setItems] = useState<ChronologyItem[]>(() => chronologyClientCache.get(animeId) || []);
  const [mode, setMode] = useState<'main' | 'all'>('main');
  const currentRef = useRef<HTMLDivElement | null>(null);

  const btnLabel =
    label || (isPt ? 'Ordem Cronológica' : isEs ? 'Orden Cronológico' : 'Watch Order');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onEscape = () => setOpen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('loft:escape', onEscape);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('loft:escape', onEscape);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const cached = chronologyClientCache.get(animeId);
    if (cached && cached.length > 0) {
      setItems(cached);
      setError(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(false);
    fetch(`/api/v1/anime/chronology?id=${animeId}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ items?: ChronologyItem[] }>) : Promise.reject(new Error('bad'))))
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data.items) ? data.items : [];
        if (list.length > 0) chronologyClientCache.set(animeId, list);
        setItems(list);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, animeId]);

  const mainItems = useMemo(() => items.filter((item) => item.isMain), [items]);
  const extraCount = items.length - mainItems.length;
  const visibleItems = mode === 'main' && mainItems.length > 0 ? mainItems : items;

  const progressMap = useMemo(() => {
    const map = new Map<number, { status: 'COMPLETED' | 'WATCHING' | 'PLANNED' | 'PAUSED' | 'DROPPED'; ep?: number }>();
    for (const entry of Object.values(localStatuses)) {
      if (!entry) continue;
      const mapped =
        entry.status === 'COMPLETED'
          ? 'COMPLETED'
          : entry.status === 'CURRENT' || entry.status === 'REPEATING'
            ? 'WATCHING'
            : entry.status === 'PAUSED'
              ? 'PAUSED'
              : entry.status === 'DROPPED'
                ? 'DROPPED'
                : 'PLANNED';
      map.set(entry.mediaId, { status: mapped });
    }
    for (const st of ANILIST_STATUSES) {
      const mapped =
        st === 'COMPLETED'
          ? 'COMPLETED'
          : st === 'CURRENT' || st === 'REPEATING'
            ? 'WATCHING'
            : st === 'PAUSED'
              ? 'PAUSED'
              : st === 'DROPPED'
                ? 'DROPPED'
                : 'PLANNED';
      for (const entry of anilistLists[st] ?? []) {
        map.set(entry.mediaId, { status: mapped, ep: entry.progress > 0 ? entry.progress : undefined });
      }
    }
    for (const [k, c] of Object.entries(continueMap)) {
      const id = Number(k);
      if (!id || !c) continue;
      const existing = map.get(id);
      if (!existing) {
        map.set(id, { status: 'WATCHING', ep: c.ep });
      } else if (existing.status === 'WATCHING' && !existing.ep) {
        map.set(id, { ...existing, ep: c.ep });
      }
    }
    return map;
  }, [anilistLists, localStatuses, continueMap]);

  const progressStats = useMemo(() => {
    const released = visibleItems.filter((it) => it.status !== 'NOT_YET_RELEASED');
    const completed = released.filter((it) => progressMap.get(it.id)?.status === 'COMPLETED').length;
    const nextUnwatched = released.find((it) => progressMap.get(it.id)?.status !== 'COMPLETED') ?? null;
    const pct = released.length > 0 ? Math.round((completed / released.length) * 100) : 0;
    return { total: released.length, completed, pct, nextId: nextUnwatched?.id ?? null };
  }, [visibleItems, progressMap]);

  useEffect(() => {
    if (!open || loading || !currentRef.current) return;
    const timer = setTimeout(() => {
      currentRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 120);
    return () => clearTimeout(timer);
  }, [open, loading, mode, items.length]);

  const text = useMemo(
    () => ({
      title: isPt
        ? 'Ordem Cronológica para Assistir'
        : isEs
          ? 'Orden Cronológico para Ver'
          : 'Chronological Watch Order',
      subtitle: isPt
        ? 'Sequência completa das temporadas e partes da franquia.'
        : isEs
          ? 'Secuencia completa de temporadas y partes de la franquicia.'
          : 'Complete franchise sequence in watch order.',
      mainTab: isPt ? 'Linha principal' : isEs ? 'Línea principal' : 'Main story',
      allTab: isPt ? 'Tudo com extras' : isEs ? 'Todo con extras' : 'All with extras',
      loading: isPt ? 'Montando a ordem cronológica...' : isEs ? 'Calculando orden cronológico...' : 'Building watch order...',
      empty: isPt ? 'Nenhuma outra parte relacionada encontrada.' : isEs ? 'No se encontraron otras partes relacionadas.' : 'No other related parts found.',
      error: isPt ? 'Não foi possível carregar agora. Tente novamente.' : isEs ? 'No se pudo cargar ahora. Inténtalo de nuevo.' : 'Could not load watch order right now.',
      retry: isPt ? 'Tentar novamente' : isEs ? 'Reintentar' : 'Retry',
      current: isPt ? 'Você está aqui' : isEs ? 'Estás aquí' : 'You are here',
      completed: isPt ? 'Concluído' : isEs ? 'Completado' : 'Completed',
      watching: isPt ? 'Assistindo' : isEs ? 'Viendo' : 'Watching',
      nextUp: isPt ? 'Próximo' : isEs ? 'Siguiente' : 'Next up',
      progressLabel: (done: number, total: number) =>
        isPt ? `${done} de ${total} concluídos` : isEs ? `${done} de ${total} completados` : `${done} of ${total} completed`,
      upcoming: isPt ? 'Em breve' : isEs ? 'Próximamente' : 'Upcoming',
      watch: isPt ? 'Assistir' : isEs ? 'Ver' : 'Watch',
      details: isPt ? 'Detalhes' : isEs ? 'Detalles' : 'Details',
      tagLabel: (tag: ChronologyItem['relationTag']) => {
        if (tag === 'MAIN') return isPt ? 'Principal' : isEs ? 'Principal' : 'Main';
        if (tag === 'MOVIE') return isPt ? 'Filme' : isEs ? 'Película' : 'Movie';
        if (tag === 'SIDE_STORY') return isPt ? 'História paralela' : isEs ? 'Historia paralela' : 'Side Story';
        if (tag === 'SPIN_OFF') return 'Spin-off';
        if (tag === 'SUMMARY') return isPt ? 'Resumo' : isEs ? 'Resumen' : 'Recap';
        if (tag === 'ALTERNATIVE') return isPt ? 'Alternativo' : isEs ? 'Alternativo' : 'Alternative';
        return 'Extra';
      }
    }),
    [isPt, isEs]
  );

  function retryFetch() {
    chronologyClientCache.delete(animeId);
    setLoading(true);
    setError(false);
    fetch(`/api/v1/anime/chronology?id=${animeId}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ items?: ChronologyItem[] }>) : Promise.reject(new Error('bad'))))
      .then((data) => {
        const list = Array.isArray(data.items) ? data.items : [];
        if (list.length > 0) chronologyClientCache.set(animeId, list);
        setItems(list);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          className ||
          (compact
            ? 'inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-text/[0.1] bg-surface/90 px-3 text-xs font-semibold text-text transition-colors hover:border-accent-hi/60 hover:bg-raised'
            : 'loft-btn loft-btn-secondary')
        }
      >
        <ListOrdered className="h-4 w-4 shrink-0 text-accent-hi" aria-hidden="true" />
        <span>{btnLabel}</span>
      </button>

      {open &&
        mounted &&
        createPortal(
          <div
            data-loft-modal="true"
            role="dialog"
            aria-modal="true"
            aria-label={text.title}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
            onClick={() => setOpen(false)}
          >
            <div
              className="flex max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-text/[0.12] bg-surface shadow-[0_24px_64px_rgba(0,0,0,0.45)]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 border-b border-text/[0.08] px-4 py-3.5 sm:px-5 sm:py-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <ListOrdered className="h-5 w-5 shrink-0 text-accent-hi" aria-hidden="true" />
                    <h2 className="truncate text-base font-bold text-text sm:text-lg">{text.title}</h2>
                  </div>
                  <p className="mt-0.5 text-xs text-muted">{text.subtitle}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-raised hover:text-text"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Filter Tabs & Franchise Progress */}
              {!loading && !error && items.length > 0 && (extraCount > 0 || progressStats.completed > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-text/[0.08] bg-card/40 px-4 py-2.5 sm:px-5">
                  {extraCount > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setMode('main')}
                        className={`min-h-[36px] rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                          mode === 'main'
                            ? 'bg-accent text-white shadow-sm'
                            : 'border border-text/[0.08] bg-surface text-muted hover:bg-raised hover:text-text'
                        }`}
                      >
                        {text.mainTab} ({mainItems.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode('all')}
                        className={`min-h-[36px] rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                          mode === 'all'
                            ? 'bg-accent text-white shadow-sm'
                            : 'border border-text/[0.08] bg-surface text-muted hover:bg-raised hover:text-text'
                        }`}
                      >
                        {text.allTab} ({items.length})
                      </button>
                    </div>
                  ) : (
                    <div />
                  )}

                  {progressStats.total > 0 && (
                    <div className="flex min-w-[160px] flex-1 items-center justify-end gap-2.5 sm:flex-none">
                      <span className="whitespace-nowrap font-mono text-[11px] font-semibold tabular-nums text-muted">
                        {text.progressLabel(progressStats.completed, progressStats.total)}
                      </span>
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-surface ring-1 ring-text/[0.08]">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
                          style={{ width: `${progressStats.pct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Body */}
              <div className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4">
                {loading ? (
                  <div className="flex flex-col items-center justify-center gap-3 py-16 text-xs font-semibold text-muted">
                    <Loader2 className="h-6 w-6 animate-spin text-accent-hi" aria-hidden="true" />
                    <span>{text.loading}</span>
                  </div>
                ) : error ? (
                  <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
                    <p className="text-sm text-muted">{text.error}</p>
                    <button type="button" onClick={retryFetch} className="loft-btn loft-btn-primary">
                      {text.retry}
                    </button>
                  </div>
                ) : visibleItems.length === 0 ? (
                  <p className="py-14 text-center text-sm text-muted">{text.empty}</p>
                ) : (
                  <ol className="space-y-2.5">
                    {visibleItems.map((item, idx) => {
                      const upcoming = item.status === 'NOT_YET_RELEASED';
                      const stepNum = String(idx + 1).padStart(2, '0');
                      const entryState = progressMap.get(item.id);
                      const isDone = entryState?.status === 'COMPLETED';
                      const isWatching = entryState?.status === 'WATCHING';
                      const isNext =
                        !upcoming &&
                        !isDone &&
                        progressStats.completed > 0 &&
                        progressStats.nextId === item.id;
                      return (
                        <li key={item.id}>
                          <div
                            ref={item.isCurrent ? currentRef : undefined}
                            className={`flex items-center gap-3 rounded-2xl border p-2.5 transition-colors sm:gap-3.5 sm:p-3 ${
                              item.isCurrent
                                ? 'border-accent-hi/70 bg-accent/10 shadow-[0_0_0_1px_rgb(var(--c-accent)/0.25)]'
                                : isDone
                                  ? 'border-emerald-500/25 bg-emerald-500/5 hover:border-emerald-500/45'
                                  : isNext
                                    ? 'border-amber-400/45 bg-amber-500/5 hover:border-amber-400/70'
                                    : 'border-text/[0.08] bg-card/65 hover:border-text/[0.18] hover:bg-raised/70'
                            }`}
                          >
                            {/* Order Number */}
                            <div
                              className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl font-mono text-xs font-extrabold tabular-nums sm:h-10 sm:w-10 sm:text-sm ${
                                item.isCurrent
                                  ? 'bg-accent text-white'
                                  : isDone
                                    ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-500'
                                    : 'border border-text/[0.08] bg-surface text-accent-hi'
                              }`}
                            >
                              {isDone ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : stepNum}
                            </div>

                            {/* Cover */}
                            <Link
                              href={`/anime/${item.id}`}
                              onClick={() => setOpen(false)}
                              className="aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-lg border border-text/[0.08] bg-surface sm:w-14"
                            >
                              <CoverImage
                                src={item.cover}
                                animeId={item.id}
                                isAdult={item.isAdult}
                                alt={item.title}
                                fallbackTitle={item.title}
                                className="h-full w-full object-cover"
                              />
                            </Link>

                            {/* Info */}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] font-semibold text-accent-hi">
                                  {text.tagLabel(item.relationTag)}
                                </span>
                                {item.isCurrent && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-accent/20 px-1.5 py-0.5 text-[10px] font-bold text-accent-hi">
                                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                    {text.current}
                                  </span>
                                )}
                                {isDone && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-500">
                                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                    {text.completed}
                                  </span>
                                )}
                                {isWatching && !isDone && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-500">
                                    <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                                    {entryState?.ep ? `${text.watching} · EP ${entryState.ep}` : text.watching}
                                  </span>
                                )}
                                {isNext && !isWatching && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-500">
                                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                                    {text.nextUp}
                                  </span>
                                )}
                                {upcoming && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-500">
                                    <Calendar className="h-3 w-3" aria-hidden="true" />
                                    {text.upcoming}
                                  </span>
                                )}
                              </div>

                              <Link
                                href={`/anime/${item.id}`}
                                onClick={() => setOpen(false)}
                                className="mt-0.5 line-clamp-2 text-xs font-bold text-text hover:text-accent-hi sm:text-sm"
                              >
                                {item.title}
                              </Link>

                              <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums text-muted">
                                {item.format && <span>{item.format.replace(/_/g, ' ')}</span>}
                                {item.seasonYear && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{item.seasonYear}</span>
                                  </>
                                )}
                                {item.episodes && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{item.episodes} eps</span>
                                  </>
                                )}
                                {item.averageScore && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-0.5 font-semibold text-amber-400">
                                      <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                                      {(item.averageScore / 10).toFixed(1)}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Actions */}
                            <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
                              {!upcoming && (
                                <Link
                                  href={`/watch/${item.id}`}
                                  onClick={() => setOpen(false)}
                                  className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl bg-accent px-2.5 text-xs font-bold text-white transition-colors hover:bg-accent-hi sm:min-h-[36px] sm:px-3"
                                >
                                  <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                                  <span className="hidden sm:inline">{text.watch}</span>
                                </Link>
                              )}
                              <Link
                                href={`/anime/${item.id}`}
                                onClick={() => setOpen(false)}
                                className="inline-flex min-h-[34px] items-center justify-center rounded-xl border border-text/[0.1] bg-surface px-2.5 text-xs font-semibold text-text transition-colors hover:bg-raised sm:min-h-[36px] sm:px-3"
                              >
                                {text.details}
                              </Link>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
