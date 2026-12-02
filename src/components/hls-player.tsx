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
  SlidersHorizontal,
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
  labels,
  onProgress,
  onEnded
}: {
  src: string;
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
  labels: {
    quality: string;
    speed: string;
    auto: string;
    subtitles: string;
    subtitlesOff: string;
    skipIntro: string;
    skipOutro: string;
    pip: string;
    fullscreen: string;
    streamError: string;
  };
  onProgress?: (time: number, duration: number) => void;
  onEnded?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const autoSkippedRef = useRef<Set<string>>(new Set());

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
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapRef = useRef<{ time: number; zone: 'left' | 'right' } | null>(null);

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
    autoSkippedRef.current.clear();

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const isM3u8 = src.toLowerCase().includes('.m3u8');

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

    // Native HLS (Safari/iOS) or direct MP4/WebM
    video.src = src;
    video.playbackRate = speed;
    return () => {
      video.removeAttribute('src');
      video.load();
    };
  }, [src, defaultQuality, initialTime, labels.streamError, speed]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    if (!tracks.length || !autoSyncSubs) {
      setActiveTrack(-1);
      return;
    }
    const langMatchMap: Record<string, RegExp> = {
      pt: /^pt\b|pt-br|por|portugu|brasil|brazil/i,
      en: /^en\b|eng|english/i,
      bn: /^bn\b|ben|bengali|bangla/i,
      hi: /^hi\b|hin|hindi/i,
      es: /^es\b|spa|spanish|espa[nñ]ol/i,
      fr: /^fr\b|fre|fra|french|fran[cç]ais/i,
      de: /^de\b|ger|deu|german|deutsch/i,
      ja: /^ja\b|jpn|japanese|日本語/i,
      ko: /^ko\b|kor|korean|한국어/i,
      ru: /^ru\b|rus|russian|русский/i,
      zh: /^zh\b|chi|zho|chinese|mandarin|中文/i,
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
  }, [aniSkipMode, activeSkip]);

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

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={scheduleHide}
      onTouchStart={scheduleHide}
      className="group relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-black shadow-[0_20px_60px_rgba(0,0,0,0.65)] select-none"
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
          if (Math.floor(v.currentTime) % 5 === 0) {
            onProgress?.(v.currentTime, v.duration || 0);
          }
        }}
        onLoadedMetadata={() => {
          const v = videoRef.current;
          if (!v) return;
          setDuration(v.duration || 0);
          if (initialTime > 5 && v.duration && initialTime < v.duration - 15) {
            v.currentTime = initialTime;
          }
          applyActiveTextTrack();
        }}
        onEnded={() => {
          setPlaying(false);
          if (autoNext) onEnded?.();
        }}
        className="h-full w-full bg-black object-contain"
      >
        {tracks.map((tr, idx) => (
          <track
            key={tr.url}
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
          className={`pointer-events-none absolute top-1/2 z-20 -translate-y-1/2 rounded-full bg-black/75 px-3.5 py-2 text-xs font-bold text-white shadow-lg backdrop-blur-sm ${
            seekFeedback.dir === 'back' ? 'start-6' : 'end-6'
          }`}
        >
          {seekFeedback.dir === 'back' ? '-10s' : '+10s'}
        </div>
      )}

      {errorText && (
        <div className="absolute inset-0 grid place-items-center bg-black/80 p-6 text-center text-sm text-white/85">
          {errorText}
        </div>
      )}

      {/* Floating AniSkip Skip Intro / Outro button */}
      {activeSkip && aniSkipMode === 'button' && (
        <button
          type="button"
          onClick={() => {
            if (videoRef.current) videoRef.current.currentTime = activeSkip.endTime;
          }}
          className="absolute bottom-20 end-4 z-20 inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/25 bg-black/80 px-4 py-2 text-xs font-bold text-white shadow-xl backdrop-blur-md transition-transform hover:scale-105 hover:bg-accent"
        >
          <FastForward className="h-4 w-4" aria-hidden="true" />
          <span>{activeSkip.type === 'op' ? labels.skipIntro : labels.skipOutro}</span>
        </button>
      )}

      {/* Theater Controls Overlay */}
      <div
        className={`absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-3 pb-3 pt-10 transition-opacity duration-200 ${
          showControls || !playing ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Seek Bar */}
        <div className="relative mb-2.5 flex items-center">
          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/20">
            <div className="absolute inset-y-0 start-0 bg-white/30" style={{ width: `${bufferedPct}%` }} />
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
            className="absolute inset-0 h-4 w-full cursor-pointer opacity-0"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 hover:bg-[rgb(var(--c-accent))]"
            >
              {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ps-0.5" />}
            </button>
            <button
              type="button"
              onClick={() => seekBy(-10)}
              aria-label="-10s"
              className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/15"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => seekBy(10)}
              aria-label="+10s"
              className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/15"
            >
              <RotateCw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                const v = videoRef.current;
                if (!v) return;
                v.muted = !muted;
                setMuted(!muted);
              }}
              aria-label="Mute"
              className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/15"
            >
              {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <span className="px-1 text-xs font-medium tabular-nums text-white/85">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Playback Speed */}
            <label className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold">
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
              <label className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold">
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
              <label className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold">
                <Captions className="h-3.5 w-3.5 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                <select
                  value={activeTrack}
                  aria-label={labels.subtitles}
                  onChange={(e) => setActiveTrack(Number(e.target.value))}
                  className="max-w-[110px] bg-transparent text-xs font-semibold text-white outline-none"
                >
                  <option value={-1} className="bg-[#0d101c] text-white">
                    {labels.subtitlesOff}
                  </option>
                  {tracks.map((tr, idx) => (
                    <option key={tr.url} value={idx} className="bg-[#0d101c] text-white">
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
