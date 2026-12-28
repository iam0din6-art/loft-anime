'use client';

import { useEffect, useRef, useState } from 'react';
import { BookOpen, FileText, X } from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { ANILIST_API } from '@/lib/anilist-helpers';
import { CoverImage } from './cover-image';
import { RailScroller } from './rail-scroller';

interface MangaProgressEntry {
  mangaId: number;
  title: string;
  cover?: string;
  chapterId?: string;
  chapterLabel?: string;
  chapterTitle?: string | null;
  chapterNum?: string | number;
  totalChapters?: number | null;
  page?: number;
  totalPages?: number;
  readPct?: number;
  countryOfOrigin?: string | null;
  format?: string | null;
  year?: number | null;
  score?: number | null;
  updatedAt?: number;
  updated?: number;
}

interface HydratedMangaMeta {
  countryOfOrigin?: string | null;
  format?: string | null;
  year?: number | null;
  score?: number | null;
  totalChapters?: number | null;
}

function originLabelOf(country: string | null | undefined, format: string | null | undefined, locale: string): string {
  if (country === 'KR') return 'Manhwa';
  if (country === 'CN') return 'Manhua';
  if (format === 'NOVEL') return 'Novel';
  if (format === 'ONE_SHOT') return 'One-shot';
  return locale.startsWith('pt') ? 'Mangá' : locale.startsWith('es') ? 'Manga' : 'Manga';
}

