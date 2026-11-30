'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { GitHubUser } from '@/lib/github-auth';

export interface Viewer {
  id: number;
  name: string;
  siteUrl: string;
  avatar?: { medium: string };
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
  // AniList OAuth
  token: string | null;
  viewer: Viewer | null;
  clientId: string;
  login: (id?: string) => boolean;
  logout: () => void;
  setClientId: (id: string) => void;

  // GitHub OAuth & Library Sync
  githubUser: GitHubUser | null;
  githubConfigured: boolean;
  githubCallbackUrl: string;
  githubAuthLoading: boolean;
  githubAuthError: string | null;
  loginWithGitHub: () => Promise<void>;
  logoutGitHub: () => Promise<void>;

  // Unified Library (localStorage + GitHub Gist sync)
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
  login: () => false,
  logout: () => {},
  setClientId: () => {},

  githubUser: null,
  githubConfigured: false,
  githubCallbackUrl: '',
  githubAuthLoading: false,
  githubAuthError: null,
  loginWithGitHub: async () => {},
  logoutGitHub: async () => {},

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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // AniList state
  const [token, setToken] = useState<string | null>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [clientId, setClientIdState] = useState('');

  // GitHub state (sessionToken held only in React memory, paired with HttpOnly cookie)
  const [githubUser, setGithubUser] = useState<GitHubUser | null>(null);
  const [githubConfigured, setGithubConfigured] = useState(false);
  const [githubCallbackUrl, setGithubCallbackUrl] = useState('');
  const [githubAuthLoading, setGithubAuthLoading] = useState(false);
  const [githubAuthError, setGithubAuthError] = useState<string | null>(null);
  const ghSessionTokenRef = useRef<string | null>(null);

  // Unified Library state
  const [libraryReady, setLibraryReady] = useState(false);
  const [favs, setFavs] = useState<FavItem[]>([]);
  const [continueMap, setContinueMap] = useState<Record<string, ContinueItem>>({});
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [gistUrl, setGistUrl] = useState<string | null>(null);

  const favsRef = useRef<FavItem[]>([]);
  const continueRef = useRef<Record<string, ContinueItem>>({});
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    favsRef.current = favs;
  }, [favs]);

  useEffect(() => {
    continueRef.current = continueMap;
  }, [continueMap]);

  // Initial local load + AniList hash check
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
      }
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    const envId = (process.env.NEXT_PUBLIC_ANILIST_CLIENT_ID as string) || '';
    setClientIdState(localStorage.getItem(LS_CLIENT) || envId);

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

      // Merge remote & local favorites (keep newest timestamp per anime id)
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

      // Push merged result back if local had items not yet on GitHub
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

  // Check existing GitHub session on mount
  useEffect(() => {
    let alive = true;
    fetch('/api/auth/github/me', { credentials: 'include', cache: 'no-store' })
      .then((r) => r.json())
      .then((data: { configured?: boolean; callbackUrl?: string; user?: GitHubUser | null }) => {
        if (!alive) return;
        setGithubConfigured(Boolean(data.configured));
        if (data.callbackUrl) setGithubCallbackUrl(data.callbackUrl);
        if (data.user) {
          setGithubUser(data.user);
        }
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

  // Listen for GitHub OAuth popup postMessage
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      const origin = event.origin || '';
      if (!origin.endsWith('.run.app') && !origin.includes('localhost') && !origin.includes('127.0.0.1')) {
        return;
      }
      const data = event.data as {
        type?: string;
        sessionToken?: string;
        user?: GitHubUser;
        error?: string;
      };
      if (!data || typeof data !== 'object') return;
      if (data.type === 'GITHUB_OAUTH_SUCCESS' && data.user) {
        if (data.sessionToken) ghSessionTokenRef.current = data.sessionToken;
        setGithubUser(data.user);
        setGithubAuthLoading(false);
        setGithubAuthError(null);
      } else if (data.type === 'GITHUB_OAUTH_ERROR') {
        setGithubAuthLoading(false);
        setGithubAuthError(data.error || 'Authorization failed');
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

  // AniList viewer fetch
  useEffect(() => {
    if (!token) {
      setViewer(null);
      return;
    }
    let alive = true;
    fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ query: '{ Viewer { id name siteUrl avatar { medium } } }' })
    })
      .then((r) => r.json())
      .then((j) => {
        if (alive && j.data?.Viewer) setViewer(j.data.Viewer);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [token]);

  const setClientId = useCallback((id: string) => {
    const clean = id.replace(/\D/g, '');
    localStorage.setItem(LS_CLIENT, clean);
    setClientIdState(clean);
  }, []);

  const login = useCallback(
    (explicitId?: string): boolean => {
      const id = (explicitId || clientId).trim().replace(/\D/g, '');
      if (!id) return false;
      setClientId(id);
      window.location.href = `https://anilist.co/api/v2/oauth/authorize?client_id=${encodeURIComponent(id)}&response_type=token`;
      return true;
    },
    [clientId, setClientId]
  );

  const logout = useCallback(() => {
    localStorage.removeItem(LS_TOKEN);
    localStorage.removeItem(LS_EXP);
    setToken(null);
    setViewer(null);
  }, []);

  const isFav = useCallback((id: number) => favs.some((f) => f.id === id), [favs]);

  const toggleFav = useCallback(
    (item: { id: number; title: string; cover: string }): boolean => {
      const current = favsRef.current;
      const exists = current.some((f) => f.id === item.id);
      const next = exists
        ? current.filter((f) => f.id !== item.id)
        : [{ id: item.id, title: item.title, cover: item.cover, at: Date.now() }, ...current];
      favsRef.current = next;
      setFavs(next);
      writeLocalFavs(next);
      schedulePush(next, continueRef.current);
      return !exists;
    },
    [schedulePush]
  );

  const removeFav = useCallback(
    (id: number) => {
      const next = favsRef.current.filter((f) => f.id !== id);
      favsRef.current = next;
      setFavs(next);
      writeLocalFavs(next);
      schedulePush(next, continueRef.current);
    },
    [schedulePush]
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
        return Boolean(res.ok && json?.data?.SaveMediaListEntry?.id);
      } catch {
        return false;
      }
    },
    [token]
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
        login,
        logout,
        setClientId,
        githubUser,
        githubConfigured,
        githubCallbackUrl,
        githubAuthLoading,
        githubAuthError,
        loginWithGitHub,
        logoutGitHub,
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