'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  AudioLines,
  Captions,
  FastForward,
  Gauge,
  Maximize,
  Minimize,
  Palette,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume1,
  Volume2,
  VolumeX
} from 'lucide-react';

export interface HlsSubtitleTrack {
  url: string;
  label: string;
  lang?: string;
  kind?: string;
}

export interface HlsSkipInterval {
  type: 'op' | 'ed';
  startTime: number;
  endTime: number;
}

interface QualityLevel {
  index: number;
  label: string;
  height: number;
}

interface AudioStreamTrack {
  id: number;
  name: string;
  lang: string;
}

type SubAppearance = 'outline' | 'soft' | 'opaque';

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

const LANG_MATCH_MAP: Record<string, RegExp> = {
  pt: /^pt\b|pt-br|pob|por|portugu|brasil|brazil/i,
  en: /^en\b|eng|english/i,
  bn: /^bn\b|ben|bengali|bangla/i,
  hi: /^hi\b|hin|hindi/i,
  es: /^es\b|spa|spanish|espa[nñ]ol|latino/i,
  fr: /^fr\b|fre|fra|french|fran[cç]ais/i,
  de: /^de\b|ger|deu|german|deutsch/i,
  ja: /^ja\b|jpn|japanese|日本語/i,
  ko: /^ko\b|kor|korean|한국어/i,
  ru: /^ru\b|rus|russian|русский/i,
  zh: /^zh\b|chi|zho|zht|chinese|mandarin|中文/i,
  ar: /^ar\b|ara|arabic|العربية/i
};

function getLangRegex(code: string): RegExp {
  const short = (code || 'en').toLowerCase().slice(0, 2);
  return LANG_MATCH_MAP[short] || LANG_MATCH_MAP.en;
}

const ISO3_TO_ISO2: Record<string, string> = {
  por: 'pt',
  pob: 'pt',
  eng: 'en',
  spa: 'es',
  fre: 'fr',
  fra: 'fr',
  ger: 'de',
  deu: 'de',
  jpn: 'ja',
  kor: 'ko',
  rus: 'ru',
  chi: 'zh',
  zho: 'zh',
  zht: 'zh',
  ara: 'ar',
  hin: 'hi',
  ben: 'bn',
  ita: 'it',
  ind: 'id',
  vie: 'vi',
  tur: 'tr',
  pol: 'pl',
  tha: 'th'
};

function normalizeLangIso(lang?: string): string {
  const raw = (lang || '').trim().toLowerCase();
  if (!raw) return '';
  const token = raw.split(/[-_]/)[0];
  if (ISO3_TO_ISO2[raw]) return ISO3_TO_ISO2[raw];
  if (ISO3_TO_ISO2[token]) return ISO3_TO_ISO2[token];
  return token.slice(0, 2);
}

export function formatSubtitleDisplayLabel(label: string, lang?: string): string {
  const clean = (label || '').trim();
  const iso = normalizeLangIso(lang);
  const prettyMap: Record<string, string> = {
    pt: 'Português (BR)',
    en: 'English',
    es: 'Español',
    fr: 'Français',
    de: 'Deutsch',
    ja: '日本語',
    ko: '한국어',
    ru: 'Русский',
    zh: '中文',
    ar: 'العربية',
    hi: 'हिन्दी',
    bn: 'বাংলা',
    it: 'Italiano',
    id: 'Indonesia',
    vi: 'Tiếng Việt',
    tr: 'Türkçe',
    pl: 'Polski',
    th: 'ไทย'
  };
  if (iso && prettyMap[iso]) {
    const suffix = clean.match(/\((\d+)\)\s*$/);
    return suffix ? `${prettyMap[iso]} (${suffix[1]})` : prettyMap[iso];
  }
  const stripped = clean
    .replace(/\s*\(-\s*.*\)\s*$/i, '')
    .replace(/Portuguese\s*\([^)]*\)/i, 'Português (BR)')
    .replace(/Spanish\s*\([^)]*\)/i, 'Español')
    .trim();
  return stripped || 'Subtitles';
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function cleanCueText(raw: string): string {
  return raw
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\r\n?/g, '\n')
    .trim();
}

