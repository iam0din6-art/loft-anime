'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Headphones,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Share2,
  Trophy,
  Volume2
} from 'lucide-react';
import { useLocale } from 'next-intl';

interface OpAnimeEntry {
  id: number;
  idMal: number;
  title: string;
}

interface JukeboxQuizTrack {
  id: string;
  title: string;
  artist: string;
  url: string;
  kind?: 'OP' | 'ED';
  label?: string;
}

interface PreparedRound {
  anime: OpAnimeEntry;
  track: JukeboxQuizTrack;
  poolTracks: JukeboxQuizTrack[];
  options: OpAnimeEntry[];
}

const OP_POOL: OpAnimeEntry[] = [
  { id: 20, idMal: 20, title: 'Naruto' },
  { id: 16498, idMal: 16498, title: 'Attack on Titan' },
  { id: 154587, idMal: 52991, title: 'Frieren: Beyond Journey’s End' },
  { id: 101922, idMal: 38000, title: 'Demon Slayer' },
  { id: 171018, idMal: 57334, title: 'DAN DA DAN' },
  { id: 127230, idMal: 44511, title: 'Chainsaw Man' },
  { id: 113415, idMal: 40748, title: 'JUJUTSU KAISEN' },
  { id: 151807, idMal: 52299, title: 'Solo Leveling' },
  { id: 21, idMal: 21, title: 'One Piece' },
  { id: 269, idMal: 269, title: 'Bleach' },
  { id: 1535, idMal: 1535, title: 'Death Note' },
  { id: 5114, idMal: 5114, title: 'Fullmetal Alchemist: Brotherhood' },
  { id: 140960, idMal: 50265, title: 'SPY x FAMILY' },
  { id: 101348, idMal: 37521, title: 'Vinland Saga' },
  { id: 21507, idMal: 32182, title: 'Mob Psycho 100' },
  { id: 9253, idMal: 9253, title: 'Steins;Gate' },
  { id: 20605, idMal: 22319, title: 'Tokyo Ghoul' },
  { id: 11061, idMal: 11061, title: 'Hunter x Hunter' },
  { id: 21459, idMal: 31964, title: 'My Hero Academia' },
  { id: 1, idMal: 1, title: 'Cowboy Bebop' },
  { id: 30, idMal: 30, title: 'Neon Genesis Evangelion' },
  { id: 150672, idMal: 52034, title: 'OSHI NO KO' },
  { id: 97940, idMal: 34572, title: 'Black Clover' },
  { id: 137822, idMal: 49596, title: 'BLUE LOCK' }
];

const STORAGE_KEY = 'loft_op_quiz_v1';
const CLIP_LIMIT_SECONDS = 10;

interface SavedStats {
  best: number;
  played: number;
  correct: number;
}

