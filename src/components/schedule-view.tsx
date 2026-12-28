'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, CalendarPlus, Clock, Heart, Play, RefreshCw, Search, Sparkles, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import {
  ANILIST_API,
  SCHEDULE_QUERY,
  coverOf,
  titleOf,
  type ScheduleEntry
} from '@/lib/anilist-helpers';
import { fallbackScheduleClient, readAdultCookieBrowser } from '@/lib/catalog-fallback';
import { downloadIcsReminder } from '@/lib/ics';
import { CoverImage } from './cover-image';
import { ANILIST_STATUSES, useAuth } from './auth-provider';

export interface SerializedScheduleItem {
  id: number;
  mediaId: number;
  title: string;
  cover: string;
  episode: number;
  airingAt: number;
  format: string | null;
  score: string | null;
  isAdult: boolean;
}

function dayKey(tsSec: number): string {
  const d = new Date(tsSec * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatCountdown(targetSec: number, nowMs: number, airedLabel: string): string {
  const diffSec = Math.floor(targetSec - nowMs / 1000);
  if (diffSec <= 0) return airedLabel;
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  if (h >= 24) {
    const days = Math.floor(h / 24);
    const remH = h % 24;
    return `${days}d ${remH}h`;
  }
  return h > 0 ? `${h}h ${m}m` : `${Math.max(1, m)}m`;
}

export function ScheduleView({
  items: initialItems,
  initialFailed = false
}: {
  items: SerializedScheduleItem[];
  initialFailed?: boolean;
}) {
  const locale = useLocale();
  const t = useTranslations('schedule');
  const tTabs = useTranslations('tabs');
  const tb = useTranslations('browse');
  const { favs, continueMap, anilistLists, localStatuses } = useAuth();
  const [items, setItems] = useState<SerializedScheduleItem[]>(initialItems);
  const [loadingFallback, setLoadingFallback] = useState<boolean>(Boolean(initialFailed && initialItems.length === 0));
  const [fallbackError, setFallbackError] = useState(false);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'upcoming' | 'aired'>('all');
  const [myListOnly, setMyListOnly] = useState(false);
  const [scheduleQuery, setScheduleQuery] = useState('');

  const loadScheduleFallback = useCallback(async () => {
    setLoadingFallback(true);
    setFallbackError(false);
    const allowAdult = readAdultCookieBrowser();
    const nowSec = Math.floor(Date.now() / 1000);
    const start = Math.floor(nowSec / 600) * 600 - 12 * 3600;
    const end = start + 7 * 24 * 3600 + 12 * 3600;

    const applyEntries = (entries: ScheduleEntry[]) => {
      setItems(
        entries.map((e) => ({
          id: e.id,
          mediaId: e.media.id,
          title: titleOf(e.media, locale),
          cover: coverOf(e.media),
          episode: e.episode,
          airingAt: e.airingAt,
          format: e.media.format,
          score: e.media.averageScore ? (e.media.averageScore / 10).toFixed(1) : null,
          isAdult: e.media.isAdult
        }))
      );
      setLoadingFallback(false);
    };

    try {
      const [r1, r2] = await Promise.all([
        fetch(ANILIST_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ query: SCHEDULE_QUERY, variables: { start, end, page: 1 } })
        }),
        fetch(ANILIST_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ query: SCHEDULE_QUERY, variables: { start, end, page: 2 } })
        })
      ]);
      if (!r1.ok && !r2.ok) {
        const fb = await fallbackScheduleClient(allowAdult).catch(() => []);
        if (fb.length > 0) {
          applyEntries(fb);
          return;
        }
        setFallbackError(true);
        setLoadingFallback(false);
        return;
      }
      const j1 = r1.ok
        ? ((await r1.json()) as { data?: { Page?: { airingSchedules?: (ScheduleEntry | null)[] } } })
        : null;
      const j2 = r2.ok
        ? ((await r2.json()) as { data?: { Page?: { airingSchedules?: (ScheduleEntry | null)[] } } })
        : null;
      const combined = [
        ...(j1?.data?.Page?.airingSchedules ?? []),
        ...(j2?.data?.Page?.airingSchedules ?? [])
      ].filter((item): item is ScheduleEntry => Boolean(item && item.media && (allowAdult || !item.media.isAdult)));

      applyEntries(combined);
    } catch {
      const fb = await fallbackScheduleClient(allowAdult).catch(() => []);
      if (fb.length > 0) {
        applyEntries(fb);
        return;
      }
      setFallbackError(true);
      setLoadingFallback(false);
    }
  }, [locale]);

  useEffect(() => {
    if (initialFailed && initialItems.length === 0) {
      void loadScheduleFallback();
    }
  }, [initialFailed, initialItems.length, loadScheduleFallback]);

  const myAnimeIds = useMemo(() => {
    const ids = new Set<number>();
    for (const f of favs) ids.add(f.id);
    for (const k of Object.keys(continueMap)) ids.add(Number(k));
    for (const entry of Object.values(localStatuses)) {
      if (entry && entry.status !== 'DROPPED') ids.add(entry.mediaId);
    }
    for (const st of ANILIST_STATUSES) {
      if (st === 'DROPPED') continue;
      for (const entry of anilistLists[st] ?? []) ids.add(entry.mediaId);
    }
    return ids;
  }, [favs, continueMap, localStatuses, anilistLists]);

  useEffect(() => {
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const days = useMemo(() => {
    if (nowMs === null) return [];
    const list: { key: string; weekday: string; dateLabel: string }[] = [];
    const wdFmt = new Intl.DateTimeFormat(locale, { weekday: 'short' });
    const dtFmt = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit' });

    const base = new Date(nowMs);
    for (let i = 0; i < 7; i++) {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      list.push({
        key,
        weekday: wdFmt.format(d),
        dateLabel: dtFmt.format(d)
      });
    }
    return list;
  }, [locale, nowMs]);

  const [selectedDay, setSelectedDay] = useState('');

  useEffect(() => {
    if (days.length > 0 && !days.some((day) => day.key === selectedDay)) {
      setSelectedDay(days[0].key);
    }
  }, [days, selectedDay]);

  const normQuery = scheduleQuery.trim().toLowerCase();

  const grouped = useMemo(() => {
    const map: Record<string, SerializedScheduleItem[]> = {};
    for (const d of days) map[d.key] = [];
    for (const item of items) {
      if (myListOnly && !myAnimeIds.has(item.mediaId)) continue;
      if (normQuery && !item.title.toLowerCase().includes(normQuery)) continue;
      const k = dayKey(item.airingAt);
      if (map[k]) map[k].push(item);
    }
    return map;
  }, [days, items, myListOnly, myAnimeIds, normQuery]);

  const dayItems = useMemo(() => grouped[selectedDay] ?? [], [grouped, selectedDay]);
  const activeItems = useMemo(() => {
    if (statusFilter === 'all') return dayItems;
    return dayItems.filter((it) => {
      const isAired = nowMs !== null && it.airingAt * 1000 <= nowMs;
      return statusFilter === 'aired' ? isAired : !isAired;
    });
  }, [dayItems, statusFilter, nowMs]);

  const timeFmt = useMemo(
    () => new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }),
    [locale]
  );

  const tzLabel = useMemo(() => {
    if (nowMs === null) return '';
    try {
      const parts = new Intl.DateTimeFormat(locale, { timeZoneName: 'short' }).formatToParts(new Date(nowMs));
      return parts.find((p) => p.type === 'timeZoneName')?.value ?? '';
    } catch {
      return '';
    }
  }, [locale, nowMs]);

  const topUpcoming = useMemo(() => {
    if (nowMs === null) return [];
    return items
      .filter((it) => it.airingAt * 1000 > nowMs && (!myListOnly || myAnimeIds.has(it.mediaId)))
      .sort((a, b) => a.airingAt - b.airingAt)
      .slice(0, 3);
  }, [items, nowMs, myListOnly, myAnimeIds]);

  return (
    <div className="space-y-6">
      {topUpcoming.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-text/[0.08] bg-surface/65 p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-hi">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('nextAiringStrip')}</span>
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {topUpcoming.map((it) => (
              <div
                key={`top-${it.id}`}
                className="flex items-center gap-3 rounded-xl border border-text/[0.07] bg-card/70 p-2.5"
              >
                <Link
                  href={`/anime/${it.mediaId}`}
                  className="aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-lg bg-surface"
                >
                  <CoverImage
                    src={it.cover}
                    isAdult={it.isAdult}
                    fallbackTitle={it.title}
                    className="h-full w-full object-cover"
                  />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/anime/${it.mediaId}`}
                    className="line-clamp-1 text-xs font-bold text-text hover:text-accent-hi"
                  >
                    {it.title}
                  </Link>
                  <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] font-semibold tabular-nums text-accent-hi">
                    <span>{t('epLabel', { ep: it.episode })}</span>
                    <span className="text-muted/60">·</span>
                    <span>{formatCountdown(it.airingAt, nowMs ?? 0, t('aired'))}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadIcsReminder(
                      {
                        uid: `animeloft-sched-${it.mediaId}-${it.episode}-${it.airingAt}`,
                        title: `${it.title} — EP ${it.episode}`,
                        description: `${it.title} · ${t('epLabel', { ep: it.episode })}`,
                        startMs: it.airingAt * 1000,
                        durationMinutes: 25
                      },
                      `animeloft-${it.mediaId}-ep${it.episode}`
                    )
                  }
                  title={t('addToCalendar')}
                  aria-label={t('addToCalendar')}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-text/[0.08] bg-surface text-accent-hi transition-colors hover:border-accent-hi hover:bg-accent hover:text-white"
                >
                  <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* 7-Day Simulcast Tabs */}
        <div
          role="tablist"
          aria-label={t('title')}
          className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1"
        >
          {days.map((d) => {
            const active = d.key === selectedDay;
            const count = grouped[d.key]?.length ?? 0;
            return (
              <button
                key={d.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedDay(d.key)}
                className={`flex min-h-[56px] min-w-[96px] shrink-0 flex-col items-center justify-center rounded-xl border px-4 py-2 transition-colors duration-150 ${
                  active
                    ? 'border-accent bg-accent text-white'
                    : 'border-text/[0.08] bg-surface/65 text-muted hover:border-text/20 hover:bg-raised hover:text-text'
                }`}
              >
                <span className="text-xs font-bold capitalize">{d.weekday}</span>
                <span className={`font-mono text-[11px] tabular-nums ${active ? 'text-white/90' : 'text-muted'}`}>
                  {d.dateLabel} · {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search + Timezone + All / Upcoming / Aired + My List Only */}
        <div className="flex flex-wrap items-center gap-2 self-start">
          <label className="relative inline-flex min-h-[38px] w-44 items-center sm:w-52">
            <Search className="pointer-events-none absolute start-2.5 h-3.5 w-3.5 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={scheduleQuery}
              onChange={(e) => setScheduleQuery(e.target.value)}
              placeholder={
                locale.startsWith('pt')
                  ? 'Filtrar por título...'
                  : locale.startsWith('es')
                    ? 'Filtrar por título...'
                    : 'Filter by title...'
              }
              aria-label="Filter schedule by title"
              className="min-h-[38px] w-full rounded-xl border border-text/[0.1] bg-surface/65 pe-7 ps-8 text-xs font-medium text-text placeholder:text-muted outline-none transition-colors focus:border-accent-hi focus:ring-2 focus:ring-accent-hi/20"
            />
            {scheduleQuery && (
              <button
                type="button"
                onClick={() => setScheduleQuery('')}
                aria-label="Clear filter"
                className="absolute end-1.5 grid h-6 w-6 place-items-center rounded-lg text-muted hover:text-text"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </label>

          {tzLabel && (
            <span className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-text/[0.08] bg-surface/65 px-2.5 font-mono text-[11px] font-medium text-muted">
              <Clock className="h-3 w-3 text-accent-hi" aria-hidden="true" />
              {tzLabel}
            </span>
          )}

          <button
            type="button"
            onClick={() => setMyListOnly((v) => !v)}
            aria-pressed={myListOnly}
            className={`loft-btn loft-btn-sm shrink-0 ${
              myListOnly ? 'loft-btn-primary' : 'loft-btn-secondary'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${myListOnly ? 'fill-current' : 'text-accent-hi'}`} aria-hidden="true" />
            <span>{t('myListOnly')}</span>
          </button>

          <div className="inline-flex shrink-0 rounded-xl border border-text/[0.08] bg-surface/65 p-1">
            {(['all', 'upcoming', 'aired'] as const).map((mode) => {
              const label = mode === 'all' ? tTabs('all') : mode === 'upcoming' ? tTabs('upcoming') : t('aired');
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setStatusFilter(mode)}
                  className={`min-h-[34px] whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors ${
                    statusFilter === mode ? 'bg-accent text-white' : 'text-muted hover:text-text'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {loadingFallback ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl border border-text/[0.08] bg-surface/60" />
          ))}
        </div>
      ) : fallbackError && items.length === 0 ? (
        <div className="rounded-2xl border border-text/[0.08] bg-surface/60 py-16 text-center text-muted">
          <p className="mb-4">{tb('failed')}</p>
          <button
            type="button"
            onClick={() => void loadScheduleFallback()}
            className="loft-btn loft-btn-primary"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{tb('retry')}</span>
          </button>
        </div>
      ) : !activeItems.length ? (
        <div className="rounded-2xl border border-text/[0.08] bg-surface/60 py-16 text-center text-muted">
          <CalendarDays className="mx-auto mb-3 h-8 w-8 text-accent-hi" aria-hidden="true" />
          <p>{myListOnly ? t('myListEmpty') : t('empty')}</p>
          {(myListOnly || statusFilter !== 'all' || normQuery) && (
            <button
              type="button"
              onClick={() => {
                setMyListOnly(false);
                setStatusFilter('all');
                setScheduleQuery('');
              }}
              className="loft-btn loft-btn-secondary loft-btn-sm mt-4"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {locale.startsWith('pt')
                  ? 'Limpar filtros'
                  : locale.startsWith('es')
                    ? 'Limpiar filtros'
                    : 'Clear filters'}
              </span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {activeItems.map((it) => {
            const aired = nowMs !== null && it.airingAt * 1000 <= nowMs;
            const inMyList = myAnimeIds.has(it.mediaId);
            const timeStr = timeFmt.format(new Date(it.airingAt * 1000));
            const statusText = formatCountdown(it.airingAt, nowMs ?? 0, t('aired'));

            return (
              <div
                key={it.id}
                className={`group flex items-center gap-3.5 rounded-2xl border p-3 transition-colors ${
                  inMyList && !myListOnly
                    ? 'border-accent-hi/45 bg-accent/[0.07] hover:border-accent-hi/75'
                    : 'border-text/[0.08] bg-surface/65 hover:border-text/20 hover:bg-raised/60'
                }`}
              >
                <Link
                  href={`/anime/${it.mediaId}`}
                  data-nav-card="true"
                  className="relative aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-xl border border-text/[0.08] bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                >
                  <CoverImage
                    src={it.cover}
                    isAdult={it.isAdult}
                    fallbackTitle={it.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  {it.isAdult && (
                    <span className="absolute end-1 top-1 rounded bg-red-600 px-1 py-0.5 text-[10px] font-bold text-white">
                      18+
                    </span>
                  )}
                  {inMyList && !myListOnly && (
                    <span
                      title={t('myListOnly')}
                      aria-label={t('myListOnly')}
                      className="absolute start-1 top-1 grid h-5 w-5 place-items-center rounded-md bg-accent/95 text-white shadow-sm"
                    >
                      <Heart className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                    </span>
                  )}
                </Link>

                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tabular-nums">
                    <span className="inline-flex items-center gap-1 text-text">
                      <Clock className="h-3 w-3 text-accent-hi" aria-hidden="true" />
                      {timeStr}
                    </span>
                    <span className="text-muted/60">·</span>
                    <span className={aired ? 'text-emerald-400' : 'text-accent-hi'}>
                      {statusText}
                    </span>
                    {it.score && (
                      <>
                        <span className="text-muted/60">·</span>
                        <span className="text-amber-400">★ {it.score}</span>
                      </>
                    )}
                  </div>

                  <Link
                    href={`/anime/${it.mediaId}`}
                    className="clamp-2 text-sm font-semibold leading-snug text-text transition-colors hover:text-accent-hi"
                  >
                    {it.title}
                  </Link>

                  <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                    <span className="text-xs font-medium tabular-nums text-muted">
                      {t('epLabel', { ep: it.episode })}
                      {it.format ? ` · ${it.format}` : ''}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {!aired && (
                        <button
                          type="button"
                          onClick={() =>
                            downloadIcsReminder(
                              {
                                uid: `animeloft-sched-${it.mediaId}-${it.episode}-${it.airingAt}`,
                                title: `${it.title} — EP ${it.episode}`,
                                description: `${it.title} · ${t('epLabel', { ep: it.episode })}`,
                                startMs: it.airingAt * 1000,
                                durationMinutes: 25
                              },
                              `animeloft-${it.mediaId}-ep${it.episode}`
                            )
                          }
                          title={t('addToCalendar')}
                          aria-label={t('addToCalendar')}
                          className="grid h-[34px] w-[34px] place-items-center rounded-xl border border-text/[0.08] bg-card text-muted transition-colors hover:border-accent-hi hover:text-accent-hi"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                      <Link
                        href={`/watch/${it.mediaId}?ep=${it.episode}`}
                        className="loft-btn loft-btn-primary loft-btn-sm min-h-[34px] px-3"
                      >
                        <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                        <span>{t('watchEp')}</span>
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
