export type RankTierId =
  | 'visitor'
  | 'rookie'
  | 'otaku'
  | 'binger'
  | 'veteran'
  | 'master'
  | 'legend'
  | 'creator';

export interface RankTier {
  id: RankTierId;
  order: number;
  minXp: number;
  labelPt: string;
  labelEn: string;
  labelEs: string;
  color: string;
  ringClass: string;
  badgeClass: string;
  descPt: string;
  descEn: string;
}

export const RANK_TIERS: RankTier[] = [
  {
    id: 'visitor',
    order: 1,
    minXp: 0,
    labelPt: 'Visitante',
    labelEn: 'Visitor',
    labelEs: 'Visitante',
    color: '#94a3b8',
    ringClass: 'border-line/20',
    badgeClass: 'text-muted',
    descPt: 'Recém-chegado ao Loft',
    descEn: 'New to the Loft'
  },
  {
    id: 'rookie',
    order: 2,
    minXp: 100,
    labelPt: 'Novato',
    labelEn: 'Rookie',
    labelEs: 'Novato',
    color: '#38bdf8',
    ringClass: 'border-sky-400/35',
    badgeClass: 'text-sky-400',
    descPt: 'Primeiros episódios e favoritos',
    descEn: 'First episodes and favorites'
  },
  {
    id: 'otaku',
    order: 3,
    minXp: 400,
    labelPt: 'Otaku',
    labelEn: 'Otaku',
    labelEs: 'Otaku',
    color: '#34d399',
    ringClass: 'border-emerald-400/35',
    badgeClass: 'text-emerald-400',
    descPt: 'Sempre ligado nos lançamentos',
    descEn: 'Always up on seasonal drops'
  },
  {
    id: 'binger',
    order: 4,
    minXp: 900,
    labelPt: 'Maratonista',
    labelEn: 'Binger',
    labelEs: 'Maratonista',
    color: '#a78bfa',
    ringClass: 'border-violet-400/40',
    badgeClass: 'text-violet-400',
    descPt: 'Madrugadas viradas com estilo',
    descEn: 'Late-night arc champion'
  },
  {
    id: 'veteran',
    order: 5,
    minXp: 1800,
    labelPt: 'Veterano',
    labelEn: 'Veteran',
    labelEs: 'Veterano',
    color: '#fb923c',
    ringClass: 'border-orange-400/45',
    badgeClass: 'text-orange-400',
    descPt: 'Referência da comunidade',
    descEn: 'Community pillar'
  },
  {
    id: 'master',
    order: 6,
    minXp: 3200,
    labelPt: 'Mestre Loft',
    labelEn: 'Loft Master',
    labelEs: 'Maestro Loft',
    color: '#f472b6',
    ringClass: 'border-pink-400/50',
    badgeClass: 'text-pink-400',
    descPt: 'Conhecimento enciclopédico de anime',
    descEn: 'Encyclopedic anime craft'
  },
  {
    id: 'legend',
    order: 7,
    minXp: 5500,
    labelPt: 'Lenda Suprema',
    labelEn: 'Supreme Legend',
    labelEs: 'Leyenda Suprema',
    color: '#facc15',
    ringClass: 'border-amber-400/55',
    badgeClass: 'text-amber-300',
    descPt: 'Topo máximo dos membros',
    descEn: 'Peak member tier'
  },
  {
    id: 'creator',
    order: 99,
    minXp: Number.MAX_SAFE_INTEGER,
    labelPt: 'Criador · Rank #0',
    labelEn: 'Creator · Rank #0',
    labelEs: 'Creador · Rango #0',
    color: '#fbbf24',
    ringClass: 'border-amber-300/70 shadow-[0_0_24px_rgba(251,191,36,0.22)]',
    badgeClass: 'text-amber-300',
    descPt: 'Selo máximo exclusivo do fundador do Anime Loft',
    descEn: 'Highest exclusive Anime Loft creator seal'
  }
];

export const MEMBER_RANK_TIERS = RANK_TIERS.filter((t) => t.id !== 'creator');
export const CREATOR_RANK = RANK_TIERS.find((t) => t.id === 'creator')!;

export interface CompletedStatsEntry {
  mediaId: number;
  status: string;
  progress?: number | null;
  episodes?: number | null;
  chapters?: number | null;
  ep?: number | null;
  totalEpisodes?: number | null;
}

