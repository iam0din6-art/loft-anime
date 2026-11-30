'use client';

import { useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';

const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];
const FORMATS = ['TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL', 'TV_SHORT'];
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
  sort: string;
}

export function FilterBar({ genres, value }: { genres: string[]; value: FilterState }) {
  const t = useTranslations('browse');
  const ts = useTranslations('sorts');
  const router = useRouter();
  const pathname = usePathname();

  const field =
    'w-full rounded-lg border border-line/30 bg-surface px-3 py-2 text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi';
  const now = new Date().getFullYear() + 1;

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
    <div className="grid grid-cols-2 gap-3 rounded-2xl border border-line/20 bg-surface/60 p-4 md:grid-cols-6">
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
      <select value={value.format} onChange={(e) => update({ format: e.target.value })} className={field} aria-label={t('format')}>
        <option value="">{t('anyFormat')}</option>
        {FORMATS.map((f) => (
          <option key={f} value={f}>
            {f.replace('_', ' ')}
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
      <select
        value={value.sort || 'POPULARITY_DESC'}
        onChange={(e) => update({ sort: e.target.value })}
        className={field}
        aria-label={t('sort')}
      >
        {SORTS.map((s) => (
          <option key={s} value={s}>
            {ts(SORT_KEYS[s])}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => router.push(pathname, { scroll: false })}
        className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white hover:bg-accent-hi"
      >
        {t('clear')}
      </button>
    </div>
  );
}