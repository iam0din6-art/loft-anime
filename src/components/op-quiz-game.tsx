'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Eye,
  Headphones,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Share2,
  Trophy,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { OP_QUIZ_POOL, type OpQuizCategory, type OpQuizEntry } from '@/lib/op-quiz-pool';
import { CoverImage } from './cover-image';

interface JukeboxQuizTrack {
  id: string;
  title: string;
  artist: string;
  url: string;
  kind?: 'OP' | 'ED';
  label?: string;
}

interface PreparedRound {
  anime: OpQuizEntry;
  track: JukeboxQuizTrack;
  poolTracks: JukeboxQuizTrack[];
  options: OpQuizEntry[];
}

type ClipMode = 'clip10' | 'clip20' | 'full';

interface SavedQuizState {
  best: number;
  played: number;
  correct: number;
  recentAnimeIds: number[];
  recentDistractorIds: number[];
  recentTrackByAnime: Record<string, string>;
  sfxMuted: boolean;
}

const STORAGE_KEY = 'loft_op_quiz_v2';
const MAX_RECENT_ANIME = 45;
const MAX_RECENT_DISTRACTORS = 20;
const ANILIST_URL = 'https://graphql.anilist.co';

const CATEGORY_OPTIONS: {
  id: OpQuizCategory;
  pt: string;
  es: string;
  en: string;
}[] = [
  { id: 'all', pt: 'Todos', es: 'Todos', en: 'All' },
  { id: 'action', pt: 'Ação', es: 'Acción', en: 'Action' },
  { id: 'romance', pt: 'Romance', es: 'Romance', en: 'Romance' },
  { id: 'comedy', pt: 'Comédia', es: 'Comedia', en: 'Comedy' },
  { id: 'scifi', pt: 'Sci-Fi', es: 'Sci-Fi', en: 'Sci-Fi' },
  { id: 'fantasy', pt: 'Fantasia', es: 'Fantasía', en: 'Fantasy' },
  { id: 'sports', pt: 'Esportes', es: 'Deportes', en: 'Sports' },
  { id: 'classic', pt: 'Clássicos', es: 'Clásicos', en: 'Classics' },
  { id: 'modern', pt: 'Atuais', es: 'Actuales', en: 'Modern' }
];

const DEFAULT_STATE: SavedQuizState = {
  best: 0,
  played: 0,
  correct: 0,
  recentAnimeIds: [],
  recentDistractorIds: [],
  recentTrackByAnime: {},
  sfxMuted: false
};

function readQuizState(): SavedQuizState {
  if (typeof window === 'undefined') return DEFAULT_STATE;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedQuizState>;
      return {
        best: Number(parsed.best) || 0,
        played: Number(parsed.played) || 0,
        correct: Number(parsed.correct) || 0,
        recentAnimeIds: Array.isArray(parsed.recentAnimeIds)
          ? parsed.recentAnimeIds.filter((n): n is number => Number.isFinite(n)).slice(-MAX_RECENT_ANIME)
          : [],
        recentDistractorIds: Array.isArray(parsed.recentDistractorIds)
          ? parsed.recentDistractorIds.filter((n): n is number => Number.isFinite(n)).slice(-MAX_RECENT_DISTRACTORS)
          : [],
        recentTrackByAnime:
          parsed.recentTrackByAnime && typeof parsed.recentTrackByAnime === 'object'
            ? parsed.recentTrackByAnime
            : {},
        sfxMuted: Boolean(parsed.sfxMuted)
      };
    }
    // Migrate basic stats from v1 if present
    const legacy = localStorage.getItem('loft_op_quiz_v1');
    if (legacy) {
      const parsed = JSON.parse(legacy) as { best?: number; played?: number; correct?: number };
      return {
        ...DEFAULT_STATE,
        best: Number(parsed.best) || 0,
        played: Number(parsed.played) || 0,
        correct: Number(parsed.correct) || 0
      };
    }
  } catch {
    /* ignore storage errors */
  }
  return DEFAULT_STATE;
}

function writeQuizState(state: SavedQuizState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore quota errors */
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
  // Slightly prefer OPs while still mixing in EDs so tracks stay fresh
  const ops = source.filter((t) => t.kind === 'OP');
  const useOps = ops.length > 0 && Math.random() < 0.72;
  const pool = useOps ? ops : source;
  return pool[Math.floor(Math.random() * pool.length)];
}

function playFeedbackTone(kind: 'correct' | 'wrong', muted: boolean) {
  if (muted || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'correct') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.16);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.3);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(165, now + 0.18);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.075, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.25);
    }

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 450);
  } catch {
    /* ignore Web Audio restrictions */
  }
}

