'use client';

import { useEffect, useRef, useState } from 'react';
import { readExplicitNsfwPreferenceBrowser } from '@/lib/nsfw-cookie';
import { useTranslations } from 'next-intl';
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Languages,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal
} from 'lucide-react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { DUB_LANGUAGES, getDubLanguage } from '@/lib/dubs';
import { ADULT_STUDIOS, ADULT_TAGS } from '@/lib/studios';
import { SurpriseButton } from './surprise-button';

const SEASONS = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];
const FORMAT_OPTIONS = ['', 'TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL', 'TV_SHORT'];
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
  const router = useRouter();
  const pathname = usePathname();

  const curSeason = getCurrentSeasonInfo();
  const isThisSeason = value.season === curSeason.season && value.year === curSeason.year;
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
  const activeDubObj = getDubLanguage(activeDubLang);
  const activeAudio = value.audio === 'pt-dub' || activeDubLang ? 'dub' : value.audio || '';

  const [dubMenuOpen, setDubMenuOpen] = useState(false);
  const dubMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!dubMenuOpen) return;
    function onPointerDown(e: PointerEvent) {
      if (dubMenuRef.current && !dubMenuRef.current.contains(e.target as Node)) {
        setDubMenuOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setDubMenuOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [dubMenuOpen]);

  const field =
    'loft-select min-h-[42px] w-full min-w-0 truncate rounded-xl border border-line/20 bg-card px-3 py-1.5 font-sans text-[13px] font-semibold text-text outline-none transition-colors hover:border-accent-hi/50 focus-visible:ring-2 focus-visible:ring-accent-hi';
  const labelCls = 'block truncate text-[10px] font-bold uppercase tracking-wider text-muted';
  const now = new Date().getFullYear() + 1;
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
    <section className="space-y-3">
      {/* Header Row: Categories & Filters + Seasonal Chart / +18 Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-text md:text-base">
          <SlidersHorizontal className="h-4 w-4 text-accent-hi" aria-hidden="true" />
          <span>{t('categoriesAndFilters')}</span>
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={t('audio')}
            className="inline-flex min-h-[36px] shrink-0 overflow-hidden rounded-xl border border-line/20 bg-surface p-0.5"
          >
            {(
              [
                { id: '', label: t('audioAll') },
                { id: 'sub', label: t('audioSub') },
                { id: 'dub', label: t('audioDub') }
              ] as const
            ).map((opt) => {
              const active = activeAudio === opt.id;
              return (
                <button
                  key={opt.id || 'all'}
                  type="button"
                  onClick={() =>
                    opt.id === 'dub'
                      ? update({ audio: 'dub', dubLang: activeDubLang })
                      : update({ audio: opt.id, dubLang: '' })
                  }
                  className={`min-h-[30px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                    active ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-text'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="relative" ref={dubMenuRef}>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={dubMenuOpen}
              aria-label={t('chooseDubLang')}
              onClick={() => setDubMenuOpen((o) => !o)}
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-semibold transition-colors ${
                activeDubObj
                  ? 'border-accent-hi bg-accent text-white shadow-sm'
                  : 'border-line/20 bg-surface text-text hover:border-accent-hi/50 hover:bg-raised'
              }`}
            >
              <Languages
                className={`h-3.5 w-3.5 shrink-0 ${activeDubObj ? 'text-white' : 'text-accent-hi'}`}
                aria-hidden="true"
              />
              <span>{activeDubObj ? `${t('dubLangBtn')}: ${activeDubObj.badge}` : t('dubLangBtn')}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 transition-transform ${dubMenuOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>

            {dubMenuOpen && (
              <div
                role="menu"
                aria-label={t('chooseDubLang')}
                className="absolute left-0 top-full z-40 mt-1.5 w-56 overflow-hidden rounded-2xl border border-line/25 bg-surface p-1.5 shadow-2xl backdrop-blur-xl sm:left-auto sm:right-0"
              >
                <p className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">
                  {t('chooseDubLang')}
                </p>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={activeAudio === 'dub' && !activeDubObj}
                  onClick={() => {
                    setDubMenuOpen(false);
                    update({ audio: 'dub', dubLang: '' });
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                    activeAudio === 'dub' && !activeDubObj
                      ? 'bg-accent text-white'
                      : 'text-text hover:bg-raised'
                  }`}
                >
                  <span>{t('dubLangAll')}</span>
                  {activeAudio === 'dub' && !activeDubObj && (
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                </button>
                <div className="my-1 border-t border-line/15" />
                {DUB_LANGUAGES.map((lang) => {
                  const selected = activeDubLang === lang.code;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => {
                        setDubMenuOpen(false);
                        update({ audio: 'dub', dubLang: lang.code });
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                        selected ? 'bg-accent text-white' : 'text-text hover:bg-raised'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className={`inline-block min-w-[42px] rounded-md px-1.5 py-0.5 text-center font-mono text-[10px] font-bold ${
                            selected ? 'bg-white/20 text-white' : 'bg-card text-accent-hi'
                          }`}
                        >
                          {lang.badge}
                        </span>
                        <span>{lang.label}</span>
                      </span>
                      {selected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              isThisSeason
                ? update({ season: '', year: '' })
                : update({ season: curSeason.season, year: curSeason.year, sort: 'POPULARITY_DESC' })
            }
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-1 text-xs font-semibold transition-colors ${
              isThisSeason
                ? 'border-accent-hi bg-accent text-white shadow-sm'
                : 'border-line/20 bg-surface text-text hover:border-accent-hi/50 hover:bg-raised'
            }`}
          >
            <Calendar className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
            <span>{t('seasonChart')}</span>
          </button>

          <SurpriseButton variant="button" />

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
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-1 text-xs font-bold transition-colors ${
                isAdultFilter
                  ? 'border-red-400 bg-red-600 text-white shadow-sm'
                  : 'border-red-500/35 bg-red-500/10 text-red-400 hover:bg-red-500/20'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span>+18 / Hentai</span>
            </button>
          )}
        </div>
      </div>

      {isAdultFilter && (
        <div className="space-y-2.5 rounded-xl border border-red-500/35 bg-red-950/35 px-3.5 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  update({
                    adult: '1',
                    adultMode: '',
                    genre: 'Hentai',
                    format: value.format === 'TV' || value.format === 'TV_SHORT' ? '' : value.format
                  })
                }
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-3 text-[11px] font-bold transition-colors ${
                  value.adultMode !== 'ecchi'
                    ? 'border-red-300 bg-red-600 text-white shadow-sm'
                    : 'border-red-500/35 bg-surface/60 text-red-200 hover:bg-red-500/20'
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hentai (+18)</span>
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
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-3 text-[11px] font-bold transition-colors ${
                  value.adultMode === 'ecchi'
                    ? 'border-amber-300 bg-amber-600 text-white shadow-sm'
                    : 'border-amber-500/35 bg-surface/60 text-amber-200 hover:bg-amber-500/20'
                }`}
              >
                <span>Ecchi +18</span>
              </button>
              <span className="hidden text-muted sm:inline">·</span>
              <span className="hidden text-[11px] text-muted sm:inline">
                {value.adultMode === 'ecchi'
                  ? 'Sem censura / R-18 (sem Hentai)'
                  : 'Hentai puro (sem Ecchi / TV)'}
              </span>
            </div>
            <a
              href={value.adultMode === 'ecchi' ? '/api/v1/hentai?mode=ecchi' : '/api/v1/hentai?genre=Hentai'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-600/20 px-2.5 py-1 font-mono text-[11px] font-semibold text-red-200 transition-colors hover:bg-red-600 hover:text-white"
            >
              <span>/api/v1/hentai</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>

          {/* +18 Format, Sort & Studios */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pt-0.5">
            <button
              type="button"
              onClick={() => update({ format: value.format === 'OVA' ? '' : 'OVA' })}
              className={`min-h-[28px] shrink-0 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
                value.format === 'OVA'
                  ? 'border-red-400 bg-red-600 text-white'
                  : 'border-red-500/30 bg-surface/60 text-red-200 hover:bg-red-500/20'
              }`}
            >
              OVA
            </button>
            <button
              type="button"
              onClick={() => update({ format: value.format === 'ONA' ? '' : 'ONA' })}
              className={`min-h-[28px] shrink-0 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
                value.format === 'ONA'
                  ? 'border-red-400 bg-red-600 text-white'
                  : 'border-red-500/30 bg-surface/60 text-red-200 hover:bg-red-500/20'
              }`}
            >
              ONA
            </button>
            <button
              type="button"
              onClick={() => update({ sort: value.sort === 'TRENDING_DESC' ? 'POPULARITY_DESC' : 'TRENDING_DESC' })}
              className={`min-h-[28px] shrink-0 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
                value.sort === 'TRENDING_DESC'
                  ? 'border-red-400 bg-red-600 text-white'
                  : 'border-red-500/30 bg-surface/60 text-red-200 hover:bg-red-500/20'
              }`}
            >
              {ts('trending')}
            </button>
            <button
              type="button"
              onClick={() => update({ sort: value.sort === 'START_DATE_DESC' ? 'POPULARITY_DESC' : 'START_DATE_DESC' })}
              className={`min-h-[28px] shrink-0 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
                value.sort === 'START_DATE_DESC'
                  ? 'border-red-400 bg-red-600 text-white'
                  : 'border-red-500/30 bg-surface/60 text-red-200 hover:bg-red-500/20'
              }`}
            >
              {ts('newest')}
            </button>
            <button
              type="button"
              onClick={() => update({ sort: value.sort === 'SCORE_DESC' ? 'POPULARITY_DESC' : 'SCORE_DESC' })}
              className={`min-h-[28px] shrink-0 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
                value.sort === 'SCORE_DESC'
                  ? 'border-red-400 bg-red-600 text-white'
                  : 'border-red-500/30 bg-surface/60 text-red-200 hover:bg-red-500/20'
              }`}
            >
              ★ {ts('topRated')}
            </button>
            {value.adultMode !== 'ecchi' &&
              ADULT_STUDIOS.map((st) => {
                const active = value.studio === String(st.id);
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => update({ studio: active ? '' : String(st.id) })}
                    className={`min-h-[28px] shrink-0 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-red-400 bg-red-600 text-white'
                        : 'border-red-500/30 bg-surface/60 text-red-200 hover:bg-red-500/20'
                    }`}
                  >
                    {st.name}
                  </button>
                );
              })}
          </div>

          {/* +18 Only Hentai Subgenre / Tag Filter */}
          <div className="flex flex-wrap items-center gap-2 border-t border-red-500/20 pt-2">
            <select
              value={value.tag || ''}
              aria-label="+18 Subgenre"
              onChange={(e) => update({ tag: e.target.value })}
              className="loft-select min-h-[30px] shrink-0 rounded-lg border border-red-500/40 bg-surface/90 px-2.5 py-1 text-[11px] font-semibold text-red-100 outline-none focus-visible:ring-2 focus-visible:ring-red-400"
            >
              <option value="">+18 · {t('allGenres')}</option>
              {ADULT_TAGS.map((tagItem) => (
                <option key={tagItem.value} value={tagItem.value}>
                  {tagItem.label}
                </option>
              ))}
            </select>
            <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
              {ADULT_TAGS.filter((item) => item.featured).map((tagItem) => {
                const active = (value.tag || '').toLowerCase() === tagItem.value.toLowerCase();
                return (
                  <button
                    key={tagItem.value}
                    type="button"
                    onClick={() => update({ tag: active ? '' : tagItem.value })}
                    className={`min-h-[28px] shrink-0 whitespace-nowrap rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'border-red-300 bg-red-600 text-white shadow-sm'
                        : 'border-red-500/25 bg-surface/55 text-red-200/90 hover:bg-red-500/20'
                    }`}
                  >
                    {tagItem.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Main Blue-Bordered 6-Column Labeled Filter Bar */}
      <div className="space-y-3 rounded-2xl border border-line/20 bg-surface/90 p-3.5 shadow-lg backdrop-blur-xl md:p-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <label className="space-y-1.5">
            <span className={labelCls}>{t('year')}</span>
            <select value={value.year} onChange={(e) => update({ year: e.target.value })} className={field}>
              <option value="">{t('anyYear')}</option>
              {Array.from({ length: now - 1960 }, (_, i) => now - i).map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelCls}>{t('season')}</span>
            <select value={value.season} onChange={(e) => update({ season: e.target.value })} className={field}>
              <option value="">{t('anySeason')}</option>
              {SEASONS.map((s) => (
                <option key={s} value={s}>
                  {s.charAt(0) + s.slice(1).toLowerCase()}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelCls}>{t('format')}</span>
            <select value={value.format} onChange={(e) => update({ format: e.target.value })} className={field}>
              <option value="">{t('anyFormat')}</option>
              {FORMAT_OPTIONS.filter(Boolean).map((f) => (
                <option key={f} value={f}>
                  {f.replace('_', ' ')}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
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
                  // Combine genre with active +18 mode (e.g. Hentai + Romance) instead of dropping Hentai!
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
              className={field}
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

          <label className="space-y-1.5">
            <span className={labelCls}>{t('studio')}</span>
            <select value={value.studio} onChange={(e) => update({ studio: e.target.value })} className={field}>
              <option value="">{t('anyStudio')}</option>
              {(isAdultFilter ? ADULT_STUDIOS : studios).map((st) => (
                <option key={st.id} value={String(st.id)}>
                  {st.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelCls}>{t('sortBy')}</span>
            <select value={currentSort} onChange={(e) => update({ sort: e.target.value })} className={field}>
              {SORTS.map((s) => (
                <option key={s} value={s}>
                  {ts(SORT_KEYS[s])}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Compact Precision Row: Status, Minimum Score, Episode Length */}
        <div className="grid grid-cols-1 gap-3 border-t border-line/10 pt-3 sm:grid-cols-3">
          <label className="space-y-1.5">
            <span className={labelCls}>{t('statusLabel')}</span>
            <select value={value.status || ''} onChange={(e) => update({ status: e.target.value })} className={field}>
              <option value="">{t('anyStatus')}</option>
              <option value="RELEASING">{t('statusReleasing')}</option>
              <option value="FINISHED">{t('statusFinished')}</option>
              <option value="NOT_YET_RELEASED">{t('statusUpcoming')}</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelCls}>{t('minScoreLabel')}</span>
            <select value={value.minScore || ''} onChange={(e) => update({ minScore: e.target.value })} className={field}>
              <option value="">{t('anyScore')}</option>
              <option value="60">★ 6.0+</option>
              <option value="70">★ 7.0+</option>
              <option value="75">★ 7.5+</option>
              <option value="80">★ 8.0+</option>
              <option value="85">★ 8.5+</option>
              <option value="90">★ 9.0+</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelCls}>{t('lengthLabel')}</span>
            <select value={value.length || ''} onChange={(e) => update({ length: e.target.value })} className={field}>
              <option value="">{t('anyLength')}</option>
              <option value="short">{t('lengthShort')}</option>
              <option value="medium">{t('lengthMedium')}</option>
              <option value="long">{t('lengthLong')}</option>
            </select>
          </label>
        </div>

        {/* Compact Seasonal Time-Machine Navigator */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/10 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 pe-1 text-[11px] font-bold uppercase tracking-wider text-muted">
              <Calendar className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
              <span>{t('timeMachine')}</span>
            </span>
            <div className="inline-flex items-center overflow-hidden rounded-lg border border-line/20 bg-card">
              <button
                type="button"
                aria-label="Previous year"
                onClick={() => {
                  const baseY = Number(value.year) || Number(curSeason.year);
                  update({ year: String(Math.max(1960, baseY - 1)) });
                }}
                className="grid h-8 w-8 place-items-center text-muted hover:bg-raised hover:text-text"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="px-2 font-mono text-xs font-bold tabular-nums text-text">
                {value.year || curSeason.year}
              </span>
              <button
                type="button"
                aria-label="Next year"
                onClick={() => {
                  const baseY = Number(value.year) || Number(curSeason.year);
                  update({ year: String(Math.min(now, baseY + 1)) });
                }}
                className="grid h-8 w-8 place-items-center text-muted hover:bg-raised hover:text-text"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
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
                    className={`min-h-[32px] rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-accent-hi bg-accent text-white shadow-sm'
                        : 'border-line/20 bg-card text-muted hover:border-line/40 hover:text-text'
                    }`}
                  >
                    {s.charAt(0) + s.slice(1).toLowerCase()}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Single Clean Quick-Genre Row + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/15 pt-3">
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => update({ genre: '', tag: '', adult: '' })}
              className={`min-h-[32px] shrink-0 whitespace-nowrap rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                !value.genre && !isAdultFilter
                  ? 'border-accent-hi bg-accent text-white shadow-sm'
                  : 'border-line/20 bg-card text-muted hover:border-line/40 hover:text-text'
              }`}
            >
              {tt('all')}
            </button>
            {(effectiveAdultEnabled ? [...QUICK_GENRES, 'Ecchi', 'Hentai'] : QUICK_GENRES).map((g) => {
              const active = value.genre === g;
              const isHentai = g === 'Hentai';
              const isEcchi = g === 'Ecchi';
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    const isAdultStudio = ADULT_STUDIOS.some((s) => String(s.id) === value.studio);
                    const isSfwStudio = studios.some((s) => String(s.id) === value.studio);
                    if (isHentai) {
                      update({
                        genre: active && value.adultMode !== 'ecchi' ? '' : 'Hentai',
                        adult: active && value.adultMode !== 'ecchi' ? '' : '1',
                        adultMode: '',
                        tag: active ? '' : value.tag || '',
                        studio: active
                          ? isAdultStudio
                            ? ''
                            : value.studio
                          : isSfwStudio
                            ? ''
                            : value.studio
                      });
                    } else if (isEcchi) {
                      update({
                        genre: active ? '' : 'Ecchi',
                        adult: isAdultFilter && !active ? '1' : '',
                        adultMode: isAdultFilter && !active ? 'ecchi' : '',
                        tag: '',
                        studio: isAdultStudio ? '' : value.studio
                      });
                    } else if (isAdultFilter) {
                      // Combine genre chip (e.g. Fantasy, Romance) with active +18 mode!
                      update({
                        genre: active ? (value.adultMode === 'ecchi' ? 'Ecchi' : 'Hentai') : g,
                        adult: '1',
                        adultMode: value.adultMode || ''
                      });
                    } else {
                      update({
                        genre: active ? '' : g,
                        adult: '',
                        adultMode: '',
                        tag: '',
                        studio: isAdultStudio ? '' : value.studio
                      });
                    }
                  }}
                  className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? isHentai
                        ? 'border-red-400 bg-red-600 text-white'
                        : isEcchi
                          ? 'border-amber-400 bg-amber-600 text-white'
                          : 'border-accent-hi bg-accent text-white shadow-sm'
                      : isHentai
                        ? 'border-red-500/35 bg-red-500/10 text-red-400 hover:bg-red-500/20'
                        : isEcchi
                          ? 'border-amber-500/35 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20'
                          : 'border-line/20 bg-card text-muted hover:border-line/40 hover:text-text'
                  }`}
                >
                  {g === 'Hentai' ? '+18 · Hentai' : g}
                </button>
              );
            })}
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={() => router.push(pathname, { scroll: false })}
              className="inline-flex min-h-[32px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line/20 bg-raised px-3 py-1 text-xs font-semibold text-text transition-colors hover:bg-accent hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('reset')}</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}