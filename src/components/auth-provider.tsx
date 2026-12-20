'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { DiscordUser } from '@/lib/discord-auth';
import { type DiscordPresenceActivity, syncPresenceToBrowser } from '@/lib/discord-presence';

export interface Viewer {
  id: number;
  name: string;
  siteUrl: string;
  avatar?: { medium: string };
}

export type AniListStatus = 'CURRENT' | 'REPEATING' | 'PLANNING' | 'PAUSED' | 'DROPPED' | 'COMPLETED';

export const ANILIST_STATUSES: AniListStatus[] = [
  'CURRENT',
  'REPEATING',
  'PLANNING',
  'PAUSED',
  'DROPPED',
  'COMPLETED'
];

export interface AniListEntry {
  id: number;
  mediaId: number;
  status: AniListStatus;
  progress: number;
  score: number;
  updatedAt: number;
  title: string;
  cover: string;
  episodes: number | null;
  chapters?: number | null;
  countryOfOrigin?: string | null;
  format: string | null;
  seasonYear: number | null;
  averageScore: number | null;
  isAdult: boolean;
}

export type AniListListsMap = Record<AniListStatus, AniListEntry[]>;

function emptyAniListLists(): AniListListsMap {
  return {
    CURRENT: [],
    REPEATING: [],
    PLANNING: [],
    PAUSED: [],
    DROPPED: [],
    COMPLETED: []
  };
}

export interface FavItem {
  id: number;
  title: string;
  cover: string;
  at: number;
}

export interface ContinueItem {
  id: number;
  title: string;
  cover: string;
  ep: number;
  time?: number;
  duration?: number;
  updated: number;
  format?: string | null;
  year?: number | null;
  score?: number | null;
  totalEpisodes?: number | null;
  epTitle?: string | null;
}

export interface LocalStatusEntry {
  mediaId: number;
  status: AniListStatus;
  title: string;
  cover: string;
  ep?: number;
  totalEpisodes?: number | null;
  updatedAt: number;
}

interface AuthContextValue {
  // AniList OAuth & Two-Way Sync
  token: string | null;
  viewer: Viewer | null;
  clientId: string;
  anilistLoading: boolean;
  anilistAuthError: string | null;
  anilistLists: AniListListsMap;
  anilistMangaLists: AniListListsMap;
  login: (id?: string, opts?: { sameTab?: boolean }) => boolean;
  logout: () => void;
  setClientId: (id: string) => void;
  refreshAniListLibrary: () => Promise<void>;
  updateAniListEntry: (mediaId: number, status: AniListStatus, progress?: number) => Promise<boolean>;
  updateAniListMangaEntry: (mediaId: number, status: AniListStatus, progress?: number) => Promise<boolean>;

  // Discord OAuth & Rich Presence
  discordUser: DiscordUser | null;
  discordConfigured: boolean;
  discordCallbackUrl: string;
  discordAuthLoading: boolean;
  discordAuthError: string | null;
  loginWithDiscord: () => Promise<void>;
  logoutDiscord: () => Promise<void>;
  rpcEnabled: boolean;
  rpcShowBrowsing: boolean;
  rpcSyncKey: string;
  presence: DiscordPresenceActivity;
  setRpcEnabled: (enabled: boolean) => void;
  setRpcShowBrowsing: (enabled: boolean) => void;
  regenerateRpcSyncKey: () => void;
  updatePresence: (activity: Omit<DiscordPresenceActivity, 'startedAt'> & { startedAt?: number }) => void;

  // Local Library + AniList Favourites sync
  libraryReady: boolean;
  favs: FavItem[];
  mangaFavs: FavItem[];
  continueMap: Record<string, ContinueItem>;
  localStatuses: Record<string, LocalStatusEntry>;
  localMangaStatuses: Record<string, LocalStatusEntry>;
  getAnimeStatus: (mediaId: number) => AniListStatus | null;
  setAnimeStatus: (entry: {
    mediaId: number;
    status: AniListStatus | null;
    title: string;
    cover: string;
    ep?: number;
    totalEpisodes?: number | null;
  }) => Promise<boolean>;
  getMangaStatus: (mediaId: number) => AniListStatus | null;
  setMangaStatus: (entry: {
    mediaId: number;
    status: AniListStatus | null;
    title: string;
    cover: string;
    ep?: number;
    totalEpisodes?: number | null;
  }) => Promise<boolean>;
  isFav: (id: number) => boolean;
  toggleFav: (item: { id: number; title: string; cover: string }) => boolean;
  removeFav: (id: number) => void;
  isMangaFav: (id: number) => boolean;
  toggleMangaFav: (item: { id: number; title: string; cover: string }) => boolean;
  removeMangaFav: (id: number) => void;
  saveContinue: (item: ContinueItem) => void;
  removeContinue: (id: number) => void;
  importLibrary: (data: { favs?: unknown[]; continueWatching?: Record<string, unknown> }) => number;
  clearLibrary: () => void;
  syncAniListProgress: (mediaId: number, progress: number) => Promise<boolean>;
  syncAniListMangaProgress: (mediaId: number, progress: number) => Promise<boolean>;
}

const DEFAULT_PRESENCE: DiscordPresenceActivity = {
  mode: 'idle',
  details: 'Anime Loft',
  state: '',
  startedAt: Date.now()
};

const AuthContext = createContext<AuthContextValue>({
  token: null,
  viewer: null,
  clientId: '',
  anilistLoading: false,
  anilistAuthError: null,
  anilistLists: emptyAniListLists(),
  anilistMangaLists: emptyAniListLists(),
  login: () => false,
  logout: () => {},
  setClientId: () => {},
  refreshAniListLibrary: async () => {},
  updateAniListEntry: async () => false,
  updateAniListMangaEntry: async () => false,

  discordUser: null,
  discordConfigured: false,
  discordCallbackUrl: '',
  discordAuthLoading: false,
  discordAuthError: null,
  loginWithDiscord: async () => {},
  logoutDiscord: async () => {},
  rpcEnabled: false,
  rpcShowBrowsing: true,
  rpcSyncKey: '',
  presence: DEFAULT_PRESENCE,
  setRpcEnabled: () => {},
  setRpcShowBrowsing: () => {},
  regenerateRpcSyncKey: () => {},
  updatePresence: () => {},

  libraryReady: false,
  favs: [],
  mangaFavs: [],
  continueMap: {},
  localStatuses: {},
  localMangaStatuses: {},
  getAnimeStatus: () => null,
  setAnimeStatus: async () => false,
  getMangaStatus: () => null,
  setMangaStatus: async () => false,
  isFav: () => false,
  toggleFav: () => false,
  removeFav: () => {},
  isMangaFav: () => false,
  toggleMangaFav: () => false,
  removeMangaFav: () => {},
  saveContinue: () => {},
  removeContinue: () => {},
  importLibrary: () => 0,
  clearLibrary: () => {},
  syncAniListProgress: async () => false,
  syncAniListMangaProgress: async () => false
});

