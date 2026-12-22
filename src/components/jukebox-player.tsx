'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Music2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  SkipBack,
  SkipForward,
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
  kind?: 'OP' | 'ED';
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

interface QuickAnimePick {
  name: string;
  id: number;
  idMal: number;
}

const QUICK_ANIME_PICKS: QuickAnimePick[] = [
  { name: 'Naruto', id: 20, idMal: 20 },
  { name: 'Attack on Titan', id: 16498, idMal: 16498 },
  { name: 'Frieren', id: 154587, idMal: 52991 },
  { name: 'Demon Slayer', id: 101922, idMal: 38000 },
  { name: 'DAN DA DAN', id: 171018, idMal: 57334 },
  { name: 'Chainsaw Man', id: 127230, idMal: 44511 },
  { name: 'JUJUTSU KAISEN', id: 113415, idMal: 40748 },
  { name: 'Solo Leveling', id: 151807, idMal: 52299 },
  { name: 'One Piece', id: 21, idMal: 21 },
  { name: 'Bleach', id: 269, idMal: 269 },
  { name: 'Black Clover', id: 97940, idMal: 34572 },
  { name: 'BLUE LOCK', id: 137822, idMal: 49596 }
];

// Universal MP3 stations listed first so playback works on iPhone/Safari, TV, Android, and desktop.
const LIVE_STATIONS: JukeboxTrack[] = [
  {
    id: 'radio-main',
    title: 'R/a/dio · Anime 24/7',
    artist: 'Live MP3 Stream',
    url: 'https://stream.r-a-d.io/main.mp3',
    isLive: true
  },
  {
    id: 'listen-mp3',
    title: 'LISTEN.moe · Anime (MP3)',
    artist: 'Live MP3 Stream',
    url: 'https://listen.moe/fallback',
    isLive: true
  },
  {
    id: 'listen-jpop',
    title: 'LISTEN.moe · J-Pop (Ogg)',
    artist: 'Desktop / Android',
    url: 'https://listen.moe/stream',
    isLive: true
  },
  {
    id: 'listen-kpop',
    title: 'LISTEN.moe · K-Pop (Ogg)',
    artist: 'Desktop / Android',
    url: 'https://listen.moe/kpop/stream',
    isLive: true
  }
];

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function openJukeboxWithQuery(query?: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('loft:open-jukebox', { detail: { query: query || '' } }));
}

