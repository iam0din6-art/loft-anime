'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Cake,
  CalendarDays,
  Check,
  ChevronRight,
  Crown,
  Dices,
  Download,
  Gamepad2,
  Headphones,
  HelpCircle,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trophy,
  X
} from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useAuth } from './auth-provider';
import { CoverImage } from './cover-image';
import { OpQuizGame } from './op-quiz-game';
import { DailyAnimeGame } from './daily-anime-game';
import { MoodPicker } from './mood-picker';

type HubTab = 'opquiz' | 'daily' | 'mood' | 'roulette' | 'tier' | 'tournament' | 'quiz' | 'bingo' | 'birthdays';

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
  studio?: string | null;
}

interface BirthdayChar {
  id: number;
  name: string;
  image: string;
  favourites: number;
  animeId?: number | null;
  animeTitle?: string | null;
}

const ANILIST_URL = 'https://graphql.anilist.co';
const TIER_KEYS = ['S', 'A', 'B', 'C', 'D'] as const;
type TierKey = (typeof TIER_KEYS)[number];

const TIER_COLORS: Record<TierKey, string> = {
  S: '#f43f5e',
  A: '#f59e0b',
  B: '#10b981',
  C: '#38bdf8',
  D: '#8b5cf6'
};

const TIER_STORAGE = 'loft_tier_list_v1';
const QUIZ_BEST_STORAGE = 'loft_quiz_best_v1';
const BINGO_STORAGE = 'loft_season_bingo_v1';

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

