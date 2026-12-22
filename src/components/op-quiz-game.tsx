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
  title: string;
  query: string;
}

interface JukeboxQuizTrack {
  id: string;
  title: string;
  artist: string;
  url: string;
  kind?: 'OP' | 'ED';
  label?: string;
}

const OP_POOL: OpAnimeEntry[] = [
  { id: 20, title: 'Naruto', query: 'Naruto' },
  { id: 16498, title: 'Attack on Titan', query: 'Attack on Titan' },
  { id: 154587, title: 'Frieren: Beyond Journey’s End', query: 'Frieren' },
  { id: 101922, title: 'Demon Slayer', query: 'Demon Slayer' },
  { id: 171018, title: 'DAN DA DAN', query: 'Dandadan' },
  { id: 127230, title: 'Chainsaw Man', query: 'Chainsaw Man' },
  { id: 113415, title: 'JUJUTSU KAISEN', query: 'Jujutsu Kaisen' },
  { id: 151807, title: 'Solo Leveling', query: 'Solo Leveling' },
  { id: 21, title: 'One Piece', query: 'One Piece' },
  { id: 269, title: 'Bleach', query: 'Bleach' },
  { id: 1535, title: 'Death Note', query: 'Death Note' },
  { id: 5114, title: 'Fullmetal Alchemist: Brotherhood', query: 'Fullmetal Alchemist Brotherhood' },
  { id: 140960, title: 'SPY x FAMILY', query: 'Spy x Family' },
  { id: 101348, title: 'Vinland Saga', query: 'Vinland Saga' },
  { id: 21507, title: 'Mob Psycho 100', query: 'Mob Psycho 100' },
  { id: 9253, title: 'Steins;Gate', query: 'Steins Gate' },
  { id: 20605, title: 'Tokyo Ghoul', query: 'Tokyo Ghoul' },
  { id: 11061, title: 'Hunter x Hunter', query: 'Hunter x Hunter' },
  { id: 21459, title: 'My Hero Academia', query: 'My Hero Academia' },
  { id: 1, title: 'Cowboy Bebop', query: 'Cowboy Bebop' },
  { id: 30, title: 'Neon Genesis Evangelion', query: 'Neon Genesis Evangelion' },
  { id: 150672, title: 'OSHI NO KO', query: 'Oshi no Ko' },
  { id: 97940, title: 'Black Clover', query: 'Black Clover' },
  { id: 137822, title: 'BLUE LOCK', query: 'Blue Lock' }
];

const STORAGE_KEY = 'loft_op_quiz_v1';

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

