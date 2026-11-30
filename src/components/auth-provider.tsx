'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { GitHubUser } from '@/lib/github-auth';
import type { DiscordUser } from '@/lib/discord-auth';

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
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

interface AuthContextValue {
  // AniList OAuth & Two-Way Sync
  token: string | null;
  viewer: Viewer | null;
  clientId: string;
  anilistLoading: boolean;
  anilistAuthError: string | null;
  anilistLists: AniListListsMap;
  login: (id?: string) => boolean;
  logout: () => void;
  setClientId: (id: string) => void;
  refreshAniListLibrary: () => Promise<void>;
  updateAniListEntry: (mediaId: number, status: AniListStatus, progress?: number) => Promise<boolean>;

  // GitHub OAuth & Library Sync
  githubUser: GitHubUser | null;
  githubConfigured: boolean;
  githubCallbackUrl: string;
  githubAuthLoading: boolean;
  githubAuthError: string | null;
  loginWithGitHub: () => Promise<void>;
  logoutGitHub: () => Promise<void>;

  // Discord OAuth
  discordUser: DiscordUser | null;
  discordConfigured: boolean;
  discordCallbackUrl: string;
  discordAuthLoading: boolean;
  discordAuthError: string | null;
  loginWithDiscord: () => Promise<void>;
  logoutDiscord: () => Promise<void>;

  // Unified Library (localStorage + GitHub Gist + AniList Favourites sync)
  libraryReady: boolean;
  favs: FavItem[];
  continueMap: Record<string, ContinueItem>;
  isFav: (id: number) => boolean;
  toggleFav: (item: { id: number; title: string; cover: string }) => boolean;
  removeFav: (id: number) => void;
  saveContinue: (item: ContinueItem) => void;
  removeContinue: (id: number) => void;
  importLibrary: (data: { favs?: unknown[]; continueWatching?: Record<string, unknown> }) => number;
  clearLibrary: () => void;
  syncAniListProgress: (mediaId: number, progress: number) => Promise<boolean>;
  syncNow: () => Promise<void>;
  syncStatus: SyncStatus;
  gistUrl: string | null;
}

const AuthContext = createContext<AuthContextValue>({
  token: null,
  viewer: null,
  clientId: '',
  anilistLoading: false,
  anilistAuthError: null,
  anilistLists: emptyAniListLists(),
  login: () => false,
  logout: () => {},
  setClientId: () => {},
  refreshAniListLibrary: async () => {},
  updateAniListEntry: async () => false,

  githubUser: null,
  githubConfigured: false,
  githubCallbackUrl: '',
  githubAuthLoading: false,
  githubAuthError: null,
  loginWithGitHub: async () => {},
  logoutGitHub: async () => {},

  discordUser: null,
  discordConfigured: false,
  discordCallbackUrl: '',
  discordAuthLoading: false,
  discordAuthError: null,
  loginWithDiscord: async () => {},
  logoutDiscord: async () => {},

  libraryReady: false,
  favs: [],
  continueMap: {},
  isFav: () => false,
  toggleFav: () => false,
  removeFav: () => {},
  saveContinue: () => {},
  removeContinue: () => {},
  importLibrary: () => 0,
  clearLibrary: () => {},
  syncAniListProgress: async () => false,
  syncNow: async () => {},
  syncStatus: 'idle',
  gistUrl: null
});

