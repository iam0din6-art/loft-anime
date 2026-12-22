export interface CompletedStatsEntry {
  mediaId: number;
  status: string;
  progress?: number | null;
  episodes?: number | null;
  chapters?: number | null;
  ep?: number | null;
  totalEpisodes?: number | null;
}

/**
 * Counts only COMPLETED anime/manga entries deduplicated across AniList and the site.
 * Favorites are intentionally excluded so they never inflate episode or chapter counts.
 */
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