export function computeCompletedStats(input: {
  anilistCompletedAnime?: CompletedStatsEntry[];
  localAnimeStatuses?: Record<string, CompletedStatsEntry>;
  anilistCompletedManga?: CompletedStatsEntry[];
  localMangaStatuses?: Record<string, CompletedStatsEntry>;
}): {
  completedAnimes: number;
  completedEpisodes: number;
  estimatedHours: number;
  completedMangas: number;
  completedChapters: number;
} {
  const animeById = new Map<number, number>();
  for (const e of input.anilistCompletedAnime || []) {
    if (!e || e.status !== 'COMPLETED' || !Number.isInteger(e.mediaId) || e.mediaId <= 0) continue;
    const eps = Math.max(0, Number(e.progress) || 0, Number(e.episodes) || 0);
    animeById.set(e.mediaId, Math.max(animeById.get(e.mediaId) || 0, eps));
  }
  for (const e of Object.values(input.localAnimeStatuses || {})) {
    if (!e || e.status !== 'COMPLETED' || !Number.isInteger(e.mediaId) || e.mediaId <= 0) continue;
    const eps = Math.max(0, Number(e.ep) || 0, Number(e.totalEpisodes) || 0);
    animeById.set(e.mediaId, Math.max(animeById.get(e.mediaId) || 0, eps));
  }

  let completedEpisodes = 0;
  animeById.forEach((eps) => {
    completedEpisodes += Math.floor(eps);
  });

  const mangaById = new Map<number, number>();
  for (const e of input.anilistCompletedManga || []) {
    if (!e || e.status !== 'COMPLETED' || !Number.isInteger(e.mediaId) || e.mediaId <= 0) continue;
    const chs = Math.max(0, Number(e.progress) || 0, Number(e.chapters) || 0);
    mangaById.set(e.mediaId, Math.max(mangaById.get(e.mediaId) || 0, chs));
  }
  for (const e of Object.values(input.localMangaStatuses || {})) {
    if (!e || e.status !== 'COMPLETED' || !Number.isInteger(e.mediaId) || e.mediaId <= 0) continue;
    const chs = Math.max(0, Number(e.ep) || 0, Number(e.totalEpisodes) || 0);
    mangaById.set(e.mediaId, Math.max(mangaById.get(e.mediaId) || 0, chs));
  }

  let completedChapters = 0;
  mangaById.forEach((chs) => {
    completedChapters += Math.floor(chs);
  });

  return {
    completedAnimes: animeById.size,
    completedEpisodes,
    estimatedHours: Math.round(((completedEpisodes * 24) / 60) * 10) / 10,
    completedMangas: mangaById.size,
    completedChapters
  };
}

// XP & Level strictly reflect COMPLETED animes and their episodes.
// Favorites are intentionally excluded so favoriting never inflates episodes, level, or rank.
export function computeUserXp(input: {
  completedAnimes?: number;
  episodes: number;
  chapters?: number;
  favorites?: number;
  opBest?: number;
  dailyWins?: number;
  streak?: number;
}): number {
  const safeCompletedAnimes = Math.max(0, Math.floor(input.completedAnimes || 0));
  const safeEpisodes = Math.max(0, Math.floor(input.episodes || 0));
  return safeEpisodes * 15 + safeCompletedAnimes * 50;
}

export function getRankForXp(xp: number, isCreator = false): {
  current: RankTier;
  next: RankTier | null;
  progressPct: number;
  level: number;
} {
  const level = Math.max(1, Math.floor(xp / 250) + 1);
  if (isCreator) {
    return {
      current: CREATOR_RANK,
      next: null,
      progressPct: 100,
      level: Math.max(99, level)
    };
  }
  let current = MEMBER_RANK_TIERS[0];
  for (const tier of MEMBER_RANK_TIERS) {
    if (xp >= tier.minXp) current = tier;
  }
  const idx = MEMBER_RANK_TIERS.findIndex((t) => t.id === current.id);
  const next = idx >= 0 && idx < MEMBER_RANK_TIERS.length - 1 ? MEMBER_RANK_TIERS[idx + 1] : null;
  const progressPct = next
    ? Math.min(100, Math.max(0, Math.round(((xp - current.minXp) / Math.max(1, next.minXp - current.minXp)) * 100)))
    : 100;
  return { current, next, progressPct, level };
}

