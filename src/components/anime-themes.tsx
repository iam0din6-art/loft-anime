'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Loader2, Music2, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

interface ThemePreviewTrack {
  id: string;
  title: string;
  artist: string;
  art?: string;
  url: string;
  kind: 'OP' | 'ED';
  label: string;
}

function cleanTrack(text: string): string {
  return (
    text
      .replace(/\s*\(eps?[^)]*\)\s*/gi, ' ')
      .replace(/^\d+:\s*/, '')
      .replace(/\s+by\s+/gi, ' ')
      .replace(/"/g, '')
      .replace(/\s+/g, ' ')
      .trim() || text
  );
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function AnimeThemes({
  idMal,
  animeId,
  animeTitle,
  openings,
  endings,
  embedded = false
}: {
  idMal?: number | null;
  animeId?: number;
  animeTitle?: string;
  openings: string[];
  endings: string[];
  embedded?: boolean;
}) {
  const t = useTranslations('detail');
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');

  const audioRef = useRef<HTMLAudioElement>(null);
  const fetchedRef = useRef(false);
  const tracksMapRef = useRef<Map<string, ThemePreviewTrack>>(new Map());

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [loadingMap, setLoadingMap] = useState(false);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [autoOpenings, setAutoOpenings] = useState<string[]>([]);
  const [autoEndings, setAutoEndings] = useState<string[]>([]);
  const [availableLabels, setAvailableLabels] = useState<Set<string>>(new Set());
  const [activeTrack, setActiveTrack] = useState<ThemePreviewTrack | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [missingKey, setMissingKey] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.65);

  const canResolve = Boolean(idMal && idMal > 0);
  const effectiveOpenings = openings.length > 0 ? openings : autoOpenings;
  const effectiveEndings = endings.length > 0 ? endings : autoEndings;

  const ensurePreviews = useCallback(async (): Promise<Map<string, ThemePreviewTrack>> => {
    if (fetchedRef.current) return tracksMapRef.current;
    if (!idMal || idMal <= 0) {
      fetchedRef.current = true;
      setLoadedOnce(true);
      return tracksMapRef.current;
    }

    setLoadingMap(true);
    try {
      const qs = new URLSearchParams({ idMal: String(idMal) });
      if (animeId) qs.set('id', String(animeId));
      if (animeTitle) qs.set('title', animeTitle);
      const res = await fetch(`/api/v1/jukebox?${qs.toString()}`);
      const data = (await res.json()) as { tracks?: ThemePreviewTrack[] };
      const map = new Map<string, ThemePreviewTrack>();
      const ops: string[] = [];
      const eds: string[] = [];
      for (const tr of data.tracks || []) {
        if ((tr.kind === 'OP' || tr.kind === 'ED') && tr.url && tr.label) {
          map.set(tr.label, tr);
          const line = tr.artist ? `"${tr.title}" by ${tr.artist}` : tr.title;
          if (tr.kind === 'OP') ops.push(line);
          else eds.push(line);
        }
      }
      tracksMapRef.current = map;
      setAvailableLabels(new Set(map.keys()));
      if (ops.length > 0) setAutoOpenings(ops);
      if (eds.length > 0) setAutoEndings(eds);
      fetchedRef.current = true;
      setLoadedOnce(true);
      return map;
    } catch {
      fetchedRef.current = true;
      setLoadedOnce(true);
      return tracksMapRef.current;
    } finally {
      setLoadingMap(false);
    }
  }, [animeId, animeTitle, idMal]);

  // Reset playback if navigating to another anime page client-side
  useEffect(() => {
    fetchedRef.current = false;
    tracksMapRef.current = new Map();
    setAvailableLabels(new Set());
    setAutoOpenings([]);
    setAutoEndings([]);
    setLoadedOnce(false);
    setActiveTrack(null);
    setActiveKey(null);
    setMissingKey(null);
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
  }, [idMal, animeId]);

  // Auto-resolve OP/ED tracks on the client if SSR timed out or had no entries
  useEffect(() => {
    if (openings.length > 0 || endings.length > 0) return;
    if (!canResolve || fetchedRef.current) return;
    void ensurePreviews();
  }, [openings.length, endings.length, canResolve, ensurePreviews]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = muted ? 0 : volume;
  }, [muted, volume]);

  function copyTrack(key: string, text: string) {
    const clean = cleanTrack(text);
    navigator.clipboard?.writeText(clean).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1500);
  }

  function stopPlayback() {
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.removeAttribute('src');
      el.load();
    }
    setActiveTrack(null);
    setActiveKey(null);
    setPlaying(false);
    setBuffering(false);
    setCurrentTime(0);
    setDuration(0);
  }

  async function handlePlayRow(key: string, kind: 'OP' | 'ED', idx: number) {
    const label = `${kind} ${idx + 1}`;
    const el = audioRef.current;

    if (activeKey === key && activeTrack && el) {
      if (playing) {
        el.pause();
        setPlaying(false);
      } else {
        window.dispatchEvent(new CustomEvent('loft:pause-radio'));
        el.volume = muted ? 0 : volume;
        try {
          await el.play();
          setPlaying(true);
        } catch {
          setPlaying(false);
        }
      }
      return;
    }

    setMissingKey(null);
    setBuffering(true);
    const map = await ensurePreviews();
    const match = map.get(label);

    if (!match) {
      setBuffering(false);
      setMissingKey(key);
      return;
    }

    window.dispatchEvent(new CustomEvent('loft:pause-radio'));
    setActiveTrack(match);
    setActiveKey(key);
    setCurrentTime(0);
    setDuration(0);

    if (el) {
      el.src = match.url;
      el.volume = muted ? 0 : volume;
      el.load();
      try {
        await el.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      } finally {
        setBuffering(false);
      }
    } else {
      setBuffering(false);
    }
  }

  function toggleBarPlay() {
    const el = audioRef.current;
    if (!el || !activeTrack) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      window.dispatchEvent(new CustomEvent('loft:pause-radio'));
      el.volume = muted ? 0 : volume;
      void el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  }

  const unavailableLabel = isPt
    ? 'Prévia oficial indisponível'
    : isEs
      ? 'Vista previa no disponible'
      : 'Preview unavailable';

  const emptyLabel = isPt
    ? 'Nenhuma abertura ou encerramento cadastrado para este anime ainda.'
    : isEs
      ? 'Aún no hay aberturas ni cierres registrados para este anime.'
      : 'No openings or endings registered for this anime yet.';

  const loadingLabel = isPt
    ? 'Carregando aberturas e encerramentos…'
    : isEs
      ? 'Cargando openings y endings…'
      : 'Loading openings and endings…';

  const playHint = isPt ? 'Ouvir prévia' : isEs ? 'Escuchar vista previa' : 'Play preview';
  const pauseHint = isPt ? 'Pausar prévia' : isEs ? 'Pausar vista previa' : 'Pause preview';
  const subtitleNote = isPt
    ? 'Prévias oficiais apenas das aberturas e encerramentos deste anime'
    : isEs
      ? 'Vistas previas oficiales solo de los OPs y EDs de este anime'
      : 'Official previews strictly for this anime’s OPs & EDs';

  const hasAnyTrack = effectiveOpenings.length > 0 || effectiveEndings.length > 0;
  if (!hasAnyTrack && !embedded && !loadingMap) return null;

  function renderList(label: string, items: string[], kind: 'OP' | 'ED') {
    const prefix = kind === 'OP' ? 'op' : 'ed';
    return (
      <div className="rounded-2xl border border-line/15 bg-surface/80 p-4 backdrop-blur-sm">
        <h3 className="mb-2.5 font-display text-xs font-bold uppercase tracking-wider text-accent-hi">
          {label}
        </h3>
        <ul className="divide-y divide-line/10">
          {items.map((track, idx) => {
            const key = `${prefix}-${idx}`;
            const trackLabel = `${kind} ${idx + 1}`;
            const copied = copiedKey === key;
            const isCurrent = activeKey === key;
            const isMissing = missingKey === key || (loadedOnce && canResolve && !availableLabels.has(trackLabel));
            const isRowLoading = (loadingMap && !loadedOnce && isCurrent) || (buffering && isCurrent);
            return (
              <li
                key={key}
                className={`flex items-center justify-between gap-2.5 rounded-xl px-2 py-2.5 transition-colors ${
                  isCurrent ? 'bg-accent/12' : 'hover:bg-raised/45'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <span className="mt-0.5 shrink-0 font-mono text-[11px] font-bold tabular-nums text-muted">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="line-clamp-1 text-xs font-medium text-text/95">{track}</span>
                    {isMissing && (
                      <span className="mt-0.5 block text-[11px] text-muted">{unavailableLabel}</span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {canResolve && (
                    <button
                      type="button"
                      disabled={isMissing}
                      onClick={() => void handlePlayRow(key, kind, idx)}
                      aria-label={isCurrent && playing ? pauseHint : playHint}
                      title={isMissing ? unavailableLabel : isCurrent && playing ? pauseHint : playHint}
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi disabled:cursor-not-allowed disabled:opacity-35 ${
                        isCurrent
                          ? 'bg-accent text-white shadow-sm'
                          : 'text-accent-hi hover:bg-accent hover:text-white'
                      }`}
                    >
                      {isRowLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : isCurrent && playing ? (
                        <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current ps-0.5" aria-hidden="true" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => copyTrack(key, track)}
                    aria-label={copied ? t('themeCopied') : t('copyTheme')}
                    title={copied ? t('themeCopied') : t('copyTheme')}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <section className={`${embedded ? 'mt-0' : 'mt-10'} space-y-3`}>
      <audio
        ref={audioRef}
        preload="none"
        playsInline
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onPlaying={() => {
          setPlaying(true);
          setBuffering(false);
        }}
        onPause={() => setPlaying(false)}
        onWaiting={() => setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onError={() => {
          setPlaying(false);
          setBuffering(false);
          if (activeKey) setMissingKey(activeKey);
        }}
        className="hidden"
      />

      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line/15 pb-2.5">
        <div className="flex items-center gap-2">
          <Music2 className="h-5 w-5 text-accent-hi" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold tracking-tight text-text md:text-xl">
            {t('themesTitle')}
          </h2>
        </div>
        {canResolve && hasAnyTrack && (
          <p className="text-xs text-muted">{subtitleNote}</p>
        )}
      </div>

      {/* Inline OP/ED Mini Player (strictly current anime themes only) */}
      {activeTrack && (
        <div className="flex flex-col gap-3 rounded-2xl border border-accent-hi/35 bg-surface/90 p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.28)] backdrop-blur-md sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={toggleBarPlay}
              aria-label={playing ? pauseHint : playHint}
              className="loft-btn loft-btn-primary h-10 w-10 min-h-0 shrink-0 rounded-xl p-0"
            >
              {buffering ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : playing ? (
                <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4 fill-current ps-0.5" aria-hidden="true" />
              )}
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-sm font-bold text-text">
                <span className="me-1.5 font-mono text-xs text-accent-hi">{activeTrack.label}</span>
                {activeTrack.title}
              </p>
              <p className="truncate text-xs text-muted">{activeTrack.artist}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:w-[240px]">
            <span className="w-8 shrink-0 text-end font-mono text-[11px] tabular-nums text-muted">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 30}
              step={0.5}
              value={Math.min(currentTime, duration || 30)}
              onChange={(e) => {
                const next = Number(e.target.value);
                setCurrentTime(next);
                if (audioRef.current) audioRef.current.currentTime = next;
              }}
              aria-label="Seek"
              className="h-1.5 flex-1 cursor-pointer accent-[rgb(var(--c-accent))]"
            />
            <span className="w-8 shrink-0 font-mono text-[11px] tabular-nums text-muted">
              {formatTime(duration || 30)}
            </span>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setMuted((v) => !v)}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="loft-btn-icon h-9 w-9"
            >
              {muted || volume === 0 ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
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
              className="hidden h-1.5 w-16 cursor-pointer accent-[rgb(var(--c-accent))] md:block"
            />
            <button
              type="button"
              onClick={stopPlayback}
              aria-label={isPt ? 'Fechar prévia' : isEs ? 'Cerrar' : 'Close preview'}
              className="loft-btn-icon h-9 w-9"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {!hasAnyTrack ? (
        loadingMap || (canResolve && !loadedOnce) ? (
          <div className="rounded-2xl border border-line/15 bg-surface/65 p-5">
            <div className="mb-3 flex items-center gap-2 text-xs text-muted">
              <Loader2 className="h-4 w-4 animate-spin text-accent-hi" aria-hidden="true" />
              <span>{loadingLabel}</span>
            </div>
            <div className="space-y-2.5">
              <div className="h-10 rounded-xl skeleton" />
              <div className="h-10 rounded-xl skeleton" />
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-line/15 bg-surface/60 px-5 py-10 text-center text-sm text-muted">
            {emptyLabel}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {effectiveOpenings.length > 0 && renderList(t('openingsLabel'), effectiveOpenings, 'OP')}
          {effectiveEndings.length > 0 && renderList(t('endingsLabel'), effectiveEndings, 'ED')}
        </div>
      )}
    </section>
  );
}
