export interface ActivityEntry {
  id: string;
  mediaType: 'anime' | 'manga';
  mediaId: number;
  title: string;
  cover: string;
  progressLabel: string;
  unitNumber?: string | number;
  unitLabel?: string;
  genres?: string[];
  at: number;
}

export type LogActivityInput = Omit<ActivityEntry, 'id' | 'at' | 'progressLabel'> & {
  progressLabel?: string;
  at?: number;
};

const ACTIVITY_KEY = 'loft_activity_log_v1';
const GENRE_CACHE_KEY = 'loft_genre_tally_v1';
const MAX_ACTIVITIES = 120;

function buildProgressLabel(entry: LogActivityInput): string {
  if (typeof entry.progressLabel === 'string' && entry.progressLabel.trim()) {
    return entry.progressLabel.trim();
  }
  const unitStr = entry.unitNumber !== undefined && entry.unitNumber !== '' ? `Ch. ${entry.unitNumber}` : '';
  const extra = entry.unitLabel ? ` — ${entry.unitLabel}` : '';
  return `${unitStr}${extra}`.trim() || 'Reading';
}

export function loadActivityLog(): ActivityEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ACTIVITY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is ActivityEntry =>
        Boolean(
          x &&
            typeof x === 'object' &&
            typeof x.mediaId === 'number' &&
            (x.mediaType === 'anime' || x.mediaType === 'manga') &&
            typeof x.at === 'number'
        )
    );
  } catch {
    return [];
  }
}

export function logActivity(entry: LogActivityInput) {
  if (typeof window === 'undefined') return;
  const now = entry.at ?? Date.now();
  const progressLabel = buildProgressLabel(entry);
  const prev = loadActivityLog();

  // Deduplicate same title & progress within 25 minutes so rapid saves don't flood diary
  const filtered = prev.filter(
    (item) =>
      !(
        item.mediaType === entry.mediaType &&
        item.mediaId === entry.mediaId &&
        item.progressLabel === progressLabel &&
        Math.abs(now - item.at) < 25 * 60_000
      )
  );

  const normalizedEntry: ActivityEntry = {
    ...entry,
    progressLabel,
    id: `${entry.mediaType}:${entry.mediaId}:${now.toString(36)}`,
    at: now
  };

  const next: ActivityEntry[] = [normalizedEntry, ...filtered].slice(0, MAX_ACTIVITIES);

  try {
    localStorage.setItem(ACTIVITY_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }

  if (entry.genres?.length) {
    recordMediaGenres(entry.mediaId, entry.genres);
  }
  window.dispatchEvent(new CustomEvent('loft:activity-updated'));
}

export function clearActivityLog() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(ACTIVITY_KEY);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent('loft:activity-updated'));
}

export function recordMediaGenres(mediaId: number, genres: string[]) {
  if (typeof window === 'undefined' || !genres.length) return;
  try {
    const raw = localStorage.getItem(GENRE_CACHE_KEY);
    const map: Record<string, string[]> = raw ? JSON.parse(raw) : {};
    map[String(mediaId)] = Array.from(new Set(genres.filter((g) => typeof g === 'string' && g.trim()))).slice(0, 6);
    localStorage.setItem(GENRE_CACHE_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

export function getTopGenresFromHistory(limit = 5): { genre: string; count: number }[] {
  if (typeof window === 'undefined') return [];
  const counts = new Map<string, number>();

  try {
    const raw = localStorage.getItem(GENRE_CACHE_KEY);
    if (raw) {
      const map = JSON.parse(raw) as Record<string, string[]>;
      for (const list of Object.values(map)) {
        if (!Array.isArray(list)) continue;
        for (const g of list) {
          counts.set(g, (counts.get(g) || 0) + 1);
        }
      }
    }
  } catch {
    /* ignore */
  }

  // Also include genres logged directly inside activity entries if cache wasn't hit
  if (counts.size === 0) {
    const seenIds = new Set<number>();
    for (const item of loadActivityLog()) {
      if (seenIds.has(item.mediaId) || !item.genres?.length) continue;
      seenIds.add(item.mediaId);
      for (const g of item.genres) {
        counts.set(g, (counts.get(g) || 0) + 1);
      }
    }
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([genre, count]) => ({ genre, count }));
}

export type ActivityPeriod = 'today' | 'yesterday' | 'week' | 'older';

export function groupActivityByPeriod(entries: ActivityEntry[]): Record<ActivityPeriod, ActivityEntry[]> {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfWeek = startOfToday - 6 * 86_400_000;

  const grouped: Record<ActivityPeriod, ActivityEntry[]> = {
    today: [],
    yesterday: [],
    week: [],
    older: []
  };

  for (const item of entries) {
    if (item.at >= startOfToday) grouped.today.push(item);
    else if (item.at >= startOfYesterday) grouped.yesterday.push(item);
    else if (item.at >= startOfWeek) grouped.week.push(item);
    else grouped.older.push(item);
  }
  return grouped;
}