const LS_TOKEN = 'loft_token';
const LS_EXP = 'loft_token_exp';
const LS_CLIENT = 'loft_client';
const LS_FAVS = 'loft_favs';
const LS_CONTINUE = 'loft_continue';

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

  // GitHub state
  const [githubUser, setGithubUser] = useState<GitHubUser | null>(null);
  const [githubConfigured, setGithubConfigured] = useState(false);
  const [githubCallbackUrl, setGithubCallbackUrl] = useState('');
  const [githubAuthLoading, setGithubAuthLoading] = useState(false);
  const [githubAuthError, setGithubAuthError] = useState<string | null>(null);
  const ghSessionTokenRef = useRef<string | null>(null);

  // Discord state
  const [discordUser, setDiscordUser] = useState<DiscordUser | null>(null);
  const [discordConfigured, setDiscordConfigured] = useState(false);
  const [discordCallbackUrl, setDiscordCallbackUrl] = useState('');
  const [discordAuthLoading, setDiscordAuthLoading] = useState(false);
  const [discordAuthError, setDiscordAuthError] = useState<string | null>(null);

  // Unified Library state
  const [libraryReady, setLibraryReady] = useState(false);
  const [favs, setFavs] = useState<FavItem[]>([]);
  const [continueMap, setContinueMap] = useState<Record<string, ContinueItem>>({});
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [gistUrl, setGistUrl] = useState<string | null>(null);

  const favsRef = useRef<FavItem[]>([]);
  const continueRef = useRef<Record<string, ContinueItem>>({});
  const tokenRef = useRef<string | null>(null);
  const anilistFavIdsRef = useRef<Set<number>>(new Set());
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    favsRef.current = favs;
  }, [favs]);

  useEffect(() => {
    continueRef.current = continueMap;
  }, [continueMap]);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  // Initial local load + AniList hash check (handles both direct redirect & popup return)
  useEffect(() => {
    const localFavs = readLocalFavs();
    const localCont = readLocalContinue();
    favsRef.current = localFavs;
    continueRef.current = localCont;
    setFavs(localFavs);
    setContinueMap(localCont);
    setLibraryReady(true);

    const hash = window.location.hash;
    if (hash.includes('access_token=')) {
      const params = new URLSearchParams(hash.slice(1));
      const tok = params.get('access_token');
      const exp = Number(params.get('expires_in')) || 31536000;
      if (tok) {
        localStorage.setItem(LS_TOKEN, tok);
        localStorage.setItem(LS_EXP, String(Date.now() + exp * 1000));
        if (window.opener && window.opener !== window) {
          try {
            window.opener.postMessage({ type: 'ANILIST_OAUTH_SUCCESS', token: tok, expiresIn: exp }, '*');
            window.close();
          } catch {
            /* ignore */
          }
        }
      }
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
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

  const authHeaders = useCallback((): HeadersInit => {
    const headers: Record<string, string> = { 'X-Requested-With': 'AnimeLoft' };
    if (ghSessionTokenRef.current) {
      headers.Authorization = `Bearer ${ghSessionTokenRef.current}`;
    }
    return headers;
  }, []);

  const pushToGitHub = useCallback(
    async (nextFavs: FavItem[], nextCont: Record<string, ContinueItem>) => {
      if (!githubUser) return;
      setSyncStatus('syncing');
      try {
        const res = await fetch('/api/github/library', {
          method: 'PUT',
          credentials: 'include',
          headers: {
            ...authHeaders(),
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ favs: nextFavs, continueWatching: nextCont })
        });
        if (!res.ok) throw new Error('Sync failed');
        const json = (await res.json()) as { gistUrl?: string };
        if (json.gistUrl) setGistUrl(json.gistUrl);
        setSyncStatus('synced');
      } catch {
        setSyncStatus('error');
      }
    },
    [authHeaders, githubUser]
  );

  const schedulePush = useCallback(
    (nextFavs: FavItem[], nextCont: Record<string, ContinueItem>) => {
      if (!githubUser) return;
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      syncTimerRef.current = setTimeout(() => {
        pushToGitHub(nextFavs, nextCont);
      }, 600);
    },
    [githubUser, pushToGitHub]
  );

  const pullAndMergeLibrary = useCallback(async () => {
    setSyncStatus('syncing');
    try {
      const res = await fetch('/api/github/library', {
        credentials: 'include',
        headers: authHeaders(),
        cache: 'no-store'
      });
      if (!res.ok) throw new Error('Sync pull failed');
      const remote = (await res.json()) as {
        favs?: FavItem[];
        continueWatching?: Record<string, ContinueItem>;
        gistUrl?: string | null;
      };
      if (remote.gistUrl) setGistUrl(remote.gistUrl);

      const remoteFavs = Array.isArray(remote.favs) ? remote.favs : [];
      const localFavs = favsRef.current;

      const favMap = new Map<number, FavItem>();
      for (const item of [...remoteFavs, ...localFavs]) {
        const prev = favMap.get(item.id);
        if (!prev || item.at > prev.at) favMap.set(item.id, item);
      }
      const mergedFavs = Array.from(favMap.values()).sort((a, b) => b.at - a.at);

      const remoteCont = remote.continueWatching || {};
      const localCont = continueRef.current;
      const mergedCont: Record<string, ContinueItem> = { ...remoteCont };
      for (const [k, v] of Object.entries(localCont)) {
        if (!mergedCont[k] || v.updated > mergedCont[k].updated) {
          mergedCont[k] = v;
        }
      }

      favsRef.current = mergedFavs;
      continueRef.current = mergedCont;
      setFavs(mergedFavs);
      setContinueMap(mergedCont);
      writeLocalFavs(mergedFavs);
      writeLocalContinue(mergedCont);

      const needsPush =
        mergedFavs.length !== remoteFavs.length ||
        Object.keys(mergedCont).length !== Object.keys(remoteCont).length;
      if (needsPush) {
        await fetch('/api/github/library', {
          method: 'PUT',
          credentials: 'include',
          headers: { ...authHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ favs: mergedFavs, continueWatching: mergedCont })
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => {
            if (j?.gistUrl) setGistUrl(j.gistUrl);
          })
          .catch(() => {});
      }

      setSyncStatus('synced');
    } catch {
      setSyncStatus('error');
    }
  }, [authHeaders]);

  // Check existing GitHub & Discord sessions on mount
  useEffect(() => {
    let alive = true;
    fetch('/api/auth/github/me', { credentials: 'include', cache: 'no-store' })
      .then((r) => r.json())
      .then((data: { configured?: boolean; callbackUrl?: string; user?: GitHubUser | null }) => {
        if (!alive) return;
        setGithubConfigured(Boolean(data.configured));
        if (data.callbackUrl) setGithubCallbackUrl(data.callbackUrl);
        if (data.user) setGithubUser(data.user);
      })
      .catch(() => {});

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

  // Automatically sync library when GitHub user signs in
  useEffect(() => {
    if (githubUser) {
      pullAndMergeLibrary();
    } else {
      setGistUrl(null);
      setSyncStatus('idle');
    }
  }, [githubUser, pullAndMergeLibrary]);

  // Listen for GitHub, Discord & AniList OAuth popup postMessage
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      const origin = event.origin || '';
      const sameOrigin = typeof window !== 'undefined' && origin === window.location.origin;
      if (!sameOrigin && !origin.endsWith('.run.app') && !origin.includes('localhost') && !origin.includes('127.0.0.1')) {
        return;
      }
      const data = event.data as {
        type?: string;
        sessionToken?: string;
        user?: GitHubUser | DiscordUser;
        token?: string;
        expiresIn?: number;
        error?: string;
      };
      if (!data || typeof data !== 'object') return;

      if (data.type === 'GITHUB_OAUTH_SUCCESS' && data.user) {
        if (data.sessionToken) ghSessionTokenRef.current = data.sessionToken;
        setGithubUser(data.user as GitHubUser);
        setGithubAuthLoading(false);
        setGithubAuthError(null);
      } else if (data.type === 'GITHUB_OAUTH_ERROR') {
        setGithubAuthLoading(false);
        setGithubAuthError(data.error || 'Authorization failed');
      } else if (data.type === 'DISCORD_OAUTH_SUCCESS' && data.user) {
        setDiscordUser(data.user as DiscordUser);
        setDiscordAuthLoading(false);
        setDiscordAuthError(null);
      } else if (data.type === 'DISCORD_OAUTH_ERROR') {
        setDiscordAuthLoading(false);
        setDiscordAuthError(data.error || 'Authorization failed');
      } else if (data.type === 'ANILIST_OAUTH_SUCCESS' && data.token) {
        const exp = Number(data.expiresIn) || 31536000;
        localStorage.setItem(LS_TOKEN, data.token);
        localStorage.setItem(LS_EXP, String(Date.now() + exp * 1000));
        setToken(data.token);
        setAnilistAuthError(null);
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const loginWithGitHub = useCallback(async () => {
    setGithubAuthError(null);
    setGithubAuthLoading(true);
    try {
      const res = await fetch('/api/auth/github/url', { cache: 'no-store' });
      const data = (await res.json()) as { configured?: boolean; url?: string; callbackUrl?: string };
      setGithubConfigured(Boolean(data.configured));
      if (data.callbackUrl) setGithubCallbackUrl(data.callbackUrl);

      if (!data.configured || !data.url) {
        setGithubAuthLoading(false);
        setGithubAuthError('NOT_CONFIGURED');
        return;
      }

      const popup = window.open(data.url, 'github_oauth_popup', 'width=600,height=720');
      if (!popup) {
        setGithubAuthLoading(false);
        setGithubAuthError('POPUP_BLOCKED');
        return;
      }
    } catch {
      setGithubAuthLoading(false);
      setGithubAuthError('NETWORK_ERROR');
    }
  }, []);

  const logoutGitHub = useCallback(async () => {
    ghSessionTokenRef.current = null;
    setGithubUser(null);
    setGistUrl(null);
    setSyncStatus('idle');
    await fetch('/api/auth/github/me', { method: 'POST', credentials: 'include' }).catch(() => {});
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
  const fetchAniListAll = useCallback(
    async (activeToken: string) => {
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
          }
          return;
        }

        setViewer({ id: v.id, name: v.name, siteUrl: v.siteUrl, avatar: v.avatar });

        // Collect all AniList favorites (page 1 + page 2 if present)
        const favNodes: Array<{
          id: number;
          title?: { romaji?: string | null; english?: string | null; native?: string | null };
          coverImage?: { extraLarge?: string | null; large?: string | null };
        }> = Array.isArray(v.favourites?.anime?.nodes) ? [...v.favourites.anime.nodes] : [];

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
            schedulePush(merged, continueRef.current);
          }
        }

        // Fetch full anime lists (Watching, Rewatching, Planning, Paused, Dropped, Completed)
        const colRes = await fetch('https://graphql.anilist.co', {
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
        });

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
      } catch {
        /* ignore network errors */
      } finally {
        setAnilistLoading(false);
      }
    },
    [schedulePush]
  );

  useEffect(() => {
    if (!token) {
      setViewer(null);
      setAnilistLists(emptyAniListLists());
      anilistFavIdsRef.current = new Set();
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
    (explicitId?: string): boolean => {
      setAnilistAuthError(null);
      const id = (explicitId || clientId).trim().replace(/\D/g, '');
      if (!id) return false;
      setClientId(id);
      const authUrl = `https://anilist.co/api/v2/oauth/authorize?client_id=${encodeURIComponent(id)}&response_type=token`;
      const popup = window.open(authUrl, 'anilist_oauth_popup', 'width=600,height=720');
      if (!popup) {
        if (window.self === window.top) {
          window.location.href = authUrl;
          return true;
        }
        setAnilistAuthError('POPUP_BLOCKED');
        return true;
      }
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
    anilistFavIdsRef.current = new Set();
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
      schedulePush(next, continueRef.current);
      syncAniListFavoriteMutation(item.id, nextAdded);
      return nextAdded;
    },
    [schedulePush, syncAniListFavoriteMutation]
  );

  const removeFav = useCallback(
    (id: number) => {
      const next = favsRef.current.filter((f) => f.id !== id);
      favsRef.current = next;
      setFavs(next);
      writeLocalFavs(next);
      schedulePush(next, continueRef.current);
      syncAniListFavoriteMutation(id, false);
    },
    [schedulePush, syncAniListFavoriteMutation]
  );

  const saveContinue = useCallback(
    (item: ContinueItem) => {
      const next = { ...continueRef.current, [String(item.id)]: item };
      continueRef.current = next;
      setContinueMap(next);
      writeLocalContinue(next);
      schedulePush(favsRef.current, next);
    },
    [schedulePush]
  );

  const removeContinue = useCallback(
    (id: number) => {
      const next = { ...continueRef.current };
      delete next[String(id)];
      continueRef.current = next;
      setContinueMap(next);
      writeLocalContinue(next);
      schedulePush(favsRef.current, next);
    },
    [schedulePush]
  );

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
      schedulePush(mergedFavs, mergedCont);
      return importedCount;
    },
    [schedulePush]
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

  const clearLibrary = useCallback(() => {
    favsRef.current = [];
    continueRef.current = {};
    setFavs([]);
    setContinueMap({});
    localStorage.removeItem(LS_FAVS);
    localStorage.removeItem(LS_CONTINUE);
    schedulePush([], {});
  }, [schedulePush]);

  const syncNow = useCallback(async () => {
    if (!githubUser) return;
    await pushToGitHub(favsRef.current, continueRef.current);
  }, [githubUser, pushToGitHub]);

  return (
    <AuthContext.Provider
      value={{
        token,
        viewer,
        clientId,
        anilistLoading,
        anilistAuthError,
        anilistLists,
        login,
        logout,
        setClientId,
        refreshAniListLibrary,
        updateAniListEntry,
        githubUser,
        githubConfigured,
        githubCallbackUrl,
        githubAuthLoading,
        githubAuthError,
        loginWithGitHub,
        logoutGitHub,
        discordUser,
        discordConfigured,
        discordCallbackUrl,
        discordAuthLoading,
        discordAuthError,
        loginWithDiscord,
        logoutDiscord,
        libraryReady,
        favs,
        continueMap,
        isFav,
        toggleFav,
        removeFav,
        saveContinue,
        removeContinue,
        importLibrary,
        clearLibrary,
        syncAniListProgress,
        syncNow,
        syncStatus,
        gistUrl
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}