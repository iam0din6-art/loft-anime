'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';

export interface Viewer {
  id: number;
  name: string;
  siteUrl: string;
  avatar?: { medium: string };
}

interface AuthContextValue {
  token: string | null;
  viewer: Viewer | null;
  clientId: string;
  login: (id?: string) => void;
  logout: () => void;
  setClientId: (id: string) => void;
}

const AuthContext = createContext<AuthContextValue>({
  token: null,
  viewer: null,
  clientId: '',
  login: () => {},
  logout: () => {},
  setClientId: () => {}
});

const LS_TOKEN = 'loft_token';
const LS_EXP = 'loft_token_exp';
const LS_CLIENT = 'loft_client';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [clientId, setClientIdState] = useState('');

  useEffect(() => {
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
    (explicitId?: string) => {
      let id = (explicitId || clientId).trim();
      if (!id) {
        const entered = window.prompt('Cole o Client ID da sua API AniList (anilist.co/settings/developer):');
        if (!entered) return;
        id = entered.replace(/\D/g, '');
        if (!id) return;
        setClientId(id);
      }
      window.location.href = `https://anilist.co/api/v2/oauth/authorize?client_id=${encodeURIComponent(id)}&response_type=token`;
    },
    [clientId, setClientId]
  );

  const logout = useCallback(() => {
    localStorage.removeItem(LS_TOKEN);
    localStorage.removeItem(LS_EXP);
    setToken(null);
    setViewer(null);
  }, []);

  return (
    <AuthContext.Provider value={{ token, viewer, clientId, login, logout, setClientId }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}