'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { ANILIST_API } from '@/lib/anilist-helpers';
import { useAuth } from './auth-provider';
import { CoverImage } from './cover-image';
import { RailScroller } from './rail-scroller';

function fmtTimestamp(sec?: number): string | null {
  if (!sec || !Number.isFinite(sec) || sec < 10) return null;
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface HydratedMeta {
  format?: string | null;
  year?: number | null;
  score?: number | null;
}

export function ContinueWatching() {
  const t = useTranslations('rows');
  const tList = useTranslations('list');
  const { continueMap, removeContinue, saveContinue } = useAuth();
  const [privacyHidden, setPrivacyHidden] = useState(false);
  const [hydratedMeta, setHydratedMeta] = useState<Record<number, HydratedMeta>>({});
  const fetchedIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const sync = () => setPrivacyHidden(localStorage.getItem('loft_privacy_home') === '1');
    sync();
    window.addEventListener('loft:privacy-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('loft:privacy-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const items = useMemo(
    () =>
      Object.values(continueMap)
        .sort((a, b) => b.updated - a.updated)
        .slice(0, 14),
    [continueMap]
  );

  useEffect(() => {
    const missing = items.filter(
      (c) =>
        !fetchedIdsRef.current.has(c.id) &&
        (!c.year || typeof c.score !== 'number' || !c.format)
    );
    if (!missing.length) return;
    const ids = missing.map((c) => c.id);
    for (const id of ids) fetchedIdsRef.current.add(id);

    let alive = true;
    (async () => {
      const updates: Record<number, HydratedMeta> = {};

      // 1. Single batched AniList GraphQL query for all missing IDs
      try {
        const res = await fetch(ANILIST_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            query: `query($ids:[Int]){Page(page:1,perPage:20){media(id_in:$ids,type:ANIME){id format seasonYear averageScore}}}`,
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
                  seasonYear?: number | null;
                  averageScore?: number | null;
                }>;
              };
            };
          };
          for (const m of json.data?.Page?.media || []) {
            updates[m.id] = {
              format: m.format ?? null,
              year: m.seasonYear ?? null,
              score: typeof m.averageScore === 'number' ? m.averageScore : null
            };
          }
        }
      } catch {
        // fall through to /api/v1/anime/{id}
      }

      // 2. Fallback to our own /api/v1/anime/{id} (Kitsu/Jikan enriched) for any IDs AniList missed
      const stillMissing = ids.filter((id) => !updates[id]);
      if (stillMissing.length > 0) {
        await Promise.all(
          stillMissing.slice(0, 8).map(async (id) => {
            try {
              const r = await fetch(`/api/v1/anime/${id}`);
              if (!r.ok) return;
              const d = (await r.json()) as {
                format?: string | null;
                year?: number | null;
                score?: number | null;
              };
              if (d.format || d.year || typeof d.score === 'number') {
                updates[id] = {
                  format: d.format ?? null,
                  year: d.year ?? null,
                  score: typeof d.score === 'number' ? d.score : null
                };
              }
            } catch {
              // ignore individual fallback errors
            }
          })
        );
      }

      if (!alive || !Object.keys(updates).length) return;
      setHydratedMeta((prev) => ({ ...prev, ...updates }));

      for (const item of missing) {
        const meta = updates[item.id];
        if (!meta) continue;
        saveContinue({
          ...item,
          format: meta.format ?? item.format ?? null,
          year: typeof meta.year === 'number' ? meta.year : item.year ?? null,
          score: typeof meta.score === 'number' ? meta.score : item.score ?? null
        });
      }
    })();

    return () => {
      alive = false;
    };
  }, [items, saveContinue]);

  if (privacyHidden || !items.length) return null;

  return (
    <section className="wrap mt-8 md:mt-10">
      <div className="mb-3.5 flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-semibold tracking-tight text-text md:text-2xl">{t('continueWatching')}</h2>
        <Link href="/list" className="text-xs font-semibold text-accent-hi transition-colors hover:text-accent md:text-sm">
          {t('seeAll')}
        </Link>
      </div>
      <RailScroller>
        {items.map((c) => {
          const pct = c.duration && c.time ? Math.min(100, Math.round((c.time / c.duration) * 100)) : 20;
          const timeStamp = fmtTimestamp(c.time);
          const meta = hydratedMeta[c.id];
          const fmt = c.format ?? meta?.format ?? null;
          const year = c.year ?? meta?.year ?? null;
          const rawScore = typeof c.score === 'number' ? c.score : meta?.score;
          const score = typeof rawScore === 'number' && rawScore > 0 ? (rawScore / 10).toFixed(1) : null;
          const metaLine = [fmt, year].filter(Boolean).join(' · ');

          return (
            <div key={c.id} className="group relative flex w-[148px] shrink-0 snap-start flex-col gap-1.5 sm:w-[172px] md:w-[188px]">
              <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card transition-transform duration-300 group-hover:-translate-y-1">
                <Link
                  href={`/watch/${c.id}?ep=${c.ep}`}
                  aria-label={`${c.title} EP ${c.ep}`}
                  data-nav-card="true"
                  className="block h-full w-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                >
                  <CoverImage
                    src={c.cover}
                    animeId={c.id}
                    fallbackTitle={c.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 grid place-items-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                    <span className="grid h-12 w-12 place-items-center rounded-full bg-accent text-white shadow-lg">
                      <Play className="h-5 w-5 fill-current ps-0.5" aria-hidden="true" />
                    </span>
                  </div>
                  <span className="absolute bottom-2 start-2 rounded-md bg-black/80 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                    EP {c.ep}{timeStamp ? ` · ${timeStamp}` : ''}
                  </span>
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                    <div className="h-full bg-accent-hi" style={{ width: `${pct}%` }} />
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => removeContinue(c.id)}
                  aria-label={tList('remove', { title: c.title })}
                  className="absolute end-1.5 top-1.5 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white opacity-90 backdrop-blur transition-all hover:bg-red-500 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <Link href={`/watch/${c.id}?ep=${c.ep}`} tabIndex={-1} className="flex min-w-0 flex-col gap-0.5 rounded-md focus-visible:outline-none">
                <span className="clamp-2 text-[13px] font-semibold leading-snug text-text transition-colors group-hover:text-accent-hi md:text-sm">
                  {c.title}
                </span>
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