'use client';

import { useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  ChevronRight,
  Clock,
  Compass,
  Flame,
  Film,
  Headphones,
  Search,
  Trash2,
  X
} from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';

export const RECENT_SEARCHES_KEY = 'loft_recent_searches_v1';

export function readRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, 8)
      : [];
  } catch {
    return [];
  }
}

export function saveRecentSearch(query: string): string[] {
  const clean = query.trim();
  if (!clean || clean.length < 2) return readRecentSearches();
  const prev = readRecentSearches().filter((q) => q.toLowerCase() !== clean.toLowerCase());
  const next = [clean, ...prev].slice(0, 8);
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

const POPULAR_GENRES = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
  'Thriller'
];

export function SearchInlineBar({ initialQuery = '' }: { initialQuery?: string }) {
  const locale = useLocale();
  const router = useRouter();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');
  const [value, setValue] = useState(initialQuery);

  useEffect(() => {
    setValue(initialQuery);
    if (initialQuery.trim().length >= 2) {
      saveRecentSearch(initialQuery);
    }
  }, [initialQuery]);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = value.trim();
    if (!q) return;
    saveRecentSearch(q);
    router.push(`/search?q=${encodeURIComponent(q)}`);
  }

  return (
    <form onSubmit={onSubmit} className="relative flex w-full max-w-2xl items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <Search
          className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <input
          type="search"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={
            isPt
              ? 'Buscar anime, mangá, manhwa, novel...'
              : isEs
                ? 'Buscar anime, manga, manhwa, novela...'
                : 'Search anime, manga, manhwa, novels...'
          }
          className="min-h-[46px] w-full rounded-xl border border-line/20 bg-surface/90 pe-10 ps-10 text-sm text-text placeholder:text-muted outline-none transition-colors focus:border-accent-hi focus:ring-2 focus:ring-accent-hi/25"
        />
        {value && (
          <button
            type="button"
            onClick={() => setValue('')}
            aria-label="Clear"
            className="absolute end-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-raised hover:text-text"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      <button
        type="submit"
        disabled={!value.trim()}
        className="inline-flex min-h-[46px] shrink-0 items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-white transition-colors hover:bg-accent-hi disabled:opacity-45"
      >
        <span>{isPt ? 'Buscar' : isEs ? 'Buscar' : 'Search'}</span>
      </button>
    </form>
  );
}

export function SearchEmptyHub({ hasNoMatches = false }: { hasNoMatches?: boolean }) {
  const locale = useLocale();
  const router = useRouter();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');
  const [recents, setRecents] = useState<string[]>([]);

  useEffect(() => {
    setRecents(readRecentSearches());
  }, []);

  function removeOne(target: string) {
    const next = recents.filter((q) => q !== target);
    setRecents(next);
    try {
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function clearAll() {
    setRecents([]);
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // ignore
    }
  }

  const quickLinks = [
    {
      href: '/browse?sort=TRENDING_DESC',
      label: isPt ? 'Em Alta Agora' : isEs ? 'Tendencias' : 'Trending Now',
      sub: isPt ? 'Animes mais assistidos' : isEs ? 'Más vistos' : 'Most watched anime',
      Icon: Flame
    },
    {
      href: '/browse?audio=dub&sort=POPULARITY_DESC',
      label: isPt ? 'Dublados' : isEs ? 'Doblados' : 'Dubbed Anime',
      sub: isPt ? 'Catálogo com dublagem' : isEs ? 'Con doblaje' : 'Multi-audio & dubs',
      Icon: Headphones
    },
    {
      href: '/manga?sort=TRENDING_DESC',
      label: isPt ? 'Mangás & Manhwas' : isEs ? 'Mangas y Manhwas' : 'Manga & Manhwa',
      sub: isPt ? 'Ler capítulos grátis' : isEs ? 'Leer capítulos' : 'Read chapters online',
      Icon: BookOpen
    },
    {
      href: '/browse?format=MOVIE&sort=SCORE_DESC',
      label: isPt ? 'Filmes Aclamados' : isEs ? 'Películas' : 'Top Movies',
      sub: isPt ? 'Melhores notas' : isEs ? 'Mejor puntuados' : 'Highest rated films',
      Icon: Film
    },
    {
      href: '/schedule',
      label: isPt ? 'Calendário' : isEs ? 'Calendario' : 'Schedule',
      sub: isPt ? 'Lançamentos da semana' : isEs ? 'Estrenos' : 'Weekly simulcasts',
      Icon: CalendarDays
    },
    {
      href: '/browse',
      label: isPt ? 'Catálogo Completo' : isEs ? 'Explorar todo' : 'Browse Catalog',
      sub: isPt ? 'Filtrar por gênero e ano' : isEs ? 'Filtrar por género' : 'Filter by genre & year',
      Icon: Compass
    }
  ];

  return (
    <div className="space-y-9 py-4">
      {hasNoMatches && (
        <div className="rounded-2xl border border-line/15 bg-surface/75 px-5 py-4 text-sm text-muted">
          {isPt
            ? 'Tente termos mais curtos, o título em inglês/japonês ou explore os atalhos abaixo.'
            : isEs
              ? 'Prueba términos más cortos o explora los accesos directos abajo.'
              : 'Try shorter keywords, the English/Japanese title, or jump into a category below.'}
        </div>
      )}

      {recents.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-line/10 pb-2">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold text-text">
              <Clock className="h-4 w-4 text-accent-hi" aria-hidden="true" />
              <span>{isPt ? 'Buscas recentes' : isEs ? 'Búsquedas recientes' : 'Recent searches'}</span>
            </h2>
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-accent-hi"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isPt ? 'Limpar' : isEs ? 'Limpiar' : 'Clear'}</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {recents.map((q) => (
              <div
                key={q}
                className="inline-flex items-center gap-1 rounded-xl border border-line/15 bg-surface/85 ps-3 pe-1.5 py-1.5 text-xs font-medium text-text transition-colors hover:border-accent-hi/45"
              >
                <button
                  type="button"
                  onClick={() => router.push(`/search?q=${encodeURIComponent(q)}`)}
                  className="hover:text-accent-hi"
                >
                  {q}
                </button>
                <button
                  type="button"
                  onClick={() => removeOne(q)}
                  aria-label={`Remove ${q}`}
                  className="grid h-5 w-5 place-items-center rounded-md text-muted hover:bg-raised hover:text-text"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3.5">
        <div className="border-b border-line/10 pb-2">
          <h2 className="font-display text-base font-semibold text-text">
            {isPt ? 'Explorar por categoria' : isEs ? 'Explorar por categoría' : 'Browse shortcuts'}
          </h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {quickLinks.map(({ href, label, sub, Icon }) => (
            <Link
              key={href}
              href={href}
              className="group flex items-center gap-3.5 rounded-2xl border border-line/15 bg-surface/80 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent-hi/50 hover:bg-raised"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-hi">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-text group-hover:text-accent-hi">{label}</p>
                <p className="truncate text-xs text-muted">{sub}</p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted opacity-50 transition-transform group-hover:translate-x-0.5 group-hover:text-accent-hi group-hover:opacity-100" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>

      <section className="space-y-3.5">
        <div className="border-b border-line/10 pb-2">
          <h2 className="font-display text-base font-semibold text-text">
            {isPt ? 'Gêneros populares' : isEs ? 'Géneros populares' : 'Popular genres'}
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {POPULAR_GENRES.map((genre) => (
            <Link
              key={genre}
              href={`/browse?genre=${encodeURIComponent(genre)}`}
              className="rounded-xl border border-line/15 bg-card/75 px-3.5 py-2 text-xs font-semibold text-text/90 transition-colors hover:border-accent-hi/50 hover:bg-raised hover:text-accent-hi"
            >
              {genre}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
