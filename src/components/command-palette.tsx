'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Clock,
  Compass,
  Download,
  Gamepad2,
  List,
  Loader2,
  Music2,
  Palette,
  Play,
  Rss,
  Search,
  Settings,
  Shuffle,
  Tv,
  Users,
  X
} from 'lucide-react';
import { useLocale } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { useAuth } from './auth-provider';
import { CoverImage } from './cover-image';
import { readRecentSearches, saveRecentSearch } from './search-empty-hub';
import type { Theme } from './theme-toggle';

interface QuickHit {
  id: number;
  type: 'ANIME' | 'MANGA';
  title: string;
  cover: string;
  year: number | null;
  score: string | null;
}

interface RecentMangaLite {
  id: number;
  title: string;
  cover: string;
  chapterNum: string;
  updatedAt: number;
}

const ANILIST_QUICK_QUERY = `query($q: String) {
  anime: Page(perPage: 5) {
    media(type: ANIME, search: $q, isAdult: false, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
      id seasonYear averageScore title { english romaji } coverImage { large medium }
    }
  }
  manga: Page(perPage: 5) {
    media(type: MANGA, search: $q, isAdult: false, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
      id startDate { year } averageScore title { english romaji } coverImage { large medium }
    }
  }
}`;

const SURPRISE_QUERY = `query($page: Int) {
  Page(page: $page, perPage: 20) {
    media(type: ANIME, isAdult: false, sort: [POPULARITY_DESC], averageScore_greater: 72) {
      id
    }
  }
}`;

const QUICK_THEMES: { id: Theme; label: string; dot: string }[] = [
  { id: 'dark', label: 'Dark', dot: '#3b82f6' },
  { id: 'oled', label: 'OLED', dot: '#111827' },
  { id: 'sakura', label: 'Sakura', dot: '#f472b6' },
  { id: 'cafe', label: 'Cafe', dot: '#d97706' },
  { id: 'emerald', label: 'Emerald', dot: '#10b981' },
  { id: 'sunset', label: 'Sunset', dot: '#fb7185' },
  { id: 'midnight', label: 'Midnight', dot: '#818cf8' },
  { id: 'crimson', label: 'Crimson', dot: '#e11d48' },
  { id: 'light', label: 'Light', dot: '#f1f5f9' }
];

