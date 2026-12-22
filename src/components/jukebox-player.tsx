'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Music2,
  Pause,
  Play,
  Radio,
  Search,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { useLocale } from 'next-intl';

interface JukeboxTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  art?: string;
  url: string;
  kind?: 'OP' | 'ED' | 'SONG';
  label?: string;
  source?: 'deezer' | 'itunes';
  animeTitle?: string;
  isLive?: boolean;
}

interface MatchedAnime {
  id: number;
  title: string;
  cover?: string;
}

const QUICK_ANIME_PICKS = [
  'Naruto',
  'Attack on Titan',
  'Frieren',
  'Demon Slayer',
  'One Piece',
  'Solo Leveling',
  'Dandadan',
  'Chainsaw Man',
  'Jujutsu Kaisen'
];

const LIVE_STATIONS: JukeboxTrack[] = [
  {
    id: 'listen-jpop',
    title: 'LISTEN.moe · Anime & J-Pop',
    artist: '24/7 Live Radio',
    url: 'https://listen.moe/stream',
    isLive: true
  },
  {
    id: 'listen-kpop',
    title: 'LISTEN.moe · K-Pop & Manhwa',
    artist: '24/7 Live Radio',
    url: 'https://listen.moe/kpop/stream',
    isLive: true
  },
  {
    id: 'listen-fb',
    title: 'LISTEN.moe · Chill / Backup',
    artist: '24/7 Live Stream',
    url: 'https://listen.moe/fallback',
    isLive: true
  }
];

export function openJukeboxWithQuery(query?: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('loft:open-jukebox', { detail: { query: query || '' } }));
}