const LS_TOKEN = 'loft_token';
const LS_EXP = 'loft_token_exp';
const LS_CLIENT = 'loft_client';
const LS_FAVS = 'loft_favs';
const LS_MANGA_FAVS = 'loft_manga_favs';
const LS_MANGA_PROGRESS = 'loft_manga_progress';
const LS_CONTINUE = 'loft_continue';
const LS_LOCAL_STATUSES = 'loft_local_statuses';
const LS_LOCAL_MANGA_STATUSES = 'loft_local_manga_statuses';
const LS_RPC = 'loft_discord_rpc';
const LS_RPC_BROWSING = 'loft_discord_rpc_browsing';
const LS_RPC_KEY = 'loft_rpc_sync_key';

function generateRpcSyncKey(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let out = 'loft_';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(18);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i += 1) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
  }
  for (let i = 0; i < 18; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

function readLocalFavs(): FavItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(LS_FAVS) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a: FavItem, b: FavItem) => b.at - a.at);
  } catch {
    return [];
  }
}

function writeLocalFavs(list: FavItem[]) {
  try {
    localStorage.setItem(LS_FAVS, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

function readLocalMangaFavs(): FavItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(LS_MANGA_FAVS) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a: FavItem, b: FavItem) => b.at - a.at);
  } catch {
    return [];
  }
}

