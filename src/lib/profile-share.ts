import type { SealId } from './ranks-and-badges';

export const PROFILE_PRIVACY_KEY = 'loft_profile_privacy_v1';
export const CREATOR_SEAL_STORAGE_KEY = 'loft_creator_seal_v1';

export interface ProfilePrivacySettings {
  isPublic: boolean;
  displayName: string;
  bio: string;
  showStats: boolean;
  showRank: boolean;
  showGenres: boolean;
  showFavorites: boolean;
  showWatching: boolean;
  showCompleted: boolean;
  hiddenAnimeIds: number[];
  hiddenMangaIds: number[];
}

export const DEFAULT_PROFILE_PRIVACY: ProfilePrivacySettings = {
  isPublic: false,
  displayName: '',
  bio: '',
  showStats: true,
  showRank: true,
  showGenres: true,
  showFavorites: true,
  showWatching: true,
  showCompleted: true,
  hiddenAnimeIds: [],
  hiddenMangaIds: []
};

export interface SharedMediaItem {
  id: number;
  title: string;
  cover: string;
  kind: 'anime' | 'manga';
  ep?: number;
}

export interface SharedProfilePayload {
  v: 1;
  updatedAt: number;
  name: string;
  bio?: string;
  avatar?: string;
  xp?: number;
  level?: number;
  rankId?: string;
  seals?: SealId[];
  creatorToken?: string;
  stats?: {
    episodes: number;
    hours: number;
    chapters: number;
    favorites: number;
    streak: number;
  };
  topGenres?: string[];
  favorites?: SharedMediaItem[];
  watching?: SharedMediaItem[];
  completed?: SharedMediaItem[];
  adultExcluded: true;
  sectionsHidden?: string[];
}

// Conservative blocklist only for obvious adult markers when metadata lacks isAdult flag.
// Primary protection always checks explicit isAdult flags from AniList/local library too.
export function isLikelyAdultEntry(item: {
  isAdult?: boolean | null;
  genres?: string[] | null;
  tags?: Array<{ name?: string | null }> | null;
}): boolean {
  if (item.isAdult === true) return true;
  if (Array.isArray(item.genres) && item.genres.some((g) => String(g).toLowerCase() === 'hentai')) {
    return true;
  }
  if (
    Array.isArray(item.tags) &&
    item.tags.some((t) => {
      const n = String(t?.name || '').toLowerCase();
      return n === 'hentai' || n === 'nudity' || n === 'explicit sex' || n === 'sex';
    })
  ) {
    return true;
  }
  return false;
}

export function loadProfilePrivacy(): ProfilePrivacySettings {
  if (typeof window === 'undefined') return { ...DEFAULT_PROFILE_PRIVACY };
  try {
    const raw = localStorage.getItem(PROFILE_PRIVACY_KEY);
    if (!raw) return { ...DEFAULT_PROFILE_PRIVACY };
    const p = JSON.parse(raw) as Partial<ProfilePrivacySettings>;
    return {
      isPublic: Boolean(p.isPublic),
      displayName: typeof p.displayName === 'string' ? p.displayName.slice(0, 40) : '',
      bio: typeof p.bio === 'string' ? p.bio.slice(0, 140) : '',
      showStats: p.showStats !== false,
      showRank: p.showRank !== false,
      showGenres: p.showGenres !== false,
      showFavorites: p.showFavorites !== false,
      showWatching: p.showWatching !== false,
      showCompleted: p.showCompleted !== false,
      hiddenAnimeIds: Array.isArray(p.hiddenAnimeIds)
        ? Array.from(new Set(p.hiddenAnimeIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)))
        : [],
      hiddenMangaIds: Array.isArray(p.hiddenMangaIds)
        ? Array.from(new Set(p.hiddenMangaIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)))
        : []
    };
  } catch {
    return { ...DEFAULT_PROFILE_PRIVACY };
  }
}