export function JukeboxPlayer() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');

  const audioRef = useRef<HTMLAudioElement>(null);
  const autoSkipCountRef = useRef(0);
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.75);
  const [current, setCurrent] = useState<JukeboxTrack>(LIVE_STATIONS[0]);
  const [searchQ, setSearchQ] = useState('');
  const [results, setResults] = useState<JukeboxTrack[]>([]);
  const [matchedAnime, setMatchedAnime] = useState<MatchedAnime | null>(null);
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [tab, setTab] = useState<'radio' | 'search'>('radio');

  const playTrack = useCallback((track: JukeboxTrack) => {
    setCurrent(track);
    setErrorMsg('');
    setLoading(true);
    const el = audioRef.current;
    if (!el) return;
    if (el.src !== track.url) {
      el.src = track.url;
    }
    el.volume = muted ? 0 : volume;
    el.play()
      .then(() => {
        autoSkipCountRef.current = 0;
        setPlaying(true);
        setLoading(false);
      })
      .catch(() => {
        setPlaying(false);
        setLoading(false);
        setErrorMsg(isPt ? 'Toque em Play para iniciar o áudio.' : 'Tap Play to start audio.');
      });
  }, [muted, volume, isPt]);

  const searchTracks = useCallback(async (raw: string) => {
    const q = raw.trim();
    if (!q) return;
    setSearching(true);
    setErrorMsg('');
    setMatchedAnime(null);
    try {
      const res = await fetch(`/api/v1/jukebox?q=${encodeURIComponent(q)}`);
      if (!res.ok) {
        setErrorMsg(isPt ? 'Não foi possível buscar músicas.' : 'Failed to search tracks.');
        return;
      }
      const data = (await res.json()) as { tracks?: JukeboxTrack[]; anime?: MatchedAnime | null };
      const list = (data.tracks || []).filter((t) => t.kind === 'OP' || t.kind === 'ED');
      setResults(list);
      setMatchedAnime(data.anime || null);
      if (!list.length) {
        setErrorMsg(
          isPt
            ? 'Nenhuma abertura (OP) ou encerramento (ED) oficial encontrado para esse anime. Tente o nome em inglês ou japonês.'
            : isEs
              ? 'No se encontraron openings (OP) ni endings (ED) oficiales para ese anime.'
              : 'No official anime OP or ED previews found. Try the English or romaji anime title.'
        );
      }
    } catch {
      setErrorMsg(isPt ? 'Erro de conexão.' : 'Connection error.');
    } finally {
      setSearching(false);
    }
  }, [isPt, isEs]);

  function togglePlay() {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      playTrack(current);
    }
  }

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = muted ? 0 : volume;
  }, [volume, muted]);

  useEffect(() => {
    const onOpen = (ev: Event) => {
      const detail = (ev as CustomEvent<{ query?: string }>).detail;
      setOpen(true);
      setMinimized(false);
      if (detail?.query && detail.query.trim()) {
        const clean = detail.query.trim();
        setTab('search');
        setSearchQ(clean);
        void searchTracks(clean);
      }
    };
    window.addEventListener('loft:open-jukebox', onOpen);
    return () => window.removeEventListener('loft:open-jukebox', onOpen);
  }, [searchTracks]);

  function closeAll() {
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
    setPlaying(false);
    setLoading(false);
    setOpen(false);
  }

  if (!open) {
    return <audio ref={audioRef} preload="none" className="hidden" />;
  }

  return (
    <>
      <audio
        ref={audioRef}
        preload="none"
        onPlaying={() => {
          autoSkipCountRef.current = 0;
          setPlaying(true);
          setLoading(false);
        }}
        onPause={() => setPlaying(false)}
        onWaiting={() => setLoading(true)}
        onEnded={() => {
          if (!current.isLive && results.length > 1) {
            const idx = results.findIndex((r) => r.id === current.id);
            const next = results[(idx + 1) % results.length];
            if (next) playTrack(next);
          } else {
            setPlaying(false);
          }
        }}
        onError={() => {
          setLoading(false);
          setPlaying(false);
          if (!current.isLive && results.length > 1 && autoSkipCountRef.current < 2) {
            autoSkipCountRef.current += 1;
            const idx = results.findIndex((r) => r.id === current.id);
            const next = results[(idx + 1) % results.length];
            if (next && next.id !== current.id) {
              playTrack(next);
              return;
            }
          }
          setErrorMsg(
            isPt
              ? 'Áudio indisponível agora. Tente outra faixa ou estação.'
              : 'Audio unavailable right now. Try another track or station.'
          );
        }}
        className="hidden"
      />

      <aside
        aria-label="Anime Loft Jukebox"
        className="fixed bottom-20 start-3 end-3 z-50 overflow-hidden rounded-2xl border border-line/25 bg-surface/95 shadow-[0_20px_50px_rgba(0,0,0,0.6)] backdrop-blur-xl md:bottom-4 md:end-auto md:start-4 md:w-[390px]"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 border-b border-line/15 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent text-white">
              <Music2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-xs font-bold text-text">
                {current.label ? `[${current.label}] ` : ''}
                {current.title}
              </p>
              <p className="truncate text-[11px] text-muted">
                {current.isLive ? '● LIVE · ' : ''}
                {current.artist}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-white transition-colors hover:bg-accent-hi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : playing ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setMinimized((v) => !v)}
              aria-label={minimized ? 'Expand' : 'Minimize'}
              className="grid h-9 w-9 place-items-center rounded-xl text-muted hover:bg-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
            >
              {minimized ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={closeAll}
              aria-label="Close Jukebox"
              className="grid h-9 w-9 place-items-center rounded-xl text-muted hover:bg-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {!minimized && (
          <div className="space-y-3 p-3.5">
            {/* Volume & Mode Tabs */}
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-line/15 bg-card p-0.5">
                <button
                  type="button"
                  onClick={() => setTab('radio')}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi ${
                    tab === 'radio' ? 'bg-accent text-white' : 'text-muted hover:text-text'
                  }`}
                >
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isPt ? 'Rádio 24h' : '24/7 Radio'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('search')}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi ${
                    tab === 'search' ? 'bg-accent text-white' : 'text-muted hover:text-text'
                  }`}
                >
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>OP / ED</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMuted((v) => !v)}
                  aria-label={muted ? 'Unmute' : 'Mute'}
                  className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                >
                  {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : volume}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setVolume(next);
                    if (next > 0 && muted) setMuted(false);
                  }}
                  aria-label="Volume"
                  className="w-16 accent-[rgb(var(--c-accent))]"
                />
              </div>
            </div>

            {tab === 'radio' ? (
              <div className="space-y-1.5">
                {LIVE_STATIONS.map((station) => {
                  const active = current.id === station.id;
                  return (
                    <button
                      key={station.id}
                      type="button"
                      onClick={() => playTrack(station)}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-start text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi ${
                        active
                          ? 'border-accent-hi bg-accent/15 text-text'
                          : 'border-line/15 bg-card/80 text-muted hover:border-accent-hi/40 hover:text-text'
                      }`}
                    >
                      <span className="truncate">{station.title}</span>
                      <span className="shrink-0 font-mono text-[10px] text-accent-hi">
                        {active && playing ? 'PLAYING' : 'LIVE'}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2.5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void searchTracks(searchQ);
                  }}
                  className="flex gap-2"
                >
                  <input
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                    placeholder={
                      isPt
                        ? 'Nome do anime (ex.: Naruto, Frieren, Attack on Titan)...'
                        : isEs
                          ? 'Nombre del anime (ej.: Naruto, Frieren)...'
                          : 'Anime title (e.g. Naruto, Frieren, Attack on Titan)...'
                    }
                    className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-line/20 bg-card px-3 text-xs text-text outline-none focus:border-accent-hi focus-visible:ring-2 focus-visible:ring-accent-hi"
                  />
                  <button
                    type="submit"
                    disabled={searching}
                    className="inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-xl bg-accent px-3.5 text-xs font-semibold text-white hover:bg-accent-hi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                  >
                    {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : isPt ? 'Buscar' : 'Go'}
                  </button>
                </form>

                {/* Quick Anime OP/ED Chips */}
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {QUICK_ANIME_PICKS.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => {
                        setSearchQ(name);
                        void searchTracks(name);
                      }}
                      className="min-h-[30px] shrink-0 whitespace-nowrap rounded-lg border border-line/15 bg-card px-2.5 text-[11px] font-medium text-muted transition-colors hover:border-accent-hi/50 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                    >
                      {name}
                    </button>
                  ))}
                </div>

                {matchedAnime && (
                  <p className="truncate text-[11px] font-semibold text-accent-hi">
                    {isPt ? `Temas oficiais de ${matchedAnime.title}` : `Official themes for ${matchedAnime.title}`}
                  </p>
                )}

                {results.length > 0 && (
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pe-1">
                    {results.map((track) => {
                      const active = current.id === track.id;
                      return (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => playTrack(track)}
                          className={`flex min-h-[48px] w-full items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi ${
                            active
                              ? 'border-accent-hi bg-accent/15 text-text'
                              : 'border-line/15 bg-card/80 text-text/90 hover:border-accent-hi/40'
                          }`}
                        >
                          {track.art ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={track.art} alt="" className="h-9 w-9 shrink-0 rounded-md object-cover" />
                          ) : (
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-raised text-accent-hi">
                              <Music2 className="h-3.5 w-3.5" />
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-1.5 text-xs font-semibold">
                              {track.label && (
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                                    track.kind === 'ED'
                                      ? 'bg-sky-500/20 text-sky-300'
                                      : 'bg-accent/25 text-accent-hi'
                                  }`}
                                >
                                  {track.label}
                                </span>
                              )}
                              <span className="truncate">{track.title}</span>
                            </p>
                            <p className="truncate text-[10px] text-muted">
                              {track.artist}
                              {track.source ? ` · ${track.source === 'deezer' ? 'Deezer' : 'iTunes'}` : ''}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {errorMsg && <p className="text-[11px] font-medium text-amber-400">{errorMsg}</p>}
          </div>
        )}
      </aside>
    </>
  );
}

export function JukeboxTriggerButton({ className = '' }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => openJukeboxWithQuery()}
      aria-label="Jukebox"
      title="Jukebox (OP/ED & Radio)"
      className={
        className ||
        'grid h-9 w-9 place-items-center rounded-xl bg-raised/90 text-text/90 transition-colors hover:bg-accent/20 hover:text-accent-hi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi'
      }
    >
      <Music2 className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
