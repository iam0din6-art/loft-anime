'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];
const FORMATS = ['TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL', 'TV_SHORT'];
const SORTS = ['POPULARITY_DESC', 'TRENDING_DESC', 'SCORE_DESC', 'START_DATE_DESC', 'FAVOURITES_DESC'];
const SORT_LABELS: Record<string, string> = {
  POPULARITY_DESC: 'Popular',
  TRENDING_DESC: 'Trending',
  SCORE_DESC: 'Top rated',
  START_DATE_DESC: 'Newest',
  FAVOURITES_DESC: 'Most favorited'
};

export interface FilterState {
  year: string;
  season: string;
  format: string;
  genre: string;
  sort: string;
}

export function FilterBar({ genres, value }: { genres: string[]; value: FilterState }) {
  const pathname = usePathname();
  const [nsfw, setNsfw] = useState(false);

  useEffect(() => {
    setNsfw(document.cookie.includes('loft_nsfw=1'));
  }, []);

  const field =
    'w-full rounded-lg border border-line/30 bg-surface px-3 py-2 text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi';
  const now = new Date().getFullYear() + 1;

  function submitOnChange(e: React.ChangeEvent<HTMLSelectElement>) {
    e.currentTarget.form?.requestSubmit();
  }

  const genreOptions = nsfw ? [...genres, 'Hentai'] : genres;

  return (
    <form
      key={JSON.stringify(value)}
      action={pathname}
      method="get"
      className="grid grid-cols-2 gap-3 rounded-2xl border border-line/20 bg-surface/60 p-4 md:grid-cols-6"
    >
      <select name="year" defaultValue={value.year} onChange={submitOnChange} className={field}>
        <option value="">Any year</option>
        {Array.from({ length: now - 1960 }, (_, i) => now - i).map((y) => (
          <option key={y} value={String(y)}>
            {y}
          </option>
        ))}
      </select>
      <select name="season" defaultValue={value.season} onChange={submitOnChange} className={field}>
        <option value="">Any season</option>
        {SEASONS.map((s) => (
          <option key={s} value={s}>
            {s.charAt(0) + s.slice(1).toLowerCase()}
          </option>
        ))}
      </select>
      <select name="format" defaultValue={value.format} onChange={submitOnChange} className={field}>
        <option value="">Any format</option>
        {FORMATS.map((f) => (
          <option key={f} value={f}>
            {f.replace('_', ' ')}
          </option>
        ))}
      </select>
      <select name="genre" defaultValue={value.genre} onChange={submitOnChange} className={field}>
        <option value="">Any genre</option>
        {genreOptions.map((g) => (
          <option key={g} value={g}>
            {g}
          </option>
        ))}
      </select>
      <select name="sort" defaultValue={value.sort || 'POPULARITY_DESC'} onChange={submitOnChange} className={field}>
        {SORTS.map((s) => (
          <option key={s} value={s}>
            {SORT_LABELS[s]}
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white hover:bg-accent-hi"
      >
        Filter
      </button>
    </form>
  );
}