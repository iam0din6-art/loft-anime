'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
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

export function HlsVideoPlayer({
  src,
  forceHls = false,
  poster,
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
  onEnded
}: {
  src: string;
  forceHls?: boolean;
  poster?: string;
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
    skipOutro: string;
    skippedIntro?: string;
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
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const autoSkippedRef = useRef<Set<string>>(new Set());
  const nearEndFiredRef = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedPct, setBufferedPct] = useState(0);
  const [levels, setLevels] = useState<QualityLevel[]>([]);
  const [activeLevel, setActiveLevel] = useState<number>(-1);
  const [activeTrack, setActiveTrack] = useState<number>(-1);
  const [speed, setSpeed] = useState<number>(defaultSpeed);
  const [isFs, setIsFs] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [showControls, setShowControls] = useState(true);
  const [seekFeedback, setSeekFeedback] = useState<{ dir: 'back' | 'fwd'; key: number } | null>(null);
  const [autoSkipToast, setAutoSkipToast] = useState<string | null>(null);
  const [upNextDismissed, setUpNextDismissed] = useState(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapRef = useRef<{ time: number; zone: 'left' | 'right' } | null>(null);

  // Restore saved volume & mute state
  useEffect(() => {
    const savedVol = Number(localStorage.getItem('loft_hls_volume'));
    const savedMute = localStorage.getItem('loft_hls_muted') === '1';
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
    setUpNextDismissed(false);
    nearEndFiredRef.current = false;
    autoSkippedRef.current.clear();

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const isM3u8 = forceHls || src.toLowerCase().includes('.m3u8');

    if (isM3u8 && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        backBufferLength: 60
      });
      hlsRef.current = hls;
      hls.loadSource(src);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        const parsedLevels: QualityLevel[] = (data.levels || [])
          .map((lv, index) => ({
            index,
            height: lv.height || 0,
            label: lv.height ? `${lv.height}p` : `${Math.round((lv.bitrate || 0) / 1000)}k`
          }))
          .sort((a, b) => b.height - a.height || (data.levels[b.index]?.bitrate || 0) - (data.levels[a.index]?.bitrate || 0));
        setLevels(parsedLevels);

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

        if (initialTime > 5 && video.duration && initialTime < video.duration - 15) {
          video.currentTime = initialTime;
        }
        video.playbackRate = speed;
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            setErrorText(labels.streamError);
            hls.destroy();
          }
        }
      });

      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    }

    video.src = src;
    video.playbackRate = speed;
    return () => {
      video.removeAttribute('src');
      video.load();
    };
  }, [src, forceHls, defaultQuality, initialTime, labels.streamError, speed]);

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
    if (!tracks.length || !autoSyncSubs) {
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

    const preferredIdx = tracks.findIndex((tr) => matchTrack(tr, rx));
    const fallbackIdx = tracks.findIndex((tr) => matchTrack(tr, langMatchMap.en));
    setActiveTrack(preferredIdx >= 0 ? preferredIdx : fallbackIdx >= 0 ? fallbackIdx : 0);
  }, [tracks, preferredLang, autoSyncSubs]);

  const applyActiveTextTrack = useCallback(() => {
    const v = videoRef.current;
    if (!v || !v.textTracks) return;
    for (let i = 0; i < v.textTracks.length; i++) {
      v.textTracks[i].mode = i === activeTrack ? 'showing' : 'disabled';
    }
  }, [activeTrack]);

  useEffect(() => {
    applyActiveTextTrack();
    const v = videoRef.current;
    const list = v?.textTracks;
    if (!list) return;
    list.addEventListener('addtrack', applyActiveTextTrack);
    return () => list.removeEventListener('addtrack', applyActiveTextTrack);
  }, [applyActiveTextTrack, tracks]);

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

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={scheduleHide}
      onTouchStart={scheduleHide}
      className="group relative aspect-video w-full overflow-hidden rounded-2xl border border-white/15 bg-black shadow-[0_20px_60px_rgba(0,0,0,0.65)] select-none"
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
        {tracks.map((tr, idx) => (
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

      {seekFeedback && (
        <div
          key={seekFeedback.key}
          className={`pointer-events-none absolute top-1/2 z-20 -translate-y-1/2 rounded-full bg-black/80 px-3.5 py-2 text-xs font-bold text-white shadow-lg ${
            seekFeedback.dir === 'back' ? 'start-6' : 'end-6'
          }`}
        >
          {seekFeedback.dir === 'back' ? '-10s' : '+10s'}
        </div>
      )}

      {autoSkipToast && (
        <div className="pointer-events-none absolute bottom-20 end-4 z-20 inline-flex items-center gap-2 rounded-xl border border-accent-hi/50 bg-[#0d101c]/95 px-3.5 py-2 text-xs font-semibold text-white shadow-xl">
          <FastForward className="h-3.5 w-3.5 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
          <span>{autoSkipToast}</span>
        </div>
      )}

      {errorText && (
        <div className="absolute inset-0 grid place-items-center bg-black/85 p-6 text-center text-sm text-white/85">
          {errorText}
        </div>
      )}

      {/* Prominent Floating Skip Intro / Skip Outro Button when OP/ED starts */}
      {activeSkip && aniSkipMode === 'button' && (
        <button
          type="button"
          onClick={() => {
            if (videoRef.current) videoRef.current.currentTime = activeSkip.endTime;
          }}
          className="animate-viewIn absolute bottom-20 end-4 z-20 inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-[rgb(var(--c-accent-hi))] bg-[#0d101c] px-4 py-2 text-xs font-bold text-white shadow-[0_12px_32px_rgba(0,0,0,0.75)] transition-transform hover:scale-105 hover:bg-[rgb(var(--c-accent))]"
        >
          <FastForward className="h-4 w-4 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
          <span>{activeSkip.type === 'op' ? labels.skipIntro : labels.skipOutro}</span>
        </button>
      )}

      {/* Interactive Up Next Countdown Overlay */}
      {showUpNext && (
        <div className="animate-viewIn absolute bottom-20 end-4 z-20 w-[min(280px,calc(100%-32px))] overflow-hidden rounded-2xl border border-white/20 bg-[#0d101c]/95 p-3.5 text-white shadow-[0_18px_48px_rgba(0,0,0,0.8)]">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[rgb(var(--c-accent-hi))]">
              {labels.upNext || 'Up Next'}
              {typeof nextEpNumber === 'number' ? ` · EP ${nextEpNumber}` : ''}
            </span>
            <span className="tabular-nums font-bold text-white/75">{Math.ceil(remainingSec)}s</span>
          </div>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full bg-[rgb(var(--c-accent-hi))] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(5, ((15 - remainingSec) / 15) * 100))}%` }}
            />
          </div>
          <div className="mt-3 flex items-center gap-2">
            {onNextEp && (
              <button
                type="button"
                onClick={onNextEp}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[rgb(var(--c-accent))] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[rgb(var(--c-accent-hi))]"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{labels.watchNow || labels.nextEp || 'Next'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setUpNextDismissed(true)}
              className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/80 transition-colors hover:bg-white/20 hover:text-white"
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
        {/* Seek Bar */}
        <div className="relative mb-2.5 flex items-center">
          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/25 transition-all group-hover:h-2">
            <div className="absolute inset-y-0 start-0 bg-white/35" style={{ width: `${bufferedPct}%` }} />
            <div className="absolute inset-y-0 start-0 bg-[rgb(var(--c-accent-hi))]" style={{ width: `${progressPct}%` }} />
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
              className="hidden h-9 w-9 place-items-center rounded-lg hover:bg-white/15 sm:grid"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => seekBy(10)}
              aria-label="+10s"
              title="+10s"
              className="hidden h-9 w-9 place-items-center rounded-lg hover:bg-white/15 sm:grid"
            >
              <RotateCw className="h-4 w-4" />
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

          <div className="flex items-center gap-1.5">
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

            {/* Subtitle / CC Track Selector */}
            {tracks.length > 0 && (
              <label className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold">
                <Captions className="h-3.5 w-3.5 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                <select
                  value={activeTrack}
                  aria-label={labels.subtitles}
                  onChange={(e) => {
                    const nextIdx = Number(e.target.value);
                    setActiveTrack(nextIdx);
                    const picked = tracks[nextIdx];
                    if (picked?.lang) onSelectSubLang?.(picked.lang);
                  }}
                  className="max-w-[125px] bg-transparent text-xs font-semibold text-white outline-none"
                >
                  <option value={-1} className="bg-[#0d101c] text-white">
                    {labels.subtitlesOff}
                  </option>
                  {tracks.map((tr, idx) => (
                    <option key={`${tr.url}-${idx}`} value={idx} className="bg-[#0d101c] text-white">
                      {tr.label}
                    </option>
                  ))}
                </select>
              </label>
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
