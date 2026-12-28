'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, BookOpen, CalendarClock } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useAuth } from './auth-provider';

interface ReleaseItem {
  mediaId: number;
  episode: number;
  airingAt: number;
  title: string;
  cover: string;
}

interface MangaReleaseItem {
  mediaId: number;
  title: string;
  cover: string;
  chapters: number | null;
  updatedAt: number;
}

export function ReleaseBell() {
  const locale = useLocale();
  const t = useTranslations('releases');
  const { favs, mangaFavs, continueMap, anilistLists, anilistMangaLists, localStatuses } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ReleaseItem[]>([]);
  const [mangaItems, setMangaItems] = useState<MangaReleaseItem[]>([]);
  const [mangaHistoryIds, setMangaHistoryIds] = useState<number[]>([]);
  const [seenKey, setSeenKey] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('loft_manga_progress');
      if (raw) {
        const map = JSON.parse(raw) as Record<string, unknown>;
        setMangaHistoryIds(
          Object.keys(map)
            .map((k) => Number(k))
            .filter((n) => Number.isInteger(n) && n > 0)
        );
      }
    } catch {
      /* ignore */
    }
  }, []);

  const trackedIds = useMemo(() => {
    const set = new Set<number>();
    for (const f of favs) set.add(f.id);
    for (const c of Object.values(continueMap)) set.add(c.id);
    for (const e of anilistLists.CURRENT ?? []) set.add(e.mediaId);
    for (const e of anilistLists.REPEATING ?? []) set.add(e.mediaId);
    for (const l of Object.values(localStatuses)) {
      if (l.status === 'CURRENT' || l.status === 'REPEATING' || l.status === 'PLANNING') {
        set.add(l.mediaId);
      }
    }
    return Array.from(set).slice(0, 45);
  }, [favs, continueMap, anilistLists.CURRENT, anilistLists.REPEATING, localStatuses]);

  const trackedMangaIds = useMemo(() => {
    const set = new Set<number>();
    for (const f of mangaFavs) set.add(f.id);
    for (const id of mangaHistoryIds) set.add(id);
    for (const e of anilistMangaLists.CURRENT ?? []) set.add(e.mediaId);
    for (const e of anilistMangaLists.REPEATING ?? []) set.add(e.mediaId);
    return Array.from(set).slice(0, 20);
  }, [mangaFavs, mangaHistoryIds, anilistMangaLists.CURRENT, anilistMangaLists.REPEATING]);

  useEffect(() => {
    setSeenKey(localStorage.getItem('loft_releases_seen') || '');
  }, []);

  useEffect(() => {
    if (!trackedIds.length && !trackedMangaIds.length) {
      setItems([]);
      setMangaItems([]);
      return;
    }
    let alive = true;
    const params = new URLSearchParams();
    if (trackedIds.length) params.set('ids', trackedIds.join(','));
    if (trackedMangaIds.length) params.set('mangaIds', trackedMangaIds.join(','));

    fetch(`/api/releases?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: ReleaseItem[]; mangaItems?: MangaReleaseItem[] } | null) => {
        if (!alive || !d) return;
        if (Array.isArray(d.items)) setItems(d.items);
        if (Array.isArray(d.mangaItems)) setMangaItems(d.mangaItems);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [trackedIds, trackedMangaIds]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onEscape() {
      setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('loft:escape', onEscape);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('loft:escape', onEscape);
    };
  }, []);

  const latestSignature = [
    ...items.map((x) => `${x.mediaId}:${x.episode}`),
    ...mangaItems.map((m) => `m:${m.mediaId}:${m.updatedAt}`)
  ].join(',');
  const hasAny = items.length > 0 || mangaItems.length > 0;
  const hasUnread = hasAny && latestSignature !== seenKey;
  const nowSec = Math.floor(Date.now() / 1000);

  function toggleOpen() {
    const next = !open;
    setOpen(next);
    if (next && latestSignature) {
      setSeenKey(latestSignature);
      localStorage.setItem('loft_releases_seen', latestSignature);
    }
  }

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        aria-label={t('title')}
        aria-expanded={open}
        title={t('title')}
        className="relative grid h-9 w-9 place-items-center rounded-xl bg-raised/80 text-text transition-colors hover:bg-accent/20"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {hasUnread && (
          <span
            className="absolute end-2 top-2 h-2 w-2 rounded-full bg-accent-hi ring-2 ring-bg"
            aria-hidden="true"
          />
        )}
      </button>

      {open && (
        <div className="absolute end-0 top-12 z-50 w-[min(330px,calc(100vw-24px))] rounded-2xl border border-text/[0.12] bg-surface p-3 shadow-[0_16px_42px_rgba(0,0,0,0.45)]">
          <div className="mb-2 flex items-center justify-between border-b border-text/[0.08] pb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-text">
              <Bell className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
              {t('title')}
            </span>
            <Link
              href="/schedule"
              onClick={() => setOpen(false)}
              className="text-[11px] font-semibold text-accent-hi hover:underline"
            >
              {t('seeSchedule')}
            </Link>
          </div>

          {hasAny ? (
            <div className="no-scrollbar flex max-h-72 flex-col gap-2 overflow-y-auto">
              {items.map((item) => {
                const aired = item.airingAt <= nowSec;
                const timeStr = new Intl.DateTimeFormat(locale, {
                  weekday: 'short',
                  hour: '2-digit',
                  minute: '2-digit'
                }).format(new Date(item.airingAt * 1000));

                return (
                  <Link
                    key={`${item.mediaId}-${item.episode}`}
                    href={`/watch/${item.mediaId}?ep=${item.episode}`}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl border border-text/[0.07] bg-raised/45 p-2 transition-colors hover:border-text/20 hover:bg-raised"
                  >
                    {item.cover && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={item.cover}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-12 w-9 shrink-0 rounded-md object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-text">{item.title}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] tabular-nums text-muted">
                        <span className={aired ? 'font-semibold text-emerald-400' : 'text-accent-hi'}>
                          {t('ep', { ep: item.episode })} · {aired ? t('aired') : timeStr}
                        </span>
                      </p>
                    </div>
                  </Link>
                );
              })}

              {mangaItems.map((m) => (
                <Link
                  key={`manga-${m.mediaId}`}
                  href={`/manga/${m.mediaId}`}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl border border-text/[0.07] bg-raised/45 p-2 transition-colors hover:border-text/20 hover:bg-raised"
                >
                  {m.cover && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={m.cover}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-12 w-9 shrink-0 rounded-md object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-text">{m.title}</p>
                    <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400">
                      <BookOpen className="h-3 w-3" aria-hidden="true" />
                      <span>{t('mangaUpdate')}</span>
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-5 text-center text-xs text-muted">
              <CalendarClock className="h-5 w-5 text-accent-hi/70" aria-hidden="true" />
              <p className="max-w-[220px] leading-relaxed">{t('empty')}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
