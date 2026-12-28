'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Dices,
  Gamepad2,
  Headphones,
  Loader2,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { CoverImage } from './cover-image';
import { OpQuizGame } from './op-quiz-game';
import { DailyAnimeGame } from './daily-anime-game';
import { MoodPicker } from './mood-picker';

type HubTab = 'opquiz' | 'daily' | 'roulette' | 'mood';

interface SimpleItem {
  id: number;
  title: string;
  cover: string;
  year?: number | null;
  score?: number | null;
  episodes?: number | null;
  format?: string | null;
  genres?: string[];
  description?: string | null;
}

const ANILIST_URL = 'https://graphql.anilist.co';

const ROULETTE_GENRES = [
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

function stripHtml(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchAnilist<T>(query: string, variables: Record<string, unknown> = {}): Promise<T | null> {
  try {
    const res = await fetch(ANILIST_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables })
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: T };
    return json.data ?? null;
  } catch {
    return null;
  }
}

export function FunHub() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');

  const [tab, setTab] = useState<HubTab>('opquiz');

  useEffect(() => {
    try {
      const param = new URLSearchParams(window.location.search).get('tab');
      const allowed: HubTab[] = ['opquiz', 'daily', 'roulette', 'mood'];
      if (param && (allowed as string[]).includes(param)) {
        setTab(param as HubTab);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const [rGenre, setRGenre] = useState('');
  const [rFormat, setRFormat] = useState<'ALL' | 'TV' | 'MOVIE' | 'OVA'>('ALL');
  const [rLength, setRLength] = useState<'ALL' | 'SHORT' | 'LONG'>('ALL');
  const [rLoading, setRLoading] = useState(false);
  const [rPicks, setRPicks] = useState<SimpleItem[]>([]);
  const [rError, setRError] = useState('');

  const [rSeenIds, setRSeenIds] = useState<number[]>([]);

  const spinRoulette = useCallback(async () => {
    setRLoading(true);
    setRError('');
    try {
      const page = Math.floor(Math.random() * 12) + 1;
      const vars: Record<string, unknown> = { page };
      const filters: string[] = [
        'type: ANIME',
        'isAdult: false',
        'sort: [SCORE_DESC, POPULARITY_DESC]',
        'averageScore_greater: 70'
      ];
      if (rGenre) {
        filters.push('genre: $genre');
        vars.genre = rGenre;
      }
      if (rFormat !== 'ALL') {
        filters.push(`format: ${rFormat}`);
      }
      if (rLength === 'SHORT') {
        filters.push('episodes_lesser: 14');
      } else if (rLength === 'LONG') {
        filters.push('episodes_greater: 23');
      }
      const query = `query($page: Int${rGenre ? ', $genre: String' : ''}) {
        Page(page: $page, perPage: 25) {
          media(${filters.join(', ')}) {
            id title { english romaji } coverImage { large medium }
            seasonYear averageScore episodes format genres description(asHtml: false)
          }
        }
      }`;
      const data = await fetchAnilist<{
        Page?: {
          media?: Array<{
            id: number;
            title?: { english?: string | null; romaji?: string | null };
            coverImage?: { large?: string | null; medium?: string | null };
            seasonYear?: number | null;
            averageScore?: number | null;
            episodes?: number | null;
            format?: string | null;
            genres?: string[];
            description?: string | null;
          }>;
        };
      }>(query, vars);
      let pool = data?.Page?.media || [];
      if (!pool.length && page > 1) {
        const retry = await fetchAnilist<typeof data>(query, { ...vars, page: 1 });
        pool = retry?.Page?.media || [];
      }
      if (!pool.length) {
        setRPicks([]);
        setRError(isPt ? 'Nenhum anime encontrado com esses filtros.' : 'No anime matched these filters.');
        return;
      }
      const unseen = pool.filter((m) => !rSeenIds.includes(m.id));
      const drawPool = unseen.length >= 3 ? unseen : pool;
      const shuffled = [...drawPool].sort(() => Math.random() - 0.5).slice(0, 3);
      setRSeenIds((prev) => [...prev, ...shuffled.map((m) => m.id)].slice(-36));
      setRPicks(
        shuffled.map((m) => ({
          id: m.id,
          title: m.title?.english || m.title?.romaji || 'Untitled',
          cover: m.coverImage?.large || m.coverImage?.medium || '',
          year: m.seasonYear ?? null,
          score: m.averageScore ?? null,
          episodes: m.episodes ?? null,
          format: m.format ?? null,
          genres: m.genres || [],
          description: stripHtml(m.description)
        }))
      );
    } finally {
      setRLoading(false);
    }
  }, [rGenre, rFormat, rLength, rSeenIds, isPt]);

  const tabs: { id: HubTab; label: string; Icon: typeof Dices }[] = [
    { id: 'opquiz', label: isPt ? 'Adivinhe a OP' : isEs ? 'Adivina el OP' : 'Guess the OP', Icon: Headphones },
    { id: 'daily', label: isPt ? 'Desafio Diário' : isEs ? 'Reto Diario' : 'Daily Game', Icon: CalendarDays },
    { id: 'roulette', label: isPt ? 'Roleta' : isEs ? 'Ruleta' : 'Roulette', Icon: Dices },
    { id: 'mood', label: isPt ? 'Humor do Dia' : isEs ? 'Por Humor' : 'By Mood', Icon: Sparkles }
  ];

  return (
    <div className="wrap space-y-6 py-8 md:py-12">
      <div className="flex flex-col gap-4 border-b border-text/[0.08] pb-6 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-accent-hi">
            <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isPt ? 'Minigames & Descoberta' : isEs ? 'Minijuegos' : 'Minigames & Discovery'}</span>
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-text sm:text-4xl">
            Arcade
          </h1>
          <p className="max-w-xl text-sm text-muted">
            {isPt
              ? 'Só os melhores: adivinhe a abertura, o desafio diário, roleta e escolha pelo humor.'
              : 'Just the best: guess the opening, daily challenge, roulette, and mood picker.'}
          </p>
        </div>

        <div className="loft-seg max-w-full overflow-x-auto no-scrollbar self-start md:self-auto" role="tablist" aria-label="Arcade">
          {tabs.map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                data-active={active}
                onClick={() => setTab(id)}
                className="loft-seg-item shrink-0 whitespace-nowrap"
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'opquiz' && <OpQuizGame />}
      {tab === 'daily' && <DailyAnimeGame />}
      {tab === 'mood' && <MoodPicker />}

      {tab === 'roulette' && (
        <section className="space-y-6">
          <div className="grid gap-4 rounded-2xl border border-text/[0.08] bg-surface/65 p-5 md:grid-cols-4">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted">{isPt ? 'Gênero' : 'Genre'}</span>
              <select
                value={rGenre}
                onChange={(e) => setRGenre(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-text/[0.1] bg-card px-3 text-sm text-text outline-none focus:border-accent-hi"
              >
                <option value="">{isPt ? 'Qualquer gênero' : 'Any genre'}</option>
                {ROULETTE_GENRES.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted">{isPt ? 'Formato' : 'Format'}</span>
              <select
                value={rFormat}
                onChange={(e) => setRFormat(e.target.value as 'ALL' | 'TV' | 'MOVIE' | 'OVA')}
                className="min-h-[42px] w-full rounded-xl border border-text/[0.1] bg-card px-3 text-sm text-text outline-none focus:border-accent-hi"
              >
                <option value="ALL">{isPt ? 'Todos' : 'All'}</option>
                <option value="TV">TV</option>
                <option value="MOVIE">{isPt ? 'Filme' : 'Movie'}</option>
                <option value="OVA">OVA</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-muted">{isPt ? 'Duração' : 'Length'}</span>
              <select
                value={rLength}
                onChange={(e) => setRLength(e.target.value as 'ALL' | 'SHORT' | 'LONG')}
                className="min-h-[42px] w-full rounded-xl border border-text/[0.1] bg-card px-3 text-sm text-text outline-none focus:border-accent-hi"
              >
                <option value="ALL">{isPt ? 'Qualquer duração' : 'Any length'}</option>
                <option value="SHORT">{isPt ? 'Curto (até 13 eps)' : 'Short (≤ 13 eps)'}</option>
                <option value="LONG">{isPt ? 'Longo (24+ eps)' : 'Long (24+ eps)'}</option>
              </select>
            </label>

            <div className="flex items-end">
              <button
                type="button"
                onClick={() => void spinRoulette()}
                disabled={rLoading}
                className="loft-btn loft-btn-primary w-full"
              >
                {rLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Dices className="h-4 w-4" />}
                <span>{rPicks.length ? (isPt ? 'Girar de novo' : 'Spin again') : isPt ? 'Sortear 3 animes' : 'Spin 3 picks'}</span>
              </button>
            </div>
          </div>

          {rError && <p className="text-sm text-amber-400">{rError}</p>}

          {rPicks.length ? (
            <div className="grid gap-5 md:grid-cols-3">
              {rPicks.map((item) => (
                <article
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-text/[0.08] bg-surface/65 transition-colors hover:border-text/20"
                >
                  <div className="relative aspect-[3/4] overflow-hidden bg-card">
                    <CoverImage
                      src={item.cover}
                      animeId={item.id}
                      alt={item.title}
                      fallbackTitle={item.title}
                      loading="eager"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex flex-1 flex-col gap-3 p-4">
                    <div className="space-y-1">
                      <h2 className="line-clamp-2 font-display text-lg font-bold text-text">{item.title}</h2>
                      <p className="font-mono text-xs text-muted">
                        {[item.year, item.format, item.episodes ? `${item.episodes} ep` : null, item.score ? `${item.score}%` : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    {item.description && (
                      <p className="line-clamp-3 flex-1 text-xs leading-relaxed text-muted">{item.description}</p>
                    )}
                    <div className="flex gap-2 pt-1">
                      <Link href={`/watch/${item.id}`} className="loft-btn loft-btn-primary loft-btn-sm flex-1">
                        {isPt ? 'Assistir' : 'Watch'}
                      </Link>
                      <Link href={`/anime/${item.id}`} className="loft-btn loft-btn-secondary loft-btn-sm">
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-text/[0.12] bg-surface/40 px-6 py-16 text-center">
              <RefreshCw className="h-8 w-8 text-accent-hi/70" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-text">
                {isPt ? 'Sem ideia do que assistir hoje?' : 'Not sure what to watch tonight?'}
              </p>
              <p className="mt-1 max-w-sm text-xs text-muted">
                {isPt
                  ? 'Escolha um filtro (ou deixe tudo aberto) e sorteie 3 recomendações bem avaliadas.'
                  : 'Pick a filter (or leave it open) and draw 3 top-rated recommendations.'}
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
