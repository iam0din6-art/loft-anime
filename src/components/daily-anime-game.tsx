'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, Copy, Loader2, Search, Trophy, X } from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';

interface DailyAnime {
  id: number;
  title: string;
  romaji: string;
  year: number | null;
  genres: string[];
  studio: string | null;
  episodes: number | null;
  format: string | null;
  description: string;
}

interface SearchOption {
  id: number;
  title: string;
}

interface DailyState {
  dayKey: string;
  guesses: { id: number; title: string; correct: boolean }[];
  solved: boolean;
  failed: boolean;
  wins: number;
  streak: number;
}

const DAILY_IDS = [
  16498, 1535, 5114, 101922, 113415, 20, 21, 269, 9253, 1,
  30, 154587, 127230, 140960, 101348, 21507, 20605, 11061, 21459, 151807,
  171018, 150672, 137822, 97940, 199, 28851, 20958, 11757, 21087, 20755
];

const MAX_GUESSES = 6;
const STORAGE_KEY = 'loft_daily_anime_v1';
const ANILIST_URL = 'https://graphql.anilist.co';

function todayUtcKey(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function dailyIndex(): number {
  const now = new Date();
  const daysSinceEpoch = Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 86400000);
  return ((daysSinceEpoch % DAILY_IDS.length) + DAILY_IDS.length) % DAILY_IDS.length;
}