export function saveProfilePrivacy(settings: ProfilePrivacySettings) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PROFILE_PRIVACY_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64u: string): string {
  const padded = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeSharedProfile(payload: SharedProfilePayload): string {
  return `LOFTP1:${toBase64Url(JSON.stringify(payload))}`;
}

export function extractProfileTokenFromInput(input: string): string {
  const raw = input.trim();
  if (!raw) return '';
  if (raw.startsWith('LOFTP1:')) return raw.slice(7);
  const hashIdx = raw.indexOf('#p=');
  if (hashIdx >= 0) {
    const val = raw.slice(hashIdx + 3).split('&')[0];
    return val.startsWith('LOFTP1:') ? val.slice(7) : decodeURIComponent(val);
  }
  const qIdx = raw.indexOf('?p=');
  if (qIdx >= 0) {
    const val = raw.slice(qIdx + 3).split(/[&#]/)[0];
    const dec = decodeURIComponent(val);
    return dec.startsWith('LOFTP1:') ? dec.slice(7) : dec;
  }
  const ampIdx = raw.indexOf('&p=');
  if (ampIdx >= 0) {
    const val = raw.slice(ampIdx + 3).split(/[&#]/)[0];
    const dec = decodeURIComponent(val);
    return dec.startsWith('LOFTP1:') ? dec.slice(7) : dec;
  }
  return raw;
}

function sanitizeMediaList(list: unknown): SharedMediaItem[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((item): item is SharedMediaItem => {
      if (!item || typeof item !== 'object') return false;
      const obj = item as Partial<SharedMediaItem> & { isAdult?: boolean };
      if (obj.isAdult === true) return false;
      return (
        Number.isInteger(obj.id) &&
        Number(obj.id) > 0 &&
        typeof obj.title === 'string' &&
        obj.title.trim().length > 0 &&
        (obj.kind === 'anime' || obj.kind === 'manga')
      );
    })
    .slice(0, 18)
    .map((item) => ({
      id: item.id,
      title: item.title.slice(0, 80),
      cover: typeof item.cover === 'string' && item.cover.startsWith('https://') ? item.cover : '',
      kind: item.kind,
      ...(typeof item.ep === 'number' && Number.isFinite(item.ep) && item.ep > 0 ? { ep: Math.floor(item.ep) } : {})
    }));
}

export function decodeSharedProfile(input: string): SharedProfilePayload | null {
  try {
    const token = extractProfileTokenFromInput(input);
    if (!token || token.length > 24000) return null;
    const raw = JSON.parse(fromBase64Url(token)) as Partial<SharedProfilePayload>;
    if (!raw || raw.v !== 1 || typeof raw.name !== 'string') return null;

    // Never trust a spoofed `creator` seal inside an unverified URL payload —
    // creator seal is ONLY shown after server verification of `creatorToken`.
    const safeSeals = Array.isArray(raw.seals)
      ? raw.seals.filter((s): s is SealId => typeof s === 'string' && s !== 'creator').slice(0, 15)
      : undefined;

    return {
      v: 1,
      updatedAt: Number(raw.updatedAt) || Date.now(),
      name: raw.name.slice(0, 40),
      bio: typeof raw.bio === 'string' ? raw.bio.slice(0, 140) : undefined,
      avatar: typeof raw.avatar === 'string' && raw.avatar.startsWith('https://') ? raw.avatar : undefined,
      xp: typeof raw.xp === 'number' && Number.isFinite(raw.xp) ? Math.max(0, Math.floor(raw.xp)) : undefined,
      level: typeof raw.level === 'number' && Number.isFinite(raw.level) ? Math.max(1, Math.floor(raw.level)) : undefined,
      rankId: typeof raw.rankId === 'string' && raw.rankId !== 'creator' ? raw.rankId : undefined,
      seals: safeSeals,
      creatorToken: typeof raw.creatorToken === 'string' ? raw.creatorToken.slice(0, 260) : undefined,
      stats:
        raw.stats && typeof raw.stats === 'object'
          ? {
              episodes: Math.max(0, Math.floor(Number(raw.stats.episodes) || 0)),
              hours: Math.max(0, Math.round((Number(raw.stats.hours) || 0) * 10) / 10),
              chapters: Math.max(0, Math.floor(Number(raw.stats.chapters) || 0)),
              favorites: Math.max(0, Math.floor(Number(raw.stats.favorites) || 0)),
              streak: Math.max(0, Math.floor(Number(raw.stats.streak) || 0))
            }
          : undefined,
      topGenres: Array.isArray(raw.topGenres)
        ? raw.topGenres
            .filter((g): g is string => typeof g === 'string' && g.toLowerCase() !== 'hentai')
            .slice(0, 6)
        : undefined,
      favorites: raw.favorites ? sanitizeMediaList(raw.favorites) : undefined,
      watching: raw.watching ? sanitizeMediaList(raw.watching) : undefined,
      completed: raw.completed ? sanitizeMediaList(raw.completed) : undefined,
      adultExcluded: true,
      sectionsHidden: Array.isArray(raw.sectionsHidden)
        ? raw.sectionsHidden.filter((s): s is string => typeof s === 'string').slice(0, 10)
        : undefined
    };
  } catch {
    return null;
  }
}

export function loadStoredCreatorProof(): { token: string; label: string } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CREATOR_SEAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: string; label?: string };
    if (typeof parsed?.token === 'string' && parsed.token.length > 10) {
      return { token: parsed.token, label: parsed.label || 'Criador' };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredCreatorProof(token: string, label = 'Criador') {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CREATOR_SEAL_STORAGE_KEY, JSON.stringify({ token, label }));
  } catch {
    /* ignore */
  }
}

export function clearStoredCreatorProof() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(CREATOR_SEAL_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
