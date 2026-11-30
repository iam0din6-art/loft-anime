'use client';

import { useTransition } from 'react';
import { usePathname, useRouter } from '@/i18n/navigation';

const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];
const FORMATS = ['TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL', 'TV_SHORT'];
const SORTS = ['POPULARITY_DESC', 'TRENDING_DESC', 'SCORE_DESC', 'START_DATE_DESC', 'FAVOURITES_DESC'];

export interface FilterState {
  year: string;
  season: string;
  format: string;
  genre: string;
  sort: string;
}

export function FilterBar({ genres, value }: { genres: string[]; value: FilterState }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const now = new Date().getFullYear() + 1;

  function update(patch: Partial<FilterState>) {
    const next = { ...value, ...patch };
    const params = new URLSearchParams();
    (Object.keys(next) as (keyof FilterState)[]).forEach((k) => {
      if (next[k]) params.set(k, next[k]);
    });
    const qs = params.toString();
    startTransition(() => router.push(qs ? `${pathname}?${qs}` : pathname));
  }

  const field =
    'w-full rounded-lg border border-line/30 bg-surface px-3 py-2 text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi';

  return (
    <div
      className={`grid grid-cols-2 gap-3 rounded-2xl border border-line/20 bg-surface/60 p-4 md:grid-cols-6 ${
        pending ? 'opacity-60' : ''
      }`}
    >
      <select className={field} value={value.year} onChange={(e) => update({ year: e.target.value })}>
        <option value="">Any year</option>
        {Array.from({ length: now - 1960 }, (_, i) => now - i).map((y) => (
          <option key={y} value={String(y)}>
            {y}
          </option>
        ))}
      </select>
      <select className={field} value={value.season} onChange={(e) => update({ season: e.target.value })}>
        <option value="">Any season</option>
        {SEASONS.map((s) => (
          <option key={s} value={s}>
            {s.charAt(0) + s.slice(1).toLowerCase()}
          </option>
        ))}
      </select>
      <select className={field} value={value.format} onChange={(e) => update({ format: e.target.value })}>
        <option value="">Any format</option>
        {FORMATS.map((f) => (
          <option key={f} value={f}>
            {f.replace('_', ' ')}
          </option>
        ))}
      </select>
      <select className={field} value={value.genre} onChange={(e) => update({ genre: e.target.value })}>
        <option value="">Any genre</option>
        {genres.map((g) => (
          <option key={g} value={g}>
            {g}
          </option>
        ))}
      </select>
      <select className={field} value={value.sort} onChange={(e) => update({ sort: e.target.value })}>
        {SORTS.map((s) => (
          <option key={s} value={s}>
            {s
              .toLowerCase()
              .replace(/_desc$/, '')
              .replace(/_/g, ' ')}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={() => startTransition(() => router.push(pathname))}
        className="rounded-lg bg-raised px-3 py-2 text-sm font-semibold text-text hover:bg-card"
      >
        Reset
      </button>
    </div>
  );
}