export type SealId =
  | 'creator'
  | 'founder'
  | 'curator'
  | 'collector'
  | 'binger'
  | 'marathon'
  | 'reader'
  | 'op3'
  | 'op10'
  | 'daily'
  | 'streak7';

export interface SealDefinition {
  id: SealId;
  labelPt: string;
  labelEn: string;
  color: string;
  unlocked: boolean;
  requirementPt: string;
  requirementEn: string;
}

export function buildUserSeals(input: {
  episodes: number;
  chapters: number;
  favorites: number;
  opBest: number;
  dailyWins: number;
  streak: number;
  isCreator: boolean;
  isFounder?: boolean;
}): SealDefinition[] {
  const list: SealDefinition[] = [
    {
      id: 'creator',
      labelPt: 'Criador · #0',
      labelEn: 'Creator · #0',
      color: '#fbbf24',
      unlocked: input.isCreator,
      requirementPt: 'Exclusivo verificado',
      requirementEn: 'Verified exclusive'
    },
    {
      id: 'founder',
      labelPt: 'Fundador v1.0',
      labelEn: 'Founder v1.0',
      color: '#a78bfa',
      unlocked: input.isFounder ?? true,
      requirementPt: 'Lançamento do site',
      requirementEn: 'Joined at launch'
    },
    {
      id: 'curator',
      labelPt: 'Curador',
      labelEn: 'Curator',
      color: '#38bdf8',
      unlocked: input.favorites >= 5,
      requirementPt: '5+ favoritos',
      requirementEn: '5+ favorites'
    },
    {
      id: 'collector',
      labelPt: 'Colecionador',
      labelEn: 'Collector',
      color: '#60a5fa',
      unlocked: input.favorites >= 20,
      requirementPt: '20+ favoritos',
      requirementEn: '20+ favorites'
    },
    {
      id: 'binger',
      labelPt: 'Maratonista',
      labelEn: 'Binger',
      color: '#34d399',
      unlocked: input.episodes >= 10,
      requirementPt: '10+ EPs concluídos',
      requirementEn: '10+ completed EPs'
    },
    {
      id: 'marathon',
      labelPt: 'Sem Dormir',
      labelEn: 'No Sleep',
      color: '#10b981',
      unlocked: input.episodes >= 100,
      requirementPt: '100+ EPs concluídos',
      requirementEn: '100+ completed EPs'
    },
    {
      id: 'reader',
      labelPt: 'Leitor Voraz',
      labelEn: 'Avid Reader',
      color: '#f472b6',
      unlocked: input.chapters >= 20,
      requirementPt: '20+ caps. concluídos',
      requirementEn: '20+ completed ch.'
    },
    {
      id: 'op3',
      labelPt: 'Ouvido de Ouro',
      labelEn: 'Golden Ear',
      color: '#fb923c',
      unlocked: input.opBest >= 3,
      requirementPt: 'Sequência 3+ no OP Quiz',
      requirementEn: '3+ OP Quiz streak'
    },
    {
      id: 'op10',
      labelPt: 'Mestre das OPs',
      labelEn: 'OP Master',
      color: '#facc15',
      unlocked: input.opBest >= 10,
      requirementPt: 'Sequência 10+ no OP Quiz',
      requirementEn: '10+ OP Quiz streak'
    },
    {
      id: 'daily',
      labelPt: 'Detetive Diário',
      labelEn: 'Daily Sleuth',
      color: '#2dd4bf',
      unlocked: input.dailyWins >= 1,
      requirementPt: '1+ vitória no Diário',
      requirementEn: '1+ Daily Anime win'
    },
    {
      id: 'streak7',
      labelPt: 'Fogo Eterno',
      labelEn: 'Iron Streak',
      color: '#f87171',
      unlocked: input.streak >= 7,
      requirementPt: '7+ dias seguidos',
      requirementEn: '7+ day streak'
    }
  ];
  return list;
}

export function getRankLabel(tier: RankTier, locale: string): string {
  if (locale.startsWith('pt')) return tier.labelPt;
  if (locale.startsWith('es')) return tier.labelEs;
  return tier.labelEn;
}