export function JukeboxPlayer() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');

  const audioRef = useRef<HTMLAudioElement>(null);
  const loadedUrlRef = useRef('');
  const autoSkipCountRef = useRef(0);
  const currentRef = useRef<JukeboxTrack>(LIVE_STATIONS[0]);
  const lastPickRef = useRef<QuickAnimePick | null>(null);

  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.75);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState<JukeboxTrack>(LIVE_STATIONS[0]);
  const [searchQ, setSearchQ] = useState('');
  const [results, setResults] = useState<JukeboxTrack[]>([]);
  const [kindFilter, setKindFilter] = useState<'ALL' | 'OP' | 'ED'>('ALL');
  const [matchedAnime, setMatchedAnime] = useState<MatchedAnime | null>(null);
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [tab, setTab] = useState<'search' | 'radio'>('search');

  useEffect(() => {
    currentRef.current = current;
  }, [current]);

  const filteredResults = useMemo(() => {
    if (kindFilter === 'ALL') return results;
    return results.filter((t) => t.kind === kindFilter);
  }, [kindFilter, results]);

  const playTrack = useCallback(
    (track: JukeboxTrack) => {
      const el = audioRef.current;
      setCurrent(track);
      currentRef.current = track;
      setErrorMsg('');
      setLoading(true);
      setElapsed(0);
      setDuration(0);
      if (!el) return;

      if (loadedUrlRef.current !== track.url) {
        loadedUrlRef.current = track.url;
        el.src = track.url;
        el.load();
      }
      el.volume = muted ? 0 : volume;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            autoSkipCountRef.current = 0;
            setPlaying(true);
            setLoading(false);
          })
          .catch(() => {
            setPlaying(false);
            setLoading(false);
            setErrorMsg(
              isPt
                ? 'Toque em Play para iniciar o áudio neste navegador.'
                : isEs
                  ? 'Pulsa Play para iniciar el audio en este navegador.'
                  : 'Tap Play to start audio in this browser.'
            );
          });
      }
    },
    [isEs, isPt, muted, volume]
  );

  const searchTracks = useCallback(
    async (raw: string, directPick?: QuickAnimePick, fresh = false) => {
      const q = raw.trim();
      if (!q && !directPick) return;
      lastPickRef.current = directPick || null;
      setSearching(true);
      setErrorMsg('');
      setMatchedAnime(null);
      setKindFilter('ALL');
      try {
        const params = new URLSearchParams();
        if (directPick) {
          params.set('idMal', String(directPick.idMal));
          params.set('id', String(directPick.id));
          params.set('title', directPick.name);
        } else {
          params.set('q', q);
        }
        if (fresh) params.set('fresh', '1');
        const res = await fetch(`/api/v1/jukebox?${params.toString()}`);
        if (!res.ok) {
          setErrorMsg(isPt ? 'Não foi possível buscar aberturas agora.' : 'Failed to search OP/ED tracks.');
          return;
        }
        const data = (await res.json()) as { tracks?: JukeboxTrack[]; anime?: MatchedAnime | null };
        const list = (data.tracks || []).filter(
          (t) => (t.kind === 'OP' || t.kind === 'ED') && typeof t.url === 'string' && t.url.startsWith('https://')
        );
        setResults(list);
        setMatchedAnime(data.anime || null);
        if (!list.length) {
          setErrorMsg(
            isPt
              ? 'Nenhuma abertura (OP) ou encerramento (ED) oficial encontrado para esse anime. Tente o nome em inglês ou romaji.'
              : isEs
                ? 'No se encontraron openings (OP) ni endings (ED) oficiales para ese anime.'
                : 'No official OP or ED previews found. Try the English or romaji title.'
          );
        }
      } catch {
        setErrorMsg(isPt ? 'Erro de conexão com o Jukebox.' : 'Connection error.');
      } finally {
        setSearching(false);
      }
    },
    [isEs, isPt]
  );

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

  function skipTrack(step: -1 | 1) {
    const list = filteredResults.length ? filteredResults : results;
    if (!list.length) return;
    const idx = list.findIndex((t) => t.id === current.id);
    const nextIdx = idx < 0 ? 0 : (idx + step + list.length) % list.length;
    if (list[nextIdx]) playTrack(list[nextIdx]);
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
        const quick = QUICK_ANIME_PICKS.find((p) => p.name.toLowerCase() === clean.toLowerCase());
        void searchTracks(clean, quick);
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
    loadedUrlRef.current = '';
    setPlaying(false);
    setLoading(false);
    setElapsed(0);
    setDuration(0);
    setOpen(false);
  }

  const progressPct = !current.isLive && duration > 0 ? Math.min(100, Math.max(0, (elapsed / duration) * 100)) : 0;

  return (
    <>
      {/* Persistent audio element stays mounted across open/close/minimize */}
      <audio
        ref={audioRef}
        preload="none"
        playsInline
        onPlaying={() => {
          autoSkipCountRef.current = 0;
          setPlaying(true);
          setLoading(false);
          setErrorMsg('');
        }}
        onPause={() => {
          setPlaying(false);
          setLoading(false);
        }}
        onWaiting={() => setLoading(true)}
        onCanPlay={() => setLoading(false)}
        onTimeUpdate={() => {
          const el = audioRef.current;
          if (!el) return;
          setElapsed(el.currentTime || 0);
          if (Number.isFinite(el.duration) && el.duration > 0) setDuration(el.duration);
        }}
        onEnded={() => {
          if (!currentRef.current.isLive && filteredResults.length > 1) {
            const idx = filteredResults.findIndex((r) => r.id === currentRef.current.id);
            const next = filteredResults[(idx + 1) % filteredResults.length];
            if (next) playTrack(next);
          } else {
            setPlaying(false);
          }
        }}
        onError={() => {
          setLoading(false);
          setPlaying(false);
          const cur = currentRef.current;
          if (!cur.isLive && filteredResults.length > 1 && autoSkipCountRef.current < 2) {
            autoSkipCountRef.current += 1;
            const idx = filteredResults.findIndex((r) => r.id === cur.id);
            const next = filteredResults[(idx + 1) % filteredResults.length];
            if (next && next.id !== cur.id) {
              playTrack(next);
              return;
            }
          }
          setErrorMsg(
            cur.isLive
              ? isPt
                ? 'Esta estação falhou neste navegador. Tente uma rádio MP3.'
                : 'This station failed in this browser. Try an MP3 station.'
              : isPt
                ? 'Prévia expirada ou indisponível. Clique em "Atualizar" ou escolha outra faixa.'
                : 'Preview expired or unavailable. Click Retry or pick another track.'
          );
        }}
        className="hidden"
      />

      {open && (
        <aside
          aria-label="Anime Loft Jukebox"
          className="fixed bottom-20 start-3 end-3 z-50 overflow-hidden rounded-2xl border border-line/25 bg-surface/96 shadow-[0_24px_60px_rgba(0,0,0,0.62)] backdrop-blur-xl md:bottom-4 md:end-auto md:start-4 md:w-[404px]"
        >
          {/* Top Bar */}
          <div className="space-y-2 border-b border-line/15 px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                {current.art ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={current.art} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover ring-1 ring-line/20" />
                ) : (
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/90 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]">
                    <Music2 className="h-4 w-4" aria-hidden="true" />
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate font-display text-xs font-bold text-text">
                    {current.label ? `${current.label} · ` : ''}
                    {current.title}
                  </p>
                  <p className="truncate text-[11px] text-muted">
                    {current.isLive ? (isPt ? 'Ao vivo · ' : 'Live · ') : ''}
                    {current.artist}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {!current.isLive && results.length > 1 && (
                  <button
                    type="button"
                    onClick={() => skipTrack(-1)}
                    aria-label="Previous"
                    className="loft-btn-icon h-8 w-8"
                  >
                    <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={playing ? 'Pause' : 'Play'}
                  className="loft-btn loft-btn-primary h-9 w-9 min-h-0 rounded-xl p-0"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : playing ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 fill-current ps-0.5" />
                  )}
                </button>
                {!current.isLive && results.length > 1 && (
                  <button
                    type="button"
                    onClick={() => skipTrack(1)}
                    aria-label="Next"
                    className="loft-btn-icon h-8 w-8"
                  >
                    <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMinimized((v) => !v)}
                  aria-label={minimized ? 'Expand' : 'Minimize'}
                  className="loft-btn-icon h-8 w-8"
                >
                  {minimized ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={closeAll}
                  aria-label="Close Jukebox"
                  className="loft-btn-icon h-8 w-8"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {!current.isLive && (elapsed > 0 || duration > 0) && (
              <div className="flex items-center gap-2">
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-line/15">
                  <div
                    className="h-full rounded-full bg-accent-hi transition-[width] duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted">
                  {fmtTime(elapsed)} / {fmtTime(duration || 30)}
                </span>
              </div>
            )}
          </div>

          {!minimized && (
            <div className="space-y-3 p-3.5">
              {/* Tabs & Volume */}
              <div className="flex items-center justify-between gap-2">
                <div className="loft-seg">
                  <button
                    type="button"
                    data-active={tab === 'search'}
                    onClick={() => setTab('search')}
                    className="loft-seg-item"
                  >
                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>OP / ED</span>
                  </button>
                  <button
                    type="button"
                    data-active={tab === 'radio'}
                    onClick={() => setTab('radio')}
                    className="loft-seg-item"
                  >
                    <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isPt ? 'Rádio 24h' : '24/7 Radio'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMuted((v) => !v)}
                    aria-label={muted ? 'Unmute' : 'Mute'}
                    className="loft-btn-icon h-8 w-8"
                  >
                    {muted || volume === 0 ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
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
                        className={`flex min-h-[46px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-start text-xs font-semibold transition-all ${
                          active
                            ? 'border-accent-hi bg-accent/15 text-text shadow-[0_4px_12px_-6px_rgb(var(--c-accent)/0.5)]'
                            : 'border-line/15 bg-card/80 text-muted hover:border-accent-hi/45 hover:text-text'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="block truncate">{station.title}</span>
                          <span className="block text-[10px] font-normal text-muted">{station.artist}</span>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] uppercase text-accent-hi">
                          {active && playing ? (isPt ? 'Tocando' : 'Playing') : isPt ? 'Ao vivo' : 'Live'}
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
                      const quick = QUICK_ANIME_PICKS.find(
                        (p) => p.name.toLowerCase() === searchQ.trim().toLowerCase()
                      );
                      void searchTracks(searchQ, quick);
                    }}
                    className="flex gap-2"
                  >
                    <input
                      value={searchQ}
                      onChange={(e) => setSearchQ(e.target.value)}
                      placeholder={
                        isPt
                          ? 'Nome do anime (ex.: Naruto, Frieren)...'
                          : isEs
                            ? 'Nombre del anime (ej.: Naruto, Frieren)...'
                            : 'Anime title (e.g. Naruto, Frieren)...'
                      }
                      className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-line/20 bg-card px-3 text-xs text-text outline-none transition-colors focus:border-accent-hi focus-visible:ring-2 focus-visible:ring-accent-hi"
                    />
                    <button type="submit" disabled={searching} className="loft-btn loft-btn-primary loft-btn-sm min-h-[42px]">
                      {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : isPt ? 'Buscar' : 'Go'}
                    </button>
                  </form>

                  {/* Verified idMal Quick Picks */}
                  <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {QUICK_ANIME_PICKS.map((pick) => (
                      <button
                        key={pick.idMal}
                        type="button"
                        onClick={() => {
                          setSearchQ(pick.name);
                          void searchTracks(pick.name, pick);
                        }}
                        className="loft-btn loft-btn-secondary loft-btn-sm min-h-[30px] shrink-0 px-2.5 text-[11px]"
                      >
                        {pick.name}
                      </button>
                    ))}
                  </div>

                  {matchedAnime && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="truncate text-[11px] font-semibold text-accent-hi">
                        {isPt ? `Temas oficiais · ${matchedAnime.title}` : `Official themes · ${matchedAnime.title}`}
                      </p>
                      <div className="loft-seg p-0.5">
                        {(['ALL', 'OP', 'ED'] as const).map((k) => (
                          <button
                            key={k}
                            type="button"
                            data-active={kindFilter === k}
                            onClick={() => setKindFilter(k)}
                            className="loft-seg-item min-h-[24px] px-2 py-0.5 text-[10px]"
                          >
                            {k === 'ALL' ? (isPt ? 'Todos' : 'All') : k}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {filteredResults.length > 0 && (
                    <div className="max-h-56 space-y-1.5 overflow-y-auto pe-1">
                      {filteredResults.map((track) => {
                        const active = current.id === track.id;
                        return (
                          <button
                            key={track.id}
                            type="button"
                            onClick={() => playTrack(track)}
                            className={`flex min-h-[50px] w-full items-center gap-2.5 rounded-xl border px-2.5 py-1.5 text-start transition-all ${
                              active
                                ? 'border-accent-hi bg-accent/15 text-text shadow-[0_4px_12px_-6px_rgb(var(--c-accent)/0.45)]'
                                : 'border-line/15 bg-card/80 text-text/90 hover:border-accent-hi/45 hover:bg-raised/60'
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
                              <p className="truncate text-xs font-semibold">
                                <span className={track.kind === 'ED' ? 'text-sky-400' : 'text-accent-hi'}>
                                  {track.label || track.kind}
                                </span>
                                <span aria-hidden="true" className="mx-1.5 text-muted">·</span>
                                <span>{track.title}</span>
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

                  {!results.length && !searching && !errorMsg && (
                    <p className="py-2 text-center text-[11px] text-muted">
                      {isPt
                        ? 'Escolha um anime acima ou digite o nome para ouvir apenas OPs e EDs oficiais.'
                        : 'Pick an anime above or search by name for official OPs & EDs only.'}
                    </p>
                  )}
                </div>
              )}

              {errorMsg && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2">
                  <p className="text-[11px] font-medium text-amber-300">{errorMsg}</p>
                  {tab === 'search' && (searchQ.trim() || lastPickRef.current) && (
                    <button
                      type="button"
                      onClick={() => void searchTracks(searchQ, lastPickRef.current || undefined, true)}
                      className="loft-btn loft-btn-secondary loft-btn-sm min-h-[28px] shrink-0 px-2.5 text-[10px]"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>{isPt ? 'Atualizar' : 'Retry'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </aside>
      )}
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
      className={className || 'loft-btn-icon'}
    >
      <Music2 className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
