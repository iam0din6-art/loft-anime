'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, Check, Copy, Loader2, Play, Plus, Search, Users } from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { useAuth } from './auth-provider';
import { CoverImage } from './cover-image';

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

interface SearchHit {
  id: number;
  title: string;
  cover: string;
  episodes?: number | null;
}

export function PartyLobby() {
  const locale = useLocale();
  const router = useRouter();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');
  const { continueMap, favs } = useAuth();

  const [joinCode, setJoinCode] = useState('');
  const [joinStatus, setJoinStatus] = useState<{ kind: 'err' | 'ok'; text: string } | null>(null);
  const [joining, setJoining] = useState(false);

  const [searchQ, setSearchQ] = useState('');
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  const [selected, setSelected] = useState<SearchHit | null>(null);
  const [ep, setEp] = useState(1);
  const [roomCode, setRoomCode] = useState(() => generateRoomCode());
  const [copied, setCopied] = useState(false);

  const quickPicks = useMemo<SearchHit[]>(() => {
    const map = new Map<number, SearchHit>();
    for (const c of Object.values(continueMap).sort((a, b) => (b.updated || 0) - (a.updated || 0))) {
      if (c && typeof c.id === 'number') {
        map.set(c.id, { id: c.id, title: c.title, cover: c.cover, episodes: c.totalEpisodes ?? null });
      }
    }
    for (const f of favs) {
      if (f && typeof f.id === 'number' && !map.has(f.id)) {
        map.set(f.id, { id: f.id, title: f.title, cover: f.cover });
      }
    }
    return Array.from(map.values()).slice(0, 8);
  }, [continueMap, favs]);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    const clean = joinCode.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 4 || clean.length > 12) {
      setJoinStatus({
        kind: 'err',
        text: isPt ? 'Digite um código válido (4 a 12 caracteres).' : 'Enter a valid room code (4-12 chars).'
      });
      return;
    }
    setJoining(true);
    setJoinStatus(null);
    try {
      const res = await fetch(`/api/v1/party/${encodeURIComponent(clean)}`);
      if (!res.ok) {
        setJoinStatus({ kind: 'err', text: isPt ? 'Não foi possível verificar a sala.' : 'Unable to check room.' });
        return;
      }
      const data = (await res.json()) as { active?: boolean; animeId?: number; ep?: number };
      if (data.active && data.animeId) {
        router.push(`/watch/${data.animeId}?ep=${data.ep || 1}&party=${encodeURIComponent(clean)}`);
      } else {
        setJoinStatus({
          kind: 'err',
          text: isPt
            ? 'Sala não encontrada ou expirada. Peça para o host abrir o episódio ou crie uma nova abaixo.'
            : 'Room not found or expired. Ask the host to open the episode or create a new room below.'
        });
      }
    } catch {
      setJoinStatus({ kind: 'err', text: isPt ? 'Erro de conexão.' : 'Connection error.' });
    } finally {
      setJoining(false);
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQ.trim();
    if (!q) return;
    setSearching(true);
    try {
      const res = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query: `query($q: String) {
            Page(perPage: 8) {
              media(type: ANIME, search: $q, isAdult: false, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
                id title { english romaji } coverImage { large medium } episodes
              }
            }
          }`,
          variables: { q }
        })
      });
      if (!res.ok) return;
      const j = (await res.json()) as {
        data?: {
          Page?: {
            media?: Array<{
              id: number;
              title?: { english?: string | null; romaji?: string | null };
              coverImage?: { large?: string | null; medium?: string | null };
              episodes?: number | null;
            }>;
          };
        };
      };
      setSearchHits(
        (j.data?.Page?.media || []).map((m) => ({
          id: m.id,
          title: m.title?.english || m.title?.romaji || 'Untitled',
          cover: m.coverImage?.large || m.coverImage?.medium || '',
          episodes: m.episodes ?? null
        }))
      );
    } finally {
      setSearching(false);
    }
  }

  const sharePath = selected ? `/watch/${selected.id}?ep=${Math.max(1, ep)}&party=${roomCode}` : '';

  function copyLink() {
    if (!sharePath || typeof window === 'undefined') return;
    navigator.clipboard
      ?.writeText(`${window.location.origin}${sharePath}`)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => {});
  }

  return (
    <div className="wrap space-y-8 py-8 md:py-12">
      <div className="border-b border-text/[0.08] pb-6">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-hi">
          <Users className="h-4 w-4" aria-hidden="true" />
          <span>Watch Party</span>
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-text sm:text-4xl">
          {isPt ? 'Assistir Junto (Lobby)' : isEs ? 'Ver Juntos (Sala)' : 'Watch Party Lobby'}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-muted md:text-base">
          {isPt
            ? 'Entre em uma sala com código ou crie uma nova sessão sincronizada com chat e reações ao vivo.'
            : 'Join an existing room by code or create a synced viewing session with live chat and reactions.'}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[0.95fr_1.4fr]">
        {/* Join Room */}
        <section className="space-y-4 rounded-2xl border border-text/[0.08] bg-surface/65 p-6">
          <h2 className="font-display text-xl font-bold text-text">
            {isPt ? 'Entrar com código' : 'Join by code'}
          </h2>
          <p className="text-sm text-muted">
            {isPt ? 'Cole o código compartilhado por um amigo.' : 'Paste the room code shared by a friend.'}
          </p>
          <form onSubmit={handleJoin} className="space-y-3">
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12))}
              placeholder="EX: ABC123"
              className="min-h-[48px] w-full rounded-xl border border-text/[0.1] bg-card px-4 font-mono text-base font-bold tracking-widest text-text outline-none focus:border-accent-hi"
            />
            <button
              type="submit"
              disabled={joining || joinCode.length < 4}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-white transition-colors hover:bg-accent-hi disabled:opacity-50"
            >
              {joining ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              <span>{isPt ? 'Entrar na sala' : 'Join room'}</span>
            </button>
          </form>
          {joinStatus && (
            <p className={`text-xs font-medium ${joinStatus.kind === 'err' ? 'text-amber-400' : 'text-emerald-400'}`}>
              {joinStatus.text}
            </p>
          )}
        </section>

        {/* Create Room */}
        <section className="space-y-5 rounded-2xl border border-text/[0.08] bg-surface/65 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-text">
              {isPt ? 'Criar nova sala' : 'Create a room'}
            </h2>
            <button
              type="button"
              onClick={() => setRoomCode(generateRoomCode())}
              className="inline-flex items-center gap-1.5 rounded-lg border border-text/[0.1] bg-card px-3 py-1.5 font-mono text-xs font-semibold text-accent-hi hover:border-text/25"
            >
              <span>{roomCode}</span>
              <Plus className="h-3.5 w-3.5 rotate-45" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder={isPt ? 'Buscar anime para a sala...' : 'Search an anime for the room...'}
                className="min-h-[42px] w-full rounded-xl border border-text/[0.1] bg-card pe-3 ps-9 text-sm text-text outline-none focus:border-accent-hi"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-raised px-4 text-xs font-semibold text-text hover:bg-accent hover:text-white"
            >
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>{isPt ? 'Buscar' : 'Search'}</span>}
            </button>
          </form>

          {(searchHits.length > 0 ? searchHits : quickPicks).length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted">
                {searchHits.length > 0
                  ? isPt ? 'Resultados da busca' : 'Search results'
                  : isPt ? 'Da sua lista / histórico' : 'From your library'}
              </p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {(searchHits.length > 0 ? searchHits : quickPicks).map((item) => {
                  const active = selected?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelected(item);
                        setEp(1);
                      }}
                      className={`flex items-center gap-2.5 rounded-xl border p-2 text-start transition-colors ${
                        active ? 'border-accent bg-accent/12' : 'border-text/[0.08] bg-card/75 hover:border-text/20'
                      }`}
                    >
                      <div className="h-12 w-8 shrink-0 overflow-hidden rounded bg-raised">
                        <CoverImage
                          src={item.cover}
                          animeId={item.id}
                          alt={item.title}
                          fallbackTitle={item.title}
                          loading="eager"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <span className="line-clamp-2 min-w-0 text-[11px] font-semibold text-text">{item.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {selected && (
            <div className="space-y-3 rounded-2xl border border-text/[0.1] bg-card/75 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-base font-bold text-text">{selected.title}</p>
                  <p className="font-mono text-xs text-muted">
                    {isPt ? 'Código' : 'Code'}: <strong className="text-accent-hi">{roomCode}</strong>
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-muted">
                  <span>EP</span>
                  <input
                    type="number"
                    min={1}
                    max={selected.episodes || 2000}
                    value={ep}
                    onChange={(e) => setEp(Math.max(1, Number(e.target.value) || 1))}
                    className="w-16 rounded-lg border border-text/[0.1] bg-surface px-2 py-1.5 font-mono text-xs text-text outline-none focus:border-accent-hi"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={sharePath}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hi"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>{isPt ? 'Abrir sala agora' : 'Launch party'}</span>
                </Link>
                <button
                  type="button"
                  onClick={copyLink}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-text/[0.1] bg-surface px-4 text-xs font-semibold text-text hover:border-text/25"
                >
                  {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                  <span>{copied ? (isPt ? 'Copiado' : 'Copied') : (isPt ? 'Copiar link' : 'Copy link')}</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