function readStats(): SavedStats {
  if (typeof window === 'undefined') return { best: 0, played: 0, correct: 0 };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { best: 0, played: 0, correct: 0 };
    const parsed = JSON.parse(raw) as Partial<SavedStats>;
    return {
      best: Number(parsed.best) || 0,
      played: Number(parsed.played) || 0,
      correct: Number(parsed.correct) || 0
    };
  } catch {
    return { best: 0, played: 0, correct: 0 };
  }
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickRandomTrack(tracks: JukeboxQuizTrack[], excludeUrl?: string): JukeboxQuizTrack {
  const filtered = excludeUrl ? tracks.filter((t) => t.url !== excludeUrl) : tracks;
  const source = filtered.length ? filtered : tracks;
  const ops = source.filter((t) => t.kind === 'OP');
  const pool = ops.length ? ops : source;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function OpQuizGame() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');

  const audioRef = useRef<HTMLAudioElement>(null);
  const modeRef = useRef<'clip10' | 'full'>('clip10');
  const trackCacheRef = useRef<Map<number, JukeboxQuizTrack[]>>(new Map());
  const usedIdsRef = useRef<Set<number>>(new Set());
  const nextRoundRef = useRef<PreparedRound | null>(null);
  const prefetchingRef = useRef<Promise<PreparedRound | null> | null>(null);
  const roundSeqRef = useRef(0);
  const loadedUrlRef = useRef('');
  const retriedUrlRef = useRef<Set<string>>(new Set());

  const [mode, setMode] = useState<'clip10' | 'full'>('clip10');
  const [loading, setLoading] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(30);
  const [target, setTarget] = useState<OpAnimeEntry | null>(null);
  const [track, setTrack] = useState<JukeboxQuizTrack | null>(null);
  const [currentPoolTracks, setCurrentPoolTracks] = useState<JukeboxQuizTrack[]>([]);
  const [options, setOptions] = useState<OpAnimeEntry[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const [stats, setStats] = useState<SavedStats>({ best: 0, played: 0, correct: 0 });
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [audioHint, setAudioHint] = useState('');

  useEffect(() => {
    modeRef.current = mode;
    // If user switches to full preview while paused at the 10s limit, let them continue seamlessly
    if (mode === 'full') {
      setAudioHint('');
    }
  }, [mode]);

  useEffect(() => {
    setStats(readStats());
    const audioEl = audioRef.current;
    return () => {
      if (audioEl) {
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
      }
    };
  }, []);

  const stopAudio = useCallback(() => {
    const el = audioRef.current;
    if (el) el.pause();
    setPlaying(false);
    setBuffering(false);
  }, []);

  const startPlayback = useCallback(
    (audioUrl?: string, restart = true) => {
      const el = audioRef.current;
      const src = audioUrl || loadedUrlRef.current || track?.url;
      if (!el || !src) return;

      setAutoplayBlocked(false);
      setAudioHint('');

      const needsSwap = loadedUrlRef.current !== src;
      if (needsSwap) {
        loadedUrlRef.current = src;
        el.src = src;
        el.load();
        setElapsed(0);
      } else if (restart || (modeRef.current === 'clip10' && el.currentTime >= CLIP_LIMIT_SECONDS - 0.15)) {
        try {
          el.currentTime = 0;
        } catch {
          /* ignore if metadata not ready yet */
        }
        setElapsed(0);
      }

      el.volume = 0.72;
      setBuffering(true);
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            setPlaying(true);
            setBuffering(false);
            setAutoplayBlocked(false);
          })
          .catch(() => {
            setPlaying(false);
            setBuffering(false);
            setAutoplayBlocked(true);
          });
      }
    },
    [track?.url]
  );

  const fetchAnimeTracks = useCallback(async (anime: OpAnimeEntry, fresh = false): Promise<JukeboxQuizTrack[]> => {
    if (!fresh) {
      const cached = trackCacheRef.current.get(anime.id);
      if (cached && cached.length) return cached;
    }
    const qs = new URLSearchParams({
      idMal: String(anime.idMal),
      id: String(anime.id),
      title: anime.title
    });
    if (fresh) qs.set('fresh', '1');
    const res = await fetch(`/api/v1/jukebox?${qs.toString()}`);
    if (!res.ok) return [];
    const json = (await res.json()) as { tracks?: JukeboxQuizTrack[] };
    const valid = (json.tracks || []).filter(
      (t) => (t.kind === 'OP' || t.kind === 'ED') && typeof t.url === 'string' && t.url.startsWith('https://')
    );
    if (valid.length) {
      trackCacheRef.current.set(anime.id, valid);
    }
    return valid;
  }, []);

  const prepareRound = useCallback(async (excludeId?: number): Promise<PreparedRound | null> => {
    if (usedIdsRef.current.size >= OP_POOL.length - 3) {
      usedIdsRef.current.clear();
    }
    const candidates = shuffle(OP_POOL.filter((a) => !usedIdsRef.current.has(a.id) && a.id !== excludeId));

    for (const candidate of candidates.slice(0, 6)) {
      try {
        const tracks = await fetchAnimeTracks(candidate);
        if (!tracks.length) continue;
        const chosenTrack = pickRandomTrack(tracks);
        const distractors = shuffle(OP_POOL.filter((a) => a.id !== candidate.id)).slice(0, 3);
        return {
          anime: candidate,
          track: chosenTrack,
          poolTracks: tracks,
          options: shuffle([candidate, ...distractors])
        };
      } catch {
        continue;
      }
    }
    return null;
  }, [fetchAnimeTracks]);

  const schedulePrefetch = useCallback(
    (excludeId?: number) => {
      if (nextRoundRef.current || prefetchingRef.current) return;
      const job = prepareRound(excludeId)
        .then((round) => {
          if (round) nextRoundRef.current = round;
          return round;
        })
        .finally(() => {
          prefetchingRef.current = null;
        });
      prefetchingRef.current = job;
    },
    [prepareRound]
  );

  const applyRound = useCallback(
    (round: PreparedRound) => {
      usedIdsRef.current.add(round.anime.id);
      setTarget(round.anime);
      setTrack(round.track);
      setCurrentPoolTracks(round.poolTracks);
      setOptions(round.options);
      setPicked(null);
      setElapsed(0);
      setDuration(30);
      setErrorMsg('');
      setAudioHint('');
      setAutoplayBlocked(false);
      setLoading(false);
      startPlayback(round.track.url, true);
      schedulePrefetch(round.anime.id);
    },
    [schedulePrefetch, startPlayback]
  );

  const loadRound = useCallback(async () => {
    const seq = ++roundSeqRef.current;
    stopAudio();
    setErrorMsg('');
    setAudioHint('');
    setAutoplayBlocked(false);
    setPicked(null);

    // If next round is already prefetched, apply & play SYNCHRONOUSLY inside click gesture!
    if (nextRoundRef.current) {
      const ready = nextRoundRef.current;
      nextRoundRef.current = null;
      applyRound(ready);
      return;
    }

    setLoading(true);
    const pending = prefetchingRef.current ?? prepareRound(target?.id);
    const round = await pending;
    if (seq !== roundSeqRef.current) return;

    if (nextRoundRef.current && nextRoundRef.current === round) {
      nextRoundRef.current = null;
    }

    if (!round) {
      setLoading(false);
      setErrorMsg(
        isPt
          ? 'Não foi possível carregar uma prévia agora. Tente novamente.'
          : isEs
            ? 'No se pudo cargar una vista previa ahora. Intenta de nuevo.'
            : 'Could not load a preview right now. Please try again.'
      );
      return;
    }

    applyRound(round);
  }, [applyRound, isEs, isPt, prepareRound, stopAudio, target?.id]);

  const handleAudioError = useCallback(async () => {
    setPlaying(false);
    setBuffering(false);
    if (!target || !track) return;

    // 1. Try another preview from the same anime first
    const alt = pickRandomTrack(currentPoolTracks, track.url);
    if (alt && alt.url !== track.url && !retriedUrlRef.current.has(alt.url)) {
      retriedUrlRef.current.add(alt.url);
      setTrack(alt);
      startPlayback(alt.url, true);
      return;
    }

    // 2. Refresh signed preview URLs once if expired
    const freshKey = `fresh:${target.id}`;
    if (!retriedUrlRef.current.has(freshKey)) {
      retriedUrlRef.current.add(freshKey);
      const freshTracks = await fetchAnimeTracks(target, true).catch(() => []);
      if (freshTracks.length) {
        const nextTrack = pickRandomTrack(freshTracks);
        setCurrentPoolTracks(freshTracks);
        setTrack(nextTrack);
        startPlayback(nextTrack.url, true);
        return;
      }
    }

    setAudioHint(
      isPt
        ? 'Essa prévia falhou no navegador. Clique em "Trocar música" para sortear outra.'
        : isEs
          ? 'Esta vista previa falló. Pulsa "Cambiar canción" para otra.'
          : 'This preview failed to load. Click "Next song" to skip.'
    );
  }, [currentPoolTracks, fetchAnimeTracks, isEs, isPt, startPlayback, target, track]);

  const handleTimeUpdate = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    const now = el.currentTime || 0;
    setElapsed(now);
    if (Number.isFinite(el.duration) && el.duration > 0) {
      setDuration(el.duration);
    }
    if (modeRef.current === 'clip10' && now >= CLIP_LIMIT_SECONDS) {
      el.pause();
      try {
        el.currentTime = CLIP_LIMIT_SECONDS;
      } catch {
        /* ignore */
      }
      setPlaying(false);
      setAudioHint(
        isPt
          ? 'Trecho de 10s concluído — toque em Play para ouvir de novo.'
          : isEs
            ? 'Clip de 10s terminado — pulsa Play para repetir.'
            : '10s clip finished — tap Play to replay.'
      );
    }
  }, [isEs, isPt]);

  const handleGuess = useCallback(
    (id: number) => {
      if (picked !== null || !target) return;
      setPicked(id);
      const isCorrect = id === target.id;
      const nextStreak = isCorrect ? streak + 1 : 0;
      const nextStats: SavedStats = {
        best: Math.max(stats.best, nextStreak),
        played: stats.played + 1,
        correct: stats.correct + (isCorrect ? 1 : 0)
      };
      setStreak(nextStreak);
      setStats(nextStats);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextStats));
      } catch {
        /* ignore */
      }
      schedulePrefetch(target.id);
    },
    [picked, schedulePrefetch, stats, streak, target]
  );

  // Keyboard shortcuts: Space (play/pause), 1-4 (guess), Enter (next round)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!target || loading) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (playing) stopAudio();
        else startPlayback(track?.url, false);
      } else if (picked === null && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
        const idx = Number(e.code.replace('Digit', '')) - 1;
        if (options[idx]) handleGuess(options[idx].id);
      } else if (picked !== null && e.code === 'Enter') {
        e.preventDefault();
        void loadRound();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleGuess, loadRound, loading, options, picked, playing, startPlayback, stopAudio, target, track?.url]);

  async function shareResult() {
    const text = isPt
      ? `Anime Loft · Adivinhe a OP!\nSequência atual: ${streak} · Recorde: ${stats.best}\nAcertos: ${stats.correct}/${stats.played}\nDesafio aberto em https://loft-anime.iam0din6.workers.dev/pt/play?tab=opquiz`
      : `Anime Loft · Guess the OP!\nStreak: ${streak} · Best: ${stats.best}\nScore: ${stats.correct}/${stats.played}\nPlay at https://loft-anime.iam0din6.workers.dev/en/play?tab=opquiz`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* ignore */
    }
  }

  const maxBar = mode === 'clip10' ? CLIP_LIMIT_SECONDS : Math.max(duration, 1);
  const progressPct = Math.min(100, Math.max(0, (elapsed / maxBar) * 100));

  return (
    <section className="space-y-5">
      <audio
        ref={audioRef}
        preload="auto"
        playsInline
        onPlaying={() => {
          setPlaying(true);
          setBuffering(false);
          setAutoplayBlocked(false);
        }}
        onWaiting={() => setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={() => {
          const el = audioRef.current;
          if (el && Number.isFinite(el.duration) && el.duration > 0) setDuration(el.duration);
        }}
        onEnded={() => {
          setPlaying(false);
          setBuffering(false);
        }}
        onPause={() => {
          setPlaying(false);
          setBuffering(false);
        }}
        onError={() => void handleAudioError()}
        className="hidden"
      />

      {/* Header & Scoreboard */}
      <div className="flex flex-col gap-4 rounded-2xl border border-line/15 bg-surface/85 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 font-display text-xl font-bold text-text">
            <Headphones className="h-5 w-5 text-accent-hi" aria-hidden="true" />
            <span>
              {isPt
                ? 'Adivinhe a Abertura (OP / ED)'
                : isEs
                  ? 'Adivina el Opening (OP / ED)'
                  : 'Guess the Opening (OP / ED)'}
            </span>
          </h2>
          <p className="mt-1 text-xs text-muted sm:text-sm">
            {isPt
              ? 'Ouça a prévia oficial do Jukebox e acerte qual é o anime. Desafie a galera no Discord!'
              : isEs
                ? 'Escucha la vista previa oficial y adivina el anime.'
                : 'Listen to an official Jukebox preview and guess the anime.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div>
            <span className="block text-[10px] uppercase tracking-wider text-muted">
              {isPt ? 'Sequência' : 'Streak'}
            </span>
            <strong className="font-mono text-lg font-bold text-text tabular-nums">{streak}</strong>
          </div>
          <div className="h-7 w-px bg-line/20" aria-hidden="true" />
          <div>
            <span className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted">
              <Trophy className="h-3 w-3 text-amber-400" aria-hidden="true" />
              {isPt ? 'Recorde' : 'Best'}
            </span>
            <strong className="font-mono text-lg font-bold text-amber-400 tabular-nums">{stats.best}</strong>
          </div>
          <div className="h-7 w-px bg-line/20" aria-hidden="true" />
          <div>
            <span className="block text-[10px] uppercase tracking-wider text-muted">
              {isPt ? 'Acertos' : 'Hits'}
            </span>
            <strong className="font-mono text-lg font-bold text-text tabular-nums">
              {stats.correct}/{stats.played}
            </strong>
          </div>
        </div>
      </div>

      {/* Mode toggle + Main stage */}
      <div className="rounded-2xl border border-line/15 bg-surface/85 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-line/15 bg-card p-0.5">
            <button
              type="button"
              onClick={() => {
                setMode('clip10');
                modeRef.current = 'clip10';
              }}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                mode === 'clip10' ? 'bg-accent text-white' : 'text-muted hover:text-text'
              }`}
            >
              {isPt ? 'Desafio · 10s' : 'Challenge · 10s'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('full');
                modeRef.current = 'full';
              }}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                mode === 'full' ? 'bg-accent text-white' : 'text-muted hover:text-text'
              }`}
            >
              {isPt ? 'Prévia completa' : 'Full preview'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => void shareResult()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line/20 bg-card px-3.5 text-xs font-semibold text-text transition-colors hover:border-accent-hi/60 hover:bg-raised"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Share2 className="h-3.5 w-3.5" />}
            <span>{copied ? (isPt ? 'Copiado!' : 'Copied!') : isPt ? 'Compartilhar' : 'Share'}</span>
          </button>
        </div>

        {!target && !loading && (
          <div className="py-10 text-center">
            <p className="mx-auto max-w-md text-sm text-muted">
              {isPt
                ? 'São 24 animes clássicos e atuais com prévias 100% oficiais de OP/ED.'
                : '24 classic & modern anime with 100% official OP/ED previews.'}
            </p>
            <button
              type="button"
              onClick={() => void loadRound()}
              className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-accent px-6 text-sm font-semibold text-white transition-colors hover:bg-accent-hi"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>{isPt ? 'Começar desafio' : isEs ? 'Empezar reto' : 'Start challenge'}</span>
            </button>
          </div>
        )}

        {loading && (
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-muted">
            <Loader2 className="h-6 w-6 animate-spin text-accent-hi" aria-hidden="true" />
            <span className="text-xs font-medium">
              {isPt ? 'Preparando música oficial…' : 'Loading official theme…'}
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="py-8 text-center">
            <p className="text-sm text-amber-400">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void loadRound()}
              className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-5 text-xs font-semibold text-white hover:bg-accent-hi"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{isPt ? 'Tentar novamente' : 'Try again'}</span>
            </button>
          </div>
        )}

        {target && track && !loading && (
          <div className="mt-6 space-y-5">
            {/* Audio Control Bar */}
            <div className="space-y-3 rounded-2xl border border-line/15 bg-card/80 p-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => (playing ? stopAudio() : startPlayback(track.url, false))}
                    aria-label={playing ? 'Pause' : 'Play'}
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent text-white transition-colors hover:bg-accent-hi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                  >
                    {buffering ? (
                      <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                    ) : playing ? (
                      <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="h-5 w-5 fill-current ps-0.5" aria-hidden="true" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-semibold text-text">
                      <Volume2
                        className={`h-4 w-4 shrink-0 ${playing ? 'text-accent-hi' : 'text-muted'}`}
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {picked === null
                          ? isPt
                            ? 'Qual anime tem esse tema?'
                            : 'Which anime is this theme from?'
                          : `${track.label || track.kind || 'OP'} · ${track.title}`}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {picked === null
                        ? autoplayBlocked
                          ? isPt
                            ? 'Prévia pronta! Toque em Play para ouvir.'
                            : isEs
                              ? 'Vista previa lista. Pulsa Play para escuchar.'
                              : 'Preview ready! Tap Play to listen.'
                          : audioHint
                            ? audioHint
                            : mode === 'clip10'
                              ? isPt
                                ? 'Trecho de 10 segundos · toque para repetir'
                                : '10-second clip · tap to replay'
                              : isPt
                                ? 'Prévia oficial completa · toque para repetir'
                                : 'Full official preview · tap to replay'
                        : `${track.artist} — ${target.title}`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {picked === null && (
                    <button
                      type="button"
                      onClick={() => void loadRound()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-3.5 text-xs font-semibold text-muted transition-colors hover:border-accent-hi/50 hover:text-text"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isPt ? 'Trocar música' : isEs ? 'Cambiar' : 'Skip'}</span>
                    </button>
                  )}
                  {picked !== null && (
                    <button
                      type="button"
                      onClick={() => void loadRound()}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-5 text-xs font-semibold text-white hover:bg-accent-hi"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isPt ? 'Próxima música' : 'Next song'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Playback progress */}
              <div className="flex items-center gap-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line/15">
                  <div
                    className="h-full rounded-full bg-accent-hi transition-[width] duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="shrink-0 font-mono text-[11px] text-muted tabular-nums">
                  {Math.min(elapsed, maxBar).toFixed(1)}s / {maxBar.toFixed(0)}s
                </span>
              </div>
            </div>

            {/* 4 Options */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              {options.map((opt, idx) => {
                const isAnswer = opt.id === target.id;
                const isPicked = picked === opt.id;
                let cls = 'border-line/20 bg-card/85 text-text hover:border-accent-hi/70 hover:bg-raised';
                if (picked !== null) {
                  if (isAnswer) {
                    cls = 'border-emerald-400 bg-emerald-500/15 text-emerald-200';
                  } else if (isPicked) {
                    cls = 'border-red-400 bg-red-500/15 text-red-200';
                  } else {
                    cls = 'border-line/10 bg-card/40 text-muted opacity-70';
                  }
                }
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={picked !== null}
                    onClick={() => handleGuess(opt.id)}
                    className={`flex min-h-[56px] items-center gap-3 rounded-xl border px-4 py-3 text-start text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi ${cls}`}
                  >
                    <span className="font-mono text-xs text-muted">{idx + 1}.</span>
                    <span>{opt.title}</span>
                  </button>
                );
              })}
            </div>

            {picked !== null && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/10 pt-3 text-xs">
                <span className={picked === target.id ? 'font-semibold text-emerald-400' : 'font-semibold text-red-400'}>
                  {picked === target.id
                    ? isPt
                      ? 'Acertou em cheio!'
                      : 'Spot on!'
                    : isPt
                      ? `Era ${target.title}!`
                      : `It was ${target.title}!`}
                </span>
                <button
                  type="button"
                  onClick={() => void shareResult()}
                  className="inline-flex items-center gap-1.5 font-medium text-accent-hi hover:underline"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {copied ? (isPt ? 'Copiado para o Discord!' : 'Copied!') : isPt ? 'Copiar pro Discord' : 'Copy for Discord'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
