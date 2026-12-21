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
  isLive?: boolean;
}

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
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.75);
  const [current, setCurrent] = useState<JukeboxTrack>(LIVE_STATIONS[0]);
  const [searchQ, setSearchQ] = useState('');
  const [results, setResults] = useState<JukeboxTrack[]>([]);
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [tab, setTab] = useState<'radio' | 'search'>('radio');

  const searchTracks = useCallback(async (raw: string) => {
    const q = raw.trim();
    if (!q) return;
    setSearching(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/v1/jukebox?q=${encodeURIComponent(q)}`);
      if (!res.ok) {
        setErrorMsg(isPt ? 'Não foi possível buscar músicas.' : 'Failed to search tracks.');
        return;
      }
      const data = (await res.json()) as { tracks?: JukeboxTrack[] };
      const list = data.tracks || [];
      setResults(list);
      if (!list.length) {
        setErrorMsg(isPt ? 'Nenhuma prévia encontrada.' : 'No previews found.');
      }
    } catch {
      setErrorMsg(isPt ? 'Erro de conexão.' : 'Connection error.');
    } finally {
      setSearching(false);
    }
  }, [isPt]);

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
        setPlaying(true);
        setLoading(false);
      })
      .catch(() => {
        setPlaying(false);
        setLoading(false);
        setErrorMsg(isPt ? 'Toque em Play para iniciar o áudio.' : 'Tap Play to start audio.');
      });
  }, [muted, volume, isPt]);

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
          setErrorMsg(isPt ? 'Stream indisponível agora. Tente outra estação.' : 'Stream unavailable. Try another station.');
        }}
        className="hidden"
      />

      <aside
        aria-label="Anime Loft Jukebox"
        className="fixed bottom-20 start-3 end-3 z-50 overflow-hidden rounded-2xl border border-line/25 bg-surface/95 shadow-[0_20px_50px_rgba(0,0,0,0.6)] backdrop-blur-xl md:bottom-4 md:end-auto md:start-4 md:w-[360px]"
      >
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 border-b border-line/15 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent text-white">
              <Music2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-xs font-bold text-text">{current.title}</p>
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
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi ${
                    tab === 'radio' ? 'bg-accent text-white' : 'text-muted hover:text-text'
                  }`}
                >
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isPt ? 'Rádio 24h' : '24/7 Radio'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('search')}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi ${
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
                    placeholder={isPt ? 'Ex.: Naruto opening, LiSA...' : isEs ? 'Ej.: opening anime...' : 'e.g. Naruto opening, LiSA...'}
                    className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-line/20 bg-card px-3 text-xs text-text outline-none focus:border-accent-hi"
                  />
                  <button
                    type="submit"
                    disabled={searching}
                    className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl bg-accent px-3.5 text-xs font-semibold text-white hover:bg-accent-hi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                  >
                    {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : isPt ? 'Buscar' : 'Go'}
                  </button>
                </form>

                {results.length > 0 && (
                  <div className="max-h-44 space-y-1.5 overflow-y-auto pe-1">
                    {results.map((track) => {
                      const active = current.id === track.id;
                      return (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => playTrack(track)}
                          className={`flex min-h-[46px] w-full items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi ${
                            active
                              ? 'border-accent-hi bg-accent/15 text-text'
                              : 'border-line/15 bg-card/80 text-text/90 hover:border-accent-hi/40'
                          }`}
                        >
                          {track.art ? (
                            <img src={track.art} alt="" className="h-8 w-8 shrink-0 rounded-md object-cover" />
                          ) : (
                            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-raised text-accent-hi">
                              <Music2 className="h-3.5 w-3.5" />
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold">{track.title}</p>
                            <p className="truncate text-[10px] text-muted">{track.artist}</p>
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