function maskTitleInText(text: string, title: string): string {
  if (!text || !title) return text;
  const words = title
    .split(/[\s:;\-—!?,()]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 4);
  let out = text;
  for (const w of words) {
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(escaped, 'gi'), '••••');
  }
  return out;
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
  const { favs, continueMap } = useAuth();

  const [tab, setTab] = useState<HubTab>('opquiz');

  useEffect(() => {
    try {
      const param = new URLSearchParams(window.location.search).get('tab');
      const allowed: HubTab[] = ['opquiz', 'daily', 'mood', 'roulette', 'tier', 'tournament', 'quiz', 'bingo', 'birthdays'];
      if (param && (allowed as string[]).includes(param)) {
        setTab(param as HubTab);
      }
    } catch {
      /* ignore */
    }
  }, []);

  // --- Shared seed pool from user library ---
  const userPool = useMemo<SimpleItem[]>(() => {
    const map = new Map<number, SimpleItem>();
    for (const f of favs) {
      if (f && typeof f.id === 'number') {
        map.set(f.id, {
          id: f.id,
          title: f.title || `Anime #${f.id}`,
          cover: f.cover || ''
        });
      }
    }
    for (const c of Object.values(continueMap)) {
      if (c && typeof c.id === 'number' && !map.has(c.id)) {
        map.set(c.id, {
          id: c.id,
          title: c.title || `Anime #${c.id}`,
          cover: c.cover || ''
        });
      }
    }
    return Array.from(map.values());
  }, [favs, continueMap]);

  // --- ROULETTE ---
  const [rGenre, setRGenre] = useState('');
  const [rFormat, setRFormat] = useState<'ALL' | 'TV' | 'MOVIE' | 'OVA'>('ALL');
  const [rLength, setRLength] = useState<'ALL' | 'SHORT' | 'LONG'>('ALL');
  const [rLoading, setRLoading] = useState(false);
  const [rPicks, setRPicks] = useState<SimpleItem[]>([]);
  const [rError, setRError] = useState('');

  const spinRoulette = useCallback(async () => {
    setRLoading(true);
    setRError('');
    try {
      const page = Math.floor(Math.random() * 5) + 1;
      const vars: Record<string, unknown> = { page };
      const filters: string[] = ['type: ANIME', 'isAdult: false', 'sort: [SCORE_DESC, POPULARITY_DESC]', 'averageScore_greater: 70'];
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
      const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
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
  }, [rGenre, rFormat, rLength, isPt]);

  // --- TIER LIST ---
  const [tiers, setTiers] = useState<Record<TierKey, SimpleItem[]>>({ S: [], A: [], B: [], C: [], D: [] });
  const [tierUnranked, setTierUnranked] = useState<SimpleItem[]>([]);
  const [tierSearch, setTierSearch] = useState('');
  const [tierSearchHits, setTierSearchHits] = useState<SimpleItem[]>([]);
  const [tierDragItem, setTierDragItem] = useState<{ item: SimpleItem; from: TierKey | 'pool' } | null>(null);
  const [tierExporting, setTierExporting] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(TIER_STORAGE);
      if (raw) {
        const parsed = JSON.parse(raw) as { tiers?: Record<TierKey, SimpleItem[]>; pool?: SimpleItem[] };
        if (parsed?.tiers) {
          setTiers({
            S: parsed.tiers.S || [],
            A: parsed.tiers.A || [],
            B: parsed.tiers.B || [],
            C: parsed.tiers.C || [],
            D: parsed.tiers.D || []
          });
          setTierUnranked(parsed.pool || []);
          return;
        }
      }
    } catch {
      // ignore
    }
    setTierUnranked(userPool.slice(0, 16));
  }, [userPool]);

  const persistTier = useCallback((nextTiers: Record<TierKey, SimpleItem[]>, nextPool: SimpleItem[]) => {
    try {
      localStorage.setItem(TIER_STORAGE, JSON.stringify({ tiers: nextTiers, pool: nextPool }));
    } catch {
      // ignore
    }
  }, []);

  function moveTierItem(item: SimpleItem, from: TierKey | 'pool', to: TierKey | 'pool' | 'remove') {
    const nextTiers: Record<TierKey, SimpleItem[]> = {
      S: tiers.S.filter((x) => x.id !== item.id),
      A: tiers.A.filter((x) => x.id !== item.id),
      B: tiers.B.filter((x) => x.id !== item.id),
      C: tiers.C.filter((x) => x.id !== item.id),
      D: tiers.D.filter((x) => x.id !== item.id)
    };
    const nextPool = tierUnranked.filter((x) => x.id !== item.id);
    if (to === 'pool') nextPool.push(item);
    else if (to !== 'remove') nextTiers[to].push(item);
    void from;
    setTiers(nextTiers);
    setTierUnranked(nextPool);
    persistTier(nextTiers, nextPool);
  }

  async function searchForTier(e: React.FormEvent) {
    e.preventDefault();
    const q = tierSearch.trim();
    if (!q) return;
    const data = await fetchAnilist<{
      Page?: {
        media?: Array<{
          id: number;
          title?: { english?: string | null; romaji?: string | null };
          coverImage?: { large?: string | null; medium?: string | null };
        }>;
      };
    }>(
      `query($q: String) {
        Page(perPage: 6) {
          media(type: ANIME, search: $q, isAdult: false, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
            id title { english romaji } coverImage { large medium }
          }
        }
      }`,
      { q }
    );
    setTierSearchHits(
      (data?.Page?.media || []).map((m) => ({
        id: m.id,
        title: m.title?.english || m.title?.romaji || 'Untitled',
        cover: m.coverImage?.large || m.coverImage?.medium || ''
      }))
    );
  }

  function addItemToTierPool(item: SimpleItem) {
    const exists =
      tierUnranked.some((x) => x.id === item.id) ||
      TIER_KEYS.some((k) => tiers[k].some((x) => x.id === item.id));
    if (exists) return;
    const nextPool = [...tierUnranked, item];
    setTierUnranked(nextPool);
    persistTier(tiers, nextPool);
    setTierSearchHits([]);
    setTierSearch('');
  }

  async function exportTierPng() {
    setTierExporting(true);
    try {
      const canvas = document.createElement('canvas');
      const W = 1200;
      const rowH = 140;
      const headerH = 90;
      const H = headerH + TIER_KEYS.length * rowH + 60;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#0c0f17';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.fillText('Anime Loft — Tier List', 36, 56);

      TIER_KEYS.forEach((tier, idx) => {
        const y = headerH + idx * rowH;
        ctx.fillStyle = TIER_COLORS[tier];
        ctx.fillRect(24, y + 6, 110, rowH - 12);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 46px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(tier, 79, y + rowH / 2 + 16);
        ctx.textAlign = 'left';

        ctx.fillStyle = '#151926';
        ctx.fillRect(142, y + 6, W - 166, rowH - 12);

        const items = tiers[tier].slice(0, 9);
        items.forEach((item, i) => {
          const ix = 154 + i * 112;
          const iy = y + 18;
          ctx.fillStyle = '#1e2538';
          ctx.fillRect(ix, iy, 102, 104);
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '600 12px system-ui, sans-serif';
          const shortTitle = item.title.length > 14 ? `${item.title.slice(0, 13)}…` : item.title;
          ctx.fillText(shortTitle, ix + 6, iy + 56);
        });
      });

      ctx.fillStyle = '#94a3b8';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText('animeloft', 36, H - 22);

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = 'animeloft-tierlist.png';
      a.click();
    } finally {
      setTierExporting(false);
    }
  }

  // --- TOURNAMENT (8-team bracket) ---
  const [tRound, setTRound] = useState<SimpleItem[]>([]);
  const [tWinners, setTWinners] = useState<SimpleItem[]>([]);
  const [tIndex, setTIndex] = useState(0);
  const [tChampion, setTChampion] = useState<SimpleItem | null>(null);
  const [tRunnerUp, setTRunnerUp] = useState<SimpleItem | null>(null);
  const [tLoading, setTLoading] = useState(false);

  async function startTournament(source: 'list' | 'trending') {
    setTLoading(true);
    setTChampion(null);
    setTRunnerUp(null);
    setTWinners([]);
    setTIndex(0);
    try {
      let pool: SimpleItem[] = [];
      if (source === 'list' && userPool.length >= 8) {
        pool = [...userPool].sort(() => Math.random() - 0.5).slice(0, 8);
      } else {
        const data = await fetchAnilist<{
          Page?: {
            media?: Array<{
              id: number;
              title?: { english?: string | null; romaji?: string | null };
              coverImage?: { large?: string | null; medium?: string | null };
              seasonYear?: number | null;
              averageScore?: number | null;
            }>;
          };
        }>(
          `query {
            Page(perPage: 30) {
              media(type: ANIME, isAdult: false, sort: [POPULARITY_DESC]) {
                id title { english romaji } coverImage { large medium } seasonYear averageScore
              }
            }
          }`
        );
        pool = (data?.Page?.media || [])
          .sort(() => Math.random() - 0.5)
          .slice(0, 8)
          .map((m) => ({
            id: m.id,
            title: m.title?.english || m.title?.romaji || 'Untitled',
            cover: m.coverImage?.large || m.coverImage?.medium || '',
            year: m.seasonYear ?? null,
            score: m.averageScore ?? null
          }));
      }
      setTRound(pool);
    } finally {
      setTLoading(false);
    }
  }

  function pickTournamentWinner(winner: SimpleItem, loser: SimpleItem) {
    const nextWinners = [...tWinners, winner];
    const nextIdx = tIndex + 2;
    if (nextIdx >= tRound.length) {
      if (nextWinners.length === 1) {
        setTChampion(winner);
        setTRunnerUp(loser);
        setTRound([]);
        setTWinners([]);
        setTIndex(0);
      } else {
        setTRound(nextWinners);
        setTWinners([]);
        setTIndex(0);
      }
    } else {
      setTWinners(nextWinners);
      setTIndex(nextIdx);
    }
  }

  // --- QUIZ ---
  const [qLoading, setQLoading] = useState(false);
  const [qTarget, setQTarget] = useState<SimpleItem | null>(null);
  const [qOptions, setQOptions] = useState<SimpleItem[]>([]);
  const [qAnswered, setQAnswered] = useState<number | null>(null);
  const [qStreak, setQStreak] = useState(0);
  const [qBest, setQBest] = useState(0);
  const [qMode, setQMode] = useState<'cover' | 'synopsis'>('cover');

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(QUIZ_BEST_STORAGE) || '0');
      if (Number.isFinite(saved)) setQBest(saved);
    } catch {
      // ignore
    }
  }, []);

  const loadQuizQuestion = useCallback(async () => {
    setQLoading(true);
    setQAnswered(null);
    try {
      const page = Math.floor(Math.random() * 6) + 1;
      const data = await fetchAnilist<{
        Page?: {
          media?: Array<{
            id: number;
            title?: { english?: string | null; romaji?: string | null };
            coverImage?: { large?: string | null; medium?: string | null };
            seasonYear?: number | null;
            averageScore?: number | null;
            description?: string | null;
            studios?: { nodes?: Array<{ name?: string | null }> };
          }>;
        };
      }>(
        `query($page: Int) {
          Page(page: $page, perPage: 25) {
            media(type: ANIME, isAdult: false, sort: [POPULARITY_DESC]) {
              id title { english romaji } coverImage { large medium }
              seasonYear averageScore description(asHtml: false)
              studios(isMain: true) { nodes { name } }
            }
          }
        }`,
        { page }
      );
      const pool = (data?.Page?.media || []).map((m) => ({
        id: m.id,
        title: m.title?.english || m.title?.romaji || 'Untitled',
        cover: m.coverImage?.large || m.coverImage?.medium || '',
        year: m.seasonYear ?? null,
        score: m.averageScore ?? null,
        description: stripHtml(m.description),
        studio: m.studios?.nodes?.[0]?.name || null
      }));
      if (pool.length < 4) return;
      const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 4);
      const target = shuffled[Math.floor(Math.random() * shuffled.length)];
      setQTarget(target);
      setQOptions(shuffled);
    } finally {
      setQLoading(false);
    }
  }, []);

  function answerQuiz(id: number) {
    if (!qTarget || qAnswered !== null) return;
    setQAnswered(id);
    if (id === qTarget.id) {
      const next = qStreak + 1;
      setQStreak(next);
      if (next > qBest) {
        setQBest(next);
        try {
          localStorage.setItem(QUIZ_BEST_STORAGE, String(next));
        } catch {
          // ignore
        }
      }
    } else {
      setQStreak(0);
    }
  }

  // --- SEASON BINGO ---
  const bingoItems = useMemo(
    () =>
      isPt
        ? [
            { id: 'short', label: 'Ver 1 anime curto (≤ 12 eps)' },
            { id: 'movie', label: 'Assistir 1 filme de anime' },
            { id: 'classic', label: 'Ver 1 clássico (antes de 2010)' },
            { id: 'manga', label: 'Ler 1 capítulo de mangá/manhwa' },
            { id: 'newgenre', label: 'Testar 1 gênero novo' },
            { id: 'dub', label: 'Assistir 1 episódio dublado' },
            { id: 'rewatch', label: 'Rever 1 episódio favorito' },
            { id: 'share', label: 'Compartilhar 1 indicação' },
            { id: 'backup', label: 'Fazer backup da sua lista' }
          ]
        : [
            { id: 'short', label: 'Watch a short anime (≤ 12 eps)' },
            { id: 'movie', label: 'Watch an anime movie' },
            { id: 'classic', label: 'Try a classic (pre-2010)' },
            { id: 'manga', label: 'Read a manga/manhwa chapter' },
            { id: 'newgenre', label: 'Explore a new genre' },
            { id: 'dub', label: 'Watch a dubbed episode' },
            { id: 'rewatch', label: 'Rewatch a favorite episode' },
            { id: 'share', label: 'Share a recommendation' },
            { id: 'backup', label: 'Back up your library' }
          ],
    [isPt]
  );

  const [bingoDone, setBingoDone] = useState<string[]>([]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(BINGO_STORAGE);
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        if (Array.isArray(parsed)) setBingoDone(parsed);
      }
    } catch {
      // ignore
    }
  }, []);

  function toggleBingo(id: string) {
    const next = bingoDone.includes(id) ? bingoDone.filter((x) => x !== id) : [...bingoDone, id];
    setBingoDone(next);
    try {
      localStorage.setItem(BINGO_STORAGE, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  // --- BIRTHDAYS ---
  const [birthdays, setBirthdays] = useState<BirthdayChar[]>([]);
  const [bLoading, setBLoading] = useState(false);

  const loadBirthdays = useCallback(async () => {
    setBLoading(true);
    try {
      const data = await fetchAnilist<{
        Page?: {
          characters?: Array<{
            id: number;
            name?: { full?: string | null };
            image?: { large?: string | null; medium?: string | null };
            favourites?: number | null;
            media?: { nodes?: Array<{ id: number; title?: { english?: string | null; romaji?: string | null } }> };
          }>;
        };
      }>(
        `query {
          Page(perPage: 18) {
            characters(isBirthday: true, sort: [FAVOURITES_DESC]) {
              id name { full } image { large medium } favourites
              media(sort: [POPULARITY_DESC], perPage: 1, type: ANIME) {
                nodes { id title { english romaji } }
              }
            }
          }
        }`
      );
      setBirthdays(
        (data?.Page?.characters || []).map((c) => ({
          id: c.id,
          name: c.name?.full || 'Character',
          image: c.image?.large || c.image?.medium || '',
          favourites: c.favourites || 0,
          animeId: c.media?.nodes?.[0]?.id ?? null,
          animeTitle: c.media?.nodes?.[0]?.title?.english || c.media?.nodes?.[0]?.title?.romaji || null
        }))
      );
    } finally {
      setBLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'birthdays' && birthdays.length === 0 && !bLoading) {
      void loadBirthdays();
    }
    if (tab === 'quiz' && !qTarget && !qLoading) {
      void loadQuizQuestion();
    }
    if (tab === 'roulette' && rPicks.length === 0 && !rLoading) {
      void spinRoulette();
    }
  }, [tab, birthdays.length, bLoading, loadBirthdays, qTarget, qLoading, loadQuizQuestion, rPicks.length, rLoading, spinRoulette]);

  const tabs: { id: HubTab; label: string; Icon: typeof Dices }[] = [
    { id: 'opquiz', label: isPt ? 'Adivinhe a OP' : isEs ? 'Adivina la OP' : 'OP Quiz', Icon: Headphones },
    { id: 'daily', label: isPt ? 'Desafio Diário' : isEs ? 'Reto Diario' : 'Daily Anime', Icon: CalendarDays },
    { id: 'mood', label: isPt ? 'Humor do Dia' : isEs ? 'Ánimo de hoy' : 'Moods', Icon: Sparkles },
    { id: 'roulette', label: isPt ? 'Roleta' : isEs ? 'Ruleta' : 'Roulette', Icon: Dices },
    { id: 'tier', label: 'Tier List', Icon: Trophy },
    { id: 'tournament', label: isPt ? 'Torneio' : isEs ? 'Torneo' : 'Tournament', Icon: Crown },
    { id: 'quiz', label: 'Quiz', Icon: HelpCircle },
    { id: 'bingo', label: isPt ? 'Bingo' : isEs ? 'Bingo' : 'Bingo', Icon: Sparkles },
    { id: 'birthdays', label: isPt ? 'Aniversários' : isEs ? 'Cumpleaños' : 'Birthdays', Icon: Cake }
  ];

  const matchA = tRound[tIndex];
  const matchB = tRound[tIndex + 1];

  return (
    <div className="wrap space-y-8 py-8 md:py-12">
      <div className="flex flex-col gap-3 border-b border-line/15 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-hi">
            <Gamepad2 className="h-4 w-4" aria-hidden="true" />
            <span>Anime Loft Arcade</span>
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-text sm:text-4xl">
            {isPt ? 'Descobrir, Jogar & Rankear' : isEs ? 'Descubrir, Jugar y Rankear' : 'Discover, Play & Rank'}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted md:text-base">
            {isPt
              ? 'Roleta inteligente, Tier List em PNG, mata-mata Anime vs Anime, Quiz, Desafio da Temporada e aniversariantes de hoje — tudo com dados reais do AniList.'
              : 'Smart roulette, PNG Tier List, Anime vs Anime bracket, Quiz, seasonal Bingo, and today’s character birthdays — powered by live AniList data.'}
          </p>
        </div>
        <Link
          href="/party"
          className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl border border-line/20 bg-surface px-4 text-xs font-semibold text-text transition-colors hover:border-accent-hi/50 hover:text-accent-hi"
        >
          <span>{isPt ? 'Lobby Watch Party' : 'Watch Party Lobby'}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-line/10 pb-3">
        {tabs.map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                active
                  ? 'bg-accent text-white'
                  : 'border border-line/15 bg-surface/80 text-muted hover:border-accent-hi/40 hover:text-text'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* OP / ED AUDIO QUIZ */}
      {tab === 'opquiz' && <OpQuizGame />}

      {/* DAILY ANIME CHALLENGE */}
      {tab === 'daily' && <DailyAnimeGame />}

      {/* MOOD PICKER */}
      {tab === 'mood' && <MoodPicker />}

      {/* ROULETTE */}
      {tab === 'roulette' && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-line/15 bg-surface/80 p-5">
            <label className="space-y-1.5 text-xs font-semibold text-muted">
              <span>{isPt ? 'Gênero' : 'Genre'}</span>
              <select
                value={rGenre}
                onChange={(e) => setRGenre(e.target.value)}
                className="loft-select block min-h-[40px] min-w-[150px] rounded-xl border border-line/20 bg-card px-3 text-sm text-text outline-none focus:border-accent-hi"
              >
                <option value="">{isPt ? 'Qualquer' : 'Any'}</option>
                {ROULETTE_GENRES.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-muted">
              <span>{isPt ? 'Formato' : 'Format'}</span>
              <select
                value={rFormat}
                onChange={(e) => setRFormat(e.target.value as typeof rFormat)}
                className="loft-select block min-h-[40px] min-w-[130px] rounded-xl border border-line/20 bg-card px-3 text-sm text-text outline-none focus:border-accent-hi"
              >
                <option value="ALL">{isPt ? 'Todos' : 'All'}</option>
                <option value="TV">TV</option>
                <option value="MOVIE">{isPt ? 'Filme' : 'Movie'}</option>
                <option value="OVA">OVA</option>
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-muted">
              <span>{isPt ? 'Duração' : 'Length'}</span>
              <select
                value={rLength}
                onChange={(e) => setRLength(e.target.value as typeof rLength)}
                className="loft-select block min-h-[40px] min-w-[150px] rounded-xl border border-line/20 bg-card px-3 text-sm text-text outline-none focus:border-accent-hi"
              >
                <option value="ALL">{isPt ? 'Qualquer' : 'Any'}</option>
                <option value="SHORT">{isPt ? 'Curto (≤ 13 eps)' : 'Short (≤ 13 eps)'}</option>
                <option value="LONG">{isPt ? 'Longo (24+ eps)' : 'Long (24+ eps)'}</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => void spinRoulette()}
              disabled={rLoading}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-white transition-colors hover:bg-accent-hi disabled:opacity-60"
            >
              {rLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Dices className="h-4 w-4" />}
              <span>{isPt ? 'Sortear 3 animes' : 'Spin 3 picks'}</span>
            </button>
          </div>

          {rError && <p className="text-sm text-muted">{rError}</p>}

          <div className="grid gap-5 md:grid-cols-3">
            {rPicks.map((item) => (
              <article key={item.id} className="flex flex-col overflow-hidden rounded-2xl border border-line/15 bg-surface/85">
                <div className="flex gap-4 p-4">
                  <div className="h-32 w-24 shrink-0 overflow-hidden rounded-xl bg-card">
                    <CoverImage
                      src={item.cover}
                      animeId={item.id}
                      alt={item.title}
                      fallbackTitle={item.title}
                      loading="eager"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <h2 className="line-clamp-2 font-display text-base font-bold text-text">{item.title}</h2>
                    <p className="font-mono text-xs tabular-nums text-muted">
                      {[item.format, item.year, item.score ? `★ ${(item.score / 10).toFixed(1)}` : null, item.episodes ? `${item.episodes} ep` : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p className="line-clamp-3 text-xs leading-relaxed text-muted">
                      {item.description || (item.genres || []).join(', ')}
                    </p>
                  </div>
                </div>
                <div className="mt-auto flex items-center gap-2 border-t border-line/10 p-3">
                  <Link
                    href={`/watch/${item.id}?ep=1`}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-semibold text-white hover:bg-accent-hi"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>{isPt ? 'Assistir' : 'Watch'}</span>
                  </Link>
                  <Link
                    href={`/anime/${item.id}`}
                    className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-line/20 bg-card px-3 text-xs font-semibold text-text hover:border-accent-hi/50"
                  >
                    {isPt ? 'Detalhes' : 'Details'}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* TIER LIST */}
      {tab === 'tier' && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <form onSubmit={searchForTier} className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] max-w-sm flex-1">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  value={tierSearch}
                  onChange={(e) => setTierSearch(e.target.value)}
                  placeholder={isPt ? 'Adicionar anime pelo nome...' : 'Add anime by title...'}
                  className="min-h-[40px] w-full rounded-xl border border-line/20 bg-surface pe-3 ps-9 text-sm text-text outline-none focus:border-accent-hi"
                />
              </div>
              <button
                type="submit"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-raised px-3.5 text-xs font-semibold text-text hover:bg-accent hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isPt ? 'Buscar' : 'Add'}</span>
              </button>
            </form>
            <button
              type="button"
              onClick={() => void exportTierPng()}
              disabled={tierExporting}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hi"
            >
              <Download className="h-4 w-4" />
              <span>{isPt ? 'Baixar PNG' : 'Download PNG'}</span>
            </button>
          </div>

          {tierSearchHits.length > 0 && (
            <div className="flex flex-wrap gap-2 rounded-xl border border-line/15 bg-surface/80 p-3">
              {tierSearchHits.map((hit) => (
                <button
                  key={hit.id}
                  type="button"
                  onClick={() => addItemToTierPool(hit)}
                  className="inline-flex items-center gap-2 rounded-lg border border-line/20 bg-card px-2.5 py-1.5 text-xs font-medium text-text hover:border-accent-hi"
                >
                  <Plus className="h-3.5 w-3.5 text-accent-hi" />
                  <span className="max-w-[160px] truncate">{hit.title}</span>
                </button>
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            {TIER_KEYS.map((tier) => (
              <div
                key={tier}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (tierDragItem) {
                    moveTierItem(tierDragItem.item, tierDragItem.from, tier);
                    setTierDragItem(null);
                  }
                }}
                className="flex min-h-[88px] overflow-hidden rounded-2xl border border-line/15 bg-surface/85"
              >
                <div
                  className="grid w-16 shrink-0 place-items-center font-display text-2xl font-bold text-white sm:w-20"
                  style={{ backgroundColor: TIER_COLORS[tier] }}
                >
                  {tier}
                </div>
                <div className="flex flex-1 flex-wrap items-center gap-2 p-2.5">
                  {tiers[tier].map((item) => (
                    <div
                      key={item.id}
                      draggable
                      onDragStart={() => setTierDragItem({ item, from: tier })}
                      className="group relative h-20 w-14 overflow-hidden rounded-lg border border-line/20 bg-card"
                      title={item.title}
                    >
                      <CoverImage
                        src={item.cover}
                        animeId={item.id}
                        alt={item.title}
                        fallbackTitle={item.title}
                        loading="eager"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => moveTierItem(item, tier, 'pool')}
                        aria-label="Remove"
                        className="absolute end-0.5 top-0.5 z-10 grid h-5 w-5 place-items-center rounded bg-black/75 text-white opacity-0 transition-opacity group-hover:opacity-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  {tiers[tier].length === 0 && (
                    <span className="px-2 text-xs text-muted">
                      {isPt ? 'Arraste títulos para cá ou clique nos botões abaixo' : 'Drag titles here or assign below'}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (tierDragItem) {
                moveTierItem(tierDragItem.item, tierDragItem.from, 'pool');
                setTierDragItem(null);
              }
            }}
            className="rounded-2xl border border-line/15 bg-surface/75 p-4"
          >
            <p className="mb-3 text-xs font-semibold text-muted">
              {isPt ? 'Banco de títulos (arraste ou clique no tier)' : 'Title pool (drag or tap tier)'}
            </p>
            {tierUnranked.length === 0 ? (
              <p className="text-xs text-muted">
                {isPt ? 'Busque animes acima para montar sua Tier List.' : 'Search anime above to populate your Tier List.'}
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {tierUnranked.map((item) => (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={() => setTierDragItem({ item, from: 'pool' })}
                    className="space-y-2 rounded-xl border border-line/15 bg-card/80 p-2"
                  >
                    <div className="flex items-center gap-2">
                      <div className="h-12 w-9 shrink-0 overflow-hidden rounded bg-raised">
                        <CoverImage
                          src={item.cover}
                          animeId={item.id}
                          alt={item.title}
                          fallbackTitle={item.title}
                          loading="eager"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <p className="line-clamp-2 min-w-0 flex-1 text-[11px] font-semibold text-text">{item.title}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      {TIER_KEYS.map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => moveTierItem(item, 'pool', k)}
                          className="flex-1 rounded py-1 text-[10px] font-bold text-white"
                          style={{ backgroundColor: TIER_COLORS[k] }}
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* TOURNAMENT */}
      {tab === 'tournament' && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void startTournament('trending')}
              disabled={tLoading}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-white hover:bg-accent-hi disabled:opacity-60"
            >
              {tLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crown className="h-4 w-4" />}
              <span>{isPt ? 'Novo Torneio (Em Alta)' : 'Start Bracket (Trending)'}</span>
            </button>
            {userPool.length >= 8 && (
              <button
                type="button"
                onClick={() => void startTournament('list')}
                disabled={tLoading}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-line/20 bg-surface px-4 text-sm font-semibold text-text hover:border-accent-hi/50"
              >
                <Trophy className="h-4 w-4 text-accent-hi" />
                <span>{isPt ? 'Usar Minha Lista' : 'Use My List'}</span>
              </button>
            )}
          </div>

          {tChampion ? (
            <div className="rounded-3xl border border-amber-400/35 bg-surface/90 p-8 text-center">
              <Crown className="mx-auto h-10 w-10 text-amber-400" />
              <p className="mt-2 font-mono text-xs font-semibold uppercase tracking-widest text-amber-400">
                {isPt ? 'Campeão' : 'Champion'}
              </p>
              <div className="mx-auto mt-4 h-56 w-40 overflow-hidden rounded-2xl border border-amber-400/40 bg-card shadow-xl">
                <CoverImage
                  src={tChampion.cover}
                  animeId={tChampion.id}
                  alt={tChampion.title}
                  fallbackTitle={tChampion.title}
                  loading="eager"
                  className="h-full w-full object-cover"
                />
              </div>
              <h2 className="mt-4 font-display text-2xl font-bold text-text">{tChampion.title}</h2>
              {tRunnerUp && (
                <p className="mt-1 text-sm text-muted">
                  {isPt ? `Vice-campeão: ${tRunnerUp.title}` : `Runner-up: ${tRunnerUp.title}`}
                </p>
              )}
              <div className="mt-6 flex justify-center gap-3">
                <Link
                  href={`/anime/${tChampion.id}`}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-white hover:bg-accent-hi"
                >
                  <span>{isPt ? 'Abrir anime' : 'Open anime'}</span>
                </Link>
              </div>
            </div>
          ) : matchA && matchB ? (
            <div className="space-y-4">
              <p className="font-mono text-xs font-semibold text-muted">
                {tRound.length === 2
                  ? isPt ? 'FINAL' : 'FINAL'
                  : tRound.length === 4
                    ? isPt ? 'SEMIFINAL' : 'SEMIFINAL'
                    : isPt ? 'QUARTAS DE FINAL' : 'QUARTERFINAL'}{' '}
                · {Math.floor(tIndex / 2) + 1}/{tRound.length / 2}
              </p>
              <div className="grid gap-5 md:grid-cols-2">
                {[
                  { item: matchA, opp: matchB },
                  { item: matchB, opp: matchA }
                ].map(({ item, opp }) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => pickTournamentWinner(item, opp)}
                    className="group flex flex-col items-center gap-4 rounded-3xl border border-line/15 bg-surface/85 p-6 text-center transition-all hover:-translate-y-1 hover:border-accent-hi hover:bg-raised"
                  >
                    <div className="h-64 w-44 overflow-hidden rounded-2xl bg-card shadow-lg">
                      <CoverImage
                        src={item.cover}
                        animeId={item.id}
                        alt={item.title}
                        fallbackTitle={item.title}
                        loading="eager"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-text group-hover:text-accent-hi">{item.title}</h3>
                      {item.year && <p className="font-mono text-xs text-muted">{item.year}</p>}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-line/15 bg-surface/75 p-10 text-center text-sm text-muted">
              {isPt ? 'Clique em "Novo Torneio" para iniciar o mata-mata com 8 animes.' : 'Click "Start Bracket" to launch an 8-anime showdown.'}
            </div>
          )}
        </section>
      )}

      {/* QUIZ */}
      {tab === 'quiz' && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/15 bg-surface/80 px-5 py-3.5">
            <div className="flex items-center gap-4 font-mono text-xs font-semibold tabular-nums">
              <span className="text-text">{isPt ? 'Sequência' : 'Streak'}: <strong className="text-accent-hi">{qStreak}</strong></span>
              <span className="text-muted">{isPt ? 'Recorde' : 'Best'}: <strong className="text-text">{qBest}</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQMode('cover')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${qMode === 'cover' ? 'bg-accent text-white' : 'bg-card text-muted hover:text-text'}`}
              >
                {isPt ? 'Capa Borrada' : 'Blurred Cover'}
              </button>
              <button
                type="button"
                onClick={() => setQMode('synopsis')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${qMode === 'synopsis' ? 'bg-accent text-white' : 'bg-card text-muted hover:text-text'}`}
              >
                {isPt ? 'Sinopse' : 'Synopsis'}
              </button>
            </div>
          </div>

          {qLoading || !qTarget ? (
            <div className="skeleton h-80 rounded-3xl" />
          ) : (
            <div className="grid gap-6 rounded-3xl border border-line/15 bg-surface/85 p-6 md:grid-cols-[240px_1fr]">
              <div className="mx-auto flex flex-col items-center justify-center">
                {qMode === 'cover' ? (
                  <div className="relative h-72 w-48 overflow-hidden rounded-2xl border border-line/20 bg-card">
                    <CoverImage
                      src={qTarget.cover}
                      animeId={qTarget.id}
                      alt="Mystery anime"
                      fallbackTitle="?"
                      loading="eager"
                      className={`h-full w-full object-cover transition-all duration-500 ${qAnswered === null ? 'scale-110 blur-xl' : 'blur-0'}`}
                    />
                  </div>
                ) : (
                  <div className="flex h-72 w-full flex-col justify-center rounded-2xl border border-line/15 bg-card p-5 text-sm leading-relaxed text-text">
                    <p className="line-clamp-8">
                      {maskTitleInText(qTarget.description || '—', qTarget.title)}
                    </p>
                  </div>
                )}
                <p className="mt-3 font-mono text-xs text-muted">
                  {[qTarget.year, qTarget.studio].filter(Boolean).join(' · ')}
                </p>
              </div>

              <div className="flex flex-col justify-center space-y-3">
                <h2 className="font-display text-xl font-bold text-text">
                  {isPt ? 'Qual é este anime?' : 'Which anime is this?'}
                </h2>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {qOptions.map((opt) => {
                    const isPicked = qAnswered === opt.id;
                    const isRight = qTarget.id === opt.id;
                    let cls = 'border-line/20 bg-card text-text hover:border-accent-hi/50';
                    if (qAnswered !== null) {
                      if (isRight) cls = 'border-emerald-400 bg-emerald-500/15 text-emerald-300';
                      else if (isPicked) cls = 'border-red-400 bg-red-500/15 text-red-300';
                      else cls = 'border-line/10 bg-card/50 text-muted opacity-65';
                    }
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => answerQuiz(opt.id)}
                        disabled={qAnswered !== null}
                        className={`min-h-[52px] rounded-xl border px-4 py-2.5 text-start text-sm font-semibold transition-colors ${cls}`}
                      >
                        {opt.title}
                      </button>
                    );
                  })}
                </div>
                {qAnswered !== null && (
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => void loadQuizQuestion()}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-white hover:bg-accent-hi"
                    >
                      <RefreshCw className="h-4 w-4" />
                      <span>{isPt ? 'Próxima pergunta' : 'Next question'}</span>
                    </button>
                    <Link
                      href={`/anime/${qTarget.id}`}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-line/20 bg-card px-4 text-xs font-semibold text-text hover:border-accent-hi"
                    >
                      <span>{isPt ? 'Ver anime' : 'View anime'}</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* BINGO */}
      {tab === 'bingo' && (
        <section className="space-y-5">
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-line/15 bg-surface/80 p-5">
            <div>
              <h2 className="font-display text-lg font-bold text-text">
                {isPt ? 'Desafio da Temporada (3×3)' : 'Seasonal Challenge Bingo (3×3)'}
              </h2>
              <p className="text-xs text-muted">
                {bingoDone.length} / {bingoItems.length} {isPt ? 'concluídos' : 'completed'}
              </p>
            </div>
            <div className="h-2.5 w-36 overflow-hidden rounded-full bg-raised sm:w-52">
              <div
                className="h-full rounded-full bg-accent-hi transition-all"
                style={{ width: `${Math.round((bingoDone.length / bingoItems.length) * 100)}%` }}
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {bingoItems.map((item) => {
              const checked = bingoDone.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleBingo(item.id)}
                  className={`flex min-h-[92px] flex-col items-start justify-between rounded-2xl border p-4 text-start transition-all ${
                    checked
                      ? 'border-emerald-400/50 bg-emerald-500/12 text-text'
                      : 'border-line/15 bg-surface/80 text-text/90 hover:border-accent-hi/50 hover:bg-raised'
                  }`}
                >
                  <span
                    className={`grid h-6 w-6 place-items-center rounded-full border ${
                      checked ? 'border-emerald-400 bg-emerald-400 text-black' : 'border-line/30'
                    }`}
                  >
                    {checked && <Check className="h-3.5 w-3.5" />}
                  </span>
                  <span className="mt-3 text-sm font-semibold">{item.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* BIRTHDAYS */}
      {tab === 'birthdays' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-line/10 pb-2.5">
            <h2 className="font-display text-lg font-bold text-text">
              {isPt ? 'Personagens aniversariantes de hoje' : 'Characters celebrating today'}
            </h2>
            <button
              type="button"
              onClick={() => void loadBirthdays()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-hi"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${bLoading ? 'animate-spin' : ''}`} />
              <span>{isPt ? 'Atualizar' : 'Refresh'}</span>
            </button>
          </div>
          {bLoading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="skeleton aspect-[2/3] rounded-2xl" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {birthdays.map((c) => (
                <div key={c.id} className="flex flex-col overflow-hidden rounded-2xl border border-line/15 bg-surface/85">
                  <div className="relative aspect-[3/4] overflow-hidden bg-card">
                    <CoverImage
                      src={c.image}
                      animeId={c.animeId || c.id}
                      alt={c.name}
                      fallbackTitle={c.name}
                      loading="eager"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="space-y-1 p-3">
                    <p className="line-clamp-1 text-xs font-bold text-text">{c.name}</p>
                    {c.animeId && c.animeTitle ? (
                      <Link
                        href={`/anime/${c.animeId}`}
                        className="line-clamp-1 block text-[11px] font-medium text-accent-hi hover:underline"
                      >
                        {c.animeTitle}
                      </Link>
                    ) : (
                      <p className="font-mono text-[10px] text-muted">♥ {c.favourites}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