export function HlsVideoPlayer({
  src,
  forceHls = false,
  poster: _poster,
  previewFallback: _previewFallback,
  tracks = [],
  skipIntervals = [],
  aniSkipMode = 'button',
  defaultQuality = 'highest',
  defaultSpeed = 1,
  initialTime = 0,
  preferredLang = 'en',
  autoSyncSubs = true,
  autoSyncDub = true,
  autoNext = true,
  hasPrevEp = false,
  hasNextEp = false,
  nextEpNumber,
  onPrevEp,
  onNextEp,
  onSelectSubLang,
  labels,
  onProgress,
  onNearEnd,
  onEnded,
  onStreamError
}: {
  src: string;
  forceHls?: boolean;
  poster?: string;
  previewFallback?: string;
  tracks?: HlsSubtitleTrack[];
  skipIntervals?: HlsSkipInterval[];
  aniSkipMode?: 'off' | 'button' | 'auto';
  defaultQuality?: string;
  defaultSpeed?: number;
  initialTime?: number;
  preferredLang?: string;
  autoSyncSubs?: boolean;
  autoSyncDub?: boolean;
  autoNext?: boolean;
  hasPrevEp?: boolean;
  hasNextEp?: boolean;
  nextEpNumber?: number;
  onPrevEp?: () => void;
  onNextEp?: () => void;
  onSelectSubLang?: (lang: string) => void;
  labels: {
    quality: string;
    speed: string;
    auto: string;
    subtitles: string;
    subtitlesOff: string;
    skipIntro: string;
    skipIntroFallback?: string;
    skipOutro: string;
    skippedIntro?: string;
    subPosTop?: string;
    subPosBottom?: string;
    audioTrack?: string;
    prevEp?: string;
    nextEp?: string;
    upNext?: string;
    watchNow?: string;
    cancel?: string;
    volume?: string;
    pip: string;
    fullscreen: string;
    streamError: string;
  };
  onProgress?: (time: number, duration: number) => void;
  onNearEnd?: () => void;
  onEnded?: () => void;
  onStreamError?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewHlsRef = useRef<Hls | null>(null);
  const previewInitStartedRef = useRef(false);
  const previewCacheRef = useRef<Map<number, string>>(new Map());
  const pendingPreviewBucketRef = useRef<number | null>(null);
  const lastPreviewSeekRef = useRef<number>(0);

  const autoSkippedRef = useRef<Set<string>>(new Set());
  const nearEndFiredRef = useRef(false);
  const networkRetryCountRef = useRef(0);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapRef = useRef<{ time: number; zone: 'left' | 'right' } | null>(null);

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedPct, setBufferedPct] = useState(0);
  const [levels, setLevels] = useState<QualityLevel[]>([]);
  const [activeLevel, setActiveLevel] = useState<number>(-1);
  const [audioTracks, setAudioTracks] = useState<AudioStreamTrack[]>([]);
  const [activeAudioTrack, setActiveAudioTrack] = useState<number>(-1);
  const [activeTrack, setActiveTrack] = useState<number>(-1);
  const [subPos, setSubPos] = useState<'bottom' | 'top'>('bottom');
  const [subStyle, setSubStyle] = useState<SubAppearance>('outline');
  const [captionLines, setCaptionLines] = useState<string[]>([]);
  const [speed, setSpeed] = useState<number>(defaultSpeed);
  const [isFs, setIsFs] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [showControls, setShowControls] = useState(true);
  const [seekFeedback, setSeekFeedback] = useState<{ delta: number; key: number } | null>(null);
  const [autoSkipToast, setAutoSkipToast] = useState<string | null>(null);
  const [upNextDismissed, setUpNextDismissed] = useState(false);
  const [hoverPreview, setHoverPreview] = useState<{
    pct: number;
    time: number;
    chapter: 'op' | 'ed' | null;
    frameUrl: string | null;
  } | null>(null);

  const initialTimeRef = useRef(initialTime);
  initialTimeRef.current = initialTime;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const onStreamErrorRef = useRef(onStreamError);
  onStreamErrorRef.current = onStreamError;
  const streamErrorLabelRef = useRef(labels.streamError);
  streamErrorLabelRef.current = labels.streamError;
  const preferredLangRef = useRef(preferredLang);
  preferredLangRef.current = preferredLang;
  const autoSyncDubRef = useRef(autoSyncDub);
  autoSyncDubRef.current = autoSyncDub;
  const appliedInitialSeekRef = useRef(false);
  const mediaRecoveryCountRef = useRef(0);
  const lastSavedProgressTimeRef = useRef(-1);
  const hasExplicitSubStyleRef = useRef(false);

  const isHlsSource = useMemo(() => {
    if (forceHls) return true;
    let decoded = src;
    try {
      decoded = decodeURIComponent(src);
    } catch {
      decoded = src;
    }
    return decoded.toLowerCase().includes('.m3u8');
  }, [forceHls, src]);

  const orderedTracks = useMemo(() => {
    if (!tracks.length) return [];
    const rx = getLangRegex(preferredLang);
    return [...tracks].sort((a, b) => {
      const aMatch = rx.test(a.label) || (a.lang ? rx.test(a.lang) : false) ? 0 : 1;
      const bMatch = rx.test(b.label) || (b.lang ? rx.test(b.lang) : false) ? 0 : 1;
      return aMatch - bMatch;
    });
  }, [tracks, preferredLang]);

  // Restore saved volume, mute state, subtitle position & cinema appearance
  useEffect(() => {
    const savedVol = Number(localStorage.getItem('loft_hls_volume'));
    const savedMute = localStorage.getItem('loft_hls_muted') === '1';
    const savedSubPos = localStorage.getItem('loft_sub_pos');
    const savedSubStyle = localStorage.getItem('loft_sub_style');
    if (savedSubPos === 'top' || savedSubPos === 'bottom') {
      setSubPos(savedSubPos);
    }
    if (savedSubStyle === 'outline' || savedSubStyle === 'soft' || savedSubStyle === 'opaque') {
      hasExplicitSubStyleRef.current = true;
      setSubStyle(savedSubStyle);
    } else if (preferredLang && normalizeLangIso(preferredLang) !== 'en') {
      setSubStyle('opaque');
    }
    if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 1 && localStorage.getItem('loft_hls_volume') !== null) {
      setVolume(savedVol);
      if (videoRef.current) videoRef.current.volume = savedVol;
    }
    if (savedMute) {
      setMuted(true);
      if (videoRef.current) videoRef.current.muted = true;
    }
  }, []);

  const scheduleHide = useCallback(() => {
    setShowControls(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (playing) setShowControls(false);
    }, 3200);
  }, [playing]);

  // Clean up scrubber preview engine & frame cache whenever video source changes
  useEffect(() => {
    previewInitStartedRef.current = false;
    pendingPreviewBucketRef.current = null;
    previewCacheRef.current.clear();
    if (previewHlsRef.current) {
      previewHlsRef.current.destroy();
      previewHlsRef.current = null;
    }
    const pv = previewVideoRef.current;
    if (pv) {
      pv.removeAttribute('src');
      pv.load();
    }
  }, [src]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;
    setErrorText(null);
    setLevels([]);
    setActiveLevel(-1);
    setAudioTracks([]);
    setActiveAudioTrack(-1);
    setCaptionLines([]);
    setUpNextDismissed(false);
    nearEndFiredRef.current = false;
    networkRetryCountRef.current = 0;
    mediaRecoveryCountRef.current = 0;
    appliedInitialSeekRef.current = false;
    autoSkippedRef.current.clear();

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (isHlsSource && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        backBufferLength: 60,
        manifestLoadingTimeOut: 15000,
        manifestLoadingMaxRetry: 3,
        levelLoadingTimeOut: 15000,
        levelLoadingMaxRetry: 3,
        fragLoadingTimeOut: 20000,
        fragLoadingMaxRetry: 4
      });
      hlsRef.current = hls;
      hls.loadSource(src);
      hls.attachMedia(video);

      const syncHlsAudioTracks = () => {
        const rawAudio = hls.audioTracks || [];
        if (!rawAudio.length) {
          setAudioTracks([]);
          setActiveAudioTrack(-1);
          return;
        }
        const mapped: AudioStreamTrack[] = rawAudio.map((tr, idx) => ({
          id: typeof tr.id === 'number' ? tr.id : idx,
          name: tr.name || tr.lang || `Audio ${idx + 1}`,
          lang: (tr.lang || '').toLowerCase()
        }));
        setAudioTracks(mapped);
        if (autoSyncDubRef.current) {
          const rx = getLangRegex(preferredLangRef.current);
          const prefHit = mapped.find((m) => rx.test(m.lang) || rx.test(m.name));
          if (prefHit && hls.audioTrack !== prefHit.id) {
            hls.audioTrack = prefHit.id;
            setActiveAudioTrack(prefHit.id);
            return;
          }
        }
        setActiveAudioTrack(hls.audioTrack >= 0 ? hls.audioTrack : mapped[0].id);
      };

      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, syncHlsAudioTracks);

      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        const parsedLevels: QualityLevel[] = (data.levels || [])
          .map((lv, index) => ({
            index,
            height: lv.height || 0,
            label: lv.height ? `${lv.height}p` : `${Math.round((lv.bitrate || 0) / 1000)}k`
          }))
          .sort((a, b) => b.height - a.height || (data.levels[b.index]?.bitrate || 0) - (data.levels[a.index]?.bitrate || 0));
        setLevels(parsedLevels);
        syncHlsAudioTracks();

        if (defaultQuality === 'highest' && parsedLevels.length > 0) {
          const top = parsedLevels[0];
          hls.startLevel = top.index;
          hls.nextLevel = top.index;
          hls.currentLevel = top.index;
          setActiveLevel(top.index);
        } else if (defaultQuality !== 'auto') {
          const targetHeight = Number(defaultQuality.replace(/\D/g, ''));
          const match = parsedLevels.find((l) => l.height === targetHeight) || parsedLevels[0];
          if (match) {
            hls.startLevel = match.index;
            hls.nextLevel = match.index;
            hls.currentLevel = match.index;
            setActiveLevel(match.index);
          }
        }

        const resumeAt = initialTimeRef.current;
        if (!appliedInitialSeekRef.current && resumeAt > 5 && video.duration && resumeAt < video.duration - 15) {
          video.currentTime = resumeAt;
          appliedInitialSeekRef.current = true;
        }
        video.playbackRate = speedRef.current;
        video.play().catch(() => {});
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetryCountRef.current < 3) {
          networkRetryCountRef.current += 1;
          hls.startLoad();
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveryCountRef.current < 2) {
          mediaRecoveryCountRef.current += 1;
          hls.recoverMediaError();
        } else {
          hls.destroy();
          hlsRef.current = null;
          if (onStreamErrorRef.current) {
            onStreamErrorRef.current();
          } else {
            setErrorText(streamErrorLabelRef.current);
          }
        }
      });

      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    }

    video.src = src;
    video.playbackRate = speedRef.current;
    return () => {
      video.removeAttribute('src');
      video.load();
    };
  }, [src, isHlsSource, defaultQuality]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed]);

  const seekBy = useCallback(
    (delta: number) => {
      const v = videoRef.current;
      if (!v) return;
      v.currentTime = Math.max(0, Math.min(v.duration || Infinity, v.currentTime + delta));
      setSeekFeedback({ delta, key: Date.now() });
      setTimeout(() => setSeekFeedback((cur) => (cur && Date.now() - cur.key >= 600 ? null : cur)), 650);
      scheduleHide();
    },
    [scheduleHide]
  );

  // External seek + keyboard delta seek + subtitle track switch listeners
  useEffect(() => {
    function onExternalSeek(e: Event) {
      const target = (e as CustomEvent<number>).detail;
      if (typeof target === 'number' && Number.isFinite(target) && videoRef.current) {
        videoRef.current.currentTime = Math.max(0, target);
      }
    }
    function onExternalSeekDelta(e: Event) {
      const delta = (e as CustomEvent<number>).detail;
      if (typeof delta === 'number' && Number.isFinite(delta)) {
        seekBy(delta);
      }
    }
    function onSelectTrackEvent(e: Event) {
      const detail = (e as CustomEvent<{ url?: string; lang?: string }>).detail;
      if (!detail || !orderedTracks.length) return;
      const byUrl = detail.url ? orderedTracks.findIndex((tr) => tr.url === detail.url) : -1;
      if (byUrl >= 0) {
        setActiveTrack(byUrl);
        return;
      }
      if (detail.lang) {
        const rx = getLangRegex(detail.lang);
        const byLang = orderedTracks.findIndex((tr) => rx.test(tr.label) || (tr.lang ? rx.test(tr.lang) : false));
        if (byLang >= 0) setActiveTrack(byLang);
      }
    }

    window.addEventListener('loft:hls-seek', onExternalSeek);
    window.addEventListener('loft:hls-seek-delta', onExternalSeekDelta);
    window.addEventListener('loft:hls-select-track', onSelectTrackEvent);
    return () => {
      window.removeEventListener('loft:hls-seek', onExternalSeek);
      window.removeEventListener('loft:hls-seek-delta', onExternalSeekDelta);
      window.removeEventListener('loft:hls-select-track', onSelectTrackEvent);
    };
  }, [seekBy, orderedTracks]);

  useEffect(() => {
    if (!orderedTracks.length || !autoSyncSubs) {
      setActiveTrack(-1);
      return;
    }
    const rx = getLangRegex(preferredLang);
    const matchTrack = (tr: HlsSubtitleTrack, pattern: RegExp) =>
      pattern.test(tr.label) || (tr.lang ? pattern.test(tr.lang) : false);

    const preferredIdx = orderedTracks.findIndex((tr) => matchTrack(tr, rx));
    const fallbackIdx = orderedTracks.findIndex((tr) => matchTrack(tr, LANG_MATCH_MAP.en));
    const chosenIdx = preferredIdx >= 0 ? preferredIdx : fallbackIdx >= 0 ? fallbackIdx : 0;
    setActiveTrack(chosenIdx);
    if (!hasExplicitSubStyleRef.current) {
      const tr = orderedTracks[chosenIdx];
      const trIso = normalizeLangIso(tr?.lang) || (LANG_MATCH_MAP.en.test(tr?.label || '') ? 'en' : '');
      setSubStyle(trIso === 'en' ? 'outline' : 'opaque');
    }
  }, [orderedTracks, preferredLang, autoSyncSubs]);

  const readActiveCues = useCallback(() => {
    const v = videoRef.current;
    if (!v || !v.textTracks || activeTrack < 0 || activeTrack >= v.textTracks.length) {
      setCaptionLines([]);
      return;
    }
    const tr = v.textTracks[activeTrack];
    const cues = tr?.activeCues;
    if (!cues || cues.length === 0) {
      setCaptionLines([]);
      return;
    }
    const lines: string[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < cues.length; i++) {
      const text = cleanCueText((cues[i] as VTTCue).text || '');
      if (text && !seen.has(text)) {
        seen.add(text);
        lines.push(text);
      }
    }
    setCaptionLines(lines);
  }, [activeTrack]);

  // Keep TextTracks in 'hidden' mode so browser fetches & parses VTT cleanly while we render clean cinema captions
  const applyActiveTextTrack = useCallback(() => {
    const v = videoRef.current;
    if (!v || !v.textTracks) return;
    for (let i = 0; i < v.textTracks.length; i++) {
      v.textTracks[i].mode = i === activeTrack ? 'hidden' : 'disabled';
    }
    readActiveCues();
  }, [activeTrack, readActiveCues]);

  useEffect(() => {
    applyActiveTextTrack();
    const v = videoRef.current;
    const list = v?.textTracks;
    if (!list) return;
    const current = activeTrack >= 0 && activeTrack < list.length ? list[activeTrack] : null;
    if (current) {
      current.addEventListener('cuechange', readActiveCues);
    }
    list.addEventListener('addtrack', applyActiveTextTrack);
    return () => {
      if (current) current.removeEventListener('cuechange', readActiveCues);
      list.removeEventListener('addtrack', applyActiveTextTrack);
    };
  }, [applyActiveTextTrack, readActiveCues, activeTrack, orderedTracks]);

  useEffect(() => {
    function onFsChange() {
      setIsFs(Boolean(document.fullscreenElement));
    }
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const activeSkip = useMemo(() => {
    if (aniSkipMode === 'off' || !skipIntervals.length) return null;
    return (
      skipIntervals.find((iv) => currentTime >= iv.startTime && currentTime < iv.endTime - 1) || null
    );
  }, [aniSkipMode, skipIntervals, currentTime]);

  const showFallbackSkipIntro =
    aniSkipMode !== 'off' &&
    !activeSkip &&
    currentTime < 180 &&
    (duration === 0 || duration > 120) &&
    (showControls || !playing || currentTime < 120);

  useEffect(() => {
    if (aniSkipMode !== 'auto' || !activeSkip || !videoRef.current) return;
    const key = `${activeSkip.type}:${Math.round(activeSkip.startTime)}`;
    if (autoSkippedRef.current.has(key)) return;
    autoSkippedRef.current.add(key);
    videoRef.current.currentTime = activeSkip.endTime;
    setAutoSkipToast(activeSkip.type === 'op' ? labels.skipIntro : labels.skipOutro);
    const id = setTimeout(() => setAutoSkipToast(null), 2600);
    return () => clearTimeout(id);
  }, [aniSkipMode, activeSkip, labels.skipIntro, labels.skipOutro]);

  const remainingSec = duration > 0 ? Math.max(0, duration - currentTime) : 0;
  const showUpNext =
    hasNextEp &&
    autoNext &&
    !upNextDismissed &&
    !activeSkip &&
    duration >= 45 &&
    remainingSec <= 15 &&
    remainingSec > 0.15;

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
    scheduleHide();
  }, [scheduleHide]);

  function handleTouchTap(e: React.TouchEvent<HTMLVideoElement>) {
    const touch = e.changedTouches?.[0];
    const rect = e.currentTarget.getBoundingClientRect();
    if (!touch || !rect.width) return;
    const xRatio = (touch.clientX - rect.left) / rect.width;
    if (xRatio > 0.35 && xRatio < 0.65) {
      lastTapRef.current = null;
      return;
    }
    const zone: 'left' | 'right' = xRatio <= 0.35 ? 'left' : 'right';
    const now = Date.now();
    if (lastTapRef.current && lastTapRef.current.zone === zone && now - lastTapRef.current.time < 300) {
      lastTapRef.current = null;
      seekBy(zone === 'left' ? -15 : 15);
      return;
    }
    lastTapRef.current = { time: now, zone };
  }

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      containerRef.current?.requestFullscreen?.().catch(() => {});
    }
  }, []);

  const togglePiP = useCallback(() => {
    const v = videoRef.current;
    if (!v || !document.pictureInPictureEnabled) return;
    if (document.pictureInPictureElement) {
      document.exitPictureInPicture().catch(() => {});
    } else {
      v.requestPictureInPicture?.().catch(() => {});
    }
  }, []);

  function changeQuality(levelIndex: number) {
    setActiveLevel(levelIndex);
    localStorage.setItem(
      'loft_hls_quality',
      levelIndex === -1 ? 'auto' : levels.find((l) => l.index === levelIndex)?.label || 'auto'
    );
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
  }

  function changeAudioTrack(trackId: number) {
    setActiveAudioTrack(trackId);
    if (hlsRef.current) {
      hlsRef.current.audioTrack = trackId;
    }
  }

  function changeSpeed(nextSpeed: number) {
    setSpeed(nextSpeed);
    localStorage.setItem('loft_hls_speed', String(nextSpeed));
    if (videoRef.current) {
      videoRef.current.playbackRate = nextSpeed;
    }
  }

  function changeVolume(nextVol: number) {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setVolume(clamped);
    localStorage.setItem('loft_hls_volume', String(clamped));
    const v = videoRef.current;
    if (v) {
      v.volume = clamped;
      if (clamped > 0 && muted) {
        v.muted = false;
        setMuted(false);
        localStorage.setItem('loft_hls_muted', '0');
      } else if (clamped === 0 && !muted) {
        v.muted = true;
        setMuted(true);
        localStorage.setItem('loft_hls_muted', '1');
      }
    }
  }

  function toggleSubPos() {
    setSubPos((prev) => {
      const next = prev === 'bottom' ? 'top' : 'bottom';
      localStorage.setItem('loft_sub_pos', next);
      return next;
    });
  }

  function cycleSubStyle() {
    hasExplicitSubStyleRef.current = true;
    setSubStyle((prev) => {
      const next: SubAppearance = prev === 'opaque' ? 'outline' : prev === 'outline' ? 'soft' : 'opaque';
      localStorage.setItem('loft_sub_style', next);
      return next;
    });
  }

  const previewSafeSrc = useMemo(() => {
    if (!src) return '';
    if (src.startsWith('/') || src.startsWith('blob:')) return src;
    if (/^https:\/\//i.test(src)) {
      return `/api/v1/stream-proxy?url=${encodeURIComponent(src)}`;
    }
    return src;
  }, [src]);

  const initScrubberPreviewEngine = useCallback(() => {
    if (previewInitStartedRef.current || !previewSafeSrc) return;
    const pv = previewVideoRef.current;
    if (!pv) return;
    previewInitStartedRef.current = true;

    if (isHlsSource && Hls.isSupported()) {
      const phls = new Hls({
        enableWorker: true,
        autoStartLoad: false,
        maxBufferLength: 6,
        maxMaxBufferLength: 10,
        startLevel: 0,
        capLevelToPlayerSize: true
      });
      previewHlsRef.current = phls;
      phls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        if (data.levels && data.levels.length > 0) {
          let lowIdx = 0;
          let lowBitrate = data.levels[0]?.bitrate || Infinity;
          data.levels.forEach((lv, idx) => {
            if ((lv.bitrate || Infinity) < lowBitrate) {
              lowBitrate = lv.bitrate || Infinity;
              lowIdx = idx;
            }
          });
          phls.currentLevel = lowIdx;
          phls.loadLevel = lowIdx;
          phls.startLevel = lowIdx;
        }
        phls.startLoad(0);
      });
      phls.loadSource(previewSafeSrc);
      phls.attachMedia(pv);
      return;
    }

    if (!isHlsSource) {
      pv.src = previewSafeSrc;
      pv.load();
    }
  }, [isHlsSource, previewSafeSrc]);

  const findNearestCachedFrame = useCallback((targetSec: number): string | null => {
    const cache = previewCacheRef.current;
    if (!cache.size) return null;
    const exactBucket = Math.round(targetSec / 3) * 3;
    const exact = cache.get(exactBucket);
    if (exact) return exact;
    let bestUrl: string | null = null;
    let bestDiff = 18;
    for (const [bucket, dataUrl] of cache.entries()) {
      const diff = Math.abs(bucket - targetSec);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestUrl = dataUrl;
      }
    }
    return bestUrl;
  }, []);

  const capturePreviewFrame = useCallback(() => {
    const pv = previewVideoRef.current;
    const canvas = previewCanvasRef.current;
    if (!pv || !canvas || pv.readyState < 2) return;
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(pv, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
      const bucket = pendingPreviewBucketRef.current ?? Math.round((pv.currentTime || 0) / 3) * 3;
      if (previewCacheRef.current.size >= 180) {
        const firstKey = previewCacheRef.current.keys().next().value;
        if (typeof firstKey === 'number') previewCacheRef.current.delete(firstKey);
      }
      previewCacheRef.current.set(bucket, dataUrl);
      setHoverPreview((prev) => (prev ? { ...prev, frameUrl: dataUrl } : prev));
    } catch {
      // ignore cross-origin restrictions on unproxied external mirrors
    }
  }, []);

  const handleSeekBarHover = useCallback(
    (clientX: number, rect: DOMRect) => {
      if (!rect.width || duration <= 0) return;
      initScrubberPreviewEngine();
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const hoverTime = pct * duration;
      const bucket = Math.round(hoverTime / 3) * 3;
      const hitSkip = skipIntervals.find(
        (iv) => hoverTime >= iv.startTime && hoverTime <= iv.endTime
      );

      let frameUrl: string | null = previewCacheRef.current.get(bucket) ?? findNearestCachedFrame(hoverTime);

      // Capture live video frame immediately when hovering near active playback time
      if (!frameUrl && Math.abs(hoverTime - currentTime) <= 3 && videoRef.current && previewCanvasRef.current && videoRef.current.readyState >= 2) {
        try {
          const ctx = previewCanvasRef.current.getContext('2d');
          if (ctx) {
            ctx.drawImage(videoRef.current, 0, 0, previewCanvasRef.current.width, previewCanvasRef.current.height);
            frameUrl = previewCanvasRef.current.toDataURL('image/jpeg', 0.65);
            previewCacheRef.current.set(bucket, frameUrl);
          }
        } catch {
          frameUrl = null;
        }
      }

      const pv = previewVideoRef.current;
      if (pv && pv.readyState >= 1) {
        const now = Date.now();
        if (now - lastPreviewSeekRef.current > 140) {
          lastPreviewSeekRef.current = now;
          pendingPreviewBucketRef.current = bucket;
          try {
            if (isHlsSource && previewHlsRef.current) {
              previewHlsRef.current.startLoad(Math.max(0, hoverTime - 1));
            }
            pv.currentTime = hoverTime;
          } catch {
            // ignore seek restrictions
          }
        }
      }

      setHoverPreview({
        pct: pct * 100,
        time: hoverTime,
        chapter: hitSkip ? hitSkip.type : null,
        frameUrl: frameUrl || null
      });
    },
    [
      duration,
      initScrubberPreviewEngine,
      skipIntervals,
      findNearestCachedFrame,
      currentTime,
      isHlsSource
    ]
  );

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onMouseMove={scheduleHide}
      onTouchStart={scheduleHide}
      onKeyDown={(e) => {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          seekBy(-15);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          seekBy(15);
        } else if (e.key === ' ' || e.key.toLowerCase() === 'k') {
          e.preventDefault();
          togglePlay();
        }
      }}
      className="group relative aspect-video w-full overflow-hidden rounded-2xl border border-line/20 bg-black shadow-[0_20px_60px_rgba(0,0,0,0.65)] outline-none select-none"
    >
      <video
        ref={videoRef}
        playsInline
        crossOrigin="anonymous"
        onClick={togglePlay}
        onTouchEnd={handleTouchTap}
        onPlay={() => setPlaying(true)}
        onPause={() => {
          setPlaying(false);
          const v = videoRef.current;
          if (v && v.currentTime > 1) {
            lastSavedProgressTimeRef.current = v.currentTime;
            onProgress?.(v.currentTime, v.duration || 0);
          }
        }}
        onSeeked={() => {
          const v = videoRef.current;
          if (v && v.currentTime > 1) {
            lastSavedProgressTimeRef.current = v.currentTime;
            onProgress?.(v.currentTime, v.duration || 0);
          }
        }}
        onTimeUpdate={() => {
          const v = videoRef.current;
          if (!v) return;
          setCurrentTime(v.currentTime);
          readActiveCues();
          if (v.buffered.length > 0 && v.duration > 0) {
            setBufferedPct(Math.min(100, (v.buffered.end(v.buffered.length - 1) / v.duration) * 100));
          }
          if (!nearEndFiredRef.current && v.duration >= 45 && v.currentTime / v.duration >= 0.85) {
            nearEndFiredRef.current = true;
            onNearEnd?.();
          }
          if (Math.abs(v.currentTime - lastSavedProgressTimeRef.current) >= 3) {
            lastSavedProgressTimeRef.current = v.currentTime;
            onProgress?.(v.currentTime, v.duration || 0);
          }
        }}
        onLoadedMetadata={() => {
          const v = videoRef.current;
          if (!v) return;
          setDuration(v.duration || 0);
          v.volume = volume;
          v.muted = muted;
          if (initialTime > 5 && v.duration && initialTime < v.duration - 15) {
            v.currentTime = initialTime;
          }
          applyActiveTextTrack();
        }}
        onEnded={() => {
          setPlaying(false);
          if (autoNext && !upNextDismissed) onEnded?.();
        }}
        className="h-full w-full bg-black object-contain"
      >
        {orderedTracks.map((tr, idx) => (
          <track
            key={`${tr.url}-${idx}`}
            src={tr.url}
            label={formatSubtitleDisplayLabel(tr.label, tr.lang)}
            srcLang={tr.lang || undefined}
            default={idx === activeTrack}
            kind={(tr.kind as 'captions' | 'subtitles') || 'captions'}
          />
        ))}
      </video>

      {/* Low-bitrate hidden scrubber video & canvas for true full-episode timeline thumbnails */}
      <canvas ref={previewCanvasRef} width={160} height={90} className="hidden" />
      <video
        ref={previewVideoRef}
        muted
        playsInline
        preload="metadata"
        crossOrigin="anonymous"
        onSeeked={capturePreviewFrame}
        className="pointer-events-none hidden"
      />

      {/* Cinema-Grade Subtitle Overlay with full hardsub masking band for non-English translations */}
      {captionLines.length > 0 && (
        <div
          aria-live="polite"
          className={`pointer-events-none absolute inset-x-2 z-20 flex flex-col items-center text-center transition-all duration-200 sm:inset-x-10 ${
            subPos === 'top'
              ? 'top-2 sm:top-4'
              : showControls || !playing
                ? 'bottom-20 sm:bottom-24'
                : 'bottom-3 sm:bottom-6'
          }`}
        >
          <p
            style={
              subStyle === 'outline'
                ? {
                    textShadow:
                      '0 2px 6px rgba(0,0,0,0.98), 0 0 14px rgba(0,0,0,0.92), 1.5px 1.5px 0 #000, -1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 0 1.5px 0 #000, 0 -1.5px 0 #000'
                  }
                : undefined
            }
            className={`whitespace-pre-line font-sans font-bold tracking-[0.012em] leading-[1.35] text-white ${
              subStyle === 'opaque'
                ? 'w-full max-w-[94%] rounded-xl bg-black/95 px-5 py-2.5 text-[15px] shadow-[0_10px_32px_rgba(0,0,0,0.96)] sm:max-w-[82%] sm:text-xl md:text-[22px]'
                : subStyle === 'soft'
                  ? 'max-w-[92%] rounded-md bg-black/65 px-4 py-1 text-[15px] backdrop-blur-[2px] sm:max-w-[82%] sm:text-xl md:text-[22px]'
                  : 'max-w-[92%] px-2 py-0.5 text-[16px] sm:max-w-[82%] sm:text-xl md:text-2xl'
            }`}
          >
            {captionLines.join('\n')}
          </p>
        </div>
      )}

      {/* Always-accessible On-Screen Next Episode Pill */}
      {hasNextEp && onNextEp && !showUpNext && (
        <button
          type="button"
          onClick={onNextEp}
          className={`absolute end-4 top-4 z-20 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-accent-hi/50 bg-surface/90 px-3.5 py-1.5 text-xs font-bold text-text shadow-lg backdrop-blur-md transition-all hover:border-accent-hi hover:bg-accent hover:text-white ${
            showControls || !playing ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <span>
            {labels.nextEp || 'Next'}
            {typeof nextEpNumber === 'number' ? ` · EP ${nextEpNumber}` : ''}
          </span>
          <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}

      {seekFeedback && (
        <div
          key={seekFeedback.key}
          className={`pointer-events-none absolute top-1/2 z-20 -translate-y-1/2 rounded-xl border border-line/30 bg-surface/90 px-3.5 py-2 text-xs font-bold tabular-nums text-text shadow-lg ${
            seekFeedback.delta < 0 ? 'start-6' : 'end-6'
          }`}
        >
          {seekFeedback.delta < 0 ? `${seekFeedback.delta}s` : `+${seekFeedback.delta}s`}
        </div>
      )}

      {autoSkipToast && (
        <div className="pointer-events-none absolute bottom-24 end-4 z-20 inline-flex items-center gap-2 rounded-xl border border-accent-hi/50 bg-surface/95 px-3.5 py-2 text-xs font-semibold text-text shadow-xl">
          <FastForward className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
          <span>{autoSkipToast}</span>
        </div>
      )}

      {errorText && (
        <div className="absolute inset-0 grid place-items-center bg-bg/90 p-6 text-center text-sm text-text/85">
          {errorText}
        </div>
      )}

      {/* Prominent Floating Skip Intro / Skip Outro Button (AniSkip or Smart +85s Fallback) */}
      {activeSkip && aniSkipMode === 'button' && (
        <button
          type="button"
          onClick={() => {
            if (videoRef.current) videoRef.current.currentTime = activeSkip.endTime;
          }}
          className="animate-viewIn absolute bottom-24 end-4 z-20 inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-accent-hi bg-surface/95 px-4 py-2 text-xs font-bold text-text shadow-[0_12px_32px_rgba(0,0,0,0.75)] transition-transform hover:scale-105 hover:bg-accent hover:text-white"
        >
          <FastForward className="h-4 w-4 text-accent-hi" aria-hidden="true" />
          <span>{activeSkip.type === 'op' ? labels.skipIntro : labels.skipOutro}</span>
        </button>
      )}

      {showFallbackSkipIntro && (
        <button
          type="button"
          onClick={() => {
            const v = videoRef.current;
            if (!v) return;
            const target = duration > 10 ? Math.min(duration - 5, v.currentTime + 85) : v.currentTime + 85;
            v.currentTime = target;
          }}
          className="animate-viewIn absolute bottom-24 end-4 z-20 inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-accent-hi/60 bg-surface/90 px-3.5 py-2 text-xs font-bold text-text shadow-[0_12px_32px_rgba(0,0,0,0.75)] backdrop-blur-md transition-transform hover:scale-105 hover:bg-accent hover:text-white"
        >
          <FastForward className="h-4 w-4 text-accent-hi" aria-hidden="true" />
          <span>{labels.skipIntroFallback || `${labels.skipIntro} (+85s)`}</span>
        </button>
      )}

      {/* Interactive Up Next Countdown Overlay inside Player */}
      {showUpNext && (
        <div className="animate-viewIn absolute bottom-24 end-4 z-20 w-[min(290px,calc(100%-32px))] overflow-hidden rounded-2xl border border-line/30 bg-surface/95 p-3.5 text-text shadow-[0_18px_48px_rgba(0,0,0,0.85)] backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-accent-hi">
              {labels.upNext || 'Up Next'}
              {typeof nextEpNumber === 'number' ? ` · EP ${nextEpNumber}` : ''}
            </span>
            <span className="tabular-nums font-bold text-text/80">{Math.ceil(remainingSec)}s</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-raised">
            <div
              className="h-full bg-accent-hi transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(5, ((15 - remainingSec) / 15) * 100))}%` }}
            />
          </div>
          <div className="mt-3 flex items-center gap-2">
            {onNextEp && (
              <button
                type="button"
                onClick={onNextEp}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{labels.watchNow || labels.nextEp || 'Next'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setUpNextDismissed(true)}
              className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-raised px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:bg-card hover:text-text"
            >
              {labels.cancel || 'Cancel'}
            </button>
          </div>
        </div>
      )}

      {/* Theater Controls Overlay */}
      <div
        className={`absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-3 pb-3 pt-12 transition-opacity duration-200 ${
          showControls || !playing ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        {/* Seek Bar with Real Episode Frame Hover Thumbnail & Touch Scrubbing */}
        <div
          className="relative mb-2.5 flex items-center"
          onMouseMove={(e) => handleSeekBarHover(e.clientX, e.currentTarget.getBoundingClientRect())}
          onMouseLeave={() => setHoverPreview(null)}
          onTouchMove={(e) => {
            const touch = e.touches?.[0];
            if (touch) handleSeekBarHover(touch.clientX, e.currentTarget.getBoundingClientRect());
          }}
          onTouchEnd={() => setHoverPreview(null)}
        >
          {hoverPreview && duration > 0 && (
            <div
              className="pointer-events-none absolute bottom-7 z-30 -translate-x-1/2 overflow-hidden rounded-xl border border-line/40 bg-surface p-1 shadow-[0_14px_34px_rgba(0,0,0,0.88)]"
              style={{ left: `${Math.max(10, Math.min(90, hoverPreview.pct))}%` }}
            >
              <div className="relative flex h-20 w-36 items-center justify-center overflow-hidden rounded-lg bg-black">
                {hoverPreview.frameUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={hoverPreview.frameUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-[10px] font-mono text-white/60">
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border border-white/25 border-t-accent-hi" />
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-2 py-1">
                  <span className="font-mono text-[11px] font-bold tabular-nums text-white">
                    {formatTime(hoverPreview.time)}
                  </span>
                  {hoverPreview.chapter && (
                    <span className="rounded bg-accent px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-white">
                      {hoverPreview.chapter === 'op' ? 'OP' : 'ED'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/25 transition-all group-hover:h-2">
            <div className="absolute inset-y-0 start-0 bg-white/35" style={{ width: `${bufferedPct}%` }} />
            {duration > 0 &&
              skipIntervals.map((iv) => {
                const startPct = Math.max(0, Math.min(100, (iv.startTime / duration) * 100));
                const widthPct = Math.max(1, Math.min(100 - startPct, ((iv.endTime - iv.startTime) / duration) * 100));
                return (
                  <div
                    key={`${iv.type}-${iv.startTime}`}
                    className="absolute inset-y-0 bg-amber-400/80"
                    style={{ left: `${startPct}%`, width: `${widthPct}%` }}
                  />
                );
              })}
            <div className="absolute inset-y-0 start-0 bg-accent-hi" style={{ width: `${progressPct}%` }} />
          </div>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.5}
            value={currentTime}
            onChange={(e) => {
              const next = Number(e.target.value);
              setCurrentTime(next);
              if (videoRef.current) videoRef.current.currentTime = next;
            }}
            aria-label="Seek"
            className="absolute inset-0 h-5 w-full cursor-pointer opacity-0"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-1 sm:gap-1.5">
            {onPrevEp && (
              <button
                type="button"
                onClick={onPrevEp}
                disabled={!hasPrevEp}
                aria-label={labels.prevEp || 'Previous Episode'}
                title={labels.prevEp || 'Previous Episode'}
                className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 transition-colors hover:bg-white/20 disabled:opacity-35"
              >
                <SkipBack className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              className="grid h-9 w-9 place-items-center rounded-lg bg-[rgb(var(--c-accent))] text-white transition-colors hover:bg-[rgb(var(--c-accent-hi))]"
            >
              {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ps-0.5" />}
            </button>

            {onNextEp && (
              <button
                type="button"
                onClick={onNextEp}
                disabled={!hasNextEp}
                aria-label={labels.nextEp || 'Next Episode'}
                title={labels.nextEp || 'Next Episode'}
                className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 transition-colors hover:bg-white/20 disabled:opacity-35"
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => seekBy(-15)}
              aria-label="-15s"
              title="-15s (←)"
              className="relative hidden h-9 w-9 place-items-center rounded-lg hover:bg-white/15 sm:grid"
            >
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
              <span className="pointer-events-none absolute mt-0.5 font-mono text-[8px] font-black leading-none tracking-tighter">
                15
              </span>
            </button>
            <button
              type="button"
              onClick={() => seekBy(15)}
              aria-label="+15s"
              title="+15s (→)"
              className="relative hidden h-9 w-9 place-items-center rounded-lg hover:bg-white/15 sm:grid"
            >
              <RotateCw className="h-5 w-5" aria-hidden="true" />
              <span className="pointer-events-none absolute mt-0.5 font-mono text-[8px] font-black leading-none tracking-tighter">
                15
              </span>
            </button>

            {/* Mute + Interactive Volume Slider */}
            <div className="flex items-center gap-1.5 rounded-lg px-1 py-0.5 hover:bg-white/10">
              <button
                type="button"
                onClick={() => {
                  const v = videoRef.current;
                  const next = !muted;
                  setMuted(next);
                  localStorage.setItem('loft_hls_muted', next ? '1' : '0');
                  if (v) v.muted = next;
                }}
                aria-label={labels.volume || 'Volume'}
                className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white/15"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-4 w-4" />
                ) : volume < 0.5 ? (
                  <Volume1 className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                aria-label={labels.volume || 'Volume'}
                onChange={(e) => changeVolume(Number(e.target.value))}
                className="hidden h-1.5 w-16 cursor-pointer accent-[rgb(var(--c-accent-hi))] sm:block sm:w-20"
              />
            </div>

            <span className="px-1 text-[11px] font-medium tabular-nums text-white/85 sm:text-xs">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Playback Speed */}
            <label className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold">
              <Gauge className="h-3.5 w-3.5 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
              <select
                value={speed}
                aria-label={labels.speed}
                onChange={(e) => changeSpeed(Number(e.target.value))}
                className="bg-transparent text-xs font-semibold text-white outline-none"
              >
                {SPEED_OPTIONS.map((sp) => (
                  <option key={sp} value={sp} className="bg-[#0d101c] text-white">
                    {sp}x
                  </option>
                ))}
              </select>
            </label>

            {/* Embedded HLS Multi-Audio Selector when stream has >1 audio track */}
            {audioTracks.length > 1 && (
              <label className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold">
                <AudioLines className="h-3.5 w-3.5 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                <select
                  value={activeAudioTrack}
                  aria-label={labels.audioTrack || 'Audio'}
                  onChange={(e) => changeAudioTrack(Number(e.target.value))}
                  className="max-w-[110px] bg-transparent text-xs font-semibold text-white outline-none"
                >
                  {audioTracks.map((tr) => (
                    <option key={tr.id} value={tr.id} className="bg-[#0d101c] text-white">
                      {tr.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Real HLS Quality Level */}
            {levels.length > 0 && (
              <label className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                <select
                  value={activeLevel}
                  aria-label={labels.quality}
                  onChange={(e) => changeQuality(Number(e.target.value))}
                  className="bg-transparent text-xs font-semibold text-white outline-none"
                >
                  <option value={-1} className="bg-[#0d101c] text-white">
                    {labels.auto}
                  </option>
                  {levels.map((lv) => (
                    <option key={lv.index} value={lv.index} className="bg-[#0d101c] text-white">
                      {lv.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Subtitle / CC Track Selector + Style + Top/Bottom Position */}
            {orderedTracks.length > 0 && (
              <div className="inline-flex items-center gap-1">
                <label className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold">
                  <Captions className="h-3.5 w-3.5 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                  <select
                    value={activeTrack}
                    aria-label={labels.subtitles}
                    onChange={(e) => {
                      const nextIdx = Number(e.target.value);
                      setActiveTrack(nextIdx);
                      const picked = orderedTracks[nextIdx];
                      if (picked?.lang) onSelectSubLang?.(picked.lang);
                    }}
                    className="max-w-[130px] bg-transparent text-xs font-semibold text-white outline-none"
                  >
                    <option value={-1} className="bg-[#0d101c] text-white">
                      {labels.subtitlesOff}
                    </option>
                    {orderedTracks.map((tr, idx) => (
                      <option key={`${tr.url}-${idx}`} value={idx} className="bg-[#0d101c] text-white">
                        {formatSubtitleDisplayLabel(tr.label, tr.lang)}
                      </option>
                    ))}
                  </select>
                </label>

                {activeTrack >= 0 && (
                  <>
                    <button
                      type="button"
                      onClick={cycleSubStyle}
                      title={`Style: ${subStyle}`}
                      aria-label={`Subtitle style: ${subStyle}`}
                      className="grid h-[34px] w-[34px] place-items-center rounded-lg bg-white/10 text-white/90 transition-colors hover:bg-white/20"
                    >
                      <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={toggleSubPos}
                      title={subPos === 'bottom' ? labels.subPosTop || 'Top' : labels.subPosBottom || 'Bottom'}
                      aria-label={subPos === 'bottom' ? labels.subPosTop || 'Top' : labels.subPosBottom || 'Bottom'}
                      className="grid h-[34px] w-[34px] place-items-center rounded-lg bg-white/10 text-white/90 transition-colors hover:bg-white/20"
                    >
                      {subPos === 'bottom' ? (
                        <ArrowUpToLine className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={togglePiP}
              aria-label={labels.pip}
              title={labels.pip}
              className="hidden h-9 w-9 place-items-center rounded-lg hover:bg-white/15 sm:grid"
            >
              <PictureInPicture2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={labels.fullscreen}
              className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/15"
            >
              {isFs ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
