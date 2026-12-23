'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Clock, Loader2, Search, Tv, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { CoverImage } from './cover-image';

interface SearchResult {
  id: number;
  title: { romaji: string; english: string | null; native?: string | null };
  coverImage: { large: string; extraLarge: string };
  format: string | null;
  seasonYear?: number | null;
  startDate?: { year: number | null } | null;
  averageScore: number | null;
  isAdult: boolean;
}

const RECENT_KEY = 'loft_recent_searches_v1';

export function SearchBar() {
  const t = useTranslations('nav');
  const ts = useTranslations('search');
  const tAl = useTranslations('anilistSync');
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get('q') || '';
  const [q, setQ] = useState(urlQuery);
  const [animeResults, setAnimeResults] = useState<SearchResult[]>([]);
  const [mangaResults, setMangaResults] = useState<SearchResult[]>([]);
  const [searchTab, setSearchTab] = useState<'anime' | 'manga'>('anime');
  const [recentQueries, setRecentQueries] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQ(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setRecentQueries(parsed.filter((s): s is string => typeof s === 'string').slice(0, 6));
        }
      }
    } catch {
      /* ignore */
    }
  }, []);

  const pushRecent = useCallback((term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setRecentQueries((prev) => {
      const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const clearRecent = useCallback(() => {
    setRecentQueries([]);
    try {
      localStorage.removeItem(RECENT_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    function onEscape() {
      setOpen(false);
      inputRef.current?.blur();
    }
    window.addEventListener('loft:escape', onEscape);
    return () => window.removeEventListener('loft:escape', onEscape);
  }, []);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setAnimeResults([]);
      setMangaResults([]);
      setLoading(false);
      return;
    }
    let alive = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/anilist/search?q=${encodeURIComponent(term)}`);
        const data = (await res.json()) as {
          results?: SearchResult[];
          mangaResults?: SearchResult[];
        };
        if (alive) {
          const animes = data.results || [];
          const mangas = data.mangaResults || [];
          setAnimeResults(animes);
          setMangaResults(mangas);
          setActiveIdx(-1);
          if (animes.length === 0 && mangas.length > 0) setSearchTab('manga');
          else if (animes.length > 0 && mangas.length === 0) setSearchTab('anime');
        }
      } catch {
        if (alive) {
          setAnimeResults([]);
          setMangaResults([]);
        }
      } finally {
        if (alive) setLoading(false);
      }
    }, 260);

    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q]);

  const activeList = searchTab === 'manga' ? mangaResults : animeResults;
  const totalFound = animeResults.length + mangaResults.length;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (activeIdx >= 0 && activeList[activeIdx]) {
      const picked = activeList[activeIdx];
      pushRecent(q.trim() || picked.title.english || picked.title.romaji);
      setOpen(false);
      router.push(searchTab === 'manga' ? `/manga/${picked.id}` : `/anime/${picked.id}`);
      return;
    }
    const term = q.trim();
    if (term) {
      pushRecent(term);
      setOpen(false);
      router.push(`/search?q=${encodeURIComponent(term)}`);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (!open || !activeList.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(activeList.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(-1, i - 1));
    }
  }

  const showRecentDropdown = open && q.trim().length < 2 && recentQueries.length > 0;
  const showResultsDropdown = open && q.trim().length >= 2 && (totalFound > 0 || loading);

  return (
    <div ref={wrapRef} className="relative flex-1 lg:max-w-md">
      <form
        onSubmit={handleSubmit}
        className="flex min-h-[40px] min-w-0 items-center gap-2 rounded-xl border border-line/20 bg-surface/80 px-3 py-1.5 backdrop-blur-md transition-all hover:border-line/35 focus-within:border-accent-hi focus-within:bg-surface focus-within:ring-2 focus-within:ring-accent-hi/20"
      >
        <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        <input
          ref={inputRef}
          data-loft-search="true"
          value={q}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={t('search')}
          aria-label={t('search')}
          className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-muted/70"
        />
        {loading && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted" aria-hidden="true" />}
        {q && (
          <button
            type="button"
            onClick={() => {
              setQ('');
              setAnimeResults([]);
              setMangaResults([]);
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-raised hover:text-text"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        <kbd className="hidden rounded-md border border-line/20 bg-raised/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted sm:block">S</kbd>
      </form>

      {showRecentDropdown && (
        <div className="absolute inset-x-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-line/20 bg-surface/95 p-2 shadow-[0_20px_50px_rgba(0,0,0,0.48)] backdrop-blur-xl">
          <div className="mb-1.5 flex items-center justify-between px-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              <Clock className="h-3 w-3 text-accent-hi" aria-hidden="true" />
              {ts('recentSearches')}
            </span>
            <button
              type="button"
              onClick={clearRecent}
              className="text-[11px] font-semibold text-muted transition-colors hover:text-accent-hi"
            >
              {ts('clearRecent')}
            </button>
          </div>
          <div className="flex flex-col">
            {recentQueries.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  setQ(term);
                  setOpen(true);
                  inputRef.current?.focus();
                }}
                className="flex min-h-[38px] items-center justify-between rounded-xl px-2.5 text-start text-xs font-medium text-text transition-colors hover:bg-raised hover:text-accent-hi"
              >
                <span className="truncate">{term}</span>
                <Search className="h-3 w-3 shrink-0 text-muted" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      )}

      {showResultsDropdown && (
        <div className="absolute inset-x-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-line/20 bg-surface/95 shadow-[0_20px_50px_rgba(0,0,0,0.48)] backdrop-blur-xl">
          {/* Quick Anime / Manga Segmented Switcher */}
          <div className="flex items-center gap-1 border-b border-line/15 bg-raised/60 p-1.5">
            <button
              type="button"
              onClick={() => {
                setSearchTab('anime');
                setActiveIdx(-1);
              }}
              className={`inline-flex min-h-[32px] flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors ${
                searchTab === 'anime' ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-text'
              }`}
            >
              <Tv className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tAl('animeTab')}</span>
              <span className="font-mono text-[10px] tabular-nums opacity-80">({animeResults.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchTab('manga');
                setActiveIdx(-1);
              }}
              className={`inline-flex min-h-[32px] flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors ${
                searchTab === 'manga' ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-text'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tAl('mangaTab')}</span>
              <span className="font-mono text-[10px] tabular-nums opacity-80">({mangaResults.length})</span>
            </button>
          </div>

          {activeList.map((item, idx) => {
            const title = item.title.english || item.title.romaji || item.title.native || 'Untitled';
            const score = item.averageScore ? (item.averageScore / 10).toFixed(1) : null;
            const year = item.seasonYear || item.startDate?.year || null;
            const href = searchTab === 'manga' ? `/manga/${item.id}` : `/anime/${item.id}`;
            return (
              <Link
                key={`${searchTab}-${item.id}`}
                href={href}
                onClick={() => {
                  pushRecent(q.trim());
                  setOpen(false);
                }}
                className={`flex items-center gap-3 px-3 py-2 text-start transition-colors ${
                  idx === activeIdx ? 'bg-accent/20' : 'hover:bg-raised'
                }`}
              >
                <div className="h-12 w-8 shrink-0 overflow-hidden rounded-md bg-card">
                  <CoverImage
                    src={item.coverImage.extraLarge || item.coverImage.large}
                    animeId={item.id}
                    mediaType={searchTab}
                    isAdult={item.isAdult}
                    fallbackTitle={title}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-text">{title}</p>
                  <p className="truncate font-mono text-xs tabular-nums text-muted">
                    {[item.format, year, score ? `★ ${score}` : null, item.isAdult ? '18+' : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => {
              pushRecent(q.trim());
              setOpen(false);
              router.push(`/search?q=${encodeURIComponent(q.trim())}`);
            }}
            className="w-full border-t border-line/15 bg-raised/50 px-3 py-2 text-center text-xs font-semibold text-accent-hi hover:bg-raised"
          >
            {t('search')}: “{q.trim()}” →
          </button>
        </div>
      )}
    </div>
  );
}