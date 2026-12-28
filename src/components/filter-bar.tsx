'use client';

import { useEffect, useState } from 'react';
import { readExplicitNsfwPreferenceBrowser } from '@/lib/nsfw-cookie';
import { useLocale, useTranslations } from 'next-intl';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal
} from 'lucide-react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { DUB_LANGUAGES, getDubLanguage } from '@/lib/dubs';
import { ADULT_STUDIOS, ADULT_TAGS } from '@/lib/studios';
import { SurpriseButton } from './surprise-button';

const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];
const FORMAT_OPTIONS = ['TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL', 'TV_SHORT'];
const SORTS = ['POPULARITY_DESC', 'TRENDING_DESC', 'SCORE_DESC', 'START_DATE_DESC', 'FAVOURITES_DESC'];
const SORT_KEYS: Record<string, string> = {
  POPULARITY_DESC: 'popular',
  TRENDING_DESC: 'trending',
  SCORE_DESC: 'topRated',
  START_DATE_DESC: 'newest',
  FAVOURITES_DESC: 'mostFavorited'
};
const QUICK_GENRES = ['Action', 'Romance', 'Fantasy', 'Comedy', 'Drama', 'Sci-Fi', 'Slice of Life', 'Mystery'];

export interface FilterState {
  year: string;
  season: string;
  format: string;
  genre: string;
  tag?: string;
  studio: string;
  audio?: string;
  dubLang?: string;
  status?: string;
  minScore?: string;
  length?: string;
  sort: string;
  adult?: string;
  adultMode?: string;
}

function getCurrentSeasonInfo() {
  const d = new Date();
  const seasons = ['WINTER', 'SPRING', 'SUMMER', 'FALL'] as const;
  return { season: seasons[Math.floor(d.getMonth() / 3)], year: String(d.getFullYear()) };
}

