'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Headphones,
  Loader2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { useLocale } from 'next-intl';

interface RadioStation {
  id: string;
  title: string;
  subtitle: string;
  url: string;
}

// Strictly 3 verified live MP3 Lo-Fi / Chillhop reading stations (compatible with Safari, iOS, Android, TV & PC).
const LOFI_STATIONS: RadioStation[] = [
  {
    id: 'fluxfm-chillhop',
    title: 'FluxFM · Chillhop & Lo-Fi',
    subtitle: '24/7 Chill Beats · MP3',
    url: 'https://streams.fluxfm.de/Chillhop/mp3-128/streams.fluxfm.de/'
  },
  {
    id: 'reyfm-lofi',
    title: 'REYFM · Lo-Fi Beats',
    subtitle: 'Relaxing Study & Read · MP3',
    url: 'https://listen.reyfm.de/lofi_128kbps.mp3'
  },
  {
    id: 'ilove-chillhop',
    title: 'I Love Music · Chillhop',
    subtitle: 'Smooth Instrumental · MP3',
    url: 'https://streams.ilovemusic.de/iloveradio17.mp3'
  }
];

export function openJukeboxWithQuery(_query?: string) {
  void _query;
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('loft:open-jukebox'));
}

export function JukeboxPlayer() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');

  const audioRef = useRef<HTMLAudioElement>(null);
  const loadedUrlRef = useRef('');

  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.55);
  const [current, setCurrent] = useState<RadioStation>(LOFI_STATIONS[0]);
  const [errorMsg, setErrorMsg] = useState('');

  const playStation = useCallback(
    (station: RadioStation) => {
      const el = audioRef.current;
      setCurrent(station);
      setErrorMsg('');
      setLoading(true);
      if (!el) return;

      if (loadedUrlRef.current !== station.url) {
        loadedUrlRef.current = station.url;
        el.src = station.url;
        el.load();
      }
      el.volume = muted ? 0 : volume;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            setPlaying(true);
            setLoading(false);
          })
          .catch(() => {
            setPlaying(false);
            setLoading(false);
            setErrorMsg(
              isPt
                ? 'Toque em Play para iniciar a rádio.'
                : isEs
                  ? 'Pulsa Play para iniciar la radio.'
                  : 'Tap Play to start the radio.'
            );
          });
      }
    },
    [isEs, isPt, muted, volume]
  );

  function togglePlay() {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      playStation(current);
    }
  }

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = muted ? 0 : volume;
  }, [volume, muted]);

  useEffect(() => {
    const onOpen = () => {
      setOpen(true);
      setMinimized(false);
    };
    const onPauseRadio = () => {
      const el = audioRef.current;
      if (el && !el.paused) {
        el.pause();
      }
      setPlaying(false);
      setLoading(false);
    };
    window.addEventListener('loft:open-jukebox', onOpen);
    window.addEventListener('loft:pause-radio', onPauseRadio);
    return () => {
      window.removeEventListener('loft:open-jukebox', onOpen);
      window.removeEventListener('loft:pause-radio', onPauseRadio);
    };
  }, []);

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
    setErrorMsg('');
    setOpen(false);
  }

  return (
    <>
      <audio
        ref={audioRef}
        preload="none"
        playsInline
        onPlaying={() => {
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
        onError={() => {
          setLoading(false);
          setPlaying(false);
          setErrorMsg(
            isPt
              ? 'Rádio indisponível agora. Tente outra estação abaixo.'
              : isEs
                ? 'Radio no disponible. Prueba otra estación.'
                : 'Station unavailable right now. Try another below.'
          );
        }}
        className="hidden"
      />

      {open && (
        <aside
          aria-label={isPt ? 'Rádio Lo-Fi' : 'Lo-Fi Radio'}
          className="fixed bottom-20 start-3 end-3 z-50 overflow-hidden rounded-2xl border border-line/20 bg-surface/96 shadow-[0_24px_60px_rgba(0,0,0,0.62)] backdrop-blur-xl md:bottom-4 md:end-auto md:start-4 md:w-[348px]"
        >
          <div className="flex items-center justify-between gap-2.5 border-b border-line/15 px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/90 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]">
                <Headphones className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-display text-xs font-bold text-text">{current.title}</p>
                <p className="truncate text-[11px] text-muted">
                  {isPt ? 'Lo-Fi para leitura' : isEs ? 'Lo-Fi para leer' : 'Chill reading radio'}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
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
                aria-label={isPt ? 'Fechar rádio' : 'Close radio'}
                className="loft-btn-icon h-8 w-8"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {!minimized && (
            <div className="space-y-3 p-3.5">
              <div className="space-y-1.5">
                {LOFI_STATIONS.map((station) => {
                  const active = current.id === station.id;
                  return (
                    <button
                      key={station.id}
                      type="button"
                      onClick={() => playStation(station)}
                      className={`flex min-h-[48px] w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-start transition-colors ${
                        active
                          ? 'border-accent-hi bg-accent/15 text-text'
                          : 'border-line/15 bg-card/80 text-muted hover:border-accent-hi/45 hover:text-text'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Radio
                          className={`h-4 w-4 shrink-0 ${active && playing ? 'text-accent-hi animate-pulse' : 'text-muted'}`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <span className="block truncate text-xs font-semibold text-text">{station.title}</span>
                          <span className="block truncate text-[10px] text-muted">{station.subtitle}</span>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] uppercase text-accent-hi">
                        {active && playing ? (isPt ? 'Tocando' : 'On') : isPt ? 'Ouvir' : 'Play'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-line/12 pt-2.5">
                <div className="flex flex-1 items-center gap-2">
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
                    className="h-1.5 flex-1 accent-[rgb(var(--c-accent))]"
                  />
                </div>
                {errorMsg && (
                  <button
                    type="button"
                    onClick={() => playStation(current)}
                    className="loft-btn loft-btn-secondary loft-btn-sm min-h-[30px] shrink-0 px-2.5 text-[10px]"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>{isPt ? 'Tentar' : 'Retry'}</span>
                  </button>
                )}
              </div>

              {errorMsg && (
                <p className="text-[11px] font-medium text-amber-300">{errorMsg}</p>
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
      aria-label="Lo-Fi Radio"
      title="Lo-Fi Radio"
      className={className || 'loft-btn-icon'}
    >
      <Headphones className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