function normalizeStem(title: string): string {
  return title
    .toLowerCase()
    .split(/[:–—-]/)[0]
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function pickSmartDistractors(
  target: OpQuizEntry,
  allEntries: OpQuizEntry[],
  recentDistractorIds: number[],
  excludeCurrentIds: Set<number>
): OpQuizEntry[] {
  const recentSet = new Set(recentDistractorIds);
  const targetStem = normalizeStem(target.title);

  const eligible = allEntries.filter((entry) => {
    if (entry.id === target.id || excludeCurrentIds.has(entry.id)) return false;
    const stem = normalizeStem(entry.title);
    if (stem.length >= 4 && stem === targetStem) return false;
    return true;
  });

  // Prefer fresh distractors (not shown in the last several rounds)
  const freshPool = eligible.filter((e) => !recentSet.has(e.id));
  const pool = freshPool.length >= 6 ? freshPool : eligible;

  // Mix same category / similar era for fair challenge + avoid repetitive mega-hits
  const sameCategory = shuffle(pool.filter((e) => e.category === target.category));
  const sameEra = shuffle(
    pool.filter((e) => e.category !== target.category && Math.abs(e.year - target.year) <= 7)
  );
  const rest = shuffle(
    pool.filter((e) => e.category !== target.category && Math.abs(e.year - target.year) > 7)
  );

  const picked: OpQuizEntry[] = [];
  const usedIds = new Set<number>([target.id]);
  const usedStems = new Set<string>([targetStem]);

  const tryAdd = (candidate: OpQuizEntry) => {
    if (picked.length >= 3 || usedIds.has(candidate.id)) return;
    const st = normalizeStem(candidate.title);
    if (st.length >= 4 && usedStems.has(st)) return;
    usedIds.add(candidate.id);
    if (st.length >= 4) usedStems.add(st);
    picked.push(candidate);
  };

  for (const c of sameCategory.slice(0, 2)) tryAdd(c);
  for (const c of sameEra.slice(0, 2)) tryAdd(c);
  for (const c of shuffle([...sameCategory, ...sameEra, ...rest])) tryAdd(c);

  return picked.slice(0, 3);
}

function classifyDynamicCategory(genres: string[], year: number): Exclude<OpQuizCategory, 'all'> {
  if (year < 2010) return 'classic';
  if (genres.includes('Sports')) return 'sports';
  if (genres.includes('Romance')) return 'romance';
  if (genres.includes('Sci-Fi') || genres.includes('Psychological')) return 'scifi';
  if (genres.includes('Fantasy')) return 'fantasy';
  if (genres.includes('Comedy')) return 'comedy';
  if (year >= 2022) return 'modern';
  return 'action';
}

export function OpQuizGame() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');

  const audioRef = useRef<HTMLAudioElement>(null);
  const modeRef = useRef<ClipMode>('clip10');
  const categoryRef = useRef<OpQuizCategory>('all');
  const poolRef = useRef<OpQuizEntry[]>(OP_QUIZ_POOL);
  const trackCacheRef = useRef<Map<number, JukeboxQuizTrack[]>>(new Map());
  const stateRef = useRef<SavedQuizState>(DEFAULT_STATE);
  const nextRoundRef = useRef<PreparedRound | null>(null);
  const prefetchingRef = useRef<Promise<PreparedRound | null> | null>(null);
  const roundSeqRef = useRef(0);
  const loadedUrlRef = useRef('');
  const retriedUrlRef = useRef<Set<string>>(new Set());

  const [pool, setPool] = useState<OpQuizEntry[]>(OP_QUIZ_POOL);
  const [category, setCategory] = useState<OpQuizCategory>('all');
  const [mode, setMode] = useState<ClipMode>('clip10');
  const [loading, setLoading] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(30);
  const [target, setTarget] = useState<OpQuizEntry | null>(null);
  const [track, setTrack] = useState<JukeboxQuizTrack | null>(null);
  const [currentPoolTracks, setCurrentPoolTracks] = useState<JukeboxQuizTrack[]>([]);
  const [options, setOptions] = useState<OpQuizEntry[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [hintShown, setHintShown] = useState(false);
  const [streak, setStreak] = useState(0);
  const [savedState, setSavedState] = useState<SavedQuizState>(DEFAULT_STATE);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [audioHint, setAudioHint] = useState('');

  const clipLimit = mode === 'clip10' ? 10 : mode === 'clip20' ? 20 : 999;

  useEffect(() => {
    modeRef.current = mode;
    if (mode === 'full') setAudioHint('');
  }, [mode]);

  useEffect(() => {
    categoryRef.current = category;
    // Clear prefetched round when category changes so next song strictly matches
    nextRoundRef.current = null;
  }, [category]);

  useEffect(() => {
    const loaded = readQuizState();
    stateRef.current = loaded;
    setSavedState(loaded);

    // Silently expand the pool with fresh random top/popular TV anime from AniList
    let cancelled = false;
    const randomPage = Math.floor(Math.random() * 8) + 2;
    fetch(ANILIST_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query: `query($page: Int) {
          Page(page: $page, perPage: 30) {
            media(type: ANIME, format: TV, isAdult: false, sort: [POPULARITY_DESC], status_in: [FINISHED, RELEASING]) {
              id idMal seasonYear genres title { english romaji }
            }
          }
        }`,
        variables: { page: randomPage }
      })
    })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          json: {
            data?: {
              Page?: {
                media?: Array<{
                  id?: number;
                  idMal?: number | null;
                  seasonYear?: number | null;
                  genres?: string[];
                  title?: { english?: string | null; romaji?: string | null };
                }>;
              };
            };
          } | null
        ) => {
          if (cancelled || !json?.data?.Page?.media) return;
          const existingIds = new Set(OP_QUIZ_POOL.map((i) => i.id));
          const existingStems = new Set(OP_QUIZ_POOL.map((i) => normalizeStem(i.title)));
          const additions: OpQuizEntry[] = [];
          for (const m of json.data.Page.media) {
            if (!m.id || !m.idMal || !m.seasonYear || m.seasonYear > 2025) continue;
            if (existingIds.has(m.id)) continue;
            const title = (m.title?.english || m.title?.romaji || '').replace(/'/g, '’').trim();
            if (!title || title.length > 48) continue;
            if (/\b(season\s*[2-9]|part\s*[2-9]|final season|2nd|3rd|4th|cour\s*2|ii|iii|iv|after story|movie)\b/i.test(title)) {
              continue;
            }
            const stem = normalizeStem(title);
            if (stem.length >= 4 && existingStems.has(stem)) continue;
            existingIds.add(m.id);
            if (stem.length >= 4) existingStems.add(stem);
            const genres = (m.genres || []).slice(0, 2);
            additions.push({
              id: m.id,
              idMal: m.idMal,
              title,
              year: m.seasonYear,
              genres,
              category: classifyDynamicCategory(m.genres || [], m.seasonYear)
            });
          }
          if (additions.length > 0) {
            const merged = [...OP_QUIZ_POOL, ...additions];
            poolRef.current = merged;
            setPool(merged);
          }
        }
      )
      .catch(() => {
        /* static 112-item pool already loaded */
      });

    const audioEl = audioRef.current;
    return () => {
      cancelled = true;
      if (audioEl) {
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
      }
    };
  }, []);

  const persistState = useCallback((next: SavedQuizState) => {
    stateRef.current = next;
    setSavedState(next);
    writeQuizState(next);
  }, []);

  const filteredPool = useMemo(() => {
    if (category === 'all') return pool;
    if (category === 'classic') return pool.filter((a) => a.category === 'classic' || a.year < 2010);
    if (category === 'modern') return pool.filter((a) => a.category === 'modern' || a.year >= 2021);
    return pool.filter((a) => a.category === category || a.genres.some((g) => g.toLowerCase() === category));
  }, [category, pool]);

  const unseenCount = useMemo(() => {
    const recentSet = new Set(savedState.recentAnimeIds);
    return filteredPool.filter((a) => !recentSet.has(a.id)).length;
  }, [filteredPool, savedState.recentAnimeIds]);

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

      // Never overlap with the Lo-Fi reading radio
      window.dispatchEvent(new Event('loft:pause-radio'));

      setAutoplayBlocked(false);
      setAudioHint('');

      const activeLimit = modeRef.current === 'clip10' ? 10 : modeRef.current === 'clip20' ? 20 : 999;
      const needsSwap = loadedUrlRef.current !== src;
      if (needsSwap) {
        loadedUrlRef.current = src;
        el.src = src;
        el.load();
        setElapsed(0);
      } else if (restart || (activeLimit < 900 && el.currentTime >= activeLimit - 0.15)) {
        try {
          el.currentTime = 0;
        } catch {
          /* ignore if metadata not ready */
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

  const fetchAnimeTracks = useCallback(async (anime: OpQuizEntry, fresh = false): Promise<JukeboxQuizTrack[]> => {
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

  const prepareRound = useCallback(
    async (excludeId?: number, forcedCategory?: OpQuizCategory): Promise<PreparedRound | null> => {
      const allEntries = poolRef.current;
      const activeCat = forcedCategory ?? categoryRef.current;
      let scoped = allEntries;
      if (activeCat === 'classic') {
        scoped = allEntries.filter((a) => a.category === 'classic' || a.year < 2010);
      } else if (activeCat === 'modern') {
        scoped = allEntries.filter((a) => a.category === 'modern' || a.year >= 2021);
      } else if (activeCat !== 'all') {
        scoped = allEntries.filter(
          (a) => a.category === activeCat || a.genres.some((g) => g.toLowerCase() === activeCat)
        );
      }
      if (scoped.length < 4) scoped = allEntries;

      const currentState = stateRef.current;
      const recentSet = new Set(currentState.recentAnimeIds);
      let freshCandidates = scoped.filter((a) => !recentSet.has(a.id) && a.id !== excludeId);

      // If every anime in this category has been played recently, prefer the least-recently played half
      if (freshCandidates.length < 3) {
        const recentIndex = new Map<number, number>();
        currentState.recentAnimeIds.forEach((id, idx) => recentIndex.set(id, idx));
        const ordered = [...scoped]
          .filter((a) => a.id !== excludeId)
          .sort((a, b) => (recentIndex.get(a.id) ?? -1) - (recentIndex.get(b.id) ?? -1));
        freshCandidates = shuffle(ordered.slice(0, Math.max(8, Math.ceil(ordered.length / 2))));
      } else {
        freshCandidates = shuffle(freshCandidates);
      }

      for (const candidate of freshCandidates.slice(0, 7)) {
        try {
          const tracks = await fetchAnimeTracks(candidate);
          if (!tracks.length) continue;
          const lastUrl = currentState.recentTrackByAnime[String(candidate.id)];
          const chosenTrack = pickRandomTrack(tracks, lastUrl);
          const distractors = pickSmartDistractors(
            candidate,
            allEntries,
            currentState.recentDistractorIds,
            new Set(excludeId ? [excludeId] : [])
          );
          if (distractors.length < 3) continue;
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
    },
    [fetchAnimeTracks]
  );

  const schedulePrefetch = useCallback(
    (excludeId?: number, forcedCategory?: OpQuizCategory) => {
      if (nextRoundRef.current || prefetchingRef.current) return;
      const job = prepareRound(excludeId, forcedCategory)
        .then((round) => {
          if (round && (forcedCategory ?? categoryRef.current) === categoryRef.current) {
            nextRoundRef.current = round;
          }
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
      // Persist anti-repeat history immediately so reloading/skipping never replays the same anime or distractors
      const prev = stateRef.current;
      const distractorIds = round.options.filter((o) => o.id !== round.anime.id).map((o) => o.id);
      const nextRecentAnime = [...prev.recentAnimeIds.filter((id) => id !== round.anime.id), round.anime.id].slice(
        -MAX_RECENT_ANIME
      );
      const nextRecentDistractors = [
        ...prev.recentDistractorIds.filter((id) => !distractorIds.includes(id)),
        ...distractorIds
      ].slice(-MAX_RECENT_DISTRACTORS);
      const nextTrackMap = { ...prev.recentTrackByAnime, [String(round.anime.id)]: round.track.url };
      persistState({
        ...prev,
        recentAnimeIds: nextRecentAnime,
        recentDistractorIds: nextRecentDistractors,
        recentTrackByAnime: nextTrackMap
      });

      setTarget(round.anime);
      setTrack(round.track);
      setCurrentPoolTracks(round.poolTracks);
      setOptions(round.options);
      setPicked(null);
      setHintShown(false);
      setElapsed(0);
      setDuration(30);
      setErrorMsg('');
      setAudioHint('');
      setAutoplayBlocked(false);
      setLoading(false);
      startPlayback(round.track.url, true);
      schedulePrefetch(round.anime.id);
    },
    [persistState, schedulePrefetch, startPlayback]
  );

  const loadRound = useCallback(
    async (forcedCategory?: OpQuizCategory) => {
      const seq = ++roundSeqRef.current;
      stopAudio();
      setErrorMsg('');
      setAudioHint('');
      setAutoplayBlocked(false);
      setPicked(null);
      setHintShown(false);

      if (!forcedCategory && nextRoundRef.current) {
        const ready = nextRoundRef.current;
        nextRoundRef.current = null;
        applyRound(ready);
        return;
      }

      if (forcedCategory) {
        nextRoundRef.current = null;
      }

      setLoading(true);
      const round = await prepareRound(target?.id, forcedCategory);
      if (seq !== roundSeqRef.current) return;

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
    },
    [applyRound, isEs, isPt, prepareRound, stopAudio, target?.id]
  );

  const handleCategoryChange = useCallback(
    (nextCat: OpQuizCategory) => {
      if (nextCat === category) return;
      categoryRef.current = nextCat;
      setCategory(nextCat);
      nextRoundRef.current = null;
      if (target) {
        void loadRound(nextCat);
      }
    },
    [category, loadRound, target]
  );

  const handleAudioError = useCallback(async () => {
    setPlaying(false);
    setBuffering(false);
    if (!target || !track) return;

    const alt = pickRandomTrack(currentPoolTracks, track.url);
    if (alt && alt.url !== track.url && !retriedUrlRef.current.has(alt.url)) {
      retriedUrlRef.current.add(alt.url);
      setTrack(alt);
      startPlayback(alt.url, true);
      return;
    }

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
        ? 'Essa prévia falhou no navegador. Clique em "Pular" para sortear outra.'
        : isEs
          ? 'Esta vista previa falló. Pulsa "Saltar" para otra.'
          : 'This preview failed to load. Click "Skip" to draw another.'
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
    const activeLimit = modeRef.current === 'clip10' ? 10 : modeRef.current === 'clip20' ? 20 : 999;
    if (activeLimit < 900 && now >= activeLimit) {
      el.pause();
      try {
        el.currentTime = activeLimit;
      } catch {
        /* ignore */
      }
      setPlaying(false);
      setAudioHint(
        isPt
          ? `Trecho de ${activeLimit}s concluído — toque em Play para ouvir de novo.`
          : isEs
            ? `Clip de ${activeLimit}s terminado — pulsa Play para repetir.`
            : `${activeLimit}s clip finished — tap Play to replay.`
      );
    }
  }, [isEs, isPt]);

  const handleGuess = useCallback(
    (id: number) => {
      if (picked !== null || !target) return;
      setPicked(id);
      const isCorrect = id === target.id;
      const nextStreak = isCorrect ? streak + 1 : 0;
      const prev = stateRef.current;
      playFeedbackTone(isCorrect ? 'correct' : 'wrong', prev.sfxMuted);
      setStreak(nextStreak);
      persistState({
        ...prev,
        best: Math.max(prev.best, nextStreak),
        played: prev.played + 1,
        correct: prev.correct + (isCorrect ? 1 : 0)
      });
      schedulePrefetch(target.id);
    },
    [persistState, picked, schedulePrefetch, streak, target]
  );

  const resetHistory = useCallback(() => {
    const prev = stateRef.current;
    persistState({
      ...prev,
      recentAnimeIds: [],
      recentDistractorIds: []
    });
    nextRoundRef.current = null;
  }, [persistState]);

  const toggleSfx = useCallback(() => {
    const prev = stateRef.current;
    persistState({ ...prev, sfxMuted: !prev.sfxMuted });
  }, [persistState]);

  // Keyboard shortcuts: Space (play/pause), 1-4 (guess), H (hint), Enter (next round)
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
      } else if (picked === null && e.key.toLowerCase() === 'h') {
        setHintShown(true);
      } else if (picked !== null && e.code === 'Enter') {
        e.preventDefault();
        void loadRound();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleGuess, loadRound, loading, options, picked, playing, startPlayback, stopAudio, target, track?.url]);

  async function shareResult() {
    const acc = savedState.played > 0 ? Math.round((savedState.correct / savedState.played) * 100) : 0;
    const text = isPt
      ? `Anime Loft · Adivinhe a OP/ED\nSequência: ${streak} · Recorde: ${savedState.best} · Precisão: ${acc}% (${savedState.correct}/${savedState.played})\nJogue em https://loft-anime.iam0din6.workers.dev/pt/play?tab=opquiz`
      : `Anime Loft · Guess the OP/ED\nStreak: ${streak} · Best: ${savedState.best} · Accuracy: ${acc}% (${savedState.correct}/${savedState.played})\nPlay at https://loft-anime.iam0din6.workers.dev/en/play?tab=opquiz`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* ignore */
    }
  }

  const maxBar = clipLimit < 900 ? clipLimit : Math.max(duration, 1);
  const progressPct = Math.min(100, Math.max(0, (elapsed / maxBar) * 100));
  const accuracy = savedState.played > 0 ? Math.round((savedState.correct / savedState.played) * 100) : 0;
  const activeCatLabel = CATEGORY_OPTIONS.find((c) => c.id === category);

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

      {/* Top HUD & Stats */}
      <div className="flex flex-col gap-4 rounded-2xl border border-text/[0.08] bg-surface/90 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold text-text">
            <Headphones className="h-5 w-5 text-accent-hi" aria-hidden="true" />
            <span>
              {isPt
                ? 'Adivinhe a Abertura ou Encerramento'
                : isEs
                  ? 'Adivina el Opening o Ending'
                  : 'Guess the Opening or Ending'}
            </span>
          </h2>
          <p className="text-xs text-muted sm:text-sm">
            {isPt
              ? `${pool.length} animes em rotação · ${unseenCount} inéditos neste filtro · sem repetição recente`
              : isEs
                ? `${pool.length} animes en rotación · ${unseenCount} nuevos en este filtro`
                : `${pool.length} anime in rotation · ${unseenCount} unplayed in this filter · anti-repeat active`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div>
            <span className="block text-[11px] text-muted">{isPt ? 'Sequência' : 'Streak'}</span>
            <strong className="font-mono text-lg font-bold tabular-nums text-text">{streak}</strong>
          </div>
          <div className="h-7 w-px bg-text/[0.1]" aria-hidden="true" />
          <div>
            <span className="flex items-center gap-1 text-[11px] text-muted">
              <Trophy className="h-3 w-3 text-amber-400" aria-hidden="true" />
              {isPt ? 'Recorde' : 'Best'}
            </span>
            <strong className="font-mono text-lg font-bold tabular-nums text-amber-500">{savedState.best}</strong>
          </div>
          <div className="h-7 w-px bg-text/[0.1]" aria-hidden="true" />
          <div>
            <span className="block text-[11px] text-muted">{isPt ? 'Precisão' : 'Accuracy'}</span>
            <strong className="font-mono text-lg font-bold tabular-nums text-text">
              {accuracy}%{' '}
              <span className="text-xs font-normal text-muted">
                ({savedState.correct}/{savedState.played})
              </span>
            </strong>
          </div>
        </div>
      </div>

      {/* Category Filter Strip */}
      <div className="flex items-center justify-between gap-3">
        <div
          className="no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto pb-0.5"
          role="radiogroup"
          aria-label={isPt ? 'Categoria do desafio' : 'Challenge category'}
        >
          {CATEGORY_OPTIONS.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleCategoryChange(cat.id)}
                className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-accent bg-accent text-white'
                    : 'border-text/[0.08] bg-surface/75 text-muted hover:border-text/[0.18] hover:text-text'
                }`}
              >
                {isPt ? cat.pt : isEs ? cat.es : cat.en}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={toggleSfx}
          title={savedState.sfxMuted ? (isPt ? 'Ativar sons do jogo' : 'Unmute game SFX') : isPt ? 'Silenciar sons do jogo' : 'Mute game SFX'}
          aria-label={savedState.sfxMuted ? 'Unmute sound effects' : 'Mute sound effects'}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-text/[0.08] bg-surface/75 text-muted transition-colors hover:border-accent-hi/50 hover:text-text"
        >
          {savedState.sfxMuted ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>

      {/* Main Stage */}
      <div className="rounded-2xl border border-text/[0.08] bg-surface/90 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-text/[0.08] bg-card p-0.5">
            {(
              [
                { id: 'clip10', label: '10s' },
                { id: 'clip20', label: '20s' },
                { id: 'full', label: isPt ? 'Completa' : isEs ? 'Completa' : 'Full' }
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setMode(opt.id);
                  modeRef.current = opt.id;
                }}
                className={`min-h-[36px] whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                  mode === opt.id ? 'bg-accent text-white' : 'text-muted hover:text-text'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {savedState.recentAnimeIds.length > 0 && (
              <button
                type="button"
                onClick={resetHistory}
                title={isPt ? 'Zerar lista de animes já sorteados' : 'Reset seen anime history'}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-text/[0.08] bg-card px-3 text-xs font-medium text-muted transition-colors hover:border-text/[0.18] hover:text-text"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{isPt ? 'Resetar ciclo' : 'Reset pool'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void shareResult()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-text/[0.1] bg-card px-3.5 text-xs font-semibold text-text transition-colors hover:border-accent-hi/60 hover:bg-raised"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Share2 className="h-3.5 w-3.5" />}
              <span>{copied ? (isPt ? 'Copiado' : 'Copied') : isPt ? 'Compartilhar' : 'Share'}</span>
            </button>
          </div>
        </div>

        {/* Title / Start Menu */}
        {!target && !loading && (
          <div className="mx-auto max-w-lg py-10 text-center">
            <h3 className="font-display text-2xl font-bold text-text text-balance">
              {isPt ? 'Teste seu ouvido com temas oficiais' : 'Test your ear with official anime themes'}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {isPt
                ? `São ${pool.length}+ animes variados entre ação, romance, comédia, sci-fi, fantasia, esportes e clássicos. O jogo guarda seu histórico para não repetir os mesmos títulos em sequência.`
                : `${pool.length}+ diverse anime across action, romance, comedy, sci-fi, fantasy, sports, and classics. Anti-repeat history keeps every session fresh.`}
            </p>
            <p className="mt-3 text-xs text-muted">
              {isPt ? 'Filtro atual:' : 'Current filter:'}{' '}
              <strong className="text-text">
                {activeCatLabel ? (isPt ? activeCatLabel.pt : isEs ? activeCatLabel.es : activeCatLabel.en) : 'Todos'}
              </strong>
              {' · '}
              <span className="tabular-nums">
                {filteredPool.length} {isPt ? 'títulos' : 'titles'}
              </span>
            </p>
            <button
              type="button"
              onClick={() => void loadRound()}
              className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-accent px-7 text-sm font-semibold text-white transition-colors hover:bg-accent-hi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>{isPt ? 'Começar desafio' : isEs ? 'Empezar reto' : 'Start challenge'}</span>
            </button>
          </div>
        )}

        {loading && (
          <div className="flex flex-col items-center justify-center gap-3 py-14 text-muted">
            <Loader2 className="h-6 w-6 animate-spin text-accent-hi" aria-hidden="true" />
            <span className="text-xs font-medium">
              {isPt ? 'Sorteando tema inédito…' : 'Picking a fresh official theme…'}
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="py-10 text-center">
            <p className="text-sm text-amber-400">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void loadRound()}
              className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-5 text-xs font-semibold text-white hover:bg-accent-hi"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isPt ? 'Tentar novamente' : 'Try again'}</span>
            </button>
          </div>
        )}

        {target && track && !loading && (
          <div className="mt-6 space-y-5">
            {/* Audio Stage */}
            <div className="space-y-4 rounded-2xl border border-text/[0.08] bg-card/85 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => (playing ? stopAudio() : startPlayback(track.url, false))}
                    aria-label={playing ? 'Pause' : 'Play'}
                    className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-accent text-white transition-transform hover:bg-accent-hi active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                  >
                    {buffering ? (
                      <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                    ) : playing ? (
                      <Pause className="h-6 w-6 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="h-6 w-6 fill-current ps-0.5" aria-hidden="true" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5">
                      {/* Animated Equalizer Bars (compositor-only transform) */}
                      <div className="flex h-4 items-end gap-[3px]" aria-hidden="true">
                        {[0.55, 0.9, 0.45, 0.78].map((h, i) => (
                          <span
                            key={i}
                            className={`w-[3px] origin-bottom rounded-full transition-transform duration-150 ${
                              playing
                                ? 'animate-pulse bg-accent-hi motion-reduce:animate-none'
                                : 'bg-line/35'
                            }`}
                            style={{
                              height: '100%',
                              transform: playing ? `scaleY(${h})` : 'scaleY(0.28)',
                              animationDelay: `${i * 120}ms`
                            }}
                          />
                        ))}
                      </div>
                      <p className="truncate text-sm font-semibold text-text sm:text-base">
                        {picked === null
                          ? isPt
                            ? 'Qual anime toca agora?'
                            : isEs
                              ? '¿Qué anime suena ahora?'
                              : 'Which anime is playing?'
                          : `${track.label || track.kind || 'OP'} · ${track.title}`}
                      </p>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {picked === null
                        ? autoplayBlocked
                          ? isPt
                            ? 'Prévia pronta! Toque em Play para ouvir.'
                            : 'Preview ready! Tap Play to listen.'
                          : audioHint
                            ? audioHint
                            : isPt
                              ? `${track.kind === 'ED' ? 'Encerramento' : 'Abertura'} oficial · ${
                                  mode === 'full' ? 'prévia completa' : `trecho de ${clipLimit}s`
                                }`
                              : `Official ${track.kind === 'ED' ? 'ending' : 'opening'} · ${
                                  mode === 'full' ? 'full preview' : `${clipLimit}s clip`
                                }`
                        : `${track.artist} · ${target.title}`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {picked === null && !hintShown && (
                    <button
                      type="button"
                      onClick={() => setHintShown(true)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-text/[0.1] bg-surface px-3.5 text-xs font-semibold text-text transition-colors hover:border-amber-500/60 hover:text-amber-500"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isPt ? 'Dica' : isEs ? 'Pista' : 'Hint'}</span>
                    </button>
                  )}
                  {picked === null && (
                    <button
                      type="button"
                      onClick={() => void loadRound()}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-text/[0.1] bg-surface px-3.5 text-xs font-semibold text-muted transition-colors hover:border-accent-hi/50 hover:text-text"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isPt ? 'Pular' : isEs ? 'Saltar' : 'Skip'}</span>
                    </button>
                  )}
                  {picked !== null && (
                    <button
                      type="button"
                      onClick={() => void loadRound()}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-5 text-xs font-semibold text-white transition-colors hover:bg-accent-hi"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isPt ? 'Próxima música' : isEs ? 'Siguiente' : 'Next song'}</span>
                    </button>
                  )}
                </div>
              </div>

              {picked === null && hintShown && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-text/[0.08] pt-3 text-xs text-muted">
                  <span className="font-semibold text-amber-500">{isPt ? 'Dica:' : 'Hint:'}</span>
                  <span className="tabular-nums">{target.year}</span>
                  <span aria-hidden="true">·</span>
                  <span>{target.genres.join(' / ')}</span>
                </div>
              )}

              {/* Playback progress */}
              <div className="flex items-center gap-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-text/[0.1]">
                  <div
                    className="h-full rounded-full bg-accent-hi transition-[width] duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted">
                  {Math.min(elapsed, maxBar).toFixed(1)}s / {maxBar.toFixed(0)}s
                </span>
              </div>
            </div>

            {/* 4 Diverse Options */}
            <div className="grid gap-3 sm:grid-cols-2">
              {options.map((opt, idx) => {
                const isAnswer = opt.id === target.id;
                const isPicked = picked === opt.id;
                let cls =
                  'border-text/[0.1] bg-card/85 text-text hover:border-accent-hi/75 hover:bg-raised active:scale-[0.99]';
                if (picked !== null) {
                  if (isAnswer) {
                    cls = 'border-emerald-500/80 bg-emerald-500/15 text-emerald-500';
                  } else if (isPicked) {
                    cls = 'border-red-500/80 bg-red-500/15 text-red-500';
                  } else {
                    cls = 'border-text/[0.06] bg-card/35 text-muted opacity-65';
                  }
                }
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={picked !== null}
                    onClick={() => handleGuess(opt.id)}
                    className={`flex min-h-[60px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-start text-sm font-semibold transition-[border-color,background-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi ${cls}`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border font-mono text-xs font-bold tabular-nums ${
                          picked !== null && isAnswer
                            ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-500'
                            : picked !== null && isPicked
                              ? 'border-red-500/60 bg-red-500/20 text-red-500'
                              : 'border-text/[0.1] bg-surface text-muted'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span className="line-clamp-2">{opt.title}</span>
                    </div>
                    {picked !== null && isAnswer && (
                      <Check className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
                    )}
                    {picked !== null && isPicked && !isAnswer && (
                      <X className="h-4 w-4 shrink-0 text-red-500" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Post-Guess Reveal Card with Cover Art */}
            {picked !== null && (
              <div className="flex flex-col gap-4 rounded-2xl border border-text/[0.08] bg-card/70 p-4 sm:flex-row sm:items-center">
                <div className="aspect-[2/3] w-16 shrink-0 overflow-hidden rounded-xl bg-surface sm:w-20">
                  <CoverImage
                    src=""
                    animeId={target.id}
                    alt={target.title}
                    fallbackTitle={target.title}
                    loading="eager"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p
                    className={`text-xs font-semibold ${
                      picked === target.id ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {picked === target.id
                      ? isPt
                        ? 'Acertou em cheio!'
                        : 'Spot on!'
                      : isPt
                        ? 'Quase! A resposta certa era:'
                        : 'Close! The right answer was:'}
                  </p>
                  <h4 className="truncate font-display text-lg font-bold text-text">{target.title}</h4>
                  <p className="text-xs text-muted">
                    <span>{target.year}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{target.genres.join(' / ')}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{track.label || track.kind || 'OP'}</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Link
                      href={`/watch/${target.id}`}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-white transition-colors hover:bg-accent-hi"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>{isPt ? 'Assistir' : 'Watch'}</span>
                    </Link>
                    <Link
                      href={`/anime/${target.id}`}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-text/[0.1] bg-surface px-3.5 text-xs font-semibold text-text transition-colors hover:border-accent-hi"
                    >
                      <span>{isPt ? 'Ver página' : 'Details'}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => void shareResult()}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-hi hover:underline"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {copied ? (isPt ? 'Copiado!' : 'Copied!') : isPt ? 'Copiar pro Discord' : 'Copy for Discord'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Quiet Keyboard Hint */}
            <p className="hidden text-center text-[11px] text-muted/80 sm:block">
              {isPt
                ? 'Atalhos: Espaço ouvir/pausar · 1–4 responder · H dica · Enter próxima música'
                : 'Shortcuts: Space play/pause · 1–4 answer · H hint · Enter next song'}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