export function CommandPalette() {
  const locale = useLocale();
  const router = useRouter();
  const { continueMap } = useAuth();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<QuickHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [surpriseLoading, setSurpriseLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [recentManga, setRecentManga] = useState<RecentMangaLite[]>([]);
  const [activeTheme, setActiveTheme] = useState<string>('dark');
  const inputRef = useRef<HTMLInputElement>(null);

  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');

  const recentAnime = useMemo(() => {
    return Object.values(continueMap)
      .sort((a, b) => (b.updated || 0) - (a.updated || 0))
      .slice(0, 2);
  }, [continueMap]);

  const quickActions = useMemo(
    () => [
      {
        id: 'surprise',
        label: isPt ? 'Anime Aleatório (Me Surpreenda)' : isEs ? 'Sorpréndeme' : 'Surprise Me (Random Anime)',
        href: '/browse?sort=SCORE_DESC',
        Icon: Shuffle
      },
      {
        id: 'play',
        label: isPt ? 'Arcade (OP Quiz, Diário & Roleta)' : isEs ? 'Arcade (OP Quiz, Diario y Ruleta)' : 'Arcade (OP Quiz, Daily & Roulette)',
        href: '/play',
        Icon: Gamepad2
      },
      {
        id: 'jukebox',
        label: isPt ? 'Rádio Lo-Fi (Música para Leitura)' : isEs ? 'Radio Lo-Fi (Lectura)' : 'Lo-Fi Radio (Reading)',
        href: '#jukebox',
        Icon: Music2
      },
      {
        id: 'feed',
        label: isPt ? 'Feed de Lançamentos (RSS & Discord)' : isEs ? 'Feed (RSS y Discord)' : 'Release Feed (RSS & Discord)',
        href: '/feed',
        Icon: Rss
      },
      {
        id: 'party',
        label: isPt ? 'Watch Party (Criar / Entrar na Sala)' : isEs ? 'Watch Party (Salas)' : 'Watch Party Lobby',
        href: '/party',
        Icon: Users
      },
      {
        id: 'dubs',
        label: isPt ? 'Explorar Animes Dublados' : isEs ? 'Explorar Doblados' : 'Explore Dubbed Anime',
        href: '/browse?audio=dub&sort=POPULARITY_DESC',
        Icon: Tv
      },
      {
        id: 'manga',
        label: isPt ? 'Mangás & Manhwas em Alta' : isEs ? 'Mangas y Manhwas' : 'Trending Manga & Manhwa',
        href: '/manga?sort=TRENDING_DESC',
        Icon: BookOpen
      },
      {
        id: 'schedule',
        label: isPt ? 'Calendário de Lançamentos' : isEs ? 'Calendario' : 'Release Schedule',
        href: '/schedule',
        Icon: CalendarDays
      },
      {
        id: 'list',
        label: isPt ? 'Minha Lista' : isEs ? 'Mi Lista' : 'My List',
        href: '/list',
        Icon: List
      },
      {
        id: 'browse',
        label: isPt ? 'Explorar Catálogo Completo' : isEs ? 'Explorar Catálogo' : 'Browse All Anime',
        href: '/browse',
        Icon: Compass
      },
      {
        id: 'downloads',
        label: isPt ? 'Baixar App (Android, TV & PC)' : isEs ? 'Descargar App' : 'Download App (Mobile, TV & PC)',
        href: '/downloads',
        Icon: Download
      },
      {
        id: 'stats',
        label: isPt ? 'Estatísticas & Transferência' : isEs ? 'Estadísticas y Transferencia' : 'Stats & Device Transfer',
        href: '/stats',
        Icon: BarChart3
      },
      {
        id: 'settings',
        label: isPt ? 'Configurações & Temas' : isEs ? 'Ajustes y Temas' : 'Settings & Themes',
        href: '/settings',
        Icon: Settings
      }
    ],
    [isPt, isEs]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
      }
    };
    const onTrigger = () => setOpen(true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('loft:open-command', onTrigger);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('loft:open-command', onTrigger);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setHits([]);
      setActiveIdx(0);
      return;
    }
    setRecentSearches(readRecentSearches().slice(0, 5));
    setActiveTheme(document.documentElement.getAttribute('data-theme') || 'dark');
    try {
      const raw = localStorage.getItem('loft_manga_progress');
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, RecentMangaLite>;
        const list = Object.values(parsed)
          .filter((item) => item && typeof item.id === 'number')
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
          .slice(0, 2);
        setRecentManga(list);
      } else {
        setRecentManga([]);
      }
    } catch {
      setRecentManga([]);
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!open || trimmed.length < 2) {
      setHits([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ query: ANILIST_QUICK_QUERY, variables: { q: trimmed } })
        });
        if (!res.ok || cancelled) return;
        const j = (await res.json()) as {
          data?: {
            anime?: {
              media?: Array<{
                id: number;
                seasonYear?: number | null;
                averageScore?: number | null;
                title?: { english?: string | null; romaji?: string | null };
                coverImage?: { large?: string | null; medium?: string | null };
              }>;
            };
            manga?: {
              media?: Array<{
                id: number;
                startDate?: { year?: number | null } | null;
                averageScore?: number | null;
                title?: { english?: string | null; romaji?: string | null };
                coverImage?: { large?: string | null; medium?: string | null };
              }>;
            };
          };
        };
        if (cancelled) return;
        const next: QuickHit[] = [];
        for (const a of j.data?.anime?.media || []) {
          next.push({
            id: a.id,
            type: 'ANIME',
            title: a.title?.english || a.title?.romaji || 'Untitled',
            cover: a.coverImage?.large || a.coverImage?.medium || '',
            year: a.seasonYear ?? null,
            score: a.averageScore ? (a.averageScore / 10).toFixed(1) : null
          });
        }
        for (const m of j.data?.manga?.media || []) {
          next.push({
            id: m.id,
            type: 'MANGA',
            title: m.title?.english || m.title?.romaji || 'Untitled',
            cover: m.coverImage?.large || m.coverImage?.medium || '',
            year: m.startDate?.year ?? null,
            score: m.averageScore ? (m.averageScore / 10).toFixed(1) : null
          });
        }
        setHits(next);
        setActiveIdx(0);
      } catch {
        if (!cancelled) setHits([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, open]);

  if (!open) return null;

  const isSearching = query.trim().length >= 2;
  const totalCount = isSearching ? hits.length : quickActions.length;

  function goToHref(href: string, recordQuery?: string) {
    if (recordQuery) saveRecentSearch(recordQuery);
    setOpen(false);
    router.push(href);
  }

  function applyTheme(next: Theme) {
    setActiveTheme(next);
    try {
      localStorage.setItem('loft_theme', next);
    } catch {
      // ignore
    }
    document.documentElement.setAttribute('data-theme', next);
  }

  async function triggerSurprise() {
    if (surpriseLoading) return;
    setSurpriseLoading(true);
    try {
      const randomPage = Math.floor(Math.random() * 12) + 1;
      const res = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: SURPRISE_QUERY, variables: { page: randomPage } })
      });
      if (res.ok) {
        const j = (await res.json()) as { data?: { Page?: { media?: Array<{ id: number }> } } };
        const pool = j.data?.Page?.media || [];
        if (pool.length > 0) {
          const picked = pool[Math.floor(Math.random() * pool.length)];
          if (picked?.id) {
            setOpen(false);
            router.push(`/anime/${picked.id}`);
            return;
          }
        }
      }
    } catch {
      // fallback below
    } finally {
      setSurpriseLoading(false);
    }
    goToHref('/browse?sort=SCORE_DESC');
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' && totalCount > 0) {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % totalCount);
    } else if (e.key === 'ArrowUp' && totalCount > 0) {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + totalCount) % totalCount);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isSearching && hits[activeIdx]) {
        const h = hits[activeIdx];
        goToHref(h.type === 'ANIME' ? `/anime/${h.id}` : `/manga/${h.id}`, query.trim());
      } else if (!isSearching && quickActions[activeIdx]) {
        const act = quickActions[activeIdx];
        if (act.id === 'surprise') void triggerSurprise();
        else if (act.id === 'jukebox') {
          setOpen(false);
          window.dispatchEvent(new CustomEvent('loft:open-jukebox'));
        } else goToHref(act.href);
      } else if (query.trim()) {
        goToHref(`/search?q=${encodeURIComponent(query.trim())}`, query.trim());
      }
    }
  }

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-loft-modal="true"
      role="dialog"
      aria-modal="true"
      aria-label={isPt ? 'Busca rápida' : 'Quick search'}
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-[120] flex items-start justify-center bg-black/75 px-3 pt-[10vh] backdrop-blur-sm sm:px-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-text/[0.12] bg-surface shadow-[0_20px_60px_rgba(0,0,0,0.55)]"
      >
        <div className="flex items-center gap-2.5 border-b border-text/[0.08] px-4 py-3">
          <Search className="h-[18px] w-[18px] shrink-0 text-accent-hi" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isPt
                ? 'Buscar anime, mangá, manhwa ou comando...'
                : isEs
                  ? 'Buscar anime, manga, manhwa...'
                  : 'Search anime, manga, manhwa or jump...'
            }
            className="w-full bg-transparent text-sm text-text placeholder:text-muted outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted hover:bg-raised hover:text-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[64vh] overflow-y-auto p-2">
          {isSearching ? (
            loading ? (
              <div className="space-y-2 p-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="skeleton h-14 w-full rounded-xl" />
                ))}
              </div>
            ) : hits.length > 0 ? (
              <div className="space-y-1">
                {hits.map((h, idx) => (
                  <button
                    key={`${h.type}-${h.id}`}
                    type="button"
                    onClick={() => goToHref(h.type === 'ANIME' ? `/anime/${h.id}` : `/manga/${h.id}`, query.trim())}
                    className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-start transition-colors ${
                      idx === activeIdx ? 'bg-raised text-text' : 'text-text/90 hover:bg-raised/70'
                    }`}
                  >
                    <div className="h-12 w-8 shrink-0 overflow-hidden rounded-md bg-card">
                      <CoverImage
                        src={h.cover}
                        animeId={h.id}
                        mediaType={h.type === 'MANGA' ? 'manga' : 'anime'}
                        alt={h.title}
                        fallbackTitle={h.title}
                        loading="eager"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{h.title}</p>
                      <p className="text-xs tabular-nums text-muted">
                        {h.type === 'MANGA' ? 'Mangá / Manhwa' : 'Anime'}
                        {h.year ? ` · ${h.year}` : ''}
                        {h.score ? ` · ★ ${h.score}` : ''}
                      </p>
                    </div>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => goToHref(`/search?q=${encodeURIComponent(query.trim())}`, query.trim())}
                  className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl border border-text/[0.08] bg-card/70 px-3 py-2 text-xs font-semibold text-accent-hi hover:bg-raised"
                >
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isPt ? `Ver todos os resultados para "${query.trim()}"` : `See all results for "${query.trim()}"`}</span>
                </button>
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-muted">
                {isPt ? 'Nenhum título encontrado.' : 'No matching titles.'}
              </div>
            )
          ) : (
            <div className="space-y-3">
              {(recentAnime.length > 0 || recentManga.length > 0) && (
                <div className="space-y-1 px-1">
                  <p className="px-2 pb-1 text-[11px] font-semibold text-muted">
                    {isPt ? 'Retomar agora' : isEs ? 'Continuar' : 'Jump back in'}
                  </p>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {recentAnime.map((a) => (
                      <button
                        key={`ca-${a.id}`}
                        type="button"
                        onClick={() => goToHref(`/watch/${a.id}?ep=${a.ep || 1}`)}
                        className="flex items-center gap-2.5 rounded-xl border border-text/[0.08] bg-card/70 px-2.5 py-2 text-start transition-colors hover:border-text/20 hover:bg-raised"
                      >
                        <div className="h-10 w-7 shrink-0 overflow-hidden rounded bg-raised">
                          <CoverImage
                            src={a.cover}
                            animeId={a.id}
                            alt={a.title}
                            fallbackTitle={a.title}
                            loading="eager"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-text">{a.title}</p>
                          <p className="flex items-center gap-1 text-[11px] text-accent-hi">
                            <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                            <span>EP {a.ep || 1}</span>
                          </p>
                        </div>
                      </button>
                    ))}
                    {recentManga.map((m) => (
                      <button
                        key={`cm-${m.id}`}
                        type="button"
                        onClick={() => goToHref(`/manga/${m.id}`)}
                        className="flex items-center gap-2.5 rounded-xl border border-text/[0.08] bg-card/70 px-2.5 py-2 text-start transition-colors hover:border-text/20 hover:bg-raised"
                      >
                        <div className="h-10 w-7 shrink-0 overflow-hidden rounded bg-raised">
                          <CoverImage
                            src={m.cover}
                            animeId={m.id}
                            mediaType="manga"
                            alt={m.title}
                            fallbackTitle={m.title}
                            loading="eager"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-text">{m.title}</p>
                          <p className="flex items-center gap-1 text-[11px] text-accent-hi">
                            <BookOpen className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>Cap. {m.chapterNum}</span>
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {recentSearches.length > 0 && (
                <div className="space-y-1.5 px-2">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    <span>{isPt ? 'Buscas recentes' : isEs ? 'Búsquedas recientes' : 'Recent searches'}</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setQuery(q)}
                        className="rounded-lg border border-text/[0.08] bg-card/80 px-2.5 py-1 text-[11px] font-medium text-text/90 transition-colors hover:border-text/20 hover:text-accent-hi"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-0.5">
                {quickActions.map(({ id, label, href, Icon }, idx) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      if (id === 'surprise') void triggerSurprise();
                      else if (id === 'jukebox') {
                        setOpen(false);
                        window.dispatchEvent(new CustomEvent('loft:open-jukebox'));
                      } else goToHref(href);
                    }}
                    disabled={id === 'surprise' && surpriseLoading}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                      idx === activeIdx ? 'bg-raised text-accent-hi' : 'text-text hover:bg-raised/70'
                    }`}
                  >
                    {id === 'surprise' && surpriseLoading ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent-hi" aria-hidden="true" />
                    ) : (
                      <Icon className="h-4 w-4 shrink-0 text-accent-hi" aria-hidden="true" />
                    )}
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>

              <div className="border-t border-text/[0.07] px-2 pt-2.5">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                  <Palette className="h-3 w-3" aria-hidden="true" />
                  <span>{isPt ? 'Trocar tema rápido' : isEs ? 'Cambiar tema' : 'Quick theme'}</span>
                </p>
                <div className="flex flex-wrap gap-1.5 pb-1">
                  {QUICK_THEMES.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => applyTheme(th.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        activeTheme === th.id
                          ? 'border-accent bg-accent/15 text-accent-hi'
                          : 'border-text/[0.08] bg-card/75 text-muted hover:border-text/20 hover:text-text'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full border border-white/20"
                        style={{ backgroundColor: th.dot }}
                      />
                      <span>{th.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-text/[0.08] px-4 py-2 text-[11px] text-muted">
          <span>↑ ↓ {isPt ? 'navegar · Enter abrir' : 'navigate · Enter open'}</span>
          <span className="font-mono">Ctrl+K / Esc</span>
        </div>
      </div>
    </div>,
    document.body
  );
}