function stripAndMask(raw: string, title: string, romaji: string): string {
  let text = (raw || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  const words = `${title} ${romaji}`
    .split(/[\s:;\-—!?,()’']+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 4);
  for (const w of words) {
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(escaped, 'gi'), '••••');
  }
  return text.length > 260 ? `${text.slice(0, 260)}…` : text;
}

function readDailyState(dayKey: string): DailyState {
  if (typeof window === 'undefined') {
    return { dayKey, guesses: [], solved: false, failed: false, wins: 0, streak: 0 };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { dayKey, guesses: [], solved: false, failed: false, wins: 0, streak: 0 };
    const parsed = JSON.parse(raw) as DailyState;
    if (parsed.dayKey === dayKey) return parsed;
    return {
      dayKey,
      guesses: [],
      solved: false,
      failed: false,
      wins: Number(parsed.wins) || 0,
      streak: parsed.solved ? Number(parsed.streak) || 0 : 0
    };
  } catch {
    return { dayKey, guesses: [], solved: false, failed: false, wins: 0, streak: 0 };
  }
}

export function DailyAnimeGame() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const dayKey = useMemo(() => todayUtcKey(), []);
  const targetId = useMemo(() => DAILY_IDS[dailyIndex()], []);

  const [target, setTarget] = useState<DailyAnime | null>(null);
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<DailyState>({
    dayKey,
    guesses: [],
    solved: false,
    failed: false,
    wins: 0,
    streak: 0
  });
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SearchOption[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setState(readDailyState(dayKey));
    let cancelled = false;
    fetch(ANILIST_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query: `query($id: Int) {
          Media(id: $id, type: ANIME) {
            id
            title { english romaji }
            seasonYear
            genres
            episodes
            format
            description(asHtml: false)
            studios(isMain: true) { nodes { name } }
          }
        }`,
        variables: { id: targetId }
      })
    })
      .then((r) => r.json())
      .then((json: { data?: { Media?: Record<string, unknown> } }) => {
        if (cancelled) return;
        const m = json.data?.Media as
          | {
              id: number;
              title?: { english?: string | null; romaji?: string | null };
              seasonYear?: number | null;
              genres?: string[];
              episodes?: number | null;
              format?: string | null;
              description?: string | null;
              studios?: { nodes?: { name: string }[] };
            }
          | undefined;
        if (m) {
          const title = m.title?.english || m.title?.romaji || 'Anime';
          const romaji = m.title?.romaji || title;
          setTarget({
            id: m.id,
            title,
            romaji,
            year: m.seasonYear || null,
            genres: m.genres || [],
            studio: m.studios?.nodes?.[0]?.name || null,
            episodes: m.episodes || null,
            format: m.format || null,
            description: stripAndMask(m.description || '', title, romaji)
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dayKey, targetId]);

  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 2 || state.solved || state.failed) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(ANILIST_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            query: `query($q: String) {
              Page(page: 1, perPage: 6) {
                media(search: $q, type: ANIME, isAdult: false, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
                  id
                  title { english romaji }
                }
              }
            }`,
            variables: { q: clean }
          })
        });
        const json = (await res.json()) as {
          data?: {
            Page?: { media?: Array<{ id: number; title?: { english?: string; romaji?: string } }> };
          };
        };
        const list = (json.data?.Page?.media || []).map((m) => ({
          id: m.id,
          title: m.title?.english || m.title?.romaji || ''
        }));
        setSuggestions(list.filter((x) => x.title));
      } catch {
        setSuggestions([]);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [query, state.failed, state.solved]);

  const submitGuess = useCallback(
    (opt: SearchOption) => {
      if (!target || state.solved || state.failed) return;
      if (state.guesses.some((g) => g.id === opt.id)) return;
      const correct = opt.id === target.id;
      const guesses = [...state.guesses, { id: opt.id, title: opt.title, correct }];
      const solved = correct;
      const failed = !correct && guesses.length >= MAX_GUESSES;
      const next: DailyState = {
        dayKey,
        guesses,
        solved,
        failed,
        wins: state.wins + (solved ? 1 : 0),
        streak: solved ? state.streak + 1 : failed ? 0 : state.streak
      };
      setState(next);
      setQuery('');
      setSuggestions([]);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
    },
    [dayKey, state, target]
  );

  async function copyDiscordGrid() {
    const grid = state.guesses.map((g) => (g.correct ? '🟩' : '🟥')).join('');
    const result = state.solved ? `${state.guesses.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`;
    const text = isPt
      ? `🎯 Anime Loft · Desafio Diário (${dayKey})\nResultado: ${result}\n${grid}\nJogue em https://loft-anime.iam0din6.workers.dev/pt/play`
      : `🎯 Anime Loft · Daily Anime (${dayKey})\nResult: ${result}\n${grid}\nPlay at https://loft-anime.iam0din6.workers.dev/en/play`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* ignore */
    }
  }

  const clueCount = state.solved || state.failed ? 5 : Math.min(5, state.guesses.length + 1);

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-4 rounded-2xl border border-line/15 bg-surface/85 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 font-display text-xl font-bold text-text">
            <CalendarDays className="h-5 w-5 text-accent-hi" aria-hidden="true" />
            <span>{isPt ? 'Desafio Diário de Anime' : 'Daily Anime Challenge'}</span>
          </h2>
          <p className="mt-1 text-xs text-muted sm:text-sm">
            {isPt
              ? `1 anime secreto por dia (${dayKey}). A cada tentativa, uma nova dica é liberada!`
              : `1 secret anime every day (${dayKey}). Each guess unlocks a new clue!`}
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div>
            <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted">
              <Trophy className="h-3 w-3 text-amber-400" aria-hidden="true" />
              {isPt ? 'Vitórias' : 'Wins'}
            </span>
            <strong className="font-mono text-lg font-bold text-amber-400 tabular-nums">{state.wins}</strong>
          </div>
          <div className="h-7 w-px bg-line/20" aria-hidden="true" />
          <div>
            <span className="block text-[10px] uppercase tracking-wider text-muted">
              {isPt ? 'Sequência' : 'Streak'}
            </span>
            <strong className="font-mono text-lg font-bold text-text tabular-nums">{state.streak}</strong>
          </div>
          <div className="h-7 w-px bg-line/20" aria-hidden="true" />
          <div>
            <span className="block text-[10px] uppercase tracking-wider text-muted">
              {isPt ? 'Tentativas' : 'Tries'}
            </span>
            <strong className="font-mono text-lg font-bold text-text tabular-nums">
              {state.guesses.length}/{MAX_GUESSES}
            </strong>
          </div>
        </div>
      </div>

      {loading || !target ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-line/15 bg-surface/85 py-12 text-muted">
          <Loader2 className="h-5 w-5 animate-spin text-accent-hi" />
          <span className="text-xs">{isPt ? 'Carregando desafio de hoje…' : 'Loading today’s challenge…'}</span>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Progressive Clues */}
          <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/85 p-5">
            <h3 className="text-sm font-bold text-text">
              {isPt ? 'Dicas liberadas' : 'Unlocked clues'} ({clueCount}/5)
            </h3>
            <ul className="divide-y divide-line/15 text-sm">
              <li className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-muted">{isPt ? 'Ano de lançamento' : 'Release year'}</span>
                <strong className="font-mono text-text">{target.year || '—'}</strong>
              </li>
              <li className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-muted">{isPt ? 'Gêneros' : 'Genres'}</span>
                <strong className="text-end text-text">
                  {clueCount >= 2 ? target.genres.slice(0, 3).join(' · ') : '••••'}
                </strong>
              </li>
              <li className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-muted">{isPt ? 'Estúdio principal' : 'Main studio'}</span>
                <strong className="text-text">{clueCount >= 3 ? target.studio || '—' : '••••'}</strong>
              </li>
              <li className="flex items-center justify-between gap-3 py-2.5">
                <span className="text-muted">{isPt ? 'Formato & Episódios' : 'Format & Episodes'}</span>
                <strong className="font-mono text-text">
                  {clueCount >= 4
                    ? `${target.format || 'TV'} · ${target.episodes || '?'} EP`
                    : '••••'}
                </strong>
              </li>
              <li className="space-y-1 py-2.5">
                <span className="block text-muted">{isPt ? 'Sinopse (título oculto)' : 'Synopsis (title masked)'}</span>
                <p className="text-xs leading-relaxed text-text/90">
                  {clueCount >= 5 ? target.description : isPt ? 'Desbloqueada após mais tentativas.' : 'Unlocks with more guesses.'}
                </p>
              </li>
            </ul>
          </div>

          {/* Guess Input & History */}
          <div className="space-y-4 rounded-2xl border border-line/15 bg-surface/85 p-5">
            {!state.solved && !state.failed ? (
              <div className="relative">
                <div className="relative">
                  <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={isPt ? 'Digite o nome do anime…' : 'Type an anime title…'}
                    className="min-h-[46px] w-full rounded-xl border border-line/20 bg-card pe-4 ps-10 text-sm text-text outline-none focus:border-accent-hi focus-visible:ring-2 focus-visible:ring-accent-hi"
                  />
                </div>
                {suggestions.length > 0 && (
                  <div className="mt-2 divide-y divide-line/10 overflow-hidden rounded-xl border border-line/20 bg-card">
                    {suggestions.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => submitGuess(opt)}
                        className="flex min-h-[44px] w-full items-center justify-between px-3.5 py-2 text-start text-sm font-medium text-text transition-colors hover:bg-raised"
                      >
                        <span className="truncate">{opt.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div
                className={`space-y-3 rounded-xl border p-4 ${
                  state.solved
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-red-500/40 bg-red-500/10'
                }`}
              >
                <p className="text-sm font-bold text-text">
                  {state.solved
                    ? isPt
                      ? `Mandou bem! Era ${target.title}`
                      : `Nice! It was ${target.title}`
                    : isPt
                      ? `O anime de hoje era ${target.title}`
                      : `Today's anime was ${target.title}`}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void copyDiscordGrid()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hi"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? (isPt ? 'Copiado!' : 'Copied!') : isPt ? 'Copiar pro Discord' : 'Copy for Discord'}</span>
                  </button>
                  <Link
                    href={`/anime/${target.id}`}
                    className="inline-flex min-h-[40px] items-center rounded-xl border border-line/20 bg-card px-4 text-xs font-semibold text-text hover:border-accent-hi"
                  >
                    {isPt ? 'Ver anime' : 'View anime'}
                  </Link>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {state.guesses.map((g, idx) => (
                <div
                  key={`${g.id}-${idx}`}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium ${
                    g.correct
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                      : 'border-red-500/30 bg-red-500/10 text-red-200'
                  }`}
                >
                  <span className="truncate">{g.title}</span>
                  {g.correct ? <Check className="h-4 w-4 shrink-0" /> : <X className="h-4 w-4 shrink-0" />}
                </div>
              ))}
              {state.guesses.length === 0 && (
                <p className="py-4 text-center text-xs text-muted">
                  {isPt ? 'Faça seu primeiro palpite acima!' : 'Make your first guess above!'}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
