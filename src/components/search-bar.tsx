'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { CoverImage } from './cover-image';

interface SearchResult {
  id: number;
  title: { romaji: string; english: string | null };
  coverImage: { large: string; extraLarge: string };
  format: string | null;
  seasonYear: number | null;
  averageScore: number | null;
  isAdult: boolean;
}

export function SearchBar() {
  const t = useTranslations('nav');
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get('q') || '';
  const [q, setQ] = useState(urlQuery);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQ(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = document.activeElement?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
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
      setResults([]);
      setLoading(false);
      return;
    }
    let alive = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/anilist/search?q=${encodeURIComponent(term)}`);
        const data = (await res.json()) as { results?: SearchResult[] };
        if (alive) {
          setResults(data.results || []);
          setActiveIdx(-1);
        }
      } catch {
        if (alive) setResults([]);
      } finally {
        if (alive) setLoading(false);
      }
    }, 280);

    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (activeIdx >= 0 && results[activeIdx]) {
      setOpen(false);
      router.push(`/anime/${results[activeIdx].id}`);
      return;
    }
    const term = q.trim();
    if (term) {
      setOpen(false);
      router.push(`/search?q=${encodeURIComponent(term)}`);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!open || !results.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(-1, i - 1));
    } else if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    }
  }

  return (
    <div ref={wrapRef} className="relative flex-1 lg:max-w-sm">
      <form
        onSubmit={handleSubmit}
        className="flex min-h-[40px] min-w-0 items-center gap-2 rounded-xl border border-line/25 bg-raised/70 px-3 py-1.5 focus-within:border-accent-hi"
      >
        <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        <input
          ref={inputRef}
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
              setResults([]);
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted hover:bg-surface hover:text-text"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        <kbd className="hidden rounded border border-line/25 px-1.5 text-[10px] text-muted sm:block">/</kbd>
      </form>

      {open && q.trim().length >= 2 && (results.length > 0 || loading) && (
        <div className="absolute inset-x-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-2xl border border-line/25 bg-surface shadow-2xl">
          {results.map((item, idx) => {
            const title = item.title.english || item.title.romaji;
            const score = item.averageScore ? (item.averageScore / 10).toFixed(1) : null;
            return (
              <Link
                key={item.id}
                href={`/anime/${item.id}`}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-3 px-3 py-2 text-start transition-colors ${
                  idx === activeIdx ? 'bg-accent/20' : 'hover:bg-raised'
                }`}
              >
                <div className="h-12 w-8 shrink-0 overflow-hidden rounded-md bg-card">
                  <CoverImage src={item.coverImage.large || item.coverImage.extraLarge} fallbackTitle={title} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-text">{title}</p>
                  <p className="truncate text-xs text-muted">
                    {[item.format, item.seasonYear, score ? `★ ${score}` : null, item.isAdult ? '18+' : null]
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