export function OpQuizGame() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');

  const audioRef = useRef<HTMLAudioElement>(null);
  const clipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trackCacheRef = useRef<Map<number, JukeboxQuizTrack>>(new Map());
  const usedIdsRef = useRef<Set<number>>(new Set());

  const [mode, setMode] = useState<'clip10' | 'full'>('clip10');
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [target, setTarget] = useState<OpAnimeEntry | null>(null);
  const [track, setTrack] = useState<JukeboxQuizTrack | null>(null);
  const [options, setOptions] = useState<OpAnimeEntry[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const [stats, setStats] = useState<SavedStats>({ best: 0, played: 0, correct: 0 });
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setStats(readStats());
    const audioEl = audioRef.current;
    return () => {
      if (clipTimerRef.current) clearTimeout(clipTimerRef.current);
      if (audioEl) audioEl.pause();
    };
  }, []);

  const stopAudio = useCallback(() => {
    if (clipTimerRef.current) {
      clearTimeout(clipTimerRef.current);
      clipTimerRef.current = null;
    }
    const el = audioRef.current;
    if (el) el.pause();
    setPlaying(false);
  }, []);

  const playCurrent = useCallback(
    (audioUrl?: string) => {
      const el = audioRef.current;
      const src = audioUrl || track?.url;
      if (!el || !src) return;
      if (clipTimerRef.current) {
        clearTimeout(clipTimerRef.current);
        clipTimerRef.current = null;
      }
      if (el.src !== src) el.src = src;
      el.currentTime = 0;
      el.volume = 0.72;
      el.play()
        .then(() => {
          setPlaying(true);
          if (mode === 'clip10') {
            clipTimerRef.current = setTimeout(() => {
              el.pause();
              setPlaying(false);
            }, 10000);
          }
        })
        .catch(() => {
          setPlaying(false);
        });
    },
    [mode, track?.url]
  );

  const loadRound = useCallback(async () => {
    stopAudio();
    setLoading(true);
    setErrorMsg('');
    setPicked(null);

    if (usedIdsRef.current.size >= OP_POOL.length - 2) {
      usedIdsRef.current.clear();
    }
    const pool = shuffle(OP_POOL.filter((a) => !usedIdsRef.current.has(a.id)));

    let chosenAnime: OpAnimeEntry | null = null;
    let chosenTrack: JukeboxQuizTrack | null = null;

    for (const candidate of pool.slice(0, 5)) {
      const cached = trackCacheRef.current.get(candidate.id);
      if (cached) {
        chosenAnime = candidate;
        chosenTrack = cached;
        break;
      }
      try {
        const res = await fetch(`/api/v1/jukebox?q=${encodeURIComponent(candidate.query)}`);
        if (!res.ok) continue;
        const json = (await res.json()) as { tracks?: JukeboxQuizTrack[] };
        const ops = (json.tracks || []).filter((t) => t.kind === 'OP' || t.kind === 'ED');
        if (!ops.length) continue;
        const preferred = ops.filter((t) => t.kind === 'OP');
        const pickFrom = preferred.length ? preferred : ops;
        const pickedTrack = pickFrom[Math.floor(Math.random() * pickFrom.length)];
        trackCacheRef.current.set(candidate.id, pickedTrack);
        chosenAnime = candidate;
        chosenTrack = pickedTrack;
        break;
      } catch {
        continue;
      }
    }

    if (!chosenAnime || !chosenTrack) {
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

    usedIdsRef.current.add(chosenAnime.id);
    const distractors = shuffle(OP_POOL.filter((a) => a.id !== chosenAnime!.id)).slice(0, 3);
    setTarget(chosenAnime);
    setTrack(chosenTrack);
    setOptions(shuffle([chosenAnime, ...distractors]));
    setLoading(false);
    playCurrent(chosenTrack.url);
  }, [isEs, isPt, playCurrent, stopAudio]);

  function handleGuess(id: number) {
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
  }

  async function shareResult() {
    const text = isPt
      ? `🎧 Anime Loft · Adivinhe a OP!\nSequência atual: ${streak} · Recorde: ${stats.best}\nAcertos: ${stats.correct}/${stats.played}\nDesafio aberto em https://loft-anime.iam0din6.workers.dev/pt/play`
      : `🎧 Anime Loft · Guess the OP!\nStreak: ${streak} · Best: ${stats.best}\nScore: ${stats.correct}/${stats.played}\nPlay at https://loft-anime.iam0din6.workers.dev/en/play`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* ignore */
    }
  }

  return (
    <section className="space-y-5">
      <audio
        ref={audioRef}
        preload="none"
        onEnded={() => setPlaying(false)}
        onPause={() => setPlaying(false)}
        className="hidden"
      />

      {/* Header & Scoreboard */}
      <div className="flex flex-col gap-4 rounded-2xl border border-line/15 bg-surface/85 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 font-display text-xl font-bold text-text">
            <Headphones className="h-5 w-5 text-accent-hi" aria-hidden="true" />
            <span>{isPt ? 'Adivinhe a Abertura (OP / ED)' : isEs ? 'Adivina el Opening (OP / ED)' : 'Guess the Opening (OP / ED)'}</span>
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
              onClick={() => setMode('clip10')}
              className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                mode === 'clip10' ? 'bg-accent text-white' : 'text-muted hover:text-text'
              }`}
            >
              {isPt ? 'Desafio · 10s' : 'Challenge · 10s'}
            </button>
            <button
              type="button"
              onClick={() => setMode('full')}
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
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line/15 bg-card/80 p-4">
              <div className="flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => (playing ? stopAudio() : playCurrent())}
                  aria-label={playing ? 'Pause' : 'Play'}
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent text-white transition-colors hover:bg-accent-hi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                >
                  {playing ? (
                    <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="h-5 w-5 fill-current ps-0.5" aria-hidden="true" />
                  )}
                </button>
                <div>
                  <p className="flex items-center gap-2 text-sm font-semibold text-text">
                    <Volume2 className={`h-4 w-4 ${playing ? 'text-accent-hi' : 'text-muted'}`} aria-hidden="true" />
                    <span>
                      {picked === null
                        ? isPt
                          ? 'Qual anime tem esse tema?'
                          : 'Which anime is this theme from?'
                        : `${track.label || 'OP'} · ${track.title}`}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {picked === null
                      ? mode === 'clip10'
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

            {/* 4 Options */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              {options.map((opt) => {
                const isAnswer = opt.id === target.id;
                const isPicked = picked === opt.id;
                let cls =
                  'border-line/20 bg-card/85 text-text hover:border-accent-hi/70 hover:bg-raised';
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
                    className={`min-h-[56px] rounded-xl border px-4 py-3 text-start text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi ${cls}`}
                  >
                    {opt.title}
                  </button>
                );
              })}
            </div>

            {picked !== null && (
              <div className="flex items-center justify-between gap-3 border-t border-line/10 pt-3 text-xs">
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
                  <span>{copied ? (isPt ? 'Copiado para o Discord!' : 'Copied!') : isPt ? 'Copiar pro Discord' : 'Copy for Discord'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
