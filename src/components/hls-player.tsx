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

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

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
    .trim();
}

export function HlsVideoPlayer({
  src,
  forceHls = false,
  poster,
  previewFallback,
  tracks = [],
  skipIntervals = [],
  aniSkipMode = 'button',
  defaultQuality = 'highest',
  defaultSpeed = 1,
  initialTime = 0,
  preferredLang = 'en',
  autoSyncSubs = true,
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
  const autoSkippedRef = useRef<Set<string>>(new Set());
  const nearEndFiredRef = useRef(false);
  const networkRetryCountRef = useRef(0);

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
  const [captionLines, setCaptionLines] = useState<string[]>([]);
  const [speed, setSpeed] = useState<number>(defaultSpeed);
  const [isFs, setIsFs] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [showControls, setShowControls] = useState(true);
  const [seekFeedback, setSeekFeedback] = useState<{ dir: 'back' | 'fwd'; key: number } | null>(null);
  const [autoSkipToast, setAutoSkipToast] = useState<string | null>(null);
  const [upNextDismissed, setUpNextDismissed] = useState(false);
  const [hoverPreview, setHoverPreview] = useState<{
    pct: number;
    time: number;
    chapter: 'op' | 'ed' | null;
    frameUrl: string | null;
  } | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastPreviewSeekRef = useRef<number>(0);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapRef = useRef<{ time: number; zone: 'left' | 'right' } | null>(null);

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
  const appliedInitialSeekRef = useRef(false);
  const mediaRecoveryCountRef = useRef(0);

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
    const pref = preferredLang.toLowerCase().slice(0, 2);
    return [...tracks].sort((a, b) => {
      const aMatch = (a.lang || '').toLowerCase().startsWith(pref) ? 0 : 1;
      const bMatch = (b.lang || '').toLowerCase().startsWith(pref) ? 0 : 1;
      return aMatch - bMatch;
    });
  }, [tracks, preferredLang]);

  // Restore saved volume, mute state, and subtitle position
  useEffect(() => {
    const savedVol = Number(localStorage.getItem('loft_hls_volume'));
    const savedMute = localStorage.getItem('loft_hls_muted') === '1';
    const savedSubPos = localStorage.getItem('loft_sub_pos');
    if (savedSubPos === 'top' || savedSubPos === 'bottom') {
      setSubPos(savedSubPos);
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
        const pref = preferredLangRef.current.toLowerCase().slice(0, 2);
        const prefHit = mapped.find(
          (m) => m.lang.startsWith(pref) || m.name.toLowerCase().includes(pref)
        );
        if (prefHit && hls.audioTrack !== prefHit.id) {
          hls.audioTrack = prefHit.id;
          setActiveAudioTrack(prefHit.id);
        } else {
          setActiveAudioTrack(hls.audioTrack >= 0 ? hls.audioTrack : mapped[0].id);
        }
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

  useEffect(() => {
    function onExternalSeek(e: Event) {
      const target = (e as CustomEvent<number>).detail;
      if (typeof target === 'number' && Number.isFinite(target) && videoRef.current) {
        videoRef.current.currentTime = Math.max(0, target);
      }
    }
    window.addEventListener('loft:hls-seek', onExternalSeek);
    return () => window.removeEventListener('loft:hls-seek', onExternalSeek);
  }, []);

  useEffect(() => {
    if (!orderedTracks.length || !autoSyncSubs) {
      setActiveTrack(-1);
      return;
    }
    const langMatchMap: Record<string, RegExp> = {
      pt: /^pt\b|pt-br|pob|por|portugu|brasil|brazil/i,
      en: /^en\b|eng|english/i,
      bn: /^bn\b|ben|bengali|bangla/i,
      hi: /^hi\b|hin|hindi/i,
      es: /^es\b|spa|spanish|espa[nñ]ol/i,
      fr: /^fr\b|fre|fra|french|fran[cç]ais/i,
      de: /^de\b|ger|deu|german|deutsch/i,
      ja: /^ja\b|jpn|japanese|日本語/i,
      ko: /^ko\b|kor|korean|한국어/i,
      ru: /^ru\b|rus|russian|русский/i,
      zh: /^zh\b|chi|zho|zht|chinese|mandarin|中文/i,
      ar: /^ar\b|ara|arabic|العربية/i
    };
    const rx = langMatchMap[preferredLang] || langMatchMap.en;
    const matchTrack = (tr: HlsSubtitleTrack, pattern: RegExp) =>
      pattern.test(tr.label) || (tr.lang ? pattern.test(tr.lang) : false);

    const preferredIdx = orderedTracks.findIndex((tr) => matchTrack(tr, rx));
    const fallbackIdx = orderedTracks.findIndex((tr) => matchTrack(tr, langMatchMap.en));
    setActiveTrack(preferredIdx >= 0 ? preferredIdx : fallbackIdx >= 0 ? fallbackIdx : 0);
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

  // Keep TextTracks in 'hidden' mode so browser fetches & parses VTT without drawing native overlapping captions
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

  const seekBy = useCallback(
    (delta: number) => {
      const v = videoRef.current;
      if (!v) return;
      v.currentTime = Math.max(0, Math.min(v.duration || Infinity, v.currentTime + delta));
      setSeekFeedback({ dir: delta < 0 ? 'back' : 'fwd', key: Date.now() });
      setTimeout(() => setSeekFeedback((cur) => (cur && Date.now() - cur.key >= 600 ? null : cur)), 650);
      scheduleHide();
    },
    [scheduleHide]
  );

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
      seekBy(zone === 'left' ? -10 : 10);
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

  const resolvedFallbackPoster = previewFallback || poster || '';

  const handleSeekBarHover = useCallback(
    (clientX: number, rect: DOMRect) => {
      if (!rect.width || duration <= 0) return;
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const hoverTime = pct * duration;
      const hitSkip = skipIntervals.find(
        (iv) => hoverTime >= iv.startTime && hoverTime <= iv.endTime
      );

      let capturedUrl: string | null = hoverPreview?.frameUrl ?? null;
      const pv = previewVideoRef.current;
      if (!isHlsSource && pv && pv.readyState >= 2) {
        const now = Date.now();
        if (now - lastPreviewSeekRef.current > 140) {
          lastPreviewSeekRef.current = now;
          try {
            pv.currentTime = hoverTime;
          } catch {
            // ignore seek restrictions
          }
        }
      } else if (isHlsSource && videoRef.current && previewCanvasRef.current && videoRef.current.readyState >= 2) {
        try {
          const ctx = previewCanvasRef.current.getContext('2d');
          if (ctx && Math.abs(hoverTime - currentTime) < 12) {
            ctx.drawImage(videoRef.current, 0, 0, previewCanvasRef.current.width, previewCanvasRef.current.height);
            capturedUrl = previewCanvasRef.current.toDataURL('image/jpeg', 0.65);
          } else {
            capturedUrl = resolvedFallbackPoster || null;
          }
        } catch {
          capturedUrl = resolvedFallbackPoster || null;
        }
      }

      setHoverPreview({
        pct: pct * 100,
        time: hoverTime,
        chapter: hitSkip ? hitSkip.type : null,
        frameUrl: capturedUrl
      });
    },
    [duration, skipIntervals, isHlsSource, currentTime, resolvedFallbackPoster, hoverPreview?.frameUrl]
  );

  const capturePreviewFrame = useCallback(() => {
    const pv = previewVideoRef.current;
    const canvas = previewCanvasRef.current;
    if (!pv || !canvas) return;
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(pv, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
      setHoverPreview((prev) => (prev ? { ...prev, frameUrl: dataUrl } : prev));
    } catch {
      // cross-origin canvas taint -> cleanly fall back to poster frame
    }
  }, []);

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={scheduleHide}
      onTouchStart={scheduleHide}
      className="group relative aspect-video w-full overflow-hidden rounded-2xl border border-line/20 bg-black shadow-[0_20px_60px_rgba(0,0,0,0.65)] select-none"
    >
      <video
        ref={videoRef}
        poster={poster}
        playsInline
        crossOrigin="anonymous"
        onClick={togglePlay}
        onTouchEnd={handleTouchTap}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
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
          if (Math.floor(v.currentTime) % 5 === 0) {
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
            label={tr.label}
            srcLang={tr.lang || undefined}
            default={idx === activeTrack}
            kind={(tr.kind as 'captions' | 'subtitles') || 'captions'}
          />
        ))}
      </video>

      {/* Lightweight canvas & optional direct MP4 scrubber preview */}
      <canvas ref={previewCanvasRef} width={160} height={90} className="hidden" />
      {!isHlsSource && src && (
        <video
          ref={previewVideoRef}
          src={src}
          muted
          playsInline
          preload="metadata"
          crossOrigin="anonymous"
          onSeeked={capturePreviewFrame}
          className="pointer-events-none hidden"
        />
      )}

      {/* Custom Crisp Subtitle Overlay (Never collides with bottom transport bar & can be moved to top) */}
      {captionLines.length > 0 && (
        <div
          aria-live="polite"
          className={`pointer-events-none absolute inset-x-10 z-20 flex flex-col items-center gap-1 text-center transition-all duration-200 sm:inset-x-24 ${
            subPos === 'top'
              ? 'top-4 sm:top-6'
              : showControls || !playing
                ? 'bottom-24 sm:bottom-28'
                : 'bottom-5 sm:bottom-7'
          }`}
        >
          <div className="max-w-[92%] whitespace-pre-line rounded-lg bg-black/80 px-3.5 py-1.5 text-sm font-semibold leading-snug text-white shadow-[0_6px_22px_rgba(0,0,0,0.85)] backdrop-blur-sm sm:max-w-[80%] sm:text-base md:text-lg">
            {captionLines.join('\n')}
          </div>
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
          className={`pointer-events-none absolute top-1/2 z-20 -translate-y-1/2 rounded-xl border border-line/30 bg-surface/90 px-3.5 py-2 text-xs font-bold text-text shadow-lg ${
            seekFeedback.dir === 'back' ? 'start-6' : 'end-6'
          }`}
        >
          {seekFeedback.dir === 'back' ? '-10s' : '+10s'}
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
        {/* Seek Bar with YouTube-Style Hover Thumbnail & Timestamp Preview */}
        <div
          className="relative mb-2.5 flex items-center"
          onMouseMove={(e) => handleSeekBarHover(e.clientX, e.currentTarget.getBoundingClientRect())}
          onMouseLeave={() => setHoverPreview(null)}
        >
          {hoverPreview && duration > 0 && (
            <div
              className="pointer-events-none absolute bottom-7 z-30 -translate-x-1/2 overflow-hidden rounded-xl border border-line/35 bg-surface p-1 shadow-[0_14px_34px_rgba(0,0,0,0.85)]"
              style={{ left: `${Math.max(10, Math.min(90, hoverPreview.pct))}%` }}
            >
              <div className="relative h-20 w-36 overflow-hidden rounded-lg bg-black">
                {(hoverPreview.frameUrl || resolvedFallbackPoster) && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={hoverPreview.frameUrl || resolvedFallbackPoster}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover opacity-90"
                  />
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
              onClick={() => seekBy(-10)}
              aria-label="-10s"
              title="-10s"
              className="relative hidden h-9 w-9 place-items-center rounded-lg hover:bg-white/15 sm:grid"
            >
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
              <span className="pointer-events-none absolute mt-0.5 font-mono text-[8px] font-black leading-none tracking-tighter">
                10
              </span>
            </button>
            <button
              type="button"
              onClick={() => seekBy(10)}
              aria-label="+10s"
              title="+10s"
              className="relative hidden h-9 w-9 place-items-center rounded-lg hover:bg-white/15 sm:grid"
            >
              <RotateCw className="h-5 w-5" aria-hidden="true" />
              <span className="pointer-events-none absolute mt-0.5 font-mono text-[8px] font-black leading-none tracking-tighter">
                10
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
                className="h-1.5 w-16 cursor-pointer accent-[rgb(var(--c-accent-hi))] sm:w-20"
              />
            </div>

            <span className="px-1 text-xs font-medium tabular-nums text-white/85">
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

            {/* Subtitle / CC Track Selector + Top/Bottom Position Toggle */}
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
                        {tr.label}
                      </option>
                    ))}
                  </select>
                </label>

                {activeTrack >= 0 && (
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
