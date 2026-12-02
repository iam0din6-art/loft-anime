'use client';

import { motion, useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { RotateCcw } from 'lucide-react';
import { usePathname, useRouter } from '@/i18n/navigation';

const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];
const FORMAT_TABS = ['', 'TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL', 'TV_SHORT'];
const SORTS = ['POPULARITY_DESC', 'TRENDING_DESC', 'SCORE_DESC', 'START_DATE_DESC', 'FAVOURITES_DESC'];
const SORT_KEYS: Record<string, string> = {
  POPULARITY_DESC: 'popular',
  TRENDING_DESC: 'trending',
  SCORE_DESC: 'topRated',
  START_DATE_DESC: 'newest',
  FAVOURITES_DESC: 'mostFavorited'
};

export interface FilterState {
  year: string;
  season: string;
  format: string;
  genre: string;
  studio: string;
  sort: string;
}

export function FilterBar({
  genres,
  studios,
  value
}: {
  genres: string[];
  studios: { id: number; name: string }[];
  value: FilterState;
}) {
  const t = useTranslations('browse');
  const ts = useTranslations('sorts');
  const tt = useTranslations('tabs');
  const router = useRouter();
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();

  const field =
    'min-h-[40px] w-full rounded-xl border border-line/20 bg-surface px-3 py-1.5 text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi';
  const now = new Date().getFullYear() + 1;
  const currentSort = value.sort || 'POPULARITY_DESC';
  const hasFilters = Boolean(
    value.year ||
      value.season ||
      value.format ||
      value.genre ||
      value.studio ||
      (value.sort && value.sort !== 'POPULARITY_DESC')
  );

  function update(patch: Partial<FilterState>) {
    const next: FilterState = { ...value, ...patch };
    const params = new URLSearchParams();
    (Object.keys(next) as (keyof FilterState)[]).forEach((k) => {
      const v = next[k];
      if (!v) return;
      if (k === 'sort' && v === 'POPULARITY_DESC') return;
      params.set(k, v);
    });
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div className="space-y-3 rounded-2xl border border-line/20 bg-surface/80 p-3.5 shadow-lg backdrop-blur-xl">
      {/* Streaming Format Segmented Tabs */}
      <div
        role="tablist"
        aria-label={t('format')}
        className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl bg-raised/50 p-1"
      >
        {FORMAT_TABS.map((f) => {
          const active = value.format === f;
          const label = f === '' ? tt('all') : f.replace('_', ' ');
          return (
            <button
              key={f || 'ALL'}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => update({ format: f })}
              className={`relative min-h-[38px] shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                active ? 'text-white' : 'text-muted hover:text-text'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="browse-format-pill"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.1 }
                      : { type: 'spring', stiffness: 380, damping: 32 }
                  }
                  className="absolute inset-0 rounded-lg bg-accent shadow-sm"
                />
              )}
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}
      </div>

      {/* Quick Studio Chips */}
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wider text-muted pe-1">
          {t('studio')}:
        </span>
        {studios.slice(0, 8).map((st) => {
          const active = value.studio === String(st.id);
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => update({ studio: active ? '' : String(st.id) })}
              className={`min-h-[30px] shrink-0 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                active
                  ? 'border-accent-hi bg-accent text-white'
                  : 'border-line/20 bg-raised/50 text-muted hover:border-line/40 hover:text-text'
              }`}
            >
              {st.name}
            </button>
          );
        })}
      </div>

      {/* Sort Tabs + Genre/Studio/Year/Season selectors */}
      <div className="flex flex-col gap-3 border-t border-line/15 pt-3 lg:flex-row lg:items-center lg:justify-between">
        <div role="tablist" aria-label={t('sort')} className="no-scrollbar flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
          {SORTS.map((s) => {
            const active = currentSort === s;
            return (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => update({ sort: s })}
                className={`relative min-h-[38px] shrink-0 whitespace-nowrap px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active ? 'text-accent-hi' : 'text-muted hover:text-text'
                }`}
              >
                {ts(SORT_KEYS[s])}
                {active && (
                  <motion.span
                    layoutId="browse-sort-line"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0.1 }
                        : { type: 'spring', stiffness: 380, damping: 32 }
                    }
                    className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-full bg-accent-hi"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 lg:flex lg:items-center">
          <select value={value.studio} onChange={(e) => update({ studio: e.target.value })} className={field} aria-label={t('studio')}>
            <option value="">{t('anyStudio')}</option>
            {studios.map((st) => (
              <option key={st.id} value={String(st.id)}>
                {st.name}
              </option>
            ))}
          </select>

          <select value={value.genre} onChange={(e) => update({ genre: e.target.value })} className={field} aria-label={t('genre')}>
            <option value="">{t('anyGenre')}</option>
            {genres.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <select value={value.year} onChange={(e) => update({ year: e.target.value })} className={field} aria-label={t('year')}>
            <option value="">{t('anyYear')}</option>
            {Array.from({ length: now - 1960 }, (_, i) => now - i).map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>

          <select value={value.season} onChange={(e) => update({ season: e.target.value })} className={field} aria-label={t('season')}>
            <option value="">{t('anySeason')}</option>
            {SEASONS.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0) + s.slice(1).toLowerCase()}
              </option>
            ))}
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={() => router.push(pathname, { scroll: false })}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-raised px-3.5 py-1.5 text-xs font-semibold text-text transition-colors hover:bg-accent hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('clear')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}