export function FilterBar({
  genres,
  studios,
  value,
  adultEnabled = false
}: {
  genres: string[];
  studios: { id: number; name: string }[];
  value: FilterState;
  adultEnabled?: boolean;
}) {
  const t = useTranslations('browse');
  const ts = useTranslations('sorts');
  const tt = useTranslations('tabs');
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  const curSeason = getCurrentSeasonInfo();
  const [effectiveAdultEnabled, setEffectiveAdultEnabled] = useState(adultEnabled);

  useEffect(() => {
    const sync = () => {
      const explicit = readExplicitNsfwPreferenceBrowser();
      const next = explicit !== null ? explicit : adultEnabled;
      setEffectiveAdultEnabled(next);
      if (!next && (value.adult === '1' || value.genre === 'Hentai' || value.tag)) {
        const params = new URLSearchParams();
        (Object.keys(value) as (keyof FilterState)[]).forEach((k) => {
          if (k === 'adult' || k === 'adultMode' || k === 'tag') return;
          if (k === 'genre' && value[k] === 'Hentai') return;
          const v = value[k];
          if (!v) return;
          if (k === 'sort' && v === 'POPULARITY_DESC') return;
          params.set(k, v);
        });
        const qs = params.toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      }
    };
    sync();
    window.addEventListener('loft:nsfw-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('loft:nsfw-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, [adultEnabled, pathname, router, value]);

  const isAdultFilter = effectiveAdultEnabled && value.adult === '1';
  const activeDubLang = value.audio === 'pt-dub' ? 'pt' : getDubLanguage(value.dubLang)?.code || '';
  const activeAudio = value.audio === 'pt-dub' || activeDubLang ? 'dub' : value.audio || '';
  const audioSelectVal = activeDubLang ? `dub:${activeDubLang}` : activeAudio;

  const advancedCount = [
    value.season,
    value.format,
    value.studio,
    value.status,
    value.minScore,
    value.length,
    isAdultFilter ? '1' : '',
    isAdultFilter ? value.tag || '' : ''
  ].filter(Boolean).length;

  const [moreOpen, setMoreOpen] = useState(advancedCount > 0);
  useEffect(() => {
    if (advancedCount > 0) setMoreOpen(true);
  }, [advancedCount]);

  const currentSort = value.sort || 'POPULARITY_DESC';
  const hasFilters = Boolean(
    value.year ||
      value.season ||
      value.format ||
      value.genre ||
      value.tag ||
      value.studio ||
      activeAudio ||
      activeDubLang ||
      value.status ||
      value.minScore ||
      value.length ||
      value.adult === '1' ||
      (value.sort && value.sort !== 'POPULARITY_DESC')
  );

  const now = new Date().getFullYear() + 1;
  const fieldCls =
    'loft-select min-h-[44px] w-full min-w-0 truncate rounded-xl border border-text/[0.1] bg-card px-3 py-2 font-sans text-[13px] font-medium text-text outline-none transition-colors hover:border-accent-hi/45 focus-visible:ring-2 focus-visible:ring-accent-hi';
  const labelCls = 'block truncate text-[11px] font-medium text-muted';

  const moreLabel = locale.startsWith('pt')
    ? 'Mais filtros'
    : locale.startsWith('es')
      ? 'Más filtros'
      : 'More filters';

  function update(patch: Partial<FilterState>) {
    const next: FilterState = {
      ...value,
      audio: activeAudio,
      dubLang: activeDubLang,
      ...patch
    };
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
    <section aria-label={t('categoriesAndFilters')} className="space-y-4">
      {/* Compact Primary Toolbar: 4 essential selectors + More Filters toggle */}
      <div className="rounded-2xl border border-text/[0.08] bg-surface/65 p-3.5 sm:p-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.15fr)_auto] lg:items-end">
          <label className="space-y-1">
            <span className={labelCls}>{t('genre')}</span>
            <select
              value={value.genre}
              onChange={(e) => {
                const next = e.target.value;
                const isAdultStudio = ADULT_STUDIOS.some((s) => String(s.id) === value.studio);
                const isSfwStudio = studios.some((s) => String(s.id) === value.studio);
                if (next === 'Hentai') {
                  update({ genre: 'Hentai', adult: '1', adultMode: '', studio: isSfwStudio ? '' : value.studio });
                } else if (next === 'Ecchi' && isAdultFilter) {
                  update({ genre: 'Ecchi', adult: '1', adultMode: 'ecchi', studio: isAdultStudio ? '' : value.studio });
                } else if (isAdultFilter && next) {
                  update({ genre: next, adult: '1', adultMode: value.adultMode || '' });
                } else {
                  update({
                    genre: next,
                    adult: '',
                    adultMode: '',
                    tag: '',
                    studio: isAdultStudio ? '' : value.studio
                  });
                }
              }}
              className={fieldCls}
            >
              <option value="">{t('anyGenre')}</option>
              {genres.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
              {effectiveAdultEnabled && !genres.includes('Hentai') && <option value="Hentai">Hentai</option>}
            </select>
          </label>

          <label className="space-y-1">
            <span className={labelCls}>{t('year')}</span>
            <select value={value.year} onChange={(e) => update({ year: e.target.value })} className={fieldCls}>
              <option value="">{t('anyYear')}</option>
              {Array.from({ length: now - 1960 }, (_, i) => now - i).map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className={labelCls}>{t('sortBy')}</span>
            <select value={currentSort} onChange={(e) => update({ sort: e.target.value })} className={fieldCls}>
              {SORTS.map((s) => (
                <option key={s} value={s}>
                  {ts(SORT_KEYS[s])}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className={labelCls}>{t('audio')}</span>
            <select
              value={audioSelectVal}
              onChange={(e) => {
                const v = e.target.value;
                if (!v) update({ audio: '', dubLang: '' });
                else if (v === 'sub') update({ audio: 'sub', dubLang: '' });
                else if (v === 'dub') update({ audio: 'dub', dubLang: '' });
                else if (v.startsWith('dub:')) update({ audio: 'dub', dubLang: v.slice(4) });
              }}
              className={fieldCls}
            >
              <option value="">{t('audioAll')}</option>
              <option value="sub">{t('audioSub')}</option>
              <option value="dub">{t('audioDub')} · {t('dubLangAll')}</option>
              {DUB_LANGUAGES.map((lang) => (
                <option key={lang.code} value={`dub:${lang.code}`}>
                  {t('audioDub')} · {lang.badge} ({lang.label})
                </option>
              ))}
            </select>
          </label>

          <div className="col-span-2 flex items-center gap-2 lg:col-span-1">
            <button
              type="button"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((o) => !o)}
              className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border px-4 py-2 text-[13px] font-semibold transition-colors lg:flex-none ${
                moreOpen || advancedCount > 0
                  ? 'border-accent-hi/60 bg-accent/15 text-accent-hi'
                  : 'border-text/[0.1] bg-card text-text hover:border-accent-hi/45'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{moreLabel}</span>
              {advancedCount > 0 && (
                <span className="font-mono text-xs tabular-nums opacity-90">({advancedCount})</span>
              )}
              <ChevronDown
                className={`h-4 w-4 shrink-0 transition-transform ${moreOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
            <div className="shrink-0">
              <SurpriseButton variant="button" />
            </div>
          </div>
        </div>

        {/* Quiet Single-Line Quick Genres Row */}
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-text/[0.07] pt-3">
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => update({ genre: '', tag: '', adult: '' })}
              className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition-colors ${
                !value.genre && !isAdultFilter
                  ? 'bg-accent text-white'
                  : 'text-muted hover:bg-raised/60 hover:text-text'
              }`}
            >
              {tt('all')}
            </button>
            {QUICK_GENRES.map((g) => {
              const active = value.genre === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() =>
                    update({
                      genre: active ? '' : g,
                      adult: isAdultFilter ? '1' : '',
                      adultMode: isAdultFilter ? value.adultMode || '' : '',
                      tag: isAdultFilter ? value.tag || '' : ''
                    })
                  }
                  className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition-colors ${
                    active ? 'bg-accent text-white' : 'text-muted hover:bg-raised/60 hover:text-text'
                  }`}
                >
                  {g}
                </button>
              );
            })}
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={() => router.push(pathname, { scroll: false })}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold text-muted transition-colors hover:bg-raised hover:text-text"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t('reset')}</span>
            </button>
          )}
        </div>

        {/* Collapsible Advanced Filters Panel (keeps Explore clean & uncluttered on first view) */}
        {moreOpen && (
          <div className="mt-3 space-y-4 border-t border-text/[0.07] pt-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <label className="space-y-1">
                <span className={labelCls}>{t('season')}</span>
                <select value={value.season} onChange={(e) => update({ season: e.target.value })} className={fieldCls}>
                  <option value="">{t('anySeason')}</option>
                  {SEASONS.map((s) => (
                    <option key={s} value={s}>
                      {s.charAt(0) + s.slice(1).toLowerCase()}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className={labelCls}>{t('format')}</span>
                <select value={value.format} onChange={(e) => update({ format: e.target.value })} className={fieldCls}>
                  <option value="">{t('anyFormat')}</option>
                  {FORMAT_OPTIONS.map((f) => (
                    <option key={f} value={f}>
                      {f.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className={labelCls}>{t('studio')}</span>
                <select value={value.studio} onChange={(e) => update({ studio: e.target.value })} className={fieldCls}>
                  <option value="">{t('anyStudio')}</option>
                  {(isAdultFilter ? ADULT_STUDIOS : studios).map((st) => (
                    <option key={st.id} value={String(st.id)}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className={labelCls}>{t('statusLabel')}</span>
                <select value={value.status || ''} onChange={(e) => update({ status: e.target.value })} className={fieldCls}>
                  <option value="">{t('anyStatus')}</option>
                  <option value="RELEASING">{t('statusReleasing')}</option>
                  <option value="FINISHED">{t('statusFinished')}</option>
                  <option value="NOT_YET_RELEASED">{t('statusUpcoming')}</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className={labelCls}>{t('minScoreLabel')}</span>
                <select value={value.minScore || ''} onChange={(e) => update({ minScore: e.target.value })} className={fieldCls}>
                  <option value="">{t('anyScore')}</option>
                  <option value="60">★ 6.0+</option>
                  <option value="70">★ 7.0+</option>
                  <option value="75">★ 7.5+</option>
                  <option value="80">★ 8.0+</option>
                  <option value="85">★ 8.5+</option>
                  <option value="90">★ 9.0+</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className={labelCls}>{t('lengthLabel')}</span>
                <select value={value.length || ''} onChange={(e) => update({ length: e.target.value })} className={fieldCls}>
                  <option value="">{t('anyLength')}</option>
                  <option value="short">{t('lengthShort')}</option>
                  <option value="medium">{t('lengthMedium')}</option>
                  <option value="long">{t('lengthLong')}</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
                  <Calendar className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                  <span>{t('timeMachine')}</span>
                </span>
                <div className="inline-flex items-center overflow-hidden rounded-xl border border-text/[0.1] bg-card">
                  <button
                    type="button"
                    aria-label="Previous year"
                    onClick={() => {
                      const baseY = Number(value.year) || Number(curSeason.year);
                      update({ year: String(Math.max(1960, baseY - 1)) });
                    }}
                    className="grid h-10 w-10 place-items-center text-muted hover:bg-raised hover:text-text"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <span className="px-2.5 font-mono text-xs font-semibold tabular-nums text-text">
                    {value.year || curSeason.year}
                  </span>
                  <button
                    type="button"
                    aria-label="Next year"
                    onClick={() => {
                      const baseY = Number(value.year) || Number(curSeason.year);
                      update({ year: String(Math.min(now, baseY + 1)) });
                    }}
                    className="grid h-10 w-10 place-items-center text-muted hover:bg-raised hover:text-text"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {SEASONS.map((s) => {
                    const active = value.season === s;
                    return (
                      <button
                        key={`tm-${s}`}
                        type="button"
                        onClick={() =>
                          active
                            ? update({ season: '' })
                            : update({ season: s, year: value.year || curSeason.year })
                        }
                        className={`min-h-[38px] rounded-lg px-3 text-xs font-medium transition-colors ${
                          active ? 'bg-accent text-white' : 'bg-card text-muted hover:bg-raised hover:text-text'
                        }`}
                      >
                        {s.charAt(0) + s.slice(1).toLowerCase()}
                      </button>
                    );
                  })}
                </div>
              </div>

              {effectiveAdultEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    const isAdultStudio = ADULT_STUDIOS.some((s) => String(s.id) === value.studio);
                    const isSfwStudio = studios.some((s) => String(s.id) === value.studio);
                    update({
                      adult: isAdultFilter ? '' : '1',
                      adultMode: '',
                      genre: isAdultFilter
                        ? value.genre === 'Hentai' || value.genre === 'Ecchi'
                          ? ''
                          : value.genre
                        : 'Hentai',
                      tag: isAdultFilter ? '' : value.tag || '',
                      studio: isAdultFilter
                        ? isAdultStudio
                          ? ''
                          : value.studio
                        : isSfwStudio
                          ? ''
                          : value.studio
                    });
                  }}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                    isAdultFilter
                      ? 'border-red-400 bg-red-600 text-white'
                      : 'border-red-500/35 bg-red-500/10 text-red-400 hover:bg-red-500/20'
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>+18 / Hentai</span>
                </button>
              )}
            </div>

            {isAdultFilter && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 p-3">
                <button
                  type="button"
                  onClick={() => update({ adult: '1', adultMode: '', genre: 'Hentai' })}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                    value.adultMode !== 'ecchi' ? 'bg-red-600 text-white' : 'bg-card text-red-500 hover:bg-red-500/15'
                  }`}
                >
                  Hentai (+18)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    update({
                      adult: '1',
                      adultMode: 'ecchi',
                      genre: 'Ecchi',
                      studio: ADULT_STUDIOS.some((s) => String(s.id) === value.studio) ? '' : value.studio
                    })
                  }
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                    value.adultMode === 'ecchi' ? 'bg-amber-600 text-white' : 'bg-card text-amber-500 hover:bg-amber-500/15'
                  }`}
                >
                  Ecchi +18
                </button>
                <select
                  value={value.tag || ''}
                  aria-label="+18 Subgenre"
                  onChange={(e) => update({ tag: e.target.value })}
                  className="loft-select min-h-[36px] rounded-lg border border-red-500/35 bg-card px-2.5 text-xs font-medium text-text outline-none"
                >
                  <option value="">+18 · {t('allGenres')}</option>
                  {ADULT_TAGS.map((tagItem) => (
                    <option key={tagItem.value} value={tagItem.value}>
                      {tagItem.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}