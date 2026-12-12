'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clock, Heart, Play } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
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

export function ScheduleView({ items }: { items: SerializedScheduleItem[] }) {
  const locale = useLocale();
  const t = useTranslations('schedule');
  const tTabs = useTranslations('tabs');
  const { favs, continueMap, anilistLists, localStatuses } = useAuth();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [statusFilter, setStatusFilter] = useState<'all' | 'upcoming' | 'aired'>('all');
  const [myListOnly, setMyListOnly] = useState(false);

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
    const timer = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  const days = useMemo(() => {
    const list: { key: string; weekday: string; dateLabel: string }[] = [];
    const wdFmt = new Intl.DateTimeFormat(locale, { weekday: 'short' });
    const dtFmt = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit' });

    const base = new Date();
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
  }, [locale]);

  const [selectedDay, setSelectedDay] = useState<string>(days[0]?.key || '');

  const grouped = useMemo(() => {
    const map: Record<string, SerializedScheduleItem[]> = {};
    for (const d of days) map[d.key] = [];
    for (const item of items) {
      if (myListOnly && !myAnimeIds.has(item.mediaId)) continue;
      const k = dayKey(item.airingAt);
      if (map[k]) map[k].push(item);
    }
    return map;
  }, [days, items, myListOnly, myAnimeIds]);

  const dayItems = useMemo(() => grouped[selectedDay] ?? [], [grouped, selectedDay]);
  const activeItems = useMemo(() => {
    if (statusFilter === 'all') return dayItems;
    return dayItems.filter((it) => {
      const isAired = it.airingAt * 1000 <= nowMs;
      return statusFilter === 'aired' ? isAired : !isAired;
    });
  }, [dayItems, statusFilter, nowMs]);

  const timeFmt = useMemo(
    () => new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }),
    [locale]
  );

  return (
    <div className="space-y-6">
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
                className={`flex min-h-[54px] min-w-[92px] shrink-0 flex-col items-center justify-center rounded-2xl border px-4 py-2 transition-colors ${
                  active
                    ? 'border-accent-hi bg-accent text-white shadow-md'
                    : 'border-line/20 bg-surface/80 text-muted hover:bg-raised hover:text-text'
                }`}
              >
                <span className="text-xs font-bold uppercase tracking-wide">{d.weekday}</span>
                <span className={`text-[11px] tabular-nums ${active ? 'text-white/90' : 'text-muted'}`}>
                  {d.dateLabel} · {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* All / Upcoming / Aired + My List Only */}
        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => setMyListOnly((v) => !v)}
            aria-pressed={myListOnly}
            className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
              myListOnly
                ? 'border-accent-hi bg-accent text-white shadow-sm'
                : 'border-line/20 bg-surface/80 text-muted hover:border-accent-hi/50 hover:text-text'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${myListOnly ? 'fill-current' : 'text-accent-hi'}`} aria-hidden="true" />
            <span>{t('myListOnly')}</span>
          </button>

          <div className="inline-flex shrink-0 rounded-xl border border-line/20 bg-surface/80 p-1">
            {(['all', 'upcoming', 'aired'] as const).map((mode) => {
              const label = mode === 'all' ? tTabs('all') : mode === 'upcoming' ? tTabs('upcoming') : t('aired');
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setStatusFilter(mode)}
                  className={`min-h-[34px] whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors ${
                    statusFilter === mode ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-text'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {!activeItems.length ? (
        <div className="rounded-2xl border border-line/15 bg-surface/60 py-16 text-center text-muted">
          <CalendarDays className="mx-auto mb-3 h-8 w-8 text-accent-hi" aria-hidden="true" />
          <p>{myListOnly ? t('myListEmpty') : t('empty')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {activeItems.map((it) => {
            const aired = it.airingAt * 1000 <= nowMs;
            const timeStr = timeFmt.format(new Date(it.airingAt * 1000));
            const statusText = formatCountdown(it.airingAt, nowMs, t('aired'));

            return (
              <div
                key={it.id}
                className="group flex items-center gap-3.5 rounded-2xl border border-line/15 bg-surface/75 p-3 transition-colors hover:border-accent-hi/50 hover:bg-raised/60"
              >
                <Link
                  href={`/anime/${it.mediaId}`}
                  data-nav-card="true"
                  className="relative aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-xl border border-line/20 bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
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

                    <Link
                      href={`/watch/${it.mediaId}?ep=${it.episode}`}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-accent px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-accent-hi"
                    >
                      <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                      <span>{t('watchEp')}</span>
                    </Link>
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