function parseChapterFloat(raw?: string | number): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  if (typeof raw === 'string') {
    const n = Number.parseFloat(raw);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

export function ContinueReadingManga({ className = '' }: { className?: string }) {
  const locale = useLocale();
  const [items, setItems] = useState<MangaProgressEntry[]>([]);
  const [hydratedMeta, setHydratedMeta] = useState<Record<number, HydratedMangaMeta>>({});
  const fetchedIdsRef = useRef<Set<number>>(new Set());

  const load = () => {
    try {
      const raw = localStorage.getItem('loft_manga_progress');
      if (!raw) {
        setItems([]);
        return;
      }
      const parsed = JSON.parse(raw) as Record<string, MangaProgressEntry>;
      const list = Object.entries(parsed || {})
        .map(([k, v]) => ({
          ...v,
          mangaId: Number(v.mangaId || k)
        }))
        .filter((x) => Number.isFinite(x.mangaId) && x.mangaId > 0 && x.title)
        .sort((a, b) => (b.updatedAt || b.updated || 0) - (a.updatedAt || a.updated || 0))
        .slice(0, 12);
      setItems(list);
    } catch {
      setItems([]);
    }
  };

  useEffect(() => {
    load();
    window.addEventListener('storage', load);
    return () => window.removeEventListener('storage', load);
  }, []);

  useEffect(() => {
    const missing = items.filter(
      (m) =>
        !fetchedIdsRef.current.has(m.mangaId) &&
        (!m.year || typeof m.score !== 'number' || !m.countryOfOrigin || typeof m.totalChapters !== 'number')
    );
    if (!missing.length) return;
    const ids = missing.map((m) => m.mangaId);
    for (const id of ids) fetchedIdsRef.current.add(id);

    let alive = true;
    (async () => {
      const updates: Record<number, HydratedMangaMeta> = {};

      try {
        const res = await fetch(ANILIST_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            query: `query($ids:[Int]){Page(page:1,perPage:20){media(id_in:$ids,type:MANGA){id format countryOfOrigin startDate{year} averageScore chapters}}}`,
            variables: { ids }
          })
        });
        if (res.ok) {
          const json = (await res.json()) as {
            data?: {
              Page?: {
                media?: Array<{
                  id: number;
                  format?: string | null;
                  countryOfOrigin?: string | null;
                  startDate?: { year?: number | null } | null;
                  averageScore?: number | null;
                  chapters?: number | null;
                }>;
              };
            };
          };
          for (const m of json.data?.Page?.media || []) {
            updates[m.id] = {
              format: m.format ?? null,
              countryOfOrigin: m.countryOfOrigin ?? null,
              year: typeof m.startDate?.year === 'number' ? m.startDate.year : null,
              score: typeof m.averageScore === 'number' ? m.averageScore : null,
              totalChapters: typeof m.chapters === 'number' && m.chapters > 0 ? m.chapters : null
            };
          }
        }
      } catch {
        // ignore transient network errors
      }

      if (!alive || !Object.keys(updates).length) return;
      setHydratedMeta((prev) => ({ ...prev, ...updates }));

      // Merge hydrated metadata back into localStorage without overwriting newer reading state
      try {
        const raw = localStorage.getItem('loft_manga_progress');
        if (!raw) return;
        const parsed = JSON.parse(raw) as Record<string, MangaProgressEntry>;
        let changed = false;
        for (const [idStr, meta] of Object.entries(updates)) {
          const existing = parsed[idStr];
          if (!existing) continue;
          parsed[idStr] = {
            ...existing,
            format: meta.format ?? existing.format ?? null,
            countryOfOrigin: meta.countryOfOrigin ?? existing.countryOfOrigin ?? null,
            year: typeof meta.year === 'number' ? meta.year : existing.year ?? null,
            score: typeof meta.score === 'number' ? meta.score : existing.score ?? null,
            totalChapters:
              typeof meta.totalChapters === 'number' && meta.totalChapters > 0
                ? meta.totalChapters
                : existing.totalChapters ?? null
          };
          changed = true;
        }
        if (changed) {
          localStorage.setItem('loft_manga_progress', JSON.stringify(parsed));
        }
      } catch {
        // ignore storage errors
      }
    })();

    return () => {
      alive = false;
    };
  }, [items]);

  function removeEntry(mangaId: number) {
    try {
      const raw = localStorage.getItem('loft_manga_progress');
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, MangaProgressEntry>;
      delete parsed[String(mangaId)];
      localStorage.setItem('loft_manga_progress', JSON.stringify(parsed));
      setItems((prev) => prev.filter((item) => item.mangaId !== mangaId));
    } catch {
      // ignore storage error
    }
  }

  if (!items.length) return null;

  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');
  const heading = isPt ? 'Continuar Lendo' : isEs ? 'Seguir Leyendo' : 'Continue Reading';
  const chPrefix = isPt || isEs ? 'Cap.' : 'Ch.';
  const pageShort = isPt ? 'pág.' : isEs ? 'pág.' : 'p.';
  const seeAllLabel = isPt ? 'Ver tudo' : isEs ? 'Ver todo' : 'See all';

  return (
    <section className={className || 'mb-8'}>
      <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-line/10 pb-2.5">
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-text md:text-2xl">
          <BookOpen className="h-5 w-5 shrink-0 text-accent-hi" aria-hidden="true" />
          <span>{heading}</span>
        </h2>
        <Link href="/list" className="whitespace-nowrap text-xs font-semibold text-accent-hi transition-colors hover:text-accent md:text-sm">
          {seeAllLabel}
        </Link>
      </div>
      <RailScroller>
        {items.map((item) => {
          const chQuery = item.chapterId ? `?ch=${encodeURIComponent(item.chapterId)}` : '';
          const meta = hydratedMeta[item.mangaId];
          const country = item.countryOfOrigin ?? meta?.countryOfOrigin ?? null;
          const format = item.format ?? meta?.format ?? null;
          const year = item.year ?? meta?.year ?? null;
          const rawScore = typeof item.score === 'number' ? item.score : meta?.score;
          const score = typeof rawScore === 'number' && rawScore > 0 ? (rawScore / 10).toFixed(1) : null;
          const totalChs =
            typeof item.totalChapters === 'number' && item.totalChapters > 0
              ? item.totalChapters
              : typeof meta?.totalChapters === 'number' && meta.totalChapters > 0
                ? meta.totalChapters
                : null;
          const chNumStr =
            item.chapterNum !== undefined && item.chapterNum !== null && String(item.chapterNum).trim() !== ''
              ? String(item.chapterNum).trim()
              : null;
          const chNumFloat = parseChapterFloat(item.chapterNum);
          const chLabel = chNumStr
            ? `${chPrefix} ${chNumStr}`
            : item.chapterLabel || '';
          const ariaCh = totalChs && chLabel ? `${chLabel} / ${totalChs}` : chLabel;

          const hasPageInfo =
            typeof item.page === 'number' &&
            item.page > 0 &&
            typeof item.totalPages === 'number' &&
            item.totalPages > 0;
          const hasReadPct = typeof item.readPct === 'number' && item.readPct > 0;
          const chPct =
            totalChs && totalChs > 0 && chNumFloat > 0
              ? Math.min(100, Math.max(4, Math.round((chNumFloat / totalChs) * 100)))
              : 0;
          const progressPct = hasReadPct
            ? Math.min(100, Math.max(4, Math.round(item.readPct as number)))
            : hasPageInfo
              ? Math.min(100, Math.max(4, Math.round(((item.page as number) / (item.totalPages as number)) * 100)))
              : chPct;
          const showBottomLabel = hasPageInfo || hasReadPct || chPct > 0;

          const originLabel = originLabelOf(country, format, locale);
          const metaLine = [originLabel, year].filter(Boolean).join(' · ');

          return (
            <div
              key={item.mangaId}
              className="group relative flex w-[148px] shrink-0 snap-start flex-col gap-1.5 sm:w-[172px] md:w-[188px]"
            >
              <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-text/[0.1] bg-card transition-[transform,border-color,box-shadow] duration-300 group-hover:-translate-y-1 group-hover:border-accent-hi/60 group-hover:shadow-[0_14px_30px_rgba(0,0,0,0.34)]">
                <Link
                  href={`/manga/${item.mangaId}${chQuery}`}
                  aria-label={`${item.title}${ariaCh ? ` ${ariaCh}` : ''}`}
                  data-nav-card="true"
                  className="block h-full w-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                >
                  <CoverImage
                    src={item.cover || ''}
                    animeId={item.mangaId}
                    mediaType="manga"
                    alt={item.title}
                    fallbackTitle={item.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />

                  {/* Top subtle scrim for crisp chapter badge */}
                  <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-14 bg-gradient-to-b from-black/65 via-black/25 to-transparent" />

                  {/* Chapter / Total badge (always visible above poster) */}
                  {chLabel && (
                    <span className="pointer-events-none absolute start-2 top-2 z-10 inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/75 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-white shadow-md backdrop-blur-sm">
                      <span className="text-accent-hi">{chLabel}</span>
                      {totalChs && <span className="text-white/65">/ {totalChs}</span>}
                    </span>
                  )}

                  {/* Hover read overlay */}
                  <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-black/45 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-within:opacity-100">
                    <span className="grid h-12 w-12 place-items-center rounded-full bg-accent text-white shadow-[0_8px_28px_rgb(var(--c-accent)/0.65)] transition-transform duration-200 group-hover:scale-105">
                      <BookOpen className="h-5 w-5" aria-hidden="true" />
                    </span>
                  </div>

                  {/* Bottom scrim + page/progress row + bar */}
                  {showBottomLabel && (
                    <>
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-20 bg-gradient-to-t from-black/95 via-black/60 to-transparent" />
                      <div className="pointer-events-none absolute inset-x-2 bottom-2.5 z-10 flex items-center justify-between gap-1 font-mono text-[11px] font-semibold tabular-nums text-white drop-shadow">
                        {hasPageInfo ? (
                          <span className="inline-flex min-w-0 items-center gap-1 truncate">
                            <FileText className="h-3 w-3 shrink-0 text-accent-hi" aria-hidden="true" />
                            <span className="truncate">
                              {pageShort} {item.page}
                              <span className="hidden font-normal text-white/65 sm:inline"> / {item.totalPages}</span>
                            </span>
                          </span>
                        ) : (
                          <span className="truncate text-white/85">{chLabel}</span>
                        )}
                        <span className="shrink-0 rounded bg-black/55 px-1 py-0.5 text-[10px] font-semibold text-white/85">
                          {progressPct}%
                        </span>
                      </div>
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-1.5 bg-white/25">
                        <div className="h-full bg-accent-hi transition-[width] duration-300" style={{ width: `${progressPct}%` }} />
                      </div>
                    </>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={() => removeEntry(item.mangaId)}
                  aria-label={`Remover ${item.title}`}
                  className="absolute end-1.5 top-1.5 z-20 grid h-8 w-8 place-items-center rounded-full bg-black/75 text-white opacity-90 backdrop-blur transition-[opacity,background-color] hover:bg-red-500 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <Link
                href={`/manga/${item.mangaId}${chQuery}`}
                tabIndex={-1}
                className="flex min-w-0 flex-col gap-0.5 rounded-md focus-visible:outline-none"
              >
                <span className="clamp-2 text-[13px] font-semibold leading-snug text-text transition-colors group-hover:text-accent-hi md:text-sm">
                  {item.title}
                </span>
                {item.chapterTitle && (
                  <span className="truncate text-[11px] font-medium text-text/75">
                    {item.chapterTitle}
                  </span>
                )}
                {(metaLine || score) && (
                  <span className="flex items-center gap-1 truncate font-mono text-[11px] font-medium tabular-nums text-muted md:text-xs">
                    <span className="truncate">{metaLine}</span>
                    {score && (
                      <>
                        {metaLine && <span aria-hidden="true">·</span>}
                        <span className="shrink-0 font-semibold text-amber-400">★ {score}</span>
                      </>
                    )}
                  </span>
                )}
              </Link>
            </div>
          );
        })}
      </RailScroller>
    </section>
  );
}
