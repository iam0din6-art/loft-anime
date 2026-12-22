'use client';

import { useEffect, useState } from 'react';
import { ExternalLink, Flame, RotateCcw, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { ADULT_TAGS } from '@/lib/studios';
import { readExplicitNsfwPreferenceBrowser } from '@/lib/nsfw-cookie';

export interface MangaFilterState {
  country: string;
  format: string;
  genre: string;
  tag?: string;
  lang: string;
  year: string;
  status: string;
  sort: string;
  q: string;
  adult: string;
  adultMode?: string;
}

const ORIGIN_TABS = [
  { id: '', labelKey: 'originAll' },
  { id: 'JP', labelKey: 'originJP' },
  { id: 'KR', labelKey: 'originKR' },
  { id: 'CN', labelKey: 'originCN' }
] as const;

const MANGA_LANG_OPTIONS = [
  { id: 'pt-br', label: 'Português (BR)' },
  { id: 'en', label: 'English' },
  { id: 'es', label: 'Español' },
  { id: 'es-la', label: 'Español (LA)' },
  { id: 'ja', label: '日本語' },
  { id: 'ko', label: '한국어' },
  { id: 'zh', label: '中文' },
  { id: 'fr', label: 'Français' },
  { id: 'de', label: 'Deutsch' },
  { id: 'hi', label: 'हिन्दी' },
  { id: 'bn', label: 'বাংলা' },
  { id: 'ar', label: 'العربية' }
] as const;

const QUICK_GENRES = ['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Romance', 'Psychological', 'Slice of Life'];

const CURRENT_YEAR = new Date().getFullYear();
const MANGA_YEARS = Array.from({ length: CURRENT_YEAR - 1979 }, (_, i) => CURRENT_YEAR - i);

export function MangaFilters({
  genres,
  value,
  adultEnabled = false
}: {
  genres: string[];
  value: MangaFilterState;
  adultEnabled?: boolean;
}) {
  const router = useRouter();
  const t = useTranslations('manga');
  const tb = useTranslations('browse');
  const [searchText, setSearchText] = useState(value.q);

  function go(patch: Partial<MangaFilterState>) {
    const next = { ...value, ...patch };
    const params = new URLSearchParams();
    (Object.keys(next) as (keyof MangaFilterState)[]).forEach((k) => {
      const v = next[k];
      if (!v) return;
      if (k === 'sort' && v === 'POPULARITY_DESC') return;
      params.set(k, v);
    });
    const qs = params.toString();
    router.push(qs ? `/manga?${qs}` : '/manga', { scroll: false });
  }

  function onSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    go({ q: searchText.trim() });
  }

  const [effectiveAdultEnabled, setEffectiveAdultEnabled] = useState(adultEnabled);
  useEffect(() => {
    const sync = () => {
      const explicit = readExplicitNsfwPreferenceBrowser();
      const next = explicit !== null ? explicit : adultEnabled;
      setEffectiveAdultEnabled(next);
      if (!next && (value.adult === '1' || value.genre === 'Hentai' || value.tag)) {
        const params = new URLSearchParams();
        (Object.keys(value) as (keyof MangaFilterState)[]).forEach((k) => {
          if (k === 'adult' || k === 'adultMode' || k === 'tag') return;
          if (k === 'genre' && value[k] === 'Hentai') return;
          const v = value[k];
          if (!v) return;
          if (k === 'sort' && v === 'POPULARITY_DESC') return;
          params.set(k, v);
        });
        const qs = params.toString();
        router.replace(qs ? `/manga?${qs}` : '/manga', { scroll: false });
      }
    };
    sync();
    window.addEventListener('loft:nsfw-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('loft:nsfw-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, [adultEnabled, router, value]);
  const isAdultFilter = effectiveAdultEnabled && value.adult === '1';
  const visibleGenres = genres.filter((g) => g !== 'Hentai' || effectiveAdultEnabled);
  const hasFilters = Boolean(
    value.country ||
      value.format ||
      value.genre ||
      value.tag ||
      value.lang ||
      value.year ||
      value.status ||
      value.q ||
      value.adult ||
      (value.sort && value.sort !== 'POPULARITY_DESC')
  );

  const selectCls =
    'loft-select min-h-[44px] w-full min-w-0 truncate cursor-pointer rounded-xl border border-line/20 bg-card px-3 py-1.5 font-sans text-[13px] font-semibold text-text outline-none transition-colors hover:border-accent-hi/50 focus-visible:ring-2 focus-visible:ring-accent-hi';
  const labelCls = 'block truncate text-[10px] font-bold uppercase tracking-wider text-muted';

  return (
    <section className="mb-6 space-y-3">
      {/* Origin Switcher + Discrete Adult Tab (only if unlocked) + Search Input */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap gap-1 rounded-xl border border-line/20 bg-surface/90 p-1 shadow-sm">
            {ORIGIN_TABS.map((tab) => {
              const active = value.country === tab.id && value.adult !== '1';
              return (
                <button
                  key={tab.id || 'all'}
                  type="button"
                  onClick={() => go({ country: tab.id, adult: '', adultMode: '', tag: '' })}
                  className={`min-h-[40px] rounded-lg px-3.5 text-xs font-bold transition-colors ${
                    active ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-text'
                  }`}
                >
                  {t(tab.labelKey)}
                </button>
              );
            })}
          </div>

          {effectiveAdultEnabled && (
            <button
              type="button"
              onClick={() =>
                go({
                  adult: value.adult === '1' ? '' : '1',
                  adultMode: '',
                  genre:
                    value.adult === '1'
                      ? value.genre === 'Hentai' || value.genre === 'Ecchi'
                        ? ''
                        : value.genre
                      : 'Hentai',
                  tag: value.adult === '1' ? '' : value.tag || ''
                })
              }
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors ${
                value.adult === '1'
                  ? 'border-red-400 bg-red-600 text-white shadow-md'
                  : 'border-red-500/35 bg-red-500/10 text-red-400 hover:bg-red-500/20'
              }`}
            >
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('hentaiTab')}</span>
            </button>
          )}
        </div>

        <form onSubmit={onSearchSubmit} className="flex w-full gap-2 lg:w-auto lg:min-w-[320px]">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="min-h-[44px] w-full rounded-xl border border-line/20 bg-surface/90 pe-3 ps-9 text-sm text-text outline-none transition-colors focus-visible:border-accent-hi"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] shrink-0 rounded-xl bg-accent px-4 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
          >
            {t('searchBtn')}
          </button>
        </form>
      </div>

      {effectiveAdultEnabled && value.adult === '1' && (
        <div className="space-y-2 rounded-xl border border-red-500/35 bg-red-950/35 px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => go({ adult: '1', adultMode: '', genre: 'Hentai' })}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-[11px] font-bold transition-colors ${
                  value.adultMode !== 'ecchi'
                    ? 'border-red-300 bg-red-600 text-white shadow-sm'
                    : 'border-red-500/35 bg-surface/60 text-red-200 hover:bg-red-500/20'
                }`}
              >
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hentai (+18)</span>
              </button>
              <button
                type="button"
                onClick={() => go({ adult: '1', adultMode: 'ecchi', genre: 'Ecchi' })}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-[11px] font-bold transition-colors ${
                  value.adultMode === 'ecchi'
                    ? 'border-amber-300 bg-amber-600 text-white shadow-sm'
                    : 'border-amber-500/35 bg-surface/60 text-amber-200 hover:bg-amber-500/20'
                }`}
              >
                <span>Ecchi +18</span>
              </button>
              <span className="hidden text-[11px] text-muted sm:inline">
                {value.adultMode === 'ecchi' ? 'Ecchi adulto (sem Hentai)' : 'Hentai puro (sem Ecchi)'}
              </span>
            </div>
            <a
              href={value.adultMode === 'ecchi' ? '/api/v1/hentai?mode=ecchi' : '/api/v1/hentai?genre=Hentai'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-600/20 px-3 py-1.5 font-mono text-[11px] font-semibold text-red-200 transition-colors hover:bg-red-600 hover:text-white"
            >
              <span>/api/v1/hentai</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pt-0.5">
            <button
              type="button"
              onClick={() => go({ format: value.format === 'ONE_SHOT' ? '' : 'ONE_SHOT' })}
              className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-[11px] font-bold transition-colors ${
                value.format === 'ONE_SHOT'
                  ? 'border-red-400 bg-red-600 text-white'
                  : 'border-red-500/30 bg-surface/60 text-red-200 hover:bg-red-500/20'
              }`}
            >
              {t('formatOneShot')}
            </button>
            <button
              type="button"
              onClick={() => go({ format: value.format === 'MANGA' ? '' : 'MANGA' })}
              className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-[11px] font-bold transition-colors ${
                value.format === 'MANGA'
                  ? 'border-red-400 bg-red-600 text-white'
                  : 'border-red-500/30 bg-surface/60 text-red-200 hover:bg-red-500/20'
              }`}
            >
              {t('formatManga')}
            </button>
            <button
              type="button"
              onClick={() => go({ country: value.country === 'KR' ? '' : 'KR' })}
              className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-[11px] font-bold transition-colors ${
                value.country === 'KR'
                  ? 'border-red-400 bg-red-600 text-white'
                  : 'border-red-500/30 bg-surface/60 text-red-200 hover:bg-red-500/20'
              }`}
            >
              {t('originKR')}
            </button>
            <button
              type="button"
              onClick={() => go({ sort: value.sort === 'SCORE_DESC' ? 'POPULARITY_DESC' : 'SCORE_DESC' })}
              className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-[11px] font-bold transition-colors ${
                value.sort === 'SCORE_DESC'
                  ? 'border-red-400 bg-red-600 text-white'
                  : 'border-red-500/30 bg-surface/60 text-red-200 hover:bg-red-500/20'
              }`}
            >
              ★ {tb('topRated')}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-red-500/20 pt-2">
            <select
              value={value.tag || ''}
              aria-label="+18 Subgenre"
              onChange={(e) => go({ tag: e.target.value })}
              className="loft-select min-h-[40px] shrink-0 rounded-lg border border-red-500/40 bg-surface/90 px-2.5 py-1 text-[11px] font-semibold text-red-100 outline-none focus-visible:ring-2 focus-visible:ring-red-400"
            >
              <option value="">+18 · {tb('allGenres')}</option>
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
                    onClick={() => go({ tag: active ? '' : tagItem.value })}
                    className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-[11px] font-semibold transition-colors ${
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

      {/* Unified Glass Filter Panel matching Anime FilterBar */}
      <div className="space-y-3 rounded-2xl border border-line/20 bg-surface/90 p-3.5 shadow-lg backdrop-blur-xl md:p-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <label className="space-y-1.5">
            <span className={labelCls}>{tb('format')}</span>
            <select
              value={value.format}
              aria-label={tb('format')}
              onChange={(e) => go({ format: e.target.value })}
              className={selectCls}
            >
              <option value="">{tb('allFormats')}</option>
              <option value="MANGA">{t('formatManga')}</option>
              <option value="ONE_SHOT">{t('formatOneShot')}</option>
              <option value="NOVEL">{t('formatNovel')}</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelCls}>{tb('genre')}</span>
            <select
              value={value.genre}
              aria-label={tb('genre')}
              onChange={(e) => {
                const next = e.target.value;
                if (next === 'Hentai') {
                  go({ genre: 'Hentai', adult: '1', adultMode: '' });
                } else if (next === 'Ecchi' && isAdultFilter) {
                  go({ genre: 'Ecchi', adult: '1', adultMode: 'ecchi' });
                } else if (isAdultFilter && next) {
                  go({ genre: next, adult: '1', adultMode: value.adultMode || '' });
                } else {
                  go({ genre: next, adult: '', adultMode: '', tag: '' });
                }
              }}
              className={selectCls}
            >
              <option value="">{tb('allGenres')}</option>
              {visibleGenres.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelCls}>{t('languageLabel')}</span>
            <select
              value={value.lang}
              aria-label={t('languageLabel')}
              onChange={(e) => go({ lang: e.target.value })}
              className={selectCls}
            >
              <option value="">{t('allLanguages')}</option>
              {MANGA_LANG_OPTIONS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelCls}>{t('yearLabel')}</span>
            <select
              value={value.year}
              aria-label={t('yearLabel')}
              onChange={(e) => go({ year: e.target.value })}
              className={selectCls}
            >
              <option value="">{t('allYears')}</option>
              {MANGA_YEARS.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelCls}>{t('statusLabel')}</span>
            <select
              value={value.status}
              aria-label={t('statusLabel')}
              onChange={(e) => go({ status: e.target.value })}
              className={selectCls}
            >
              <option value="">{t('allStatuses')}</option>
              <option value="RELEASING">{t('statusOngoing')}</option>
              <option value="FINISHED">{t('statusCompleted')}</option>
              <option value="HIATUS">{t('statusHiatus')}</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className={labelCls}>{tb('sortBy')}</span>
            <select
              value={value.sort}
              aria-label={tb('sort')}
              onChange={(e) => go({ sort: e.target.value })}
              className={selectCls}
            >
              <option value="POPULARITY_DESC">{tb('popular')}</option>
              <option value="TRENDING_DESC">{tb('trending')}</option>
              <option value="SCORE_DESC">{tb('topRated')}</option>
              <option value="START_DATE_DESC">{tb('newest')}</option>
            </select>
          </label>
        </div>

        {/* Quick Genre Chips + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/15 pt-3">
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
            {QUICK_GENRES.map((g) => {
              const active = value.genre === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() =>
                    go(
                      isAdultFilter
                        ? {
                            genre: active ? (value.adultMode === 'ecchi' ? 'Ecchi' : 'Hentai') : g,
                            adult: '1',
                            adultMode: value.adultMode || ''
                          }
                        : { genre: active ? '' : g, adult: '', adultMode: '', tag: '' }
                    )
                  }
                  className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-accent-hi bg-accent text-white shadow-sm'
                      : 'border-line/20 bg-card text-muted hover:border-line/40 hover:text-text'
                  }`}
                >
                  {g}
                </button>
              );
            })}
            {['Ecchi', ...(effectiveAdultEnabled ? ['Hentai'] : [])].map((g) => {
                const active = value.genre === g;
                const isHentai = g === 'Hentai';
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      if (isHentai) {
                        go(
                          active
                            ? { genre: '', adult: '', adultMode: '', tag: '' }
                            : { genre: 'Hentai', adult: '1', adultMode: '' }
                        );
                      } else {
                        go(
                          active
                            ? { genre: '', adult: '', adultMode: '' }
                            : { genre: 'Ecchi', adult: '', adultMode: '' }
                        );
                      }
                    }}
                    className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-bold transition-colors ${
                      active
                        ? isHentai
                          ? 'border-red-400 bg-red-600 text-white'
                          : 'border-amber-400 bg-amber-600 text-white'
                        : isHentai
                          ? 'border-red-500/35 bg-red-500/10 text-red-400 hover:bg-red-500/20'
                          : 'border-amber-500/35 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20'
                    }`}
                  >
                    {isHentai ? '+18 · Hentai' : 'Ecchi'}
                  </button>
                );
              })}
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchText('');
                router.push('/manga', { scroll: false });
              }}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line/20 bg-raised px-3 py-1 text-xs font-semibold text-text transition-colors hover:bg-accent hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tb('reset')}</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