function writeLocalMangaFavs(list: FavItem[]) {
  try {
    localStorage.setItem(LS_MANGA_FAVS, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

function readLocalContinue(): Record<string, ContinueItem> {
  try {
    const parsed = JSON.parse(localStorage.getItem(LS_CONTINUE) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalContinue(map: Record<string, ContinueItem>) {
  try {
    localStorage.setItem(LS_CONTINUE, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

function readLocalStatuses(): Record<string, LocalStatusEntry> {
  try {
    const parsed = JSON.parse(localStorage.getItem(LS_LOCAL_STATUSES) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalStatuses(map: Record<string, LocalStatusEntry>) {
  try {
    localStorage.setItem(LS_LOCAL_STATUSES, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

function readLocalMangaStatuses(): Record<string, LocalStatusEntry> {
  try {
    const parsed = JSON.parse(localStorage.getItem(LS_LOCAL_MANGA_STATUSES) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalMangaStatuses(map: Record<string, LocalStatusEntry>) {
  try {
    localStorage.setItem(LS_LOCAL_MANGA_STATUSES, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

function pickTitle(t?: { english?: string | null; romaji?: string | null; native?: string | null }): string {
  return t?.english || t?.romaji || t?.native || 'Untitled';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // AniList state
  const [token, setToken] = useState<string | null>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [clientId, setClientIdState] = useState('');
  const [anilistLoading, setAnilistLoading] = useState(false);
  const [anilistAuthError, setAnilistAuthError] = useState<string | null>(null);
  const [anilistLists, setAnilistLists] = useState<AniListListsMap>(emptyAniListLists);
  const [anilistMangaLists, setAnilistMangaLists] = useState<AniListListsMap>(emptyAniListLists);

  // Discord state & Rich Presence
  const [discordUser, setDiscordUser] = useState<DiscordUser | null>(null);
  const [discordConfigured, setDiscordConfigured] = useState(false);
  const [discordCallbackUrl, setDiscordCallbackUrl] = useState('');
  const [discordAuthLoading, setDiscordAuthLoading] = useState(false);
  const [discordAuthError, setDiscordAuthError] = useState<string | null>(null);
  const [rpcEnabled, setRpcEnabledState] = useState(false);
  const [rpcShowBrowsing, setRpcShowBrowsingState] = useState(true);
  const [rpcSyncKey, setRpcSyncKeyState] = useState('');
  const [presence, setPresence] = useState<DiscordPresenceActivity>(() => ({
    ...DEFAULT_PRESENCE,
    startedAt: Date.now()
  }));
  const hadRpcActiveRef = useRef(false);

  // Unified Local Library state
  const [libraryReady, setLibraryReady] = useState(false);
  const [favs, setFavs] = useState<FavItem[]>([]);
  const [mangaFavs, setMangaFavs] = useState<FavItem[]>([]);
  const [continueMap, setContinueMap] = useState<Record<string, ContinueItem>>({});
  const [localStatuses, setLocalStatuses] = useState<Record<string, LocalStatusEntry>>({});
  const [localMangaStatuses, setLocalMangaStatuses] = useState<Record<string, LocalStatusEntry>>({});

  const favsRef = useRef<FavItem[]>([]);
  const mangaFavsRef = useRef<FavItem[]>([]);
  const continueRef = useRef<Record<string, ContinueItem>>({});
  const localStatusesRef = useRef<Record<string, LocalStatusEntry>>({});
  const localMangaStatusesRef = useRef<Record<string, LocalStatusEntry>>({});
  const tokenRef = useRef<string | null>(null);
  const anilistPopupRef = useRef<Window | null>(null);
  const anilistFavIdsRef = useRef<Set<number>>(new Set());
  const anilistMangaFavIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    favsRef.current = favs;
  }, [favs]);

  useEffect(() => {
    mangaFavsRef.current = mangaFavs;
  }, [mangaFavs]);

  useEffect(() => {
    continueRef.current = continueMap;
  }, [continueMap]);

  useEffect(() => {
    localStatusesRef.current = localStatuses;
  }, [localStatuses]);

  useEffect(() => {
    localMangaStatusesRef.current = localMangaStatuses;
  }, [localMangaStatuses]);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  // Initial local load + AniList hash check + Rich Presence prefs
  useEffect(() => {
    const localFavs = readLocalFavs();
    const localMangaFavs = readLocalMangaFavs();
    const localCont = readLocalContinue();
    const localStat = readLocalStatuses();
    const localMangaStat = readLocalMangaStatuses();
    favsRef.current = localFavs;
    mangaFavsRef.current = localMangaFavs;
    continueRef.current = localCont;
    localStatusesRef.current = localStat;
    localMangaStatusesRef.current = localMangaStat;
    setFavs(localFavs);
    setMangaFavs(localMangaFavs);
    setContinueMap(localCont);
    setLocalStatuses(localStat);
    setLocalMangaStatuses(localMangaStat);
    setLibraryReady(true);

    try {
      const cookieEnabled = /(?:^|;\s*)loft_nsfw=1(?:;|$)/.test(document.cookie);
      const lsVal = localStorage.getItem('loft_nsfw');
      const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
      if (cookieEnabled && lsVal !== '1') {
        localStorage.setItem('loft_nsfw', '1');
      } else if (lsVal === '1' && !cookieEnabled) {
        document.cookie = `loft_nsfw=1; path=/; max-age=31536000; SameSite=Lax${secureFlag}`;
      } else if (lsVal === '0' && cookieEnabled) {
        document.cookie = `loft_nsfw=0; path=/; max-age=0; SameSite=Lax${secureFlag}`;
      }
    } catch {
      /* ignore */
    }

    const initialRpc = localStorage.getItem(LS_RPC) === '1';
    setRpcEnabledState(initialRpc);
    if (initialRpc) hadRpcActiveRef.current = true;
    setRpcShowBrowsingState(localStorage.getItem(LS_RPC_BROWSING) !== '0');

    const storedRpcKey = localStorage.getItem(LS_RPC_KEY) || '';
    if (/^[a-zA-Z0-9_-]{8,64}$/.test(storedRpcKey)) {
      setRpcSyncKeyState(storedRpcKey);
    } else {
      const freshKey = generateRpcSyncKey();
      localStorage.setItem(LS_RPC_KEY, freshKey);
      setRpcSyncKeyState(freshKey);
    }

    const hash = window.location.hash;
    const search = window.location.search;
    const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
    const searchParams = new URLSearchParams(search);
    const oauthToken = hashParams.get('access_token') || searchParams.get('access_token');
    const oauthExpires = Number(hashParams.get('expires_in') || searchParams.get('expires_in')) || 31536000;
    const oauthError =
      hashParams.get('error_description') ||
      hashParams.get('error') ||
      searchParams.get('error_description') ||
      searchParams.get('error');

    const broadcastOAuth = (payload: Record<string, unknown>) => {
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel('loft_oauth_channel');
          ch.postMessage(payload);
          ch.close();
        }
      } catch {
        /* ignore */
      }
      if (window.opener && window.opener !== window) {
        try {
          window.opener.postMessage(payload, '*');
        } catch {
          /* ignore */
        }
      }
    };

    const closeIfPopup = () => {
      if ((window.opener && window.opener !== window) || window.name === 'anilist_oauth_popup') {
        window.setTimeout(() => {
          try {
            window.close();
          } catch {
            /* ignore */
          }
        }, 150);
      }
    };

    if (oauthToken) {
      localStorage.setItem(LS_TOKEN, oauthToken);
      localStorage.setItem(LS_EXP, String(Date.now() + oauthExpires * 1000));
      tokenRef.current = oauthToken;
      setToken(oauthToken);
      setAnilistAuthError(null);
      broadcastOAuth({ type: 'ANILIST_OAUTH_SUCCESS', token: oauthToken, expiresIn: oauthExpires });
      closeIfPopup();
      if (searchParams.has('access_token') || searchParams.has('expires_in') || searchParams.has('token_type')) {
        searchParams.delete('access_token');
        searchParams.delete('expires_in');
        searchParams.delete('token_type');
      }
      const cleanQuery = searchParams.toString();
      window.history.replaceState(null, '', window.location.pathname + (cleanQuery ? `?${cleanQuery}` : ''));
    } else if (oauthError) {
      broadcastOAuth({ type: 'ANILIST_OAUTH_ERROR', error: oauthError });
      closeIfPopup();
      setAnilistAuthError(oauthError);
      if (searchParams.has('error') || searchParams.has('error_description')) {
        searchParams.delete('error');
        searchParams.delete('error_description');
      }
      const cleanQuery = searchParams.toString();
      window.history.replaceState(null, '', window.location.pathname + (cleanQuery ? `?${cleanQuery}` : ''));
    }

    const envId = (process.env.NEXT_PUBLIC_ANILIST_CLIENT_ID as string) || '';
    const storedId = localStorage.getItem(LS_CLIENT) || envId;
    setClientIdState(storedId);

    if (!storedId) {
      fetch('/api/auth/anilist/config', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { clientId?: string } | null) => {
          if (j?.clientId) {
            setClientIdState((prev) => prev || j.clientId || '');
          }
        })
        .catch(() => {});
    }

    const saved = localStorage.getItem(LS_TOKEN);
    const expires = Number(localStorage.getItem(LS_EXP)) || 0;
    if (saved && expires > Date.now()) setToken(saved);
    else if (saved) {
      localStorage.removeItem(LS_TOKEN);
      localStorage.removeItem(LS_EXP);
    }
  }, []);

  // Keep browser Rich Presence tags & desktop bridge relay synced
  useEffect(() => {
    syncPresenceToBrowser(rpcEnabled, presence);
    if (!rpcSyncKey) return;
    if (!rpcEnabled && !hadRpcActiveRef.current) return;
    if (rpcEnabled) hadRpcActiveRef.current = true;

    const timer = window.setTimeout(() => {
      fetch('/api/v1/presence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: rpcSyncKey,
          activity: rpcEnabled
            ? presence
            : {
                mode: 'idle',
                details: 'Anime Loft',
                state: ''
              }
        })
      }).catch(() => {});
    }, 350);

    return () => window.clearTimeout(timer);
  }, [rpcEnabled, presence, rpcSyncKey]);

  const setRpcEnabled = useCallback((enabled: boolean) => {
    setRpcEnabledState(enabled);
    try {
      localStorage.setItem(LS_RPC, enabled ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, []);

  const setRpcShowBrowsing = useCallback((enabled: boolean) => {
    setRpcShowBrowsingState(enabled);
    try {
      localStorage.setItem(LS_RPC_BROWSING, enabled ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, []);

  const regenerateRpcSyncKey = useCallback(() => {
    const freshKey = generateRpcSyncKey();
    setRpcSyncKeyState(freshKey);
    try {
      localStorage.setItem(LS_RPC_KEY, freshKey);
    } catch {
      /* ignore */
    }
  }, []);

  const updatePresence = useCallback(
    (activity: Omit<DiscordPresenceActivity, 'startedAt'> & { startedAt?: number }) => {
      setPresence((prev) => {
        if (
          prev.mode === activity.mode &&
          prev.details === activity.details &&
          prev.state === activity.state &&
          prev.episode === activity.episode &&
          prev.audio === activity.audio
        ) {
          return prev;
        }
        return {
          ...activity,
          startedAt: activity.startedAt ?? Date.now()
        };
      });
    },
    []
  );

  // Check existing Discord session on mount
  useEffect(() => {
    let alive = true;
    fetch('/api/auth/discord/me', { credentials: 'include', cache: 'no-store' })
      .then((r) => r.json())
      .then((data: { configured?: boolean; callbackUrl?: string; user?: DiscordUser | null }) => {
        if (!alive) return;
        setDiscordConfigured(Boolean(data.configured));
        if (data.callbackUrl) setDiscordCallbackUrl(data.callbackUrl);
        if (data.user) setDiscordUser(data.user);
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, []);

  // Listen for Discord & AniList OAuth popup postMessage, BroadcastChannel, and same-origin storage fallback
  useEffect(() => {
    function handleOAuthPayload(data: {
      type?: string;
      user?: DiscordUser;
      token?: string;
      expiresIn?: number;
      error?: string;
    }) {
      if (!data || typeof data !== 'object') return;

      if (data.type === 'DISCORD_OAUTH_SUCCESS' && data.user) {
        setDiscordUser(data.user);
        setDiscordAuthLoading(false);
        setDiscordAuthError(null);
      } else if (data.type === 'DISCORD_OAUTH_ERROR') {
        setDiscordAuthLoading(false);
        setDiscordAuthError(data.error || 'Authorization failed');
      } else if (data.type === 'ANILIST_OAUTH_SUCCESS' && data.token) {
        const exp = Number(data.expiresIn) || 31536000;
        localStorage.setItem(LS_TOKEN, data.token);
        localStorage.setItem(LS_EXP, String(Date.now() + exp * 1000));
        tokenRef.current = data.token;
        setToken(data.token);
        setAnilistAuthError(null);
        anilistPopupRef.current = null;
      } else if (data.type === 'ANILIST_OAUTH_ERROR') {
        setAnilistAuthError(data.error || 'OAUTH_ERROR');
        anilistPopupRef.current = null;
      }
    }

    function onMessage(event: MessageEvent) {
      const origin = event.origin || '';
      const sameOrigin = typeof window !== 'undefined' && origin === window.location.origin;
      const isTrackedPopup = Boolean(anilistPopupRef.current && event.source === anilistPopupRef.current);
      if (
        !sameOrigin &&
        !isTrackedPopup &&
        !origin.endsWith('.run.app') &&
        !origin.endsWith('.workers.dev') &&
        !origin.includes('localhost') &&
        !origin.includes('127.0.0.1')
      ) {
        return;
      }
      handleOAuthPayload(
        event.data as {
          type?: string;
          user?: DiscordUser;
          token?: string;
          expiresIn?: number;
          error?: string;
        }
      );
    }

    function onStorage(event: StorageEvent) {
      if (event.key === LS_TOKEN && event.newValue && !tokenRef.current) {
        tokenRef.current = event.newValue;
        setToken(event.newValue);
        setAnilistAuthError(null);
      }
    }

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('loft_oauth_channel');
        channel.onmessage = (event) => {
          handleOAuthPayload(
            event.data as {
              type?: string;
              user?: DiscordUser;
              token?: string;
              expiresIn?: number;
              error?: string;
            }
          );
        };
      }
    } catch {
      /* ignore */
    }

    window.addEventListener('message', onMessage);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('storage', onStorage);
      try {
        channel?.close();
      } catch {
        /* ignore */
      }
    };
  }, []);

  const loginWithDiscord = useCallback(async () => {
    setDiscordAuthError(null);
    setDiscordAuthLoading(true);
    try {
      const res = await fetch('/api/auth/discord/url', { cache: 'no-store' });
      const data = (await res.json()) as { configured?: boolean; url?: string; callbackUrl?: string };
      setDiscordConfigured(Boolean(data.configured));
      if (data.callbackUrl) setDiscordCallbackUrl(data.callbackUrl);

      if (!data.configured || !data.url) {
        setDiscordAuthLoading(false);
        setDiscordAuthError('NOT_CONFIGURED');
        return;
      }

      const popup = window.open(data.url, 'discord_oauth_popup', 'width=600,height=720');
      if (!popup) {
        setDiscordAuthLoading(false);
        setDiscordAuthError('POPUP_BLOCKED');
        return;
      }
    } catch {
      setDiscordAuthLoading(false);
      setDiscordAuthError('NETWORK_ERROR');
    }
  }, []);

  const logoutDiscord = useCallback(async () => {
    setDiscordUser(null);
    await fetch('/api/auth/discord/me', { method: 'POST', credentials: 'include' }).catch(() => {});
  }, []);

  // Fetch AniList Viewer + Favourites + Full MediaListCollection
  const fetchAniListAll = useCallback(async (activeToken: string) => {
    setAnilistLoading(true);
    try {
      const viewerRes = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${activeToken}`
        },
        body: JSON.stringify({
          query: `{
            Viewer {
              id
              name
              siteUrl
              avatar { medium }
              favourites {
                anime(page: 1, perPage: 50) {
                  pageInfo { hasNextPage }
                  nodes {
                    id
                    title { romaji english native }
                    coverImage { extraLarge large }
                  }
                }
                manga(page: 1, perPage: 50) {
                  pageInfo { hasNextPage }
                  nodes {
                    id
                    title { romaji english native }
                    coverImage { extraLarge large }
                  }
                }
              }
            }
          }`
        })
      });

      const viewerJson = await viewerRes.json();
      const v = viewerJson?.data?.Viewer;
      if (!v) {
        if (viewerRes.status === 401) {
          localStorage.removeItem(LS_TOKEN);
          localStorage.removeItem(LS_EXP);
          setToken(null);
          setViewer(null);
          setAnilistLists(emptyAniListLists());
          setAnilistMangaLists(emptyAniListLists());
        }
        return;
      }

      setViewer({ id: v.id, name: v.name, siteUrl: v.siteUrl, avatar: v.avatar });

      const favNodes: Array<{
        id: number;
        title?: { romaji?: string | null; english?: string | null; native?: string | null };
        coverImage?: { extraLarge?: string | null; large?: string | null };
      }> = Array.isArray(v.favourites?.anime?.nodes) ? [...v.favourites.anime.nodes] : [];

      const mangaFavNodes: Array<{
        id: number;
        title?: { romaji?: string | null; english?: string | null; native?: string | null };
        coverImage?: { extraLarge?: string | null; large?: string | null };
      }> = Array.isArray(v.favourites?.manga?.nodes) ? [...v.favourites.manga.nodes] : [];

      if (v.favourites?.anime?.pageInfo?.hasNextPage) {
        const p2Res = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${activeToken}`
          },
          body: JSON.stringify({
            query: `{
              Viewer {
                favourites {
                  anime(page: 2, perPage: 50) {
                    nodes {
                      id
                      title { romaji english native }
                      coverImage { extraLarge large }
                    }
                  }
                }
              }
            }`
          })
        }).catch(() => null);
        if (p2Res?.ok) {
          const p2Json = await p2Res.json().catch(() => null);
          const p2Nodes = p2Json?.data?.Viewer?.favourites?.anime?.nodes;
          if (Array.isArray(p2Nodes)) favNodes.push(...p2Nodes);
        }
      }

      anilistFavIdsRef.current = new Set(favNodes.map((n) => n.id));
      anilistMangaFavIdsRef.current = new Set(mangaFavNodes.map((n) => n.id));

      if (favNodes.length > 0) {
        const existingMap = new Map<number, FavItem>();
        for (const item of favsRef.current) {
          existingMap.set(item.id, item);
        }
        let addedFromAniList = false;
        const now = Date.now();
        favNodes.forEach((node, idx) => {
          if (!existingMap.has(node.id)) {
            existingMap.set(node.id, {
              id: node.id,
              title: pickTitle(node.title),
              cover: node.coverImage?.extraLarge || node.coverImage?.large || '',
              at: now - idx
            });
            addedFromAniList = true;
          }
        });
        if (addedFromAniList) {
          const merged = Array.from(existingMap.values()).sort((a, b) => b.at - a.at);
          favsRef.current = merged;
          setFavs(merged);
          writeLocalFavs(merged);
        }
      }

      if (mangaFavNodes.length > 0) {
        const existingMangaMap = new Map<number, FavItem>();
        for (const item of mangaFavsRef.current) {
          existingMangaMap.set(item.id, item);
        }
        let addedMangaFav = false;
        const now = Date.now();
        mangaFavNodes.forEach((node, idx) => {
          if (!existingMangaMap.has(node.id)) {
            existingMangaMap.set(node.id, {
              id: node.id,
              title: pickTitle(node.title),
              cover: node.coverImage?.extraLarge || node.coverImage?.large || '',
              at: now - idx
            });
            addedMangaFav = true;
          }
        });
        if (addedMangaFav) {
          const merged = Array.from(existingMangaMap.values()).sort((a, b) => b.at - a.at);
          mangaFavsRef.current = merged;
          setMangaFavs(merged);
          writeLocalMangaFavs(merged);
        }
      }

      const [colRes, mangaColRes] = await Promise.all([
        fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${activeToken}`
          },
          body: JSON.stringify({
            query: `query($userId: Int) {
              MediaListCollection(userId: $userId, type: ANIME) {
                lists {
                  status
                  name
                  isCustomList
                  entries {
                    id
                    status
                    progress
                    score(format: POINT_10_DECIMAL)
                    updatedAt
                    media {
                      id
                      episodes
                      format
                      seasonYear
                      averageScore
                      isAdult
                      title { romaji english native }
                      coverImage { extraLarge large }
                    }
                  }
                }
              }
            }`,
            variables: { userId: v.id }
          })
        }),
        fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${activeToken}`
          },
          body: JSON.stringify({
            query: `query($userId: Int) {
              MediaListCollection(userId: $userId, type: MANGA) {
                lists {
                  status
                  name
                  isCustomList
                  entries {
                    id
                    status
                    progress
                    score(format: POINT_10_DECIMAL)
                    updatedAt
                    media {
                      id
                      chapters
                      countryOfOrigin
                      format
                      averageScore
                      isAdult
                      startDate { year }
                      title { romaji english native }
                      coverImage { extraLarge large }
                    }
                  }
                }
              }
            }`,
            variables: { userId: v.id }
          })
        }).catch(() => null)
      ]);

      const colJson = await colRes.json();
      const rawLists = colJson?.data?.MediaListCollection?.lists;
      const grouped = emptyAniListLists();
      const seenByStatus = new Map<AniListStatus, Set<number>>();
      ANILIST_STATUSES.forEach((st) => seenByStatus.set(st, new Set()));

      if (Array.isArray(rawLists)) {
        for (const list of rawLists) {
          const entries = Array.isArray(list.entries) ? list.entries : [];
          for (const e of entries) {
            const st = (e.status || list.status) as AniListStatus | undefined;
            if (!st || !grouped[st] || !e.media?.id) continue;
            const seen = seenByStatus.get(st)!;
            if (seen.has(e.media.id)) continue;
            seen.add(e.media.id);
            grouped[st].push({
              id: e.id,
              mediaId: e.media.id,
              status: st,
              progress: Number(e.progress) || 0,
              score: Number(e.score) || 0,
              updatedAt: Number(e.updatedAt) || 0,
              title: pickTitle(e.media.title),
              cover: e.media.coverImage?.extraLarge || e.media.coverImage?.large || '',
              episodes: typeof e.media.episodes === 'number' ? e.media.episodes : null,
              format: e.media.format ?? null,
              seasonYear: typeof e.media.seasonYear === 'number' ? e.media.seasonYear : null,
              averageScore: typeof e.media.averageScore === 'number' ? e.media.averageScore : null,
              isAdult: Boolean(e.media.isAdult)
            });
          }
        }
      }

      for (const st of ANILIST_STATUSES) {
        grouped[st].sort((a, b) => b.updatedAt - a.updatedAt);
      }
      setAnilistLists(grouped);

      // Parse AniList MANGA collection
      const groupedManga = emptyAniListLists();
      if (mangaColRes?.ok) {
        const mangaColJson = await mangaColRes.json().catch(() => null);
        const rawMangaLists = mangaColJson?.data?.MediaListCollection?.lists;
        const seenMangaByStatus = new Map<AniListStatus, Set<number>>();
        ANILIST_STATUSES.forEach((st) => seenMangaByStatus.set(st, new Set()));

        if (Array.isArray(rawMangaLists)) {
          for (const list of rawMangaLists) {
            const entries = Array.isArray(list.entries) ? list.entries : [];
            for (const e of entries) {
              const st = (e.status || list.status) as AniListStatus | undefined;
              if (!st || !groupedManga[st] || !e.media?.id) continue;
              const seen = seenMangaByStatus.get(st)!;
              if (seen.has(e.media.id)) continue;
              seen.add(e.media.id);
              groupedManga[st].push({
                id: e.id,
                mediaId: e.media.id,
                status: st,
                progress: Number(e.progress) || 0,
                score: Number(e.score) || 0,
                updatedAt: Number(e.updatedAt) || 0,
                title: pickTitle(e.media.title),
                cover: e.media.coverImage?.extraLarge || e.media.coverImage?.large || '',
                episodes: null,
                chapters: typeof e.media.chapters === 'number' ? e.media.chapters : null,
                countryOfOrigin: e.media.countryOfOrigin ?? null,
                format: e.media.format ?? null,
                seasonYear: typeof e.media.startDate?.year === 'number' ? e.media.startDate.year : null,
                averageScore: typeof e.media.averageScore === 'number' ? e.media.averageScore : null,
                isAdult: Boolean(e.media.isAdult)
              });
            }
          }
        }
        for (const st of ANILIST_STATUSES) {
          groupedManga[st].sort((a, b) => b.updatedAt - a.updatedAt);
        }
      }
      setAnilistMangaLists(groupedManga);

      // Cross-device Continue Reading sync from AniList CURRENT & REPEATING manga entries
      const activeMangaEntries = [...groupedManga.CURRENT, ...groupedManga.REPEATING];
      if (activeMangaEntries.length > 0) {
        try {
          const rawMp = localStorage.getItem(LS_MANGA_PROGRESS);
          const mp = rawMp
            ? (JSON.parse(rawMp) as Record<
                string,
                { chapterId?: string; chapterNum: string; title?: string; cover?: string; updatedAt: number }
              >)
            : {};
          let mpChanged = false;
          for (const entry of activeMangaEntries) {
            if (entry.progress <= 0) continue;
            const key = String(entry.mediaId);
            const existing = mp[key];
            const existingNum = Number(existing?.chapterNum) || 0;
            if (!existing || entry.progress > existingNum) {
              mp[key] = {
                chapterId: existing?.chapterId,
                chapterNum: String(entry.progress),
                title: entry.title,
                cover: entry.cover,
                updatedAt: Math.max(entry.updatedAt ? entry.updatedAt * 1000 : Date.now(), existing?.updatedAt || 0)
              };
              mpChanged = true;
            }
          }
          if (mpChanged) {
            localStorage.setItem(LS_MANGA_PROGRESS, JSON.stringify(mp));
          }
        } catch {
          /* ignore */
        }
      }

      // Cross-device Continue Watching sync from AniList CURRENT & REPEATING entries
      const activeEntries = [...grouped.CURRENT, ...grouped.REPEATING];
      if (activeEntries.length > 0) {
        let contChanged = false;
        const nextCont: Record<string, ContinueItem> = { ...continueRef.current };
        for (const entry of activeEntries) {
          if (entry.progress <= 0) continue;
          const key = String(entry.mediaId);
          const remoteUpdated = entry.updatedAt ? entry.updatedAt * 1000 : Date.now();
          const existing = nextCont[key];
          if (!existing || entry.progress > existing.ep || (remoteUpdated > existing.updated && entry.progress >= existing.ep)) {
            nextCont[key] = {
              id: entry.mediaId,
              title: entry.title,
              cover: entry.cover,
              ep: entry.progress,
              updated: Math.max(remoteUpdated, existing?.updated || 0)
            };
            contChanged = true;
          }
        }
        if (contChanged) {
          continueRef.current = nextCont;
          setContinueMap(nextCont);
          writeLocalContinue(nextCont);
        }
      }
    } catch {
      /* ignore network errors */
    } finally {
      setAnilistLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token) {
      setViewer(null);
      setAnilistLists(emptyAniListLists());
      setAnilistMangaLists(emptyAniListLists());
      anilistFavIdsRef.current = new Set();
      anilistMangaFavIdsRef.current = new Set();
      return;
    }
    fetchAniListAll(token);
  }, [token, fetchAniListAll]);

  const refreshAniListLibrary = useCallback(async () => {
    if (!tokenRef.current) return;
    await fetchAniListAll(tokenRef.current);
  }, [fetchAniListAll]);

  const setClientId = useCallback((id: string) => {
    const clean = id.replace(/\D/g, '');
    localStorage.setItem(LS_CLIENT, clean);
    setClientIdState(clean);
  }, []);

  const login = useCallback(
    (explicitId?: string, opts?: { sameTab?: boolean }): boolean => {
      setAnilistAuthError(null);
      const id = (explicitId || clientId).trim().replace(/\D/g, '');
      if (!id) return false;
      setClientId(id);
      const authUrl = `https://anilist.co/api/v2/oauth/authorize?client_id=${encodeURIComponent(id)}&response_type=token`;
      if (opts?.sameTab) {
        window.location.href = authUrl;
        return true;
      }
      const popup = window.open(authUrl, 'anilist_oauth_popup', 'width=600,height=720');
      if (!popup) {
        if (window.self === window.top) {
          window.location.href = authUrl;
          return true;
        }
        setAnilistAuthError('POPUP_BLOCKED');
        return true;
      }
      anilistPopupRef.current = popup;
      let ticks = 0;
      const poll = window.setInterval(() => {
        ticks += 1;
        if (tokenRef.current || ticks > 450) {
          window.clearInterval(poll);
          return;
        }
        if (popup.closed) {
          window.clearInterval(poll);
          window.setTimeout(() => {
            if (!tokenRef.current) {
              const saved = localStorage.getItem(LS_TOKEN);
              const exp = Number(localStorage.getItem(LS_EXP)) || 0;
              if (saved && exp > Date.now()) {
                tokenRef.current = saved;
                setToken(saved);
                setAnilistAuthError(null);
              } else {
                setAnilistAuthError((prev) => prev || 'REDIRECT_MISMATCH');
              }
            }
          }, 550);
        }
      }, 400);
      return true;
    },
    [clientId, setClientId]
  );

  const logout = useCallback(() => {
    localStorage.removeItem(LS_TOKEN);
    localStorage.removeItem(LS_EXP);
    setToken(null);
    setViewer(null);
    setAnilistLists(emptyAniListLists());
    setAnilistMangaLists(emptyAniListLists());
    anilistFavIdsRef.current = new Set();
    anilistMangaFavIdsRef.current = new Set();
  }, []);

  const syncAniListFavoriteMutation = useCallback((mediaId: number, shouldBeFavorite: boolean) => {
    const activeToken = tokenRef.current;
    if (!activeToken) return;
    const currentlyOnAniList = anilistFavIdsRef.current.has(mediaId);
    if (shouldBeFavorite === currentlyOnAniList) return;

    if (shouldBeFavorite) anilistFavIdsRef.current.add(mediaId);
    else anilistFavIdsRef.current.delete(mediaId);

    fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${activeToken}`
      },
      body: JSON.stringify({
        query: 'mutation($id: Int) { ToggleFavourite(animeId: $id) { anime { nodes { id } } } }',
        variables: { id: mediaId }
      })
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const nodes = j?.data?.ToggleFavourite?.anime?.nodes;
        if (Array.isArray(nodes)) {
          anilistFavIdsRef.current = new Set(nodes.map((n: { id: number }) => n.id));
        } else if (!j?.data) {
          if (currentlyOnAniList) anilistFavIdsRef.current.add(mediaId);
          else anilistFavIdsRef.current.delete(mediaId);
        }
      })
      .catch(() => {
        if (currentlyOnAniList) anilistFavIdsRef.current.add(mediaId);
        else anilistFavIdsRef.current.delete(mediaId);
      });
  }, []);

  const syncAniListMangaFavoriteMutation = useCallback((mangaId: number, shouldBeFavorite: boolean) => {
    const activeToken = tokenRef.current;
    if (!activeToken) return;
    const currentlyOnAniList = anilistMangaFavIdsRef.current.has(mangaId);
    if (shouldBeFavorite === currentlyOnAniList) return;

    if (shouldBeFavorite) anilistMangaFavIdsRef.current.add(mangaId);
    else anilistMangaFavIdsRef.current.delete(mangaId);

    fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${activeToken}`
      },
      body: JSON.stringify({
        query: 'mutation($id: Int) { ToggleFavourite(mangaId: $id) { manga { nodes { id } } } }',
        variables: { id: mangaId }
      })
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const nodes = j?.data?.ToggleFavourite?.manga?.nodes;
        if (Array.isArray(nodes)) {
          anilistMangaFavIdsRef.current = new Set(nodes.map((n: { id: number }) => n.id));
        } else if (!j?.data) {
          if (currentlyOnAniList) anilistMangaFavIdsRef.current.add(mangaId);
          else anilistMangaFavIdsRef.current.delete(mangaId);
        }
      })
      .catch(() => {
        if (currentlyOnAniList) anilistMangaFavIdsRef.current.add(mangaId);
        else anilistMangaFavIdsRef.current.delete(mangaId);
      });
  }, []);

  const isFav = useCallback((id: number) => favs.some((f) => f.id === id), [favs]);

  const toggleFav = useCallback(
    (item: { id: number; title: string; cover: string }): boolean => {
      const current = favsRef.current;
      const exists = current.some((f) => f.id === item.id);
      const nextAdded = !exists;
      const next = exists
        ? current.filter((f) => f.id !== item.id)
        : [{ id: item.id, title: item.title, cover: item.cover, at: Date.now() }, ...current];
      favsRef.current = next;
      setFavs(next);
      writeLocalFavs(next);
      syncAniListFavoriteMutation(item.id, nextAdded);
      return nextAdded;
    },
    [syncAniListFavoriteMutation]
  );

  const removeFav = useCallback(
    (id: number) => {
      const next = favsRef.current.filter((f) => f.id !== id);
      favsRef.current = next;
      setFavs(next);
      writeLocalFavs(next);
      syncAniListFavoriteMutation(id, false);
    },
    [syncAniListFavoriteMutation]
  );

  const isMangaFav = useCallback((id: number) => mangaFavs.some((f) => f.id === id), [mangaFavs]);

  const toggleMangaFav = useCallback(
    (item: { id: number; title: string; cover: string }): boolean => {
      const current = mangaFavsRef.current;
      const exists = current.some((f) => f.id === item.id);
      const nextAdded = !exists;
      const next = exists
        ? current.filter((f) => f.id !== item.id)
        : [{ id: item.id, title: item.title, cover: item.cover, at: Date.now() }, ...current];
      mangaFavsRef.current = next;
      setMangaFavs(next);
      writeLocalMangaFavs(next);
      syncAniListMangaFavoriteMutation(item.id, nextAdded);
      return nextAdded;
    },
    [syncAniListMangaFavoriteMutation]
  );

  const removeMangaFav = useCallback(
    (id: number) => {
      const next = mangaFavsRef.current.filter((f) => f.id !== id);
      mangaFavsRef.current = next;
      setMangaFavs(next);
      writeLocalMangaFavs(next);
      syncAniListMangaFavoriteMutation(id, false);
    },
    [syncAniListMangaFavoriteMutation]
  );

  const saveContinue = useCallback((item: ContinueItem) => {
    const prev = continueRef.current[String(item.id)];
    const sameEpisode = prev && prev.ep === item.ep;
    const merged: ContinueItem = {
      ...item,
      time: typeof item.time === 'number' ? item.time : sameEpisode ? prev.time : undefined,
      duration: typeof item.duration === 'number' ? item.duration : sameEpisode ? prev.duration : undefined,
      format: item.format ?? prev?.format ?? null,
      year: typeof item.year === 'number' ? item.year : prev?.year ?? null,
      score: typeof item.score === 'number' ? item.score : prev?.score ?? null,
      totalEpisodes:
        typeof item.totalEpisodes === 'number'
          ? item.totalEpisodes
          : item.totalEpisodes === null
            ? prev?.totalEpisodes ?? null
            : prev?.totalEpisodes ?? null,
      epTitle:
        item.epTitle !== undefined
          ? item.epTitle
          : sameEpisode
            ? prev?.epTitle ?? null
            : null
    };
    const next = { ...continueRef.current, [String(item.id)]: merged };
    continueRef.current = next;
    setContinueMap(next);
    writeLocalContinue(next);
  }, []);

  const removeContinue = useCallback((id: number) => {
    const next = { ...continueRef.current };
    delete next[String(id)];
    continueRef.current = next;
    setContinueMap(next);
    writeLocalContinue(next);
  }, []);

  const importLibrary = useCallback(
    (raw: { favs?: unknown[]; continueWatching?: Record<string, unknown> }): number => {
      let importedCount = 0;

      const incomingFavs: FavItem[] = Array.isArray(raw.favs)
        ? raw.favs.filter(
            (x): x is FavItem =>
              Boolean(
                x &&
                  typeof x === 'object' &&
                  typeof (x as FavItem).id === 'number' &&
                  typeof (x as FavItem).title === 'string' &&
                  typeof (x as FavItem).cover === 'string'
              )
          )
        : [];

      const favMap = new Map<number, FavItem>();
      for (const f of [...favsRef.current, ...incomingFavs]) {
        const at = typeof f.at === 'number' ? f.at : Date.now();
        const prev = favMap.get(f.id);
        if (!prev || at > prev.at) favMap.set(f.id, { id: f.id, title: f.title, cover: f.cover, at });
      }
      const mergedFavs = Array.from(favMap.values()).sort((a, b) => b.at - a.at);
      importedCount += incomingFavs.length;

      const mergedCont: Record<string, ContinueItem> = { ...continueRef.current };
      if (raw.continueWatching && typeof raw.continueWatching === 'object' && !Array.isArray(raw.continueWatching)) {
        for (const [k, v] of Object.entries(raw.continueWatching)) {
          if (
            v &&
            typeof v === 'object' &&
            typeof (v as ContinueItem).id === 'number' &&
            typeof (v as ContinueItem).title === 'string' &&
            typeof (v as ContinueItem).ep === 'number'
          ) {
            const c = v as ContinueItem;
            const prev = mergedCont[k];
            const updated = typeof c.updated === 'number' ? c.updated : Date.now();
            if (!prev || updated > prev.updated) {
              mergedCont[k] = {
                id: c.id,
                title: c.title,
                cover: c.cover || '',
                ep: Math.max(1, c.ep),
                time: c.time,
                duration: c.duration,
                updated
              };
              importedCount += 1;
            }
          }
        }
      }

      favsRef.current = mergedFavs;
      continueRef.current = mergedCont;
      setFavs(mergedFavs);
      setContinueMap(mergedCont);
      writeLocalFavs(mergedFavs);
      writeLocalContinue(mergedCont);
      return importedCount;
    },
    []
  );

  const updateAniListEntry = useCallback(
    async (mediaId: number, status: AniListStatus, progress?: number): Promise<boolean> => {
      const activeToken = tokenRef.current;
      if (!activeToken) return false;
      try {
        const res = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${activeToken}`
          },
          body: JSON.stringify({
            query:
              'mutation($mediaId: Int, $status: MediaListStatus, $progress: Int) { SaveMediaListEntry(mediaId: $mediaId, status: $status, progress: $progress) { id status progress } }',
            variables: { mediaId, status, ...(typeof progress === 'number' ? { progress } : {}) }
          })
        });
        const json = await res.json();
        const ok = Boolean(res.ok && json?.data?.SaveMediaListEntry?.id);
        if (ok) {
          await fetchAniListAll(activeToken);
        }
        return ok;
      } catch {
        return false;
      }
    },
    [fetchAniListAll]
  );

  const syncAniListProgress = useCallback(
    async (mediaId: number, progress: number): Promise<boolean> => {
      if (!token) return false;
      try {
        const res = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            query:
              'mutation($mediaId: Int, $progress: Int) { SaveMediaListEntry(mediaId: $mediaId, progress: $progress, status: CURRENT) { id progress } }',
            variables: { mediaId, progress }
          })
        });
        const json = await res.json();
        const ok = Boolean(res.ok && json?.data?.SaveMediaListEntry?.id);
        if (ok) {
          fetchAniListAll(token);
        }
        return ok;
      } catch {
        return false;
      }
    },
    [token, fetchAniListAll]
  );

  const getAnimeStatus = useCallback(
    (mediaId: number): AniListStatus | null => {
      for (const st of ANILIST_STATUSES) {
        if (anilistLists[st]?.some((e) => e.mediaId === mediaId)) {
          return st;
        }
      }
      return localStatuses[String(mediaId)]?.status ?? null;
    },
    [anilistLists, localStatuses]
  );

  const setAnimeStatus = useCallback(
    async (entry: {
      mediaId: number;
      status: AniListStatus | null;
      title: string;
      cover: string;
      ep?: number;
      totalEpisodes?: number | null;
    }): Promise<boolean> => {
      const key = String(entry.mediaId);
      const next = { ...localStatusesRef.current };
      if (entry.status === null) {
        delete next[key];
      } else {
        const prev = next[key];
        next[key] = {
          mediaId: entry.mediaId,
          status: entry.status,
          title: entry.title || prev?.title || 'Anime',
          cover: entry.cover || prev?.cover || '',
          ep: typeof entry.ep === 'number' ? entry.ep : prev?.ep,
          totalEpisodes:
            typeof entry.totalEpisodes !== 'undefined' ? entry.totalEpisodes : prev?.totalEpisodes ?? null,
          updatedAt: Date.now()
        };
      }
      localStatusesRef.current = next;
      setLocalStatuses(next);
      writeLocalStatuses(next);

      if (tokenRef.current && entry.status !== null) {
        return updateAniListEntry(entry.mediaId, entry.status, entry.ep);
      }
      return true;
    },
    [updateAniListEntry]
  );

  const getMangaStatus = useCallback(
    (mediaId: number): AniListStatus | null => {
      for (const st of ANILIST_STATUSES) {
        if (anilistMangaLists[st]?.some((e) => e.mediaId === mediaId)) {
          return st;
        }
      }
      return localMangaStatuses[String(mediaId)]?.status ?? null;
    },
    [anilistMangaLists, localMangaStatuses]
  );

  const setMangaStatus = useCallback(
    async (entry: {
      mediaId: number;
      status: AniListStatus | null;
      title: string;
      cover: string;
      ep?: number;
      totalEpisodes?: number | null;
    }): Promise<boolean> => {
      const key = String(entry.mediaId);
      const next = { ...localMangaStatusesRef.current };
      if (entry.status === null) {
        delete next[key];
      } else {
        const prev = next[key];
        next[key] = {
          mediaId: entry.mediaId,
          status: entry.status,
          title: entry.title || prev?.title || 'Manga',
          cover: entry.cover || prev?.cover || '',
          ep: typeof entry.ep === 'number' ? entry.ep : prev?.ep,
          totalEpisodes:
            typeof entry.totalEpisodes !== 'undefined' ? entry.totalEpisodes : prev?.totalEpisodes ?? null,
          updatedAt: Date.now()
        };
      }
      localMangaStatusesRef.current = next;
      setLocalMangaStatuses(next);
      writeLocalMangaStatuses(next);

      if (tokenRef.current && entry.status !== null) {
        return updateAniListEntry(entry.mediaId, entry.status, entry.ep);
      }
      return true;
    },
    [updateAniListEntry]
  );

  const clearLibrary = useCallback(() => {
    favsRef.current = [];
    mangaFavsRef.current = [];
    continueRef.current = {};
    localStatusesRef.current = {};
    localMangaStatusesRef.current = {};
    setFavs([]);
    setMangaFavs([]);
    setContinueMap({});
    setLocalStatuses({});
    setLocalMangaStatuses({});
    localStorage.removeItem(LS_FAVS);
    localStorage.removeItem(LS_MANGA_FAVS);
    localStorage.removeItem(LS_CONTINUE);
    localStorage.removeItem(LS_LOCAL_STATUSES);
    localStorage.removeItem(LS_LOCAL_MANGA_STATUSES);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        token,
        viewer,
        clientId,
        anilistLoading,
        anilistAuthError,
        anilistLists,
        anilistMangaLists,
        login,
        logout,
        setClientId,
        refreshAniListLibrary,
        updateAniListEntry,
        updateAniListMangaEntry: updateAniListEntry,
        discordUser,
        discordConfigured,
        discordCallbackUrl,
        discordAuthLoading,
        discordAuthError,
        loginWithDiscord,
        logoutDiscord,
        rpcEnabled,
        rpcShowBrowsing,
        rpcSyncKey,
        presence,
        setRpcEnabled,
        setRpcShowBrowsing,
        regenerateRpcSyncKey,
        updatePresence,
        libraryReady,
        favs,
        mangaFavs,
        continueMap,
        localStatuses,
        localMangaStatuses,
        getAnimeStatus,
        setAnimeStatus,
        getMangaStatus,
        setMangaStatus,
        isFav,
        toggleFav,
        removeFav,
        isMangaFav,
        toggleMangaFav,
        removeMangaFav,
        saveContinue,
        removeContinue,
        importLibrary,
        clearLibrary,
        syncAniListProgress,
        syncAniListMangaProgress: syncAniListProgress
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}