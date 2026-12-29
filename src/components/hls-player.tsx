'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  AudioLines,
  Bookmark,
  Captions,
  Cast,
  Download,
  FastForward,
  Gauge,
  Layers,
  Lock,
  LockOpen,
  Maximize,
  Minimize,
  Moon,
  Palette,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Volume1,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import {
  cleanSubtitleTextBlock,
  isAssVectorDrawing,
  isRpgHudOrScreenSignText,
  SPOKEN_DIALOGUE_START_RE
} from '@/lib/vtt-clean';
import { clampSubOffset, readAnimeSubOffset, writeAnimeSubOffset } from '@/lib/player-prefs';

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

export interface AudioStreamTrack {
  id: number;
  name: string;
  lang: string;
}

export const SITE_LANGUAGES = [
  { code: 'pt', label: 'Português (BR)', short: 'PT' },
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'es', label: 'Español', short: 'ES' },
  { code: 'fr', label: 'Français', short: 'FR' },
  { code: 'de', label: 'Deutsch', short: 'DE' },
  { code: 'ja', label: '日本語', short: 'JA' },
  { code: 'ko', label: '한국어', short: 'KO' },
  { code: 'ru', label: 'Русский', short: 'RU' },
  { code: 'zh', label: '中文', short: 'ZH' },
  { code: 'ar', label: 'العربية', short: 'AR' },
  { code: 'hi', label: 'हिन्दी', short: 'HI' },
  { code: 'bn', label: 'বাংলা', short: 'BN' }
] as const;

interface ParsedVttCue {
  start: number;
  end: number;
  text: string;
  isSign?: boolean;
}

type SubAppearance = 'outline' | 'soft' | 'opaque';
export type SubSize = 'sm' | 'md' | 'lg' | 'xl';
export type SubColor = 'white' | 'yellow' | 'cyan';
export type SubFont = 'sans' | 'rounded' | 'serif' | 'mono';
export type SubBgOpacity = 'auto' | '0' | '45' | '75' | '95';
export type VideoFilterPreset = 'normal' | 'vivid' | 'warm' | 'bright' | 'sharp';
export type AudioBoostLevel = 1 | 1.25 | 1.5;
export type VideoFitMode = 'contain' | 'cover' | 'fill';
export type SleepTimerMode = 'off' | '15' | '30' | '60' | 'epEnd';

const SUB_SIZE_OPTIONS: { id: SubSize; label: string }[] = [
  { id: 'sm', label: 'S' },
  { id: 'md', label: 'M' },
  { id: 'lg', label: 'L' },
  { id: 'xl', label: 'XL' }
];

const SUB_SIZE_CLASSES: Record<SubSize, string> = {
  sm: 'text-[13px] sm:text-base md:text-lg',
  md: 'text-[16px] sm:text-xl md:text-2xl',
  lg: 'text-[19px] sm:text-2xl md:text-[28px]',
  xl: 'text-[22px] sm:text-[28px] md:text-[34px]'
};

const SUB_SECONDARY_SIZE_CLASSES: Record<SubSize, string> = {
  sm: 'text-[11px] sm:text-xs md:text-sm',
  md: 'text-xs sm:text-sm md:text-base',
  lg: 'text-sm sm:text-base md:text-lg',
  xl: 'text-base sm:text-lg md:text-xl'
};

export const SUB_COLOR_HEX: Record<SubColor, string> = {
  white: '#ffffff',
  yellow: '#fde047',
  cyan: '#67e8f9'
};

export const SUB_FONT_FAMILY: Record<SubFont, string | undefined> = {
  sans: undefined,
  rounded: 'ui-rounded, "SF Pro Rounded", "Hiragino Maru Gothic ProN", "Nunito", sans-serif',
  serif: 'ui-serif, Georgia, Cambria, "Times New Roman", serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
};

export const VIDEO_FILTER_CSS: Record<VideoFilterPreset, string | undefined> = {
  normal: undefined,
  vivid: 'saturate(1.22) contrast(1.08) brightness(1.02)',
  warm: 'sepia(0.11) saturate(1.14) contrast(1.04) brightness(1.02)',
  bright: 'brightness(1.15) contrast(1.06) saturate(1.06)',
  sharp: 'contrast(1.15) saturate(1.1) brightness(1.03)'
};

const VIDEO_AUDIO_GRAPH_CACHE = new WeakMap<
  HTMLVideoElement,
  {
    ctx: AudioContext;
    source: MediaElementAudioSourceNode;
    comp: DynamicsCompressorNode;
    gain: GainNode;
  }
>();

function formatVttTimestamp(sec: number): string {
  const clamped = Math.max(0, sec);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = Math.floor(clamped % 60);
  const ms = Math.round((clamped - Math.floor(clamped)) * 1000) % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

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

export function getLangRegex(code: string): RegExp {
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

export function normalizeLangIso(lang?: string): string {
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

const VTT_SIGN_TAG_RE = /\{\\[^}]*(?:an[4-9]|pos\(|move\(|org\(|clip\(|iclip\()/i;

function cleanCueText(raw: string): string {
  return cleanSubtitleTextBlock(raw);
}

function parseVttTimestamp(raw: string): number | null {
  const token = raw.trim().replace(',', '.');
  const parts = token.split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  let hours = 0;
  let mins = 0;
  let secs = 0;
  if (parts.length === 3) {
    hours = Number(parts[0]);
    mins = Number(parts[1]);
    secs = Number(parts[2]);
  } else {
    mins = Number(parts[0]);
    secs = Number(parts[1]);
  }
  if (!Number.isFinite(hours) || !Number.isFinite(mins) || !Number.isFinite(secs)) return null;
  return hours * 3600 + mins * 60 + secs;
}

function isTopPositionCueSetting(timeLineRest: string): boolean {
  const pctMatch = timeLineRest.match(/\bline:(\d+(?:\.\d+)?)%/i);
  if (pctMatch && Number(pctMatch[1]) <= 45) return true;
  const rowMatch = timeLineRest.match(/\bline:(\d+)(?:\s|$)/i);
  if (rowMatch && Number(rowMatch[1]) >= 0 && Number(rowMatch[1]) <= 5) return true;
  return false;
}

function parseWebVttCues(rawVtt: string): ParsedVttCue[] {
  const text = rawVtt.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!text.trim()) return [];
  const blocks = text.split(/\n{2,}/);
  const cues: ParsedVttCue[] = [];
  const seen = new Set<string>();

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd());
    if (!lines.length) continue;
    const head = lines[0].trim();
    if (
      head.startsWith('WEBVTT') ||
      head.startsWith('NOTE') ||
      head.startsWith('STYLE') ||
      head.startsWith('REGION')
    ) {
      continue;
    }

    const timeLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIdx < 0) continue;

    const timeLine = lines[timeLineIdx];
    const arrowMatch = timeLine.match(
      /^(\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?\s*-->\s*(\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?/
    );
    if (!arrowMatch) continue;

    const [startRaw, restRaw] = timeLine.split('-->');
    const restParts = (restRaw || '').trim().split(/\s+/);
    const endToken = restParts[0] || '';
    const settingsTail = restParts.slice(1).join(' ');
    const start = parseVttTimestamp(startRaw);
    const end = parseVttTimestamp(endToken);
    if (start === null || end === null || end <= start) continue;

    const rawBody = lines.slice(timeLineIdx + 1).join('\n');
    if (isAssVectorDrawing(rawBody)) continue;

    const hasSignMarker =
      rawBody.includes('\u200B') ||
      /\[SIGN\]/i.test(rawBody) ||
      VTT_SIGN_TAG_RE.test(rawBody) ||
      isTopPositionCueSetting(settingsTail);

    const cueText = cleanCueText(rawBody);
    if (!cueText) continue;

    const isSign = hasSignMarker || isRpgHudOrScreenSignText(cueText);
    const dedup = `${start.toFixed(2)}|${end.toFixed(2)}|${cueText}`;
    if (seen.has(dedup)) continue;
    seen.add(dedup);

    cues.push({ start, end, text: cueText, isSign });
  }

  cues.sort((a, b) => a.start - b.start);

  // Drop per-character ASS karaoke/motion-tracking letter explosions (<= 2 non-space chars clustered >= 3 times within +-0.6s)
  const compactLens = cues.map((c) => c.text.replace(/\s+/g, '').length);
  const filteredCues: ParsedVttCue[] = [];
  for (let i = 0; i < cues.length; i++) {
    if (compactLens[i] <= 2) {
      let shortCluster = 0;
      for (let j = Math.max(0, i - 16); j < Math.min(cues.length, i + 17); j++) {
        if (j === i) continue;
        if (compactLens[j] <= 3 && Math.abs(cues[j].start - cues[i].start) <= 0.6) {
          shortCluster += 1;
          if (shortCluster >= 3) break;
        }
      }
      if (shortCluster >= 3) continue;
    }
    filteredCues.push(cues[i]);
  }

  // Detect crowded multi-cue HUD/skill panels regardless of length (Overgeared / RPG system windows)
  for (let i = 0; i < filteredCues.length; i++) {
    const c = filteredCues[i];
    if (c.isSign || SPOKEN_DIALOGUE_START_RE.test(c.text) || /[?!]$/.test(c.text)) {
      continue;
    }
    let simultaneousCount = 0;
    let sameStartSignNeighbors = 0;
    for (let j = Math.max(0, i - 12); j < Math.min(filteredCues.length, i + 13); j++) {
      const other = filteredCues[j];
      if (
        other.start <= c.end &&
        other.end >= c.start &&
        Math.abs(other.start - c.start) <= 0.5 &&
        !SPOKEN_DIALOGUE_START_RE.test(other.text)
      ) {
        simultaneousCount += 1;
        if (Math.abs(other.start - c.start) <= 0.3 && other.isSign) {
          sameStartSignNeighbors += 1;
        }
      }
    }
    if (simultaneousCount >= 3 || (simultaneousCount >= 2 && sameStartSignNeighbors >= 1)) {
      c.isSign = true;
    }
  }

  return filteredCues;
}

export function HlsVideoPlayer({
  animeId,
  src,
  forceHls = false,
  poster,
  backdropArt,
  mediaTitle,
  episodeLabel,
  previewFallback,
  tracks = [],
  skipIntervals = [],
  aniSkipMode = 'button',
  defaultQuality = 'highest',
  defaultSpeed = 1,
  initialTime = 0,
  preferredLang = 'en',
  autoSyncSubs = true,
  autoSyncDub = true,
  forcedAudioLang = 'auto',
  isCleanRawStream = true,
  strictPreferredLang = false,
  autoNext = true,
  hasPrevEp = false,
  hasNextEp = false,
  nextEpNumber,
  onPrevEp,
  onNextEp,
  onSelectSubLang,
  onAudioTracksChange,
  onPlaybackSync,
  dubInitials = [],
  labels,
  mp4QualityOptions = [],
  onSelectMp4Quality,
  onRequestCast,
  sceneBookmarks = [],
  onQuickBookmark,
  onProgress,
  onNearEnd,
  onEnded,
  onStreamError,
  externalAudioUrl,
  externalAudioOffset = 0,
  onExternalAudioError
}: {
  animeId?: number;
  src: string;
  forceHls?: boolean;
  poster?: string;
  backdropArt?: string;
  mediaTitle?: string;
  episodeLabel?: string;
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
  forcedAudioLang?: string;
  isCleanRawStream?: boolean;
  strictPreferredLang?: boolean;
  autoNext?: boolean;
  hasPrevEp?: boolean;
  hasNextEp?: boolean;
  nextEpNumber?: number;
  onPrevEp?: () => void;
  onNextEp?: () => void;
  onSelectSubLang?: (lang: string) => void;
  onAudioTracksChange?: (tracks: AudioStreamTrack[], activeTrackId: number) => void;
  onPlaybackSync?: (time: number, playing: boolean) => void;
  dubInitials?: string[];
  mp4QualityOptions?: Array<{ label: string; url: string }>;
  onSelectMp4Quality?: (url: string) => void;
  onRequestCast?: (videoEl: HTMLVideoElement | null) => void;
  sceneBookmarks?: Array<{ id: string; time: number; label: string }>;
  onQuickBookmark?: (timeSec: number) => void;
  labels: {
    quality: string;
    speed: string;
    auto: string;
    subtitles: string;
    subtitlesOff: string;
    subSize?: string;
    subSigns?: string;
    subSync?: string;
    subDual?: string;
    subDualOff?: string;
    downloadSub?: string;
    nightMode?: string;
    audioBoost?: string;
    picturePreset?: string;
    fitMode?: string;
    sleepTimer?: string;
    loopScene?: string;
    postCredits?: string;
    skipToPostCredits?: string;
    touchLock?: string;
    touchUnlockHint?: string;
    bookmarkScene?: string;
    nextEpCountdown?: string;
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
    cast?: string;
    pip: string;
    fullscreen: string;
    streamError: string;
  };
  onProgress?: (time: number, duration: number) => void;
  onNearEnd?: () => void;
  onEnded?: () => void;
  onStreamError?: () => void;
  externalAudioUrl?: string;
  externalAudioOffset?: number;
  onExternalAudioError?: (failed: boolean) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const externalAudioRef = useRef<HTMLAudioElement>(null);
  const externalAudioOffsetRef = useRef(externalAudioOffset);
  externalAudioOffsetRef.current = externalAudioOffset;
  const onExternalAudioErrorRef = useRef(onExternalAudioError);
  onExternalAudioErrorRef.current = onExternalAudioError;
  const containerRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewHlsRef = useRef<Hls | null>(null);
  const previewInitStartedRef = useRef(false);
  const previewCacheRef = useRef<Map<number, string>>(new Map());
  const pendingPreviewBucketRef = useRef<number | null>(null);
  const lastPreviewSeekRef = useRef<number>(0);
  const previewHoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const parsedCuesCacheRef = useRef<Map<string, ParsedVttCue[]>>(new Map());
  const failedSubUrlsRef = useRef<Set<string>>(new Set());
  const activeCuesRef = useRef<ParsedVttCue[]>([]);
  const secondaryCuesRef = useRef<ParsedVttCue[]>([]);
  const lastRenderedCaptionRef = useRef<string>('');
  const lastRenderedSecondaryRef = useRef<string>('');

  const autoSkippedRef = useRef<Set<string>>(new Set());
  const nearEndFiredRef = useRef(false);
  const networkRetryCountRef = useRef(0);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapRef = useRef<{ time: number; zone: 'left' | 'center' | 'right' } | null>(null);
  const touchOriginRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const lastTouchTimeRef = useRef<number>(0);
  const controlsHoverRef = useRef<boolean>(false);

  const [playing, setPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [backdropIsPortrait, setBackdropIsPortrait] = useState(false);
  const [showMobileGear, setShowMobileGear] = useState(false);
  const mobileGearRef = useRef<boolean>(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedPct, setBufferedPct] = useState(0);
  const [levels, setLevels] = useState<QualityLevel[]>([]);
  const [activeLevel, setActiveLevel] = useState<number>(-1);
  const [measuredHeight, setMeasuredHeight] = useState<number>(0);
  const [audioTracks, setAudioTracks] = useState<AudioStreamTrack[]>([]);
  const [activeAudioTrack, setActiveAudioTrack] = useState<number>(-1);
  const [activeTrack, setActiveTrack] = useState<number>(-1);
  const [secondaryTrack, setSecondaryTrack] = useState<number>(-1);
  const [subOffset, setSubOffset] = useState<number>(0);
  const [subPos, setSubPos] = useState<'bottom' | 'top'>('bottom');
  const [subStyle, setSubStyle] = useState<SubAppearance>('outline');
  const [subSize, setSubSize] = useState<SubSize>('md');
  const [subColor, setSubColor] = useState<SubColor>('white');
  const [subFont, setSubFont] = useState<SubFont>('sans');
  const [subBgOpacity, setSubBgOpacity] = useState<SubBgOpacity>('auto');
  const [videoFilter, setVideoFilter] = useState<VideoFilterPreset>('normal');
  const [videoFit, setVideoFit] = useState<VideoFitMode>('contain');
  const [audioBoost, setAudioBoost] = useState<AudioBoostLevel>(1);
  const [nightMode, setNightMode] = useState<boolean>(false);
  const [sleepMode, setSleepMode] = useState<SleepTimerMode>('off');
  const [sleepSecondsLeft, setSleepSecondsLeft] = useState<number>(0);
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const loopARef = useRef<number | null>(null);
  const loopBRef = useRef<number | null>(null);
  const [showSigns, setShowSigns] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [captionLines, setCaptionLines] = useState<string[]>([]);
  const [secondaryLines, setSecondaryLines] = useState<string[]>([]);
  const [subLoadFailed, setSubLoadFailed] = useState<string | null>(null);
  const [subFallbackNotice, setSubFallbackNotice] = useState<string | null>(null);
  const [signLines, setSignLines] = useState<string[]>([]);
  const [speed, setSpeed] = useState<number>(defaultSpeed);
  const [isFs, setIsFs] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [showControls, setShowControls] = useState(true);
  const [touchLocked, setTouchLocked] = useState(false);
  const [unlockHintVisible, setUnlockHintVisible] = useState(false);
  const lockTapRef = useRef<number>(0);
  const lockHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [endCountdown, setEndCountdown] = useState<number | null>(null);
  const [seekFeedback, setSeekFeedback] = useState<{ delta: number; label?: string; key: number } | null>(null);
  const [autoSkipToast, setAutoSkipToast] = useState<string | null>(null);
  const [upNextDismissed, setUpNextDismissed] = useState(false);
  const [hoverPreview, setHoverPreview] = useState<{
    pct: number;
    time: number;
    chapter: 'op' | 'ed' | 'post' | null;
    frameUrl: string | null;
  } | null>(null);

  const initialTimeRef = useRef(initialTime);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const subOffsetRef = useRef(subOffset);
  subOffsetRef.current = subOffset;
  const onStreamErrorRef = useRef(onStreamError);
  onStreamErrorRef.current = onStreamError;
  const onPlaybackSyncRef = useRef(onPlaybackSync);
  onPlaybackSyncRef.current = onPlaybackSync;
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const onNearEndRef = useRef(onNearEnd);
  onNearEndRef.current = onNearEnd;
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;
  const onAudioTracksChangeRef = useRef(onAudioTracksChange);
  onAudioTracksChangeRef.current = onAudioTracksChange;
  const remoteApplyingUntilRef = useRef(0);
  const streamErrorLabelRef = useRef(labels.streamError);
  streamErrorLabelRef.current = labels.streamError;
  const preferredLangRef = useRef(preferredLang);
  preferredLangRef.current = preferredLang;
  const autoSyncDubRef = useRef(autoSyncDub);
  autoSyncDubRef.current = autoSyncDub;
  const forcedAudioLangRef = useRef(forcedAudioLang);
  forcedAudioLangRef.current = forcedAudioLang;
  const userPickedAudioRef = useRef(false);
  const appliedInitialSeekRef = useRef(false);
  const pendingQualitySeekRef = useRef(0);
  const nativeRetryCountRef = useRef(0);
  const mediaRecoveryCountRef = useRef(0);
  const stalledSinceRef = useRef(0);
  const stallRecoveryAttemptsRef = useRef(0);
  const lastWatchPosRef = useRef<{ time: number; at: number }>({ time: 0, at: 0 });
  const lastRenderedSignRef = useRef<string>('');
  const lastSavedProgressTimeRef = useRef(-1);
  const lastUiTimeUpdateRef = useRef(-1);
  const lastUiBufferedPctRef = useRef(0);
  const hasExplicitSubStyleRef = useRef(false);

  useEffect(() => {
    if (!appliedInitialSeekRef.current && pendingQualitySeekRef.current <= 0) {
      initialTimeRef.current = initialTime;
    }
  }, [initialTime, src]);

  const isHlsSource = useMemo(() => {
    let decoded = src;
    try {
      decoded = decodeURIComponent(src);
    } catch {
      decoded = src;
    }
    const lower = decoded.toLowerCase();
    if (lower.includes('ext=mp4') || /\.mp4(\?|$|&)/i.test(lower) || /\.webm(\?|$|&)/i.test(lower)) {
      return false;
    }
    if (forceHls) return true;
    return lower.includes('.m3u8');
  }, [forceHls, src]);

  const orderedTracks = useMemo(() => {
    if (!tracks.length) return [];
    const seen = new Set<string>();
    const unique = tracks.filter((tr) => {
      if (!tr.url || seen.has(tr.url)) return false;
      seen.add(tr.url);
      return true;
    });
    const rx = getLangRegex(preferredLang);
    const isPartialTrack = (tr: HlsSubtitleTrack) =>
      /\b(signs?\s*(?:&|and)?\s*songs?|forced|sdh|cc\s*only|karaoke|op\/ed)\b/i.test(tr.label || '');
    return unique.sort((a, b) => {
      const aMatch = rx.test(a.label) || (a.lang ? rx.test(a.lang) : false) ? 0 : 1;
      const bMatch = rx.test(b.label) || (b.lang ? rx.test(b.lang) : false) ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      const aPartial = isPartialTrack(a) ? 1 : 0;
      const bPartial = isPartialTrack(b) ? 1 : 0;
      return aPartial - bPartial;
    });
  }, [tracks, preferredLang]);

  // Helper to resolve ideal embedded audio track inside multi-audio .m3u8 manifests
  const pickTargetAudioTrackId = useCallback(
    (mapped: AudioStreamTrack[], currentTrackId: number): number => {
      if (!mapped.length) return -1;
      const mode = (forcedAudioLangRef.current || 'auto').toLowerCase();

      if (mode === 'ja') {
        const jaHit = mapped.find(
          (m) =>
            LANG_MATCH_MAP.ja.test(m.lang) ||
            LANG_MATCH_MAP.ja.test(m.name) ||
            /\b(orig|original|jp|jpn|japanese)\b/i.test(`${m.lang} ${m.name}`)
        );
        if (jaHit) return jaHit.id;
        const nonDub = mapped.find(
          (m) =>
            !/^(pt|por|pob|en|eng|es|spa|it|ita|fr|fre|fra|de|ger|deu|ru|rus|hi|hin|bn|ben|ar|ara|ko|kor|zh|zho|chi|zht)\b/i.test(
              m.lang
            ) &&
            !/portugu|brazil|brasil|english|espa[nñ]ol|spanish|latino|italiano|italian|fran[cç]ais|french|german|deutsch|russian|hindi|bengali|arabic|korean|chinese|mandarin|\bdub/i.test(
              `${m.lang} ${m.name}`
            )
        );
        return nonDub ? nonDub.id : mapped[0].id;
      }

      if (mode === 'dub' || mode === 'en') {
        if (autoSyncDubRef.current && preferredLangRef.current && preferredLangRef.current !== 'ja') {
          const prefRx = getLangRegex(preferredLangRef.current);
          const prefHit = mapped.find((m) => prefRx.test(m.lang) || prefRx.test(m.name));
          if (prefHit) return prefHit.id;
        }
        const enHit = mapped.find((m) => LANG_MATCH_MAP.en.test(m.lang) || LANG_MATCH_MAP.en.test(m.name));
        if (enHit) return enHit.id;
        const anyDub = mapped.find((m) => !LANG_MATCH_MAP.ja.test(m.lang) && !LANG_MATCH_MAP.ja.test(m.name));
        return anyDub ? anyDub.id : mapped[0].id;
      }

      if (mode !== 'auto') {
        const modeRx = getLangRegex(mode);
        const modeHit = mapped.find((m) => modeRx.test(m.lang) || modeRx.test(m.name));
        if (modeHit) return modeHit.id;
        const enHit = mapped.find((m) => LANG_MATCH_MAP.en.test(m.lang) || LANG_MATCH_MAP.en.test(m.name));
        if (enHit) return enHit.id;
        const anyNonJa = mapped.find((m) => !LANG_MATCH_MAP.ja.test(m.lang) && !LANG_MATCH_MAP.ja.test(m.name));
        if (anyNonJa) return anyNonJa.id;
      }

      if (autoSyncDubRef.current) {
        const rx = getLangRegex(preferredLangRef.current);
        const prefHit = mapped.find((m) => rx.test(m.lang) || rx.test(m.name));
        if (prefHit) return prefHit.id;
      }
      return currentTrackId >= 0 ? currentTrackId : mapped[0].id;
    },
    []
  );

  // Immediately re-sync embedded audio track if user switches HLS preset between JA and Dub on same multi-audio manifest
  useEffect(() => {
    userPickedAudioRef.current = false;
    const hls = hlsRef.current;
    if (!hls || !audioTracks.length) return;
    const nextAudioId = pickTargetAudioTrackId(audioTracks, hls.audioTrack);
    if (nextAudioId >= 0 && hls.audioTrack !== nextAudioId) {
      hls.audioTrack = nextAudioId;
      setActiveAudioTrack(nextAudioId);
    }
  }, [forcedAudioLang, src, audioTracks, pickTargetAudioTrackId]);

  // Restore saved volume, mute state, subtitle position, size, extended styles, audio enhancer & video filter on mount
  useEffect(() => {
    const savedVol = Number(localStorage.getItem('loft_hls_volume'));
    const savedMute = localStorage.getItem('loft_hls_muted') === '1';
    const savedSubPos = localStorage.getItem('loft_sub_pos');
    const savedSubStyle = localStorage.getItem('loft_sub_style');
    const savedSubSize = localStorage.getItem('loft_sub_size');
    const savedSubColor = localStorage.getItem('loft_sub_color');
    const savedSubFont = localStorage.getItem('loft_sub_font');
    const savedSubBg = localStorage.getItem('loft_sub_bg');
    const savedFilter = localStorage.getItem('loft_video_filter');
    const savedFit = localStorage.getItem('loft_video_fit');
    const savedBoost = Number(localStorage.getItem('loft_audio_boost'));
    const savedNight = localStorage.getItem('loft_audio_night') === '1';
    const savedSubSigns = localStorage.getItem('loft_sub_signs') === '1';
    setShowSigns(savedSubSigns);
    if (savedSubPos === 'top' || savedSubPos === 'bottom') {
      setSubPos(savedSubPos);
    }
    if (savedSubStyle === 'outline' || savedSubStyle === 'soft' || savedSubStyle === 'opaque') {
      hasExplicitSubStyleRef.current = true;
      setSubStyle(savedSubStyle);
    }
    if (savedSubSize === 'sm' || savedSubSize === 'md' || savedSubSize === 'lg' || savedSubSize === 'xl') {
      setSubSize(savedSubSize);
    }
    if (savedSubColor === 'white' || savedSubColor === 'yellow' || savedSubColor === 'cyan') {
      setSubColor(savedSubColor);
    }
    if (savedSubFont === 'sans' || savedSubFont === 'rounded' || savedSubFont === 'serif' || savedSubFont === 'mono') {
      setSubFont(savedSubFont);
    }
    if (savedSubBg === 'auto' || savedSubBg === '0' || savedSubBg === '45' || savedSubBg === '75' || savedSubBg === '95') {
      setSubBgOpacity(savedSubBg);
    }
    if (
      savedFilter === 'normal' ||
      savedFilter === 'vivid' ||
      savedFilter === 'warm' ||
      savedFilter === 'bright' ||
      savedFilter === 'sharp'
    ) {
      setVideoFilter(savedFilter);
    }
    if (savedFit === 'contain' || savedFit === 'cover' || savedFit === 'fill') {
      setVideoFit(savedFit);
    }
    if (savedBoost === 1 || savedBoost === 1.25 || savedBoost === 1.5) {
      setAudioBoost(savedBoost);
    }
    setNightMode(savedNight);
    if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 1 && localStorage.getItem('loft_hls_volume') !== null) {
      setVolume(savedVol);
      if (videoRef.current) videoRef.current.volume = savedVol;
    }
    if (savedMute) {
      setMuted(true);
      if (videoRef.current) videoRef.current.muted = true;
    }
    function onSubSizeExternal(e: Event) {
      const next = (e as CustomEvent<SubSize>).detail;
      if (next === 'sm' || next === 'md' || next === 'lg' || next === 'xl') {
        setSubSize(next);
      }
    }
    function onSubSignsExternal(e: Event) {
      const next = Boolean((e as CustomEvent<boolean>).detail);
      setShowSigns(next);
    }
    function onSubStyleExtExternal(e: Event) {
      const d = (e as CustomEvent<{ color?: SubColor; font?: SubFont; bgOpacity?: SubBgOpacity }>).detail;
      if (!d) return;
      if (d.color === 'white' || d.color === 'yellow' || d.color === 'cyan') setSubColor(d.color);
      if (d.font === 'sans' || d.font === 'rounded' || d.font === 'serif' || d.font === 'mono') setSubFont(d.font);
      if (d.bgOpacity === 'auto' || d.bgOpacity === '0' || d.bgOpacity === '45' || d.bgOpacity === '75' || d.bgOpacity === '95') {
        setSubBgOpacity(d.bgOpacity);
      }
    }
    function onVideoFilterExternal(e: Event) {
      const next = (e as CustomEvent<VideoFilterPreset>).detail;
      if (next === 'normal' || next === 'vivid' || next === 'warm' || next === 'bright' || next === 'sharp') {
        setVideoFilter(next);
      }
    }
    function onVideoFitExternal(e: Event) {
      const next = (e as CustomEvent<VideoFitMode>).detail;
      if (next === 'contain' || next === 'cover' || next === 'fill') {
        setVideoFit(next);
      }
    }
    function onAudioEnhanceExternal(e: Event) {
      const d = (e as CustomEvent<{ boost?: AudioBoostLevel; nightMode?: boolean }>).detail;
      if (!d) return;
      if (d.boost === 1 || d.boost === 1.25 || d.boost === 1.5) setAudioBoost(d.boost);
      if (typeof d.nightMode === 'boolean') setNightMode(d.nightMode);
    }
    function onSleepTimerExternal(e: Event) {
      const mode = (e as CustomEvent<SleepTimerMode>).detail;
      if (mode === 'off' || mode === 'epEnd') {
        setSleepMode(mode);
        setSleepSecondsLeft(0);
      } else if (mode === '15' || mode === '30' || mode === '60') {
        setSleepMode(mode);
        setSleepSecondsLeft(Number(mode) * 60);
      }
    }
    function onLoopExternal(e: Event) {
      const d = (e as CustomEvent<{ action: 'setA' | 'setB' | 'clear' | 'toggle' }>).detail;
      if (!d) return;
      const now = videoRef.current?.currentTime ?? 0;
      if (d.action === 'clear') {
        loopARef.current = null;
        loopBRef.current = null;
        setLoopA(null);
        setLoopB(null);
      } else if (d.action === 'setA') {
        const nextB = loopBRef.current !== null && loopBRef.current > now + 0.5 ? loopBRef.current : null;
        loopARef.current = now;
        loopBRef.current = nextB;
        setLoopA(now);
        setLoopB(nextB);
      } else if (d.action === 'setB') {
        const a = loopARef.current ?? Math.max(0, now - 10);
        if (now > a + 0.5) {
          loopARef.current = a;
          loopBRef.current = now;
          setLoopA(a);
          setLoopB(now);
        }
      } else if (d.action === 'toggle') {
        if (loopARef.current === null) {
          loopARef.current = now;
          loopBRef.current = null;
          setLoopA(now);
          setLoopB(null);
        } else if (loopBRef.current === null && now > loopARef.current + 0.5) {
          loopBRef.current = now;
          setLoopB(now);
        } else {
          loopARef.current = null;
          loopBRef.current = null;
          setLoopA(null);
          setLoopB(null);
        }
      }
    }
    window.addEventListener('loft:sub-size', onSubSizeExternal);
    window.addEventListener('loft:sub-signs', onSubSignsExternal);
    window.addEventListener('loft:sub-style-ext', onSubStyleExtExternal);
    window.addEventListener('loft:hls-video-filter', onVideoFilterExternal);
    window.addEventListener('loft:hls-video-fit', onVideoFitExternal);
    window.addEventListener('loft:hls-audio-enhance', onAudioEnhanceExternal);
    window.addEventListener('loft:hls-sleep-timer', onSleepTimerExternal);
    window.addEventListener('loft:hls-loop', onLoopExternal);
    return () => {
      window.removeEventListener('loft:sub-size', onSubSizeExternal);
      window.removeEventListener('loft:sub-signs', onSubSignsExternal);
      window.removeEventListener('loft:sub-style-ext', onSubStyleExtExternal);
      window.removeEventListener('loft:hls-video-filter', onVideoFilterExternal);
      window.removeEventListener('loft:hls-video-fit', onVideoFitExternal);
      window.removeEventListener('loft:hls-audio-enhance', onAudioEnhanceExternal);
      window.removeEventListener('loft:hls-sleep-timer', onSleepTimerExternal);
      window.removeEventListener('loft:hls-loop', onLoopExternal);
    };
  }, []);

  // Restore saved subtitle style & sync offset per animeId
  useEffect(() => {
    if (!animeId) return;
    try {
      const perAnimeStyle = localStorage.getItem(`loft_anime_sub_style_${animeId}`);
      if (perAnimeStyle === 'outline' || perAnimeStyle === 'soft' || perAnimeStyle === 'opaque') {
        hasExplicitSubStyleRef.current = true;
        setSubStyle(perAnimeStyle);
      } else {
        hasExplicitSubStyleRef.current = false;
      }
      const rawOffset = localStorage.getItem(`loft_anime_sub_offset_${animeId}`);
      const perAnimeOffset = rawOffset !== null ? Number(rawOffset) : 0;
      const nextOffset =
        Number.isFinite(perAnimeOffset) && perAnimeOffset >= -10 && perAnimeOffset <= 10
          ? perAnimeOffset
          : 0;
      setSubOffset(nextOffset);
      subOffsetRef.current = nextOffset;
      window.dispatchEvent(new CustomEvent('loft:sub-offset-sync', { detail: nextOffset }));
    } catch {
      // ignore storage errors
    }
  }, [animeId]);

  useEffect(() => {
    loopARef.current = null;
    loopBRef.current = null;
    setLoopA(null);
    setLoopB(null);
  }, [src]);

  useEffect(() => {
    if (sleepMode !== '15' && sleepMode !== '30' && sleepMode !== '60') return;
    const id = window.setInterval(() => {
      setSleepSecondsLeft((prev) => {
        if (prev <= 1) {
          videoRef.current?.pause();
          setSleepMode('off');
          window.dispatchEvent(new CustomEvent('loft:hls-sleep-sync', { detail: 'off' }));
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepMode]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('loft:hls-loop-sync', { detail: { loopA, loopB } }));
  }, [loopA, loopB]);

  // Safely apply Web Audio DynamicsCompressor (Night Mode) + Gain (Volume Boost) on desktop only.
  // On mobile/touch devices (iOS Safari / Android Chrome), routing <video> through createMediaElementSource
  // permanently silences audio whenever AudioContext becomes suspended or interrupted.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const existing = VIDEO_AUDIO_GRAPH_CACHE.get(v);
    if (!existing && audioBoost === 1 && !nightMode) return;
    if (!existing && typeof window !== 'undefined') {
      const isTouchDevice =
        window.matchMedia?.('(pointer: coarse)').matches ||
        /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
      if (isTouchDevice) return;
    }

    try {
      let graph = existing;
      if (!graph) {
        const AudioCtx =
          window.AudioContext ||
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const source = ctx.createMediaElementSource(v);
        const comp = ctx.createDynamicsCompressor();
        const gain = ctx.createGain();
        source.connect(comp);
        comp.connect(gain);
        gain.connect(ctx.destination);
        graph = { ctx, source, comp, gain };
        VIDEO_AUDIO_GRAPH_CACHE.set(v, graph);
      }
      if (graph.ctx.state === 'suspended' || (graph.ctx.state as string) === 'interrupted') {
        graph.ctx.resume().catch(() => {});
      }
      if (nightMode) {
        graph.comp.threshold.value = -24;
        graph.comp.knee.value = 18;
        graph.comp.ratio.value = 6;
        graph.comp.attack.value = 0.005;
        graph.comp.release.value = 0.22;
      } else {
        graph.comp.threshold.value = 0;
        graph.comp.knee.value = 0;
        graph.comp.ratio.value = 1;
      }
      graph.gain.gain.value = audioBoost;
    } catch {
      // Fall back to untouched native <video> audio on browsers/sources restricting Web Audio
    }
  }, [audioBoost, nightMode, src, playing]);

  // Recover audio state after returning from background apps, screen lock, or bfcache restore.
  useEffect(() => {
    const recoverAudio = () => {
      const v = videoRef.current;
      if (!v) return;
      const graph = VIDEO_AUDIO_GRAPH_CACHE.get(v);
      if (graph && (graph.ctx.state === 'suspended' || (graph.ctx.state as string) === 'interrupted')) {
        graph.ctx.resume().catch(() => {});
      }
      if (!v.muted && v.volume === 0) {
        v.volume = 1;
      }
    };
    const onVisibility = () => {
      if (!document.hidden) recoverAudio();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', recoverAudio);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', recoverAudio);
    };
  }, []);

  useEffect(() => {
    onAudioTracksChangeRef.current?.(audioTracks, activeAudioTrack);
  }, [audioTracks, activeAudioTrack]);

  const scheduleHide = useCallback(() => {
    setShowControls(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (playing && !controlsHoverRef.current && !mobileGearRef.current) {
        setShowControls(false);
      }
    }, 2800);
  }, [playing]);

  useEffect(() => {
    mobileGearRef.current = showMobileGear;
    if (showMobileGear) {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      setShowControls(true);
    } else if (playing) {
      scheduleHide();
    }
  }, [showMobileGear, playing, scheduleHide]);

  useEffect(() => {
    if (isFs) {
      controlsHoverRef.current = false;
    }
    if (playing) {
      scheduleHide();
    } else {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      setShowControls(true);
    }
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
    };
  }, [playing, isFs, scheduleHide]);

  // Clean up scrubber preview engine & frame cache whenever video source changes
  useEffect(() => {
    previewInitStartedRef.current = false;
    pendingPreviewBucketRef.current = null;
    if (previewHoverTimerRef.current) {
      clearTimeout(previewHoverTimerRef.current);
      previewHoverTimerRef.current = null;
    }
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
    setMeasuredHeight(0);
    setAudioTracks([]);
    setActiveAudioTrack(-1);
    activeCuesRef.current = [];
    secondaryCuesRef.current = [];
    lastRenderedCaptionRef.current = '';
    lastRenderedSecondaryRef.current = '';
    lastRenderedSignRef.current = '';
    setCaptionLines([]);
    setSecondaryLines([]);
    setSignLines([]);
    setUpNextDismissed(false);
    setEndCountdown(null);
    setBuffering(false);
    nearEndFiredRef.current = false;
    networkRetryCountRef.current = 0;
    mediaRecoveryCountRef.current = 0;
    nativeRetryCountRef.current = 0;
    stalledSinceRef.current = 0;
    stallRecoveryAttemptsRef.current = 0;
    lastWatchPosRef.current = { time: 0, at: Date.now() };
    appliedInitialSeekRef.current = false;
    lastUiTimeUpdateRef.current = -1;
    lastUiBufferedPctRef.current = 0;
    lastSavedProgressTimeRef.current = -1;
    autoSkippedRef.current.clear();

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (isHlsSource && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        startFragPrefetch: true,
        capLevelToPlayerSize: false,
        backBufferLength: 24,
        maxBufferLength: 35,
        maxMaxBufferLength: 90,
        maxBufferSize: 80 * 1000 * 1000,
        maxBufferHole: 0.5,
        highBufferWatchdogPeriod: 2,
        nudgeOffset: 0.25,
        nudgeMaxRetry: 8,
        maxFragLookUpTolerance: 0.25,
        maxStarvationDelay: 4,
        maxLoadingDelay: 4,
        abrEwmaDefaultEstimate: 4_500_000,
        abrBandWidthFactor: 0.85,
        abrBandWidthUpFactor: 0.7,
        manifestLoadingTimeOut: 5500,
        manifestLoadingMaxRetry: 1,
        levelLoadingTimeOut: 7500,
        levelLoadingMaxRetry: 2,
        fragLoadingTimeOut: 10000,
        fragLoadingMaxRetry: 3,
        fragLoadingRetryDelay: 300
      });
      hlsRef.current = hls;
      hls.subtitleDisplay = false;
      hls.loadSource(src);
      hls.attachMedia(video);

      const syncHlsAudioTracks = () => {
        const rawAudio = hls.audioTracks || [];
        if (!rawAudio.length) {
          setAudioTracks([]);
          setActiveAudioTrack(-1);
          return;
        }
        const mapped: AudioStreamTrack[] = rawAudio.map((tr, idx) => {
          const rawLang = (tr.lang || '').toLowerCase();
          const rawName = (tr.name || '').trim();
          const pretty = rawName.length > 3 ? rawName : formatSubtitleDisplayLabel(rawName || rawLang || `Audio ${idx + 1}`, rawLang);
          return {
            id: typeof tr.id === 'number' ? tr.id : idx,
            name: pretty,
            lang: rawLang
          };
        });
        setAudioTracks(mapped);
        const chosenId = pickTargetAudioTrackId(mapped, hls.audioTrack);
        if (chosenId >= 0 && hls.audioTrack !== chosenId) {
          hls.audioTrack = chosenId;
        }
        setActiveAudioTrack(chosenId);
      };

      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, syncHlsAudioTracks);
      hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, (_evt, data) => {
        if (typeof data.id !== 'number') return;
        const rawAudio = hls.audioTracks || [];
        const mode = (forcedAudioLangRef.current || 'auto').toLowerCase();
        if (!userPickedAudioRef.current && mode !== 'auto' && rawAudio.length > 1) {
          const mapped: AudioStreamTrack[] = rawAudio.map((tr, idx) => {
            const rawLang = (tr.lang || '').toLowerCase();
            const rawName = (tr.name || '').trim();
            const pretty = rawName.length > 3 ? rawName : formatSubtitleDisplayLabel(rawName || rawLang || `Audio ${idx + 1}`, rawLang);
            return { id: typeof tr.id === 'number' ? tr.id : idx, name: pretty, lang: rawLang };
          });
          const expectedId = pickTargetAudioTrackId(mapped, data.id);
          if (expectedId >= 0 && expectedId !== data.id) {
            hls.audioTrack = expectedId;
            setActiveAudioTrack(expectedId);
            return;
          }
        }
        setActiveAudioTrack(data.id);
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_evt, data) => {
        const lvl = hls.levels?.[data.level];
        const h = lvl?.height || video.videoHeight || 0;
        if (h > 0) setMeasuredHeight(h);
      });

      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        if (hls.audioTracks?.length) {
          syncHlsAudioTracks();
        }
        const rawLevels = (data.levels || []).map((lv, index) => {
          const h = lv.height || 0;
          const bps = lv.bitrate || 0;
          const label =
            h > 0
              ? `${h}p`
              : bps >= 1_200_000
                ? 'HD'
                : bps >= 100_000
                  ? `${Math.round(bps / 1000)}k`
                  : 'Auto';
          return {
            index,
            width: lv.width || 0,
            height: h,
            bitrate: bps,
            label
          };
        });

        // Strictly target 720p..1080p variants (never below 720p, never above 1080p when any 720p-1080p variant exists)
        const best1080 = rawLevels
          .filter((l) => ((l.height >= 900 && l.height <= 1080) || (l.width >= 1700 && l.width <= 1920)))
          .sort((a, b) => b.height - a.height || b.bitrate - a.bitrate)[0];
        const best720 = rawLevels
          .filter((l) => ((l.height >= 700 && l.height < 900) || (l.width >= 1200 && l.width < 1700)))
          .sort((a, b) => b.height - a.height || b.bitrate - a.bitrate)[0];

        const parsedLevels: QualityLevel[] = [];
        if (best1080) {
          parsedLevels.push({ index: best1080.index, height: best1080.height || 1080, label: '1080p' });
        }
        if (best720) {
          parsedLevels.push({ index: best720.index, height: best720.height || 720, label: '720p' });
        }

        // Safe fallback only if upstream exposes no 720p-1080p variant
        if (parsedLevels.length === 0 && rawLevels.length > 0) {
          const sortedAbove = rawLevels.filter((l) => l.height >= 700).sort((a, b) => a.height - b.height || a.bitrate - b.bitrate);
          const fallbackPool = sortedAbove.length > 0 ? [sortedAbove[0]] : [...rawLevels].sort((a, b) => b.height - a.height || b.bitrate - a.bitrate);
          const seenLabels = new Set<string>();
          for (const lv of fallbackPool) {
            if (seenLabels.has(lv.label)) continue;
            seenLabels.add(lv.label);
            parsedLevels.push({ index: lv.index, height: lv.height, label: lv.label });
            if (parsedLevels.length >= 2) break;
          }
        }

        setLevels(parsedLevels);
        if (parsedLevels[0]?.height) setMeasuredHeight(parsedLevels[0].height);
        syncHlsAudioTracks();

        if (parsedLevels.length > 0) {
          const maxCapIdx = parsedLevels[0].index; // highest allowed (<= 1080p)
          hls.autoLevelCapping = maxCapIdx;

          if (defaultQuality === 'auto') {
            // Start cleanly at 720p for instant playback, then ABR smoothly upgrades up to 1080p (never below 720p!)
            const startOpt = parsedLevels.find((l) => l.label === '720p') || parsedLevels[parsedLevels.length - 1];
            hls.startLevel = startOpt.index;
            hls.currentLevel = -1;
            setActiveLevel(-1);
            if (startOpt.height > 0) setMeasuredHeight(startOpt.height);
          } else {
            let target = parsedLevels[0];
            if (defaultQuality !== 'highest') {
              const rawTargetHeight = Number(defaultQuality.replace(/\D/g, ''));
              const clampedTarget = rawTargetHeight > 0 && rawTargetHeight < 720 ? 720 : Math.min(rawTargetHeight || 1080, 1080);
              if (clampedTarget >= 900) {
                target = parsedLevels.find((l) => l.label === '1080p') || parsedLevels[0];
              } else if (clampedTarget === 720) {
                target = parsedLevels.find((l) => l.label === '720p') || parsedLevels[parsedLevels.length - 1];
              } else {
                target = parsedLevels.find((l) => l.height === clampedTarget) || parsedLevels[0];
              }
            }
            hls.startLevel = target.index;
            hls.nextLevel = target.index;
            hls.currentLevel = target.index;
            setActiveLevel(target.index);
            if (target.height > 0) setMeasuredHeight(target.height);
          }
        }

        const qSeek = pendingQualitySeekRef.current;
        const resumeAt = qSeek > 1 ? qSeek : initialTimeRef.current;
        if (qSeek > 1) {
          pendingQualitySeekRef.current = 0;
          initialTimeRef.current = 0;
          appliedInitialSeekRef.current = true;
          video.currentTime = qSeek;
        } else if (!appliedInitialSeekRef.current) {
          appliedInitialSeekRef.current = true;
          initialTimeRef.current = 0;
          if (resumeAt > 5 && (!video.duration || resumeAt < video.duration - 15)) {
            video.currentTime = resumeAt;
          }
        }
        video.playbackRate = speedRef.current;
        video.play().catch(() => {});
      });

      let firstFrameTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
        if (hlsRef.current !== hls) return;
        if (video.readyState < 2 && video.currentTime < 0.5) {
          hls.destroy();
          hlsRef.current = null;
          if (onStreamErrorRef.current) {
            onStreamErrorRef.current();
          } else {
            setErrorText(streamErrorLabelRef.current);
          }
        }
      }, 8500);
      const clearFirstFrameTimer = () => {
        if (firstFrameTimer) {
          clearTimeout(firstFrameTimer);
          firstFrameTimer = null;
        }
      };
      video.addEventListener('canplay', clearFirstFrameTimer, { once: true });
      video.addEventListener('playing', clearFirstFrameTimer, { once: true });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (!data.fatal) return;
        const httpCode = Number(data.response?.code || 0);
        const isPermanentHttp = httpCode === 403 || httpCode === 404 || httpCode === 410 || httpCode === 415;
        const isDeadManifest =
          (data.details === Hls.ErrorDetails.MANIFEST_LOAD_ERROR ||
            data.details === Hls.ErrorDetails.MANIFEST_LOAD_TIMEOUT ||
            data.details === Hls.ErrorDetails.MANIFEST_PARSING_ERROR) &&
          (httpCode === 502 || httpCode === 503 || httpCode === 504 || isPermanentHttp || networkRetryCountRef.current >= 1);

        if (isPermanentHttp || isDeadManifest) {
          clearFirstFrameTimer();
          hls.destroy();
          hlsRef.current = null;
          if (onStreamErrorRef.current) {
            onStreamErrorRef.current();
          } else {
            setErrorText(streamErrorLabelRef.current);
          }
          return;
        }
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetryCountRef.current < 3) {
          networkRetryCountRef.current += 1;
          const resumePos = video.currentTime;
          setTimeout(() => {
            if (hlsRef.current === hls) {
              hls.startLoad(resumePos > 0 ? resumePos : -1);
            }
          }, 220 * networkRetryCountRef.current);
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveryCountRef.current < 3) {
          const savedPos = video.currentTime;
          mediaRecoveryCountRef.current += 1;
          if (savedPos > 1) {
            pendingQualitySeekRef.current = savedPos;
          }
          if (mediaRecoveryCountRef.current === 2) {
            hls.swapAudioCodec();
          }
          hls.recoverMediaError();
        } else {
          clearFirstFrameTimer();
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
        clearFirstFrameTimer();
        video.removeEventListener('canplay', clearFirstFrameTimer);
        video.removeEventListener('playing', clearFirstFrameTimer);
        hls.destroy();
        hlsRef.current = null;
      };
    }

    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let activeNative = true;
    video.src = src;
    video.playbackRate = speedRef.current;
    const onNativeMeta = () => {
      if (!activeNative) return;
      const qSeek = pendingQualitySeekRef.current;
      const resumeAt = qSeek > 1 ? qSeek : initialTimeRef.current;
      if (qSeek > 1 && (!video.duration || qSeek < video.duration - 2)) {
        pendingQualitySeekRef.current = 0;
        appliedInitialSeekRef.current = true;
        initialTimeRef.current = 0;
        video.currentTime = qSeek;
      } else if (!appliedInitialSeekRef.current) {
        if (video.duration > 0) {
          appliedInitialSeekRef.current = true;
          initialTimeRef.current = 0;
        }
        if (resumeAt > 5 && video.duration && resumeAt < video.duration - 15) {
          video.currentTime = resumeAt;
        }
      }
      video.play().catch(() => {});
    };
    const onNativeErr = () => {
      if (!activeNative) return;
      if (nativeRetryCountRef.current < 3) {
        const resumePos = video.currentTime > 1 ? video.currentTime : pendingQualitySeekRef.current || initialTimeRef.current;
        nativeRetryCountRef.current += 1;
        pendingQualitySeekRef.current = resumePos;
        const sep = src.includes('?') ? '&' : '?';
        retryTimer = setTimeout(() => {
          if (!activeNative || !videoRef.current) return;
          videoRef.current.src = `${src}${sep}_r=${nativeRetryCountRef.current}`;
          videoRef.current.playbackRate = speedRef.current;
          videoRef.current.load();
        }, 600 * nativeRetryCountRef.current);
        return;
      }
      if (onStreamErrorRef.current) {
        onStreamErrorRef.current();
      } else {
        setErrorText(streamErrorLabelRef.current);
      }
    };
    let nativeWatchdog: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      if (!activeNative) return;
      if (video.readyState < 2 && video.currentTime < 0.5) {
        if (onStreamErrorRef.current) {
          onStreamErrorRef.current();
        } else {
          setErrorText(streamErrorLabelRef.current);
        }
      }
    }, 8500);
    const clearNativeWatchdog = () => {
      if (nativeWatchdog) {
        clearTimeout(nativeWatchdog);
        nativeWatchdog = null;
      }
    };
    video.addEventListener('canplay', clearNativeWatchdog, { once: true });
    video.addEventListener('playing', clearNativeWatchdog, { once: true });
    video.addEventListener('loadedmetadata', onNativeMeta);
    video.addEventListener('error', onNativeErr);
    return () => {
      activeNative = false;
      clearNativeWatchdog();
      if (retryTimer) clearTimeout(retryTimer);
      video.removeEventListener('canplay', clearNativeWatchdog);
      video.removeEventListener('playing', clearNativeWatchdog);
      video.removeEventListener('loadedmetadata', onNativeMeta);
      video.removeEventListener('error', onNativeErr);
      video.removeAttribute('src');
      video.load();
    };
  }, [src, isHlsSource, defaultQuality, pickTargetAudioTrackId]);

  // Playback stall & buffering watchdog: recovers exact timestamp without jumping ahead
  useEffect(() => {
    if (!src || errorText) return;
    const id = setInterval(() => {
      const v = videoRef.current;
      if (!v || v.paused || v.ended) {
        stalledSinceRef.current = 0;
        setBuffering(false);
        return;
      }

      const now = Date.now();
      const progressed = Math.abs(v.currentTime - lastWatchPosRef.current.time) >= 0.08;
      if (progressed && v.readyState >= 3) {
        lastWatchPosRef.current = { time: v.currentTime, at: now };
        stalledSinceRef.current = 0;
        stallRecoveryAttemptsRef.current = 0;
        setBuffering(false);
        return;
      }

      if (!stalledSinceRef.current) {
        stalledSinceRef.current = now;
        lastWatchPosRef.current = { time: v.currentTime, at: now };
        return;
      }

      const stalledForMs = now - stalledSinceRef.current;
      if (stalledForMs >= 650) {
        setBuffering(true);
      }

      if (stalledForMs >= 4500) {
        stalledSinceRef.current = now;
        stallRecoveryAttemptsRef.current += 1;
        const stuckAt = v.currentTime;

        // If data is already buffered slightly ahead (micro-gap), nudge straight past it without reloading
        let nudgedGap = false;
        if (stallRecoveryAttemptsRef.current === 1 && v.buffered.length > 0) {
          for (let i = 0; i < v.buffered.length; i++) {
            const start = v.buffered.start(i);
            const end = v.buffered.end(i);
            if (start > stuckAt && start - stuckAt <= 2.5 && end > start + 0.5) {
              v.currentTime = start + 0.1;
              v.play().catch(() => {});
              nudgedGap = true;
              break;
            }
          }
        }

        if (!nudgedGap) {
          if (hlsRef.current) {
            if (stallRecoveryAttemptsRef.current <= 2) {
              hlsRef.current.startLoad(stuckAt > 0 ? stuckAt : -1);
            } else if (stallRecoveryAttemptsRef.current === 3) {
              if (stuckAt > 1) pendingQualitySeekRef.current = stuckAt;
              hlsRef.current.recoverMediaError();
            } else {
              onStreamErrorRef.current?.();
            }
          } else {
            if (stallRecoveryAttemptsRef.current <= 2) {
              if (stuckAt > 1) pendingQualitySeekRef.current = stuckAt;
              const sep = src.includes('?') ? '&' : '?';
              const cleanBase = src.replace(/([?&])_r=\d+/g, '').replace(/[?&]$/, '');
              v.src = `${cleanBase}${cleanBase.includes('?') ? '&' : sep}_r=${Date.now()}`;
              v.playbackRate = speedRef.current;
              v.load();
            } else {
              onStreamErrorRef.current?.();
            }
          }
        }
      }
    }, 1200);

    return () => clearInterval(id);
  }, [src, errorText]);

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

  const stepSingleFrame = useCallback(
    (dir: -1 | 1) => {
      const v = videoRef.current;
      if (!v) return;
      if (!v.paused) v.pause();
      const stepSec = 1 / 24;
      v.currentTime = Math.max(0, Math.min(v.duration || Infinity, v.currentTime + dir * stepSec));
      setSeekFeedback({ delta: dir, label: dir < 0 ? '-1f' : '+1f', key: Date.now() });
      setTimeout(() => setSeekFeedback((cur) => (cur && Date.now() - cur.key >= 600 ? null : cur)), 650);
    },
    []
  );

  const updateCaptionsForTime = useCallback((timeSec: number) => {
    const shiftedTime = Math.max(0, timeSec - subOffsetRef.current);
    const cues = activeCuesRef.current;
    const secCues = secondaryCuesRef.current;

    const addUniqueClean = (target: string[], text: string) => {
      const norm = text.replace(/\s+/g, ' ').trim();
      if (!norm) return;
      for (let k = 0; k < target.length; k++) {
        const existing = target[k].replace(/\s+/g, ' ').trim();
        if (existing === norm) return;
        if (existing.includes(norm)) return;
        if (norm.includes(existing) && norm.length - existing.length < 40) {
          target[k] = text;
          return;
        }
      }
      target.push(text);
    };

    if (!cues.length) {
      if (lastRenderedCaptionRef.current !== '') {
        lastRenderedCaptionRef.current = '';
        setCaptionLines([]);
      }
      if (lastRenderedSignRef.current !== '') {
        lastRenderedSignRef.current = '';
        setSignLines([]);
      }
    } else {
      const dialogueList: string[] = [];
      const signList: string[] = [];

      for (let i = 0; i < cues.length; i++) {
        const c = cues[i];
        if (shiftedTime >= c.start && shiftedTime <= c.end) {
          if (c.isSign) {
            addUniqueClean(signList, c.text);
          } else {
            addUniqueClean(dialogueList, c.text);
          }
        } else if (c.start > shiftedTime + 2) {
          break;
        }
      }

      // Keep dialogue crisp and readable (max 2 simultaneous spoken cues) and strip any duplicate HUD lines
      const finalSigns = signList.filter((s) => s.length <= 72).slice(0, 2);
      const signNormSet = new Set(finalSigns.map((s) => s.replace(/\s+/g, ' ').trim()));
      const finalDialogue = dialogueList
        .filter((d) => !signNormSet.has(d.replace(/\s+/g, ' ').trim()))
        .slice(-2);

      const joinedDialogue = finalDialogue.join('\n');
      if (joinedDialogue !== lastRenderedCaptionRef.current) {
        lastRenderedCaptionRef.current = joinedDialogue;
        setCaptionLines(finalDialogue);
      }

      const joinedSigns = finalSigns.join('\n');
      if (joinedSigns !== lastRenderedSignRef.current) {
        lastRenderedSignRef.current = joinedSigns;
        setSignLines(finalSigns);
      }
    }

    if (!secCues.length) {
      if (lastRenderedSecondaryRef.current !== '') {
        lastRenderedSecondaryRef.current = '';
        setSecondaryLines([]);
      }
    } else {
      const secDialogue: string[] = [];
      for (let i = 0; i < secCues.length; i++) {
        const c = secCues[i];
        if (shiftedTime >= c.start && shiftedTime <= c.end) {
          if (!c.isSign) addUniqueClean(secDialogue, c.text);
        } else if (c.start > shiftedTime + 2) {
          break;
        }
      }
      const finalSec = secDialogue.slice(-2);
      const joinedSec = finalSec.join('\n');
      if (joinedSec !== lastRenderedSecondaryRef.current) {
        lastRenderedSecondaryRef.current = joinedSec;
        setSecondaryLines(finalSec);
      }
    }
  }, []);

  const downloadActiveVtt = useCallback(() => {
    const cues = activeCuesRef.current;
    if (!cues.length) return;
    const tr = activeTrack >= 0 && activeTrack < orderedTracks.length ? orderedTracks[activeTrack] : null;
    const shift = subOffsetRef.current;
    const body = cues
      .filter((c) => !c.isSign)
      .map((c, idx) => {
        const s = Math.max(0, c.start + shift);
        const e = Math.max(s + 0.4, c.end + shift);
        return `${idx + 1}\n${formatVttTimestamp(s)} --> ${formatVttTimestamp(e)}\n${c.text}`;
      })
      .join('\n\n');
    const vttContent = `WEBVTT\n\n${body}\n`;
    const blob = new Blob([vttContent], { type: 'text/vtt;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const langTag = normalizeLangIso(tr?.lang) || 'sub';
    a.href = url;
    a.download = `subtitles-${langTag}.vtt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, [activeTrack, orderedTracks]);

  // External seek + keyboard delta seek + subtitle track/sync/download listeners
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
      const detail = (e as CustomEvent<{ url?: string; lang?: string; off?: boolean }>).detail;
      if (!detail) return;
      if (detail.off) {
        setSubFallbackNotice(null);
        setActiveTrack(-1);
        return;
      }
      if (!orderedTracks.length) return;
      const byUrl = detail.url ? orderedTracks.findIndex((tr) => tr.url === detail.url) : -1;
      if (byUrl >= 0) {
        setSubFallbackNotice(null);
        setActiveTrack(byUrl);
        return;
      }
      if (detail.lang) {
        const rx = getLangRegex(detail.lang);
        const byLang = orderedTracks.findIndex(
          (tr) => !failedSubUrlsRef.current.has(tr.url) && (rx.test(tr.label) || (tr.lang ? rx.test(tr.lang) : false))
        );
        if (byLang >= 0) {
          setSubFallbackNotice(null);
          setActiveTrack(byLang);
        }
      }
    }
    function onSelectSecondaryTrackEvent(e: Event) {
      const detail = (e as CustomEvent<{ url?: string; lang?: string; off?: boolean }>).detail;
      if (!detail) return;
      if (detail.off) {
        setSecondaryTrack(-1);
        return;
      }
      if (!orderedTracks.length) return;
      const byUrl = detail.url ? orderedTracks.findIndex((tr) => tr.url === detail.url) : -1;
      if (byUrl >= 0) {
        setSecondaryTrack(byUrl);
        return;
      }
      if (detail.lang) {
        const rx = getLangRegex(detail.lang);
        const byLang = orderedTracks.findIndex(
          (tr, idx) =>
            idx !== activeTrack &&
            !failedSubUrlsRef.current.has(tr.url) &&
            (rx.test(tr.label) || (tr.lang ? rx.test(tr.lang) : false))
        );
        setSecondaryTrack(byLang);
      }
    }
    function onSubOffsetEvent(e: Event) {
      const detail = (e as CustomEvent<{ delta?: number; reset?: boolean; value?: number }>).detail;
      if (!detail) return;
      setSubOffset((prev) => {
        const next = detail.reset
          ? 0
          : typeof detail.value === 'number'
            ? clampSubOffset(detail.value)
            : clampSubOffset(prev + (detail.delta || 0));
        subOffsetRef.current = writeAnimeSubOffset(animeId, next);
        updateCaptionsForTime(videoRef.current?.currentTime || 0);
        window.dispatchEvent(new CustomEvent('loft:sub-offset-sync', { detail: next }));
        return next;
      });
    }
    function onDownloadVttEvent() {
      downloadActiveVtt();
    }
    function onSelectAudioEvent(e: Event) {
      const detail = (e as CustomEvent<{ trackId?: number; lang?: string }>).detail;
      if (!detail || !hlsRef.current || !audioTracks.length) return;
      if (typeof detail.trackId === 'number' && detail.trackId >= 0) {
        userPickedAudioRef.current = true;
        hlsRef.current.audioTrack = detail.trackId;
        setActiveAudioTrack(detail.trackId);
        return;
      }
      if (detail.lang) {
        userPickedAudioRef.current = false;
        const lang = detail.lang.toLowerCase();
        const rx = getLangRegex(lang);
        const hit =
          audioTracks.find((tr) => rx.test(tr.lang) || rx.test(tr.name)) ||
          (lang === 'ja'
            ? audioTracks.find((tr) => /\b(orig|original|jp|jpn)\b/i.test(`${tr.lang} ${tr.name}`))
            : undefined);
        if (hit) {
          hlsRef.current.audioTrack = hit.id;
          setActiveAudioTrack(hit.id);
        }
      }
    }

    function onPartyApply(e: Event) {
      const detail = (e as CustomEvent<{ time?: number; playing?: boolean; driftThreshold?: number }>).detail;
      const v = videoRef.current;
      if (!detail || !v) return;
      remoteApplyingUntilRef.current = Date.now() + 900;
      const threshold = typeof detail.driftThreshold === 'number' ? detail.driftThreshold : 2.2;
      if (typeof detail.time === 'number' && Number.isFinite(detail.time) && Math.abs(v.currentTime - detail.time) > threshold) {
        v.currentTime = Math.max(0, detail.time);
        updateCaptionsForTime(v.currentTime);
      }
      if (typeof detail.playing === 'boolean') {
        if (detail.playing && v.paused) {
          v.play().catch(() => {});
        } else if (!detail.playing && !v.paused) {
          v.pause();
        }
      }
    }

    function onCycleSubMirrorEvent() {
      const cur = activeTrack >= 0 && activeTrack < orderedTracks.length ? orderedTracks[activeTrack] : null;
      if (!cur) return;
      const iso = normalizeLangIso(cur.lang) || normalizeLangIso(preferredLangRef.current);
      const rx = iso ? getLangRegex(iso) : null;
      const peers = orderedTracks
        .map((tr, idx) => ({ tr, idx }))
        .filter(({ tr }) =>
          rx ? rx.test(tr.label) || (tr.lang ? rx.test(tr.lang) : false) : tr.lang === cur.lang
        );
      if (peers.length < 2) return;
      const curPos = peers.findIndex((p) => p.idx === activeTrack);
      const nextPeer = peers[(curPos + 1) % peers.length];
      if (nextPeer) {
        failedSubUrlsRef.current.delete(nextPeer.tr.url);
        setActiveTrack(nextPeer.idx);
      }
    }

    function onSwapDualEvent() {
      if (activeTrack < 0 || secondaryTrack < 0 || activeTrack === secondaryTrack) return;
      const nextPrimary = orderedTracks[secondaryTrack];
      const nextSecondary = orderedTracks[activeTrack];
      if (!nextPrimary || !nextSecondary) return;
      setActiveTrack(secondaryTrack);
      setSecondaryTrack(activeTrack);
      window.dispatchEvent(
        new CustomEvent('loft:hls-dual-swapped', {
          detail: { primaryUrl: nextPrimary.url, secondaryUrl: nextSecondary.url }
        })
      );
    }

    window.addEventListener('loft:hls-seek', onExternalSeek);
    window.addEventListener('loft:hls-seek-delta', onExternalSeekDelta);
    window.addEventListener('loft:hls-select-track', onSelectTrackEvent);
    window.addEventListener('loft:hls-select-secondary-track', onSelectSecondaryTrackEvent);
    window.addEventListener('loft:hls-swap-dual', onSwapDualEvent);
    window.addEventListener('loft:hls-sub-offset', onSubOffsetEvent);
    window.addEventListener('loft:hls-cycle-sub-mirror', onCycleSubMirrorEvent);
    window.addEventListener('loft:hls-download-vtt', onDownloadVttEvent);
    window.addEventListener('loft:hls-select-audio', onSelectAudioEvent);
    window.addEventListener('loft:party-apply', onPartyApply);
    return () => {
      window.removeEventListener('loft:hls-seek', onExternalSeek);
      window.removeEventListener('loft:hls-seek-delta', onExternalSeekDelta);
      window.removeEventListener('loft:hls-select-track', onSelectTrackEvent);
      window.removeEventListener('loft:hls-select-secondary-track', onSelectSecondaryTrackEvent);
      window.removeEventListener('loft:hls-swap-dual', onSwapDualEvent);
      window.removeEventListener('loft:hls-sub-offset', onSubOffsetEvent);
      window.removeEventListener('loft:hls-cycle-sub-mirror', onCycleSubMirrorEvent);
      window.removeEventListener('loft:hls-download-vtt', onDownloadVttEvent);
      window.removeEventListener('loft:hls-select-audio', onSelectAudioEvent);
      window.removeEventListener('loft:party-apply', onPartyApply);
    };
  }, [seekBy, orderedTracks, activeTrack, secondaryTrack, audioTracks, updateCaptionsForTime, downloadActiveVtt, animeId]);

  // Sync optional external dub audio track with video playback, seeking, rate, volume, and mute
  useEffect(() => {
    const v = videoRef.current;
    const a = externalAudioRef.current;
    if (!v) return;
    if (!externalAudioUrl || !a) {
      if (a) {
        a.pause();
      }
      v.muted = muted;
      return;
    }

    v.muted = true;
    a.muted = muted;
    a.volume = muted ? 0 : Math.max(0, Math.min(1, volume));
    a.playbackRate = speedRef.current;

    const targetTime = () => Math.max(0, (v.currentTime || 0) + externalAudioOffsetRef.current);
    const syncTime = (force = false) => {
      const target = targetTime();
      if (force || Math.abs(a.currentTime - target) > 0.35) {
        try {
          if (Number.isFinite(target)) a.currentTime = target;
        } catch {
          // Audio element may not be ready yet
        }
      }
    };
    const onPlay = () => {
      a.playbackRate = v.playbackRate || speedRef.current;
      syncTime(true);
      a.play().catch(() => {});
    };
    const onPause = () => {
      a.pause();
    };
    const onSeeked = () => {
      syncTime(true);
      if (!v.paused) a.play().catch(() => {});
    };
    const onRateChange = () => {
      a.playbackRate = v.playbackRate || speedRef.current;
    };
    const onWaiting = () => {
      a.pause();
    };
    const onPlaying = () => {
      a.playbackRate = v.playbackRate || speedRef.current;
      syncTime(false);
      a.play().catch(() => {});
    };
    const onTimeUpdate = () => {
      if (!v.paused && !a.paused) {
        syncTime(false);
      }
    };

    syncTime(true);
    if (!v.paused) {
      a.play().catch(() => {});
    }

    v.addEventListener('play', onPlay);
    v.addEventListener('pause', onPause);
    v.addEventListener('seeked', onSeeked);
    v.addEventListener('ratechange', onRateChange);
    v.addEventListener('waiting', onWaiting);
    v.addEventListener('playing', onPlaying);
    v.addEventListener('timeupdate', onTimeUpdate);
    return () => {
      v.removeEventListener('play', onPlay);
      v.removeEventListener('pause', onPause);
      v.removeEventListener('seeked', onSeeked);
      v.removeEventListener('ratechange', onRateChange);
      v.removeEventListener('waiting', onWaiting);
      v.removeEventListener('playing', onPlaying);
      v.removeEventListener('timeupdate', onTimeUpdate);
      a.pause();
    };
  }, [externalAudioUrl, externalAudioOffset, volume, muted, speed]);

  // Reset failed track memory & secondary track when episode tracks refresh, preserving saved per-anime offset
  useEffect(() => {
    failedSubUrlsRef.current.clear();
    setSecondaryTrack(-1);
    setSubFallbackNotice(null);
    const savedOffset = readAnimeSubOffset(animeId);
    setSubOffset(savedOffset);
    subOffsetRef.current = savedOffset;
    window.dispatchEvent(new CustomEvent('loft:sub-offset-sync', { detail: savedOffset }));
  }, [tracks, animeId]);

  // Select default subtitle track based on autoSyncSubs + strictPreferredLang + cleanRaw default styling
  useEffect(() => {
    const v = videoRef.current;
    if (v?.textTracks) {
      for (let i = 0; i < v.textTracks.length; i++) {
        v.textTracks[i].mode = 'disabled';
      }
    }
    if (hlsRef.current) {
      hlsRef.current.subtitleDisplay = false;
      hlsRef.current.subtitleTrack = -1;
    }
    if (!autoSyncSubs || !orderedTracks.length) {
      setActiveTrack(-1);
      return;
    }
    const rx = getLangRegex(preferredLang);
    const isPartialTrack = (tr: HlsSubtitleTrack) =>
      /\b(signs?\s*(?:&|and)?\s*songs?|forced|sdh|karaoke|op\/ed)\b/i.test(tr.label || '');
    const matchTrack = (tr: HlsSubtitleTrack, pattern: RegExp) =>
      !failedSubUrlsRef.current.has(tr.url) && (pattern.test(tr.label) || (tr.lang ? pattern.test(tr.lang) : false));

    const preferredFullIdx = orderedTracks.findIndex((tr) => matchTrack(tr, rx) && !isPartialTrack(tr));
    const preferredIdx = preferredFullIdx >= 0 ? preferredFullIdx : orderedTracks.findIndex((tr) => matchTrack(tr, rx));
    if (preferredIdx >= 0) {
      setSubFallbackNotice(null);
      setActiveTrack(preferredIdx);
      if (!hasExplicitSubStyleRef.current) {
        setSubStyle(isCleanRawStream ? 'outline' : 'opaque');
      }
      return;
    }

    if (strictPreferredLang) {
      setActiveTrack(-1);
      return;
    }

    const fallbackFullIdx = orderedTracks.findIndex((tr) => matchTrack(tr, LANG_MATCH_MAP.en) && !isPartialTrack(tr));
    const fallbackIdx =
      fallbackFullIdx >= 0 ? fallbackFullIdx : orderedTracks.findIndex((tr) => matchTrack(tr, LANG_MATCH_MAP.en));
    const chosenIdx = fallbackIdx >= 0 ? fallbackIdx : orderedTracks.findIndex((tr) => !failedSubUrlsRef.current.has(tr.url));
    setActiveTrack(chosenIdx);
    if (!hasExplicitSubStyleRef.current && chosenIdx >= 0) {
      setSubStyle(isCleanRawStream ? 'outline' : 'opaque');
    }
  }, [orderedTracks, preferredLang, autoSyncSubs, isCleanRawStream, strictPreferredLang]);

  // Direct WebVTT Fetch + Parse + Auto-Fallback Engine (eliminates silent <track> failures & index drift)
  useEffect(() => {
    const track = activeTrack >= 0 && activeTrack < orderedTracks.length ? orderedTracks[activeTrack] : null;
    if (!track) {
      setSubLoadFailed(null);
      activeCuesRef.current = [];
      lastRenderedCaptionRef.current = '';
      lastRenderedSignRef.current = '';
      setCaptionLines([]);
      setSignLines([]);
      return;
    }

    if (!hasExplicitSubStyleRef.current) {
      setSubStyle(isCleanRawStream ? 'outline' : 'opaque');
    }

    setSubLoadFailed(null);
    const cached = parsedCuesCacheRef.current.get(track.url);
    if (cached && cached.length > 0) {
      activeCuesRef.current = cached;
      updateCaptionsForTime(videoRef.current?.currentTime || 0);
      return;
    }

    const controller = new AbortController();
    let alive = true;

    async function loadVttTrack(targetTrack: HlsSubtitleTrack) {
      try {
        const res = await fetch(targetTrack.url, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        if (!alive) return;
        const parsed = parseWebVttCues(text);
        if (!parsed.length) throw new Error('Empty VTT');

        if (parsedCuesCacheRef.current.size >= 40) {
          const oldest = parsedCuesCacheRef.current.keys().next().value;
          if (typeof oldest === 'string') parsedCuesCacheRef.current.delete(oldest);
        }
        parsedCuesCacheRef.current.set(targetTrack.url, parsed);
        setSubLoadFailed(null);
        activeCuesRef.current = parsed;
        updateCaptionsForTime(videoRef.current?.currentTime || 0);
      } catch {
        if (!alive || controller.signal.aborted) return;
        failedSubUrlsRef.current.add(targetTrack.url);
        activeCuesRef.current = [];
        lastRenderedCaptionRef.current = '';
        lastRenderedSignRef.current = '';
        setCaptionLines([]);
        setSignLines([]);

        // Automatically try next working mirror in the same language, then fall back to English if allowed
        const targetIso = normalizeLangIso(targetTrack.lang);
        const rx = targetIso ? getLangRegex(targetIso) : getLangRegex(preferredLangRef.current);
        const fallbackIdx = orderedTracks.findIndex(
          (cand, idx) =>
            idx !== activeTrack &&
            !failedSubUrlsRef.current.has(cand.url) &&
            (rx.test(cand.label) || (cand.lang ? rx.test(cand.lang) : false))
        );
        if (fallbackIdx >= 0) {
          setActiveTrack(fallbackIdx);
        } else if (!strictPreferredLang && targetIso !== 'en') {
          const enFallbackIdx = orderedTracks.findIndex(
            (cand, idx) =>
              idx !== activeTrack &&
              !failedSubUrlsRef.current.has(cand.url) &&
              (LANG_MATCH_MAP.en.test(cand.label) || (cand.lang ? LANG_MATCH_MAP.en.test(cand.lang) : false))
          );
          if (enFallbackIdx >= 0) {
            setSubFallbackNotice(targetTrack.label || targetIso.toUpperCase() || 'CC');
            setActiveTrack(enFallbackIdx);
          } else {
            setSubLoadFailed(targetTrack.label || targetIso.toUpperCase() || 'CC');
          }
        } else {
          setSubLoadFailed(targetTrack.label || targetIso.toUpperCase() || 'CC');
        }
      }
    }

    loadVttTrack(track);

    return () => {
      alive = false;
      controller.abort();
    };
  }, [activeTrack, orderedTracks, isCleanRawStream, strictPreferredLang, updateCaptionsForTime]);

  // Dual-Subtitle Secondary WebVTT Loader
  useEffect(() => {
    const track =
      secondaryTrack >= 0 && secondaryTrack < orderedTracks.length && secondaryTrack !== activeTrack
        ? orderedTracks[secondaryTrack]
        : null;
    if (!track) {
      secondaryCuesRef.current = [];
      lastRenderedSecondaryRef.current = '';
      setSecondaryLines([]);
      return;
    }

    const cached = parsedCuesCacheRef.current.get(track.url);
    if (cached && cached.length > 0) {
      secondaryCuesRef.current = cached;
      updateCaptionsForTime(videoRef.current?.currentTime || 0);
      return;
    }

    const controller = new AbortController();
    let alive = true;
    fetch(track.url, { signal: controller.signal })
      .then((res) => (res.ok ? res.text() : ''))
      .then((text) => {
        if (!alive || !text) return;
        const parsed = parseWebVttCues(text);
        if (!parsed.length) return;
        parsedCuesCacheRef.current.set(track.url, parsed);
        secondaryCuesRef.current = parsed;
        updateCaptionsForTime(videoRef.current?.currentTime || 0);
      })
      .catch(() => {
        if (!alive) return;
        secondaryCuesRef.current = [];
        lastRenderedSecondaryRef.current = '';
        setSecondaryLines([]);
      });

    return () => {
      alive = false;
      controller.abort();
    };
  }, [secondaryTrack, activeTrack, orderedTracks, updateCaptionsForTime]);

  useEffect(() => {
    function onFsChange() {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFs(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    }
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const validSkipIntervals = useMemo(() => {
    return skipIntervals.filter((iv) => {
      const span = iv.endTime - iv.startTime;
      if (!Number.isFinite(iv.startTime) || !Number.isFinite(iv.endTime) || span < 15) return false;
      if (iv.type === 'op') {
        const maxOpStart = duration > 0 ? Math.min(260, duration * 0.28) : 260;
        if (iv.startTime > maxOpStart || span > 125) return false;
        if (duration > 0 && iv.endTime >= duration - 10) return false;
        return true;
      }
      const minEdStart = duration > 600 ? Math.max(540, duration * 0.68) : 540;
      return iv.startTime >= minEdStart && span <= 150;
    });
  }, [skipIntervals, duration]);

  const activeSkip = useMemo(() => {
    if (aniSkipMode === 'off' || !validSkipIntervals.length) return null;
    return validSkipIntervals.find((iv) => currentTime >= iv.startTime && currentTime < iv.endTime - 1) || null;
  }, [aniSkipMode, validSkipIntervals, currentTime]);

  const postCreditsInfo = useMemo(() => {
    const ed = validSkipIntervals.find((iv) => iv.type === 'ed');
    if (!ed || duration < 60) return null;
    const extraSec = Math.round(duration - ed.endTime);
    if (extraSec < 20) return null;
    return { start: ed.endTime, extraSec };
  }, [validSkipIntervals, duration]);

  const showFallbackSkipIntro =
    aniSkipMode !== 'off' &&
    !activeSkip &&
    (hasStarted || currentTime > 1) &&
    currentTime < 180 &&
    (duration === 0 || duration > 120) &&
    (showControls || !playing);

  useEffect(() => {
    setHasStarted(false);
    setBackdropFailed(false);
    setBackdropIsPortrait(false);
  }, [src, backdropArt]);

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
    endCountdown === null &&
    !activeSkip &&
    duration >= 45 &&
    remainingSec <= 15 &&
    remainingSec > 0.15;

  // 5s cancelable next-episode countdown after video ends
  useEffect(() => {
    if (endCountdown === null) return;
    if (endCountdown <= 0) {
      setEndCountdown(null);
      onEndedRef.current?.();
      return;
    }
    const id = setTimeout(() => {
      setEndCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearTimeout(id);
  }, [endCountdown]);

  // Global S (Skip Intro/Outro) & , / . (Frame-by-Frame step) hotkeys
  useEffect(() => {
    function onHlsGlobalKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      const v = videoRef.current;
      if (!v) return;

      if (e.key === ',' || e.key === '<') {
        e.preventDefault();
        stepSingleFrame(-1);
        return;
      }
      if (e.key === '.' || e.key === '>') {
        e.preventDefault();
        stepSingleFrame(1);
        return;
      }
      if (e.key.toLowerCase() === 's') {
        if (activeSkip) {
          e.preventDefault();
          e.stopPropagation();
          v.currentTime = activeSkip.endTime;
          setAutoSkipToast(activeSkip.type === 'op' ? labels.skipIntro : labels.skipOutro);
          setTimeout(() => setAutoSkipToast(null), 2400);
        } else if (v.currentTime < 180 && (duration === 0 || duration > 120)) {
          e.preventDefault();
          e.stopPropagation();
          v.currentTime = duration > 10 ? Math.min(duration - 5, v.currentTime + 85) : v.currentTime + 85;
          setAutoSkipToast(labels.skipIntroFallback || `${labels.skipIntro} (+85s)`);
          setTimeout(() => setAutoSkipToast(null), 2400);
        }
      }
    }
    window.addEventListener('keydown', onHlsGlobalKey);
    return () => window.removeEventListener('keydown', onHlsGlobalKey);
  }, [activeSkip, duration, labels.skipIntro, labels.skipIntroFallback, labels.skipOutro, stepSingleFrame]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    const graph = VIDEO_AUDIO_GRAPH_CACHE.get(v);
    if (graph && (graph.ctx.state === 'suspended' || (graph.ctx.state as string) === 'interrupted')) {
      graph.ctx.resume().catch(() => {});
    }
    if (v.paused) {
      if (!muted && v.volume === 0) {
        v.volume = 1;
        setVolume(1);
        localStorage.setItem('loft_hls_volume', '1');
      }
      v.play().catch(() => {});
    } else {
      v.pause();
    }
    scheduleHide();
  }, [muted, scheduleHide]);

  function handleVideoTouchStart(e: React.TouchEvent<HTMLVideoElement>) {
    lastTouchTimeRef.current = Date.now();
    controlsHoverRef.current = false;
    const touch = e.touches?.[0];
    if (touch) {
      touchOriginRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    }
  }

  function handleTouchTap(e: React.TouchEvent<HTMLVideoElement>) {
    lastTouchTimeRef.current = Date.now();
    controlsHoverRef.current = false;
    const touch = e.changedTouches?.[0];
    const origin = touchOriginRef.current;
    touchOriginRef.current = null;
    if (!touch) return;
    const vid = videoRef.current;
    if (vid) {
      const graph = VIDEO_AUDIO_GRAPH_CACHE.get(vid);
      if (graph && (graph.ctx.state === 'suspended' || (graph.ctx.state as string) === 'interrupted')) {
        graph.ctx.resume().catch(() => {});
      }
    }

    // Ignore drags/scroll gestures so swiping the screen never mis-triggers taps
    if (origin) {
      const dist = Math.hypot(touch.clientX - origin.x, touch.clientY - origin.y);
      if (dist > 14 || Date.now() - origin.time > 450) return;
    }

    if (showMobileGear) {
      setShowMobileGear(false);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const xRatio = (touch.clientX - rect.left) / rect.width;
    const zone: 'left' | 'center' | 'right' = xRatio <= 0.3 ? 'left' : xRatio >= 0.7 ? 'right' : 'center';
    const now = Date.now();

    if (lastTapRef.current && lastTapRef.current.zone === zone && now - lastTapRef.current.time < 280) {
      lastTapRef.current = null;
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      if (zone === 'center') togglePlay();
      else seekBy(zone === 'left' ? -15 : 15);
      return;
    }

    lastTapRef.current = { time: now, zone };
    if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
    singleTapTimerRef.current = setTimeout(() => {
      singleTapTimerRef.current = null;
      if (playing) {
        setShowControls((prev) => {
          const next = !prev;
          if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
          if (next) {
            hideTimerRef.current = setTimeout(() => {
              if (!controlsHoverRef.current && !mobileGearRef.current) setShowControls(false);
            }, 2800);
          }
          return next;
        });
      } else {
        setShowControls(true);
      }
    }, 240);
  }

  const toggleFullscreen = useCallback(() => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const el = containerRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void }) | null;
    const vid = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;

    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      if (doc.exitFullscreen) doc.exitFullscreen().catch(() => {});
      else doc.webkitExitFullscreen?.();
    } else if (el?.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    } else if (el?.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    } else if (vid?.webkitEnterFullscreen) {
      vid.webkitEnterFullscreen();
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
    const picked = levels.find((l) => l.index === levelIndex);
    localStorage.setItem('loft_hls_quality', picked?.label || 'highest');
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
  }

  function changeAudioTrack(trackId: number) {
    userPickedAudioRef.current = true;
    setActiveAudioTrack(trackId);
    if (hlsRef.current) {
      hlsRef.current.audioTrack = trackId;
    }
  }

  function changeSpeed(nextSpeed: number) {
    setSpeed(nextSpeed);
    localStorage.setItem('loft_hls_speed', String(nextSpeed));
    window.dispatchEvent(new CustomEvent('loft:hls-speed-sync', { detail: nextSpeed }));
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
        v.muted = Boolean(externalAudioUrl);
        setMuted(false);
        localStorage.setItem('loft_hls_muted', '0');
      } else if (clamped === 0 && !muted) {
        v.muted = true;
        setMuted(true);
        localStorage.setItem('loft_hls_muted', '1');
      }
    }
    const a = externalAudioRef.current;
    if (a && externalAudioUrl) {
      a.volume = clamped;
      if (clamped > 0) a.muted = false;
      else a.muted = true;
    }
  }

  function toggleShowSigns() {
    setShowSigns((prev) => {
      const next = !prev;
      localStorage.setItem('loft_sub_signs', next ? '1' : '0');
      window.dispatchEvent(new CustomEvent('loft:sub-signs', { detail: next }));
      return next;
    });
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
      try {
        if (animeId) localStorage.setItem(`loft_anime_sub_style_${animeId}`, next);
        else localStorage.setItem('loft_sub_style', next);
      } catch {}
      return next;
    });
  }

  const sameLangMirrors = useMemo(() => {
    const cur = activeTrack >= 0 && activeTrack < orderedTracks.length ? orderedTracks[activeTrack] : null;
    if (!cur) return [] as Array<{ tr: HlsSubtitleTrack; idx: number }>;
    const iso = normalizeLangIso(cur.lang) || normalizeLangIso(preferredLang);
    const rx = iso ? getLangRegex(iso) : null;
    return orderedTracks
      .map((tr, idx) => ({ tr, idx }))
      .filter(({ tr }) =>
        rx ? rx.test(tr.label) || (tr.lang ? rx.test(tr.lang) : false) : tr.lang === cur.lang
      );
  }, [activeTrack, orderedTracks, preferredLang]);

  function cycleSubMirror() {
    if (sameLangMirrors.length < 2) return;
    const curPos = sameLangMirrors.findIndex((p) => p.idx === activeTrack);
    const nextPeer = sameLangMirrors[(curPos + 1) % sameLangMirrors.length];
    if (nextPeer) {
      failedSubUrlsRef.current.delete(nextPeer.tr.url);
      setActiveTrack(nextPeer.idx);
    }
  }

  function changeSubSize(next: SubSize) {
    setSubSize(next);
    localStorage.setItem('loft_sub_size', next);
    window.dispatchEvent(new CustomEvent('loft:sub-size', { detail: next }));
  }

  function cycleSubSize() {
    const idx = SUB_SIZE_OPTIONS.findIndex((o) => o.id === subSize);
    const next = SUB_SIZE_OPTIONS[(idx + 1) % SUB_SIZE_OPTIONS.length]?.id || 'md';
    changeSubSize(next);
  }

  function shiftSubOffset(delta: number) {
    setSubOffset((prev) => {
      const next = Math.max(-10, Math.min(10, Math.round((prev + delta) * 2) / 2));
      subOffsetRef.current = next;
      if (animeId) {
        try {
          if (next === 0) localStorage.removeItem(`loft_anime_sub_offset_${animeId}`);
          else localStorage.setItem(`loft_anime_sub_offset_${animeId}`, String(next));
        } catch {}
      }
      updateCaptionsForTime(videoRef.current?.currentTime || 0);
      window.dispatchEvent(new CustomEvent('loft:sub-offset-sync', { detail: next }));
      return next;
    });
  }

  function toggleNightMode() {
    setNightMode((prev) => {
      const next = !prev;
      localStorage.setItem('loft_audio_night', next ? '1' : '0');
      return next;
    });
  }

  function cycleAudioBoost() {
    setAudioBoost((prev) => {
      const next: AudioBoostLevel = prev === 1 ? 1.25 : prev === 1.25 ? 1.5 : 1;
      localStorage.setItem('loft_audio_boost', String(next));
      return next;
    });
  }

  function cycleVideoFilter() {
    const order: VideoFilterPreset[] = ['normal', 'vivid', 'warm', 'bright', 'sharp'];
    setVideoFilter((prev) => {
      const next = order[(order.indexOf(prev) + 1) % order.length] || 'normal';
      localStorage.setItem('loft_video_filter', next);
      return next;
    });
  }

  function cycleVideoFit() {
    const order: VideoFitMode[] = ['contain', 'cover', 'fill'];
    setVideoFit((prev) => {
      const next = order[(order.indexOf(prev) + 1) % order.length] || 'contain';
      localStorage.setItem('loft_video_fit', next);
      window.dispatchEvent(new CustomEvent('loft:hls-video-fit-sync', { detail: next }));
      return next;
    });
  }

  function toggleLoopPoint() {
    const now = videoRef.current?.currentTime ?? 0;
    if (loopARef.current === null) {
      loopARef.current = now;
      loopBRef.current = null;
      setLoopA(now);
      setLoopB(null);
    } else if (loopBRef.current === null && now > loopARef.current + 0.5) {
      loopBRef.current = now;
      setLoopB(now);
    } else {
      loopARef.current = null;
      loopBRef.current = null;
      setLoopA(null);
      setLoopB(null);
    }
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
    // Never open a second competing download connection for direct MP4s or while main stream lacks buffered headroom
    if (!isHlsSource || previewInitStartedRef.current || !previewSafeSrc) return;
    const mv = videoRef.current;
    if (!mv || mv.readyState < 4) return;
    let ahead = 0;
    for (let i = 0; i < mv.buffered.length; i++) {
      if (mv.buffered.start(i) <= mv.currentTime + 0.5 && mv.buffered.end(i) > mv.currentTime) {
        ahead = mv.buffered.end(i) - mv.currentTime;
        break;
      }
    }
    if (ahead < 8) return;
    const pv = previewVideoRef.current;
    if (!pv) return;
    previewInitStartedRef.current = true;

    if (Hls.isSupported()) {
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
      if (isHlsSource && !previewInitStartedRef.current && !previewHoverTimerRef.current) {
        previewHoverTimerRef.current = setTimeout(() => {
          previewHoverTimerRef.current = null;
          initScrubberPreviewEngine();
        }, 350);
      }
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const hoverTime = pct * duration;
      const bucket = Math.round(hoverTime / 3) * 3;
      const hitSkip = skipIntervals.find((iv) => hoverTime >= iv.startTime && hoverTime <= iv.endTime);
      const hitPost = postCreditsInfo && hoverTime >= postCreditsInfo.start;

      let frameUrl: string | null = previewCacheRef.current.get(bucket) ?? findNearestCachedFrame(hoverTime);

      if (
        !frameUrl &&
        Math.abs(hoverTime - currentTime) <= 3 &&
        videoRef.current &&
        previewCanvasRef.current &&
        videoRef.current.readyState >= 2
      ) {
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
      if (isHlsSource && previewInitStartedRef.current && pv && pv.readyState >= 1) {
        const now = Date.now();
        if (now - lastPreviewSeekRef.current > 180) {
          lastPreviewSeekRef.current = now;
          pendingPreviewBucketRef.current = bucket;
          try {
            if (previewHlsRef.current) {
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
        chapter: hitSkip ? hitSkip.type : hitPost ? 'post' : null,
        frameUrl: frameUrl || null
      });
    },
    [duration, initScrubberPreviewEngine, skipIntervals, postCreditsInfo, findNearestCachedFrame, currentTime, isHlsSource]
  );

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onMouseMove={() => {
        if (Date.now() - lastTouchTimeRef.current < 800) return;
        scheduleHide();
      }}
      onMouseLeave={() => {
        controlsHoverRef.current = false;
        if (playing) setShowControls(false);
      }}
      onTouchStart={() => {
        lastTouchTimeRef.current = Date.now();
        controlsHoverRef.current = false;
      }}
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
      className={`group relative aspect-video w-full overflow-hidden border border-line/20 bg-black shadow-[0_20px_60px_rgba(0,0,0,0.65)] outline-none select-none ${
        isFs ? 'h-full w-full rounded-none border-0' : 'rounded-2xl'
      } ${isFs && playing && !showControls ? 'cursor-none' : ''}`}
    >
      <video
        ref={videoRef}
        playsInline
        preload="auto"
        x-webkit-airplay="allow"
        crossOrigin="anonymous"
        onClick={() => {
          if (Date.now() - lastTouchTimeRef.current < 900) return;
          togglePlay();
        }}
        onDoubleClick={() => {
          if (Date.now() - lastTouchTimeRef.current < 900) return;
          toggleFullscreen();
        }}
        onTouchStart={handleVideoTouchStart}
        onTouchEnd={handleTouchTap}
        onWaiting={() => {
          if (!stalledSinceRef.current) stalledSinceRef.current = Date.now();
          setBuffering(true);
        }}
        onPlaying={() => {
          stalledSinceRef.current = 0;
          stallRecoveryAttemptsRef.current = 0;
          setBuffering(false);
        }}
        onCanPlay={() => {
          setBuffering(false);
        }}
        onPlay={() => {
          setPlaying(true);
          setHasStarted(true);
          const v = videoRef.current;
          if (v && Date.now() > remoteApplyingUntilRef.current) {
            onPlaybackSyncRef.current?.(v.currentTime, true);
          }
        }}
        onPause={() => {
          setPlaying(false);
          setBuffering(false);
          const v = videoRef.current;
          if (v) {
            lastUiTimeUpdateRef.current = v.currentTime;
            setCurrentTime(v.currentTime);
            if (Date.now() > remoteApplyingUntilRef.current) {
              onPlaybackSyncRef.current?.(v.currentTime, false);
            }
            if (v.currentTime > 1) {
              lastSavedProgressTimeRef.current = v.currentTime;
              onProgressRef.current?.(v.currentTime, v.duration || 0);
            }
          }
        }}
        onSeeked={() => {
          const v = videoRef.current;
          if (!v) return;
          lastWatchPosRef.current = { time: v.currentTime, at: Date.now() };
          stalledSinceRef.current = 0;
          lastUiTimeUpdateRef.current = v.currentTime;
          setCurrentTime(v.currentTime);
          updateCaptionsForTime(v.currentTime);
          if (Date.now() > remoteApplyingUntilRef.current) {
            onPlaybackSyncRef.current?.(v.currentTime, !v.paused);
          }
          if (v.currentTime > 1) {
            lastSavedProgressTimeRef.current = v.currentTime;
            onProgressRef.current?.(v.currentTime, v.duration || 0);
          }
        }}
        onTimeUpdate={() => {
          const v = videoRef.current;
          if (!v) return;
          if (v.readyState >= 3) {
            stalledSinceRef.current = 0;
            setBuffering(false);
          }
          if (
            loopARef.current !== null &&
            loopBRef.current !== null &&
            loopBRef.current > loopARef.current + 0.5 &&
            v.currentTime >= loopBRef.current
          ) {
            v.currentTime = loopARef.current;
          }
          updateCaptionsForTime(v.currentTime);
          if (Math.abs(v.currentTime - lastUiTimeUpdateRef.current) >= 0.25) {
            lastUiTimeUpdateRef.current = v.currentTime;
            setCurrentTime(v.currentTime);
          }
          if (v.buffered.length > 0 && v.duration > 0) {
            const nextBuf = Math.min(100, (v.buffered.end(v.buffered.length - 1) / v.duration) * 100);
            if (Math.abs(nextBuf - lastUiBufferedPctRef.current) >= 0.5) {
              lastUiBufferedPctRef.current = nextBuf;
              setBufferedPct(nextBuf);
            }
          }
          if (!nearEndFiredRef.current && v.duration >= 45 && v.currentTime / v.duration >= 0.85) {
            nearEndFiredRef.current = true;
            onNearEndRef.current?.();
          }
          if (Math.abs(v.currentTime - lastSavedProgressTimeRef.current) >= 10) {
            lastSavedProgressTimeRef.current = v.currentTime;
            onProgressRef.current?.(v.currentTime, v.duration || 0);
            if (Date.now() > remoteApplyingUntilRef.current) {
              onPlaybackSyncRef.current?.(v.currentTime, !v.paused);
            }
          }
        }}
        onLoadedMetadata={() => {
          const v = videoRef.current;
          if (!v) return;
          setDuration(v.duration || 0);
          if (v.videoHeight > 0) setMeasuredHeight(v.videoHeight);
          v.volume = volume;
          v.muted = Boolean(externalAudioUrl) || muted;
          if (pendingQualitySeekRef.current > 1 && (!v.duration || pendingQualitySeekRef.current < v.duration - 2)) {
            const target = pendingQualitySeekRef.current;
            pendingQualitySeekRef.current = 0;
            appliedInitialSeekRef.current = true;
            initialTimeRef.current = 0;
            v.currentTime = target;
          } else if (!appliedInitialSeekRef.current) {
            const target = initialTimeRef.current;
            if (v.duration > 0) {
              appliedInitialSeekRef.current = true;
              initialTimeRef.current = 0;
            }
            if (target > 5 && v.duration && target < v.duration - 15) {
              v.currentTime = target;
            }
          }
          updateCaptionsForTime(v.currentTime);
        }}
        onResize={() => {
          const h = videoRef.current?.videoHeight || 0;
          if (h > 0) setMeasuredHeight(h);
        }}
        onEnded={() => {
          setPlaying(false);
          setBuffering(false);
          if (sleepMode === 'epEnd') {
            setSleepMode('off');
            window.dispatchEvent(new CustomEvent('loft:hls-sleep-sync', { detail: 'off' }));
            return;
          }
          if (autoNext && !upNextDismissed) {
            if (hasNextEp) {
              setEndCountdown(5);
            } else {
              onEndedRef.current?.();
            }
          }
        }}
        style={VIDEO_FILTER_CSS[videoFilter] ? { filter: VIDEO_FILTER_CSS[videoFilter] } : undefined}
        className={`h-full w-full bg-black ${
          videoFit === 'cover' ? 'object-cover' : videoFit === 'fill' ? 'object-fill' : 'object-contain'
        }`}
      />
      <audio
        ref={externalAudioRef}
        src={externalAudioUrl || undefined}
        preload="auto"
        className="hidden"
        onError={() => {
          if (externalAudioUrl) onExternalAudioErrorRef.current?.(true);
        }}
        onCanPlay={() => {
          if (externalAudioUrl) onExternalAudioErrorRef.current?.(false);
        }}
      />

      {/* Subtle Buffering Indicator when active stream stalls waiting for fragments */}
      {!errorText && buffering && playing && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10 bg-black/60 p-3.5 shadow-[0_12px_36px_rgba(0,0,0,0.55)] backdrop-blur-md"
        >
          <span className="block h-7 w-7 animate-spin rounded-full border-[2.5px] border-white/20 border-t-accent-hi" />
        </div>
      )}

      {playing && (muted || volume === 0) && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            const v = videoRef.current;
            if (v) {
              v.muted = Boolean(externalAudioUrl);
              if (v.volume === 0) v.volume = 1;
              const graph = VIDEO_AUDIO_GRAPH_CACHE.get(v);
              if (graph && (graph.ctx.state === 'suspended' || (graph.ctx.state as string) === 'interrupted')) {
                graph.ctx.resume().catch(() => {});
              }
            }
            const a = externalAudioRef.current;
            if (a && externalAudioUrl) {
              a.muted = false;
              if (a.volume === 0) a.volume = 1;
            }
            setMuted(false);
            setVolume((prev) => (prev === 0 ? 1 : prev));
            localStorage.setItem('loft_hls_muted', '0');
            if (volume === 0) localStorage.setItem('loft_hls_volume', '1');
            scheduleHide();
          }}
          className="absolute left-3 top-3 z-30 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/25 bg-black/80 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-md transition-transform active:scale-95 hover:bg-black"
          aria-label={labels.volume || 'Ativar som'}
        >
          <VolumeX className="h-4 w-4 text-accent-hi" aria-hidden="true" />
          <span>{labels.volume ? `${labels.volume} · 0%` : 'Ativar som'}</span>
        </button>
      )}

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

      {/* Discreet Top HUD / Screen Sign Overlay (off by default to prevent Overgeared/RPG panel clutter over spoken speech) */}
      {showSigns && signLines.length > 0 && subPos !== 'top' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 top-12 z-10 flex justify-center text-center sm:top-4"
        >
          <p className="max-w-[78%] whitespace-pre-line rounded-lg border border-white/15 bg-black/60 px-2.5 py-1 text-[11px] font-medium leading-snug text-white/85 backdrop-blur-sm sm:text-xs">
            {signLines.join(' · ')}
          </p>
        </div>
      )}

      {/* Cinema-Grade Primary + Optional Secondary Study-Mode Subtitle Overlay */}
      {(captionLines.length > 0 || secondaryLines.length > 0) && (
        <div
          aria-live="polite"
          className={`pointer-events-none absolute inset-x-2 z-20 flex flex-col items-center gap-1.5 text-center transition-all duration-200 sm:inset-x-10 ${
            subPos === 'top'
              ? 'top-2 sm:top-4'
              : showControls || !playing
                ? 'bottom-20 sm:bottom-24'
                : 'bottom-3 sm:bottom-6'
          }`}
        >
          {secondaryLines.length > 0 && (
            <p
              style={{
                color: '#e2e8f0',
                fontFamily: SUB_FONT_FAMILY[subFont],
                backgroundColor:
                  subBgOpacity === '0'
                    ? 'transparent'
                    : isCleanRawStream
                      ? 'rgba(0,0,0,0.68)'
                      : 'rgba(0,0,0,0.92)',
                textWrap: 'balance',
                textShadow:
                  '0 2px 5px rgba(0,0,0,0.98), 1px 1px 0 #000, -1px -1px 0 #000'
              }}
              className={`max-w-[88%] whitespace-pre-line rounded-md px-3 py-0.5 font-semibold leading-snug opacity-95 sm:max-w-[78%] ${SUB_SECONDARY_SIZE_CLASSES[subSize]}`}
            >
              {secondaryLines.join('\n')}
            </p>
          )}
          {captionLines.length > 0 && (
            <p
              style={{
                color: SUB_COLOR_HEX[subColor],
                fontFamily: SUB_FONT_FAMILY[subFont],
                textWrap: 'balance',
                ...(subBgOpacity !== 'auto'
                  ? {
                      backgroundColor:
                        subBgOpacity === '0'
                          ? 'transparent'
                          : subBgOpacity === '95'
                            ? '#000000'
                            : `rgba(0,0,0,${Number(subBgOpacity) / 100})`,
                      textShadow:
                        subBgOpacity === '0' || subBgOpacity === '45'
                          ? '0 2px 6px rgba(0,0,0,0.98), 0 0 14px rgba(0,0,0,0.92), 1.5px 1.5px 0 #000, -1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000'
                          : undefined
                    }
                  : subStyle === 'outline'
                    ? {
                        textShadow:
                          '0 2px 6px rgba(0,0,0,0.98), 0 0 14px rgba(0,0,0,0.92), 1.5px 1.5px 0 #000, -1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 0 1.5px 0 #000, 0 -1.5px 0 #000'
                      }
                    : undefined)
              }}
              className={`whitespace-pre-line font-bold tracking-[0.012em] leading-[1.35] ${SUB_SIZE_CLASSES[subSize]} ${
                subBgOpacity !== 'auto'
                  ? subBgOpacity === '0'
                    ? 'max-w-[92%] px-2 py-0.5 sm:max-w-[82%]'
                    : 'max-w-[92%] rounded-xl px-4 py-1.5 shadow-lg sm:max-w-[84%]'
                  : subStyle === 'opaque'
                    ? 'min-w-[42%] max-w-[94%] rounded-lg bg-black px-5 py-2.5 shadow-[0_10px_32px_rgba(0,0,0,0.98)] sm:max-w-[84%]'
                    : subStyle === 'soft'
                      ? 'max-w-[92%] rounded-md bg-black/70 px-4 py-1 backdrop-blur-[2px] sm:max-w-[82%]'
                      : 'max-w-[92%] px-2 py-0.5 sm:max-w-[82%]'
              }`}
            >
              {captionLines.join('\n')}
            </p>
          )}
        </div>
      )}

      {(subLoadFailed || subFallbackNotice) && !errorText && (
        <div
          className={`pointer-events-none absolute end-3 top-3 z-20 transition-opacity sm:end-4 sm:top-4 ${
            showControls || !playing ? 'opacity-100' : 'opacity-75'
          }`}
        >
          <span className="rounded-md border border-amber-400/40 bg-black/80 px-2.5 py-1 text-[11px] font-semibold text-amber-200 backdrop-blur-md">
            {subLoadFailed
              ? preferredLang.startsWith('pt')
                ? `Legenda indisponível (${subLoadFailed})`
                : preferredLang.startsWith('es')
                  ? `Subtítulo no disponible (${subLoadFailed})`
                  : `Subtitle unavailable (${subLoadFailed})`
              : preferredLang.startsWith('pt')
                ? `Alternado para EN (${subFallbackNotice} indisponível)`
                : preferredLang.startsWith('es')
                  ? `Cambiado a EN (${subFallbackNotice} no disponible)`
                  : `Switched to EN (${subFallbackNotice} unavailable)`}
          </span>
        </div>
      )}

      {/* Available Dub Audio Language Initials Indicator inside Player Stage */}
      {dubInitials.length > 0 && (
        <div
          className={`pointer-events-none absolute start-3 top-3 z-20 flex flex-wrap items-center gap-1 transition-opacity sm:start-4 sm:top-4 ${
            showControls || !playing ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <span className="rounded-md border border-emerald-400/35 bg-black/70 px-2 py-0.5 font-mono text-[10px] font-extrabold tracking-wider text-emerald-300 backdrop-blur-md">
            DUB · {dubInitials.slice(0, 6).join(' · ')}
          </span>
        </div>
      )}

      {/* Cinematic Full-Bleed Start Overlay (eliminates ugly black pillarbox bars from vertical covers) */}
      {!errorText && !playing && !hasStarted && (
        <div
          onTouchStart={(e) => {
            lastTouchTimeRef.current = Date.now();
            e.stopPropagation();
          }}
          onTouchEnd={(e) => {
            lastTouchTimeRef.current = Date.now();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
          role="button"
          tabIndex={0}
          aria-label="Play"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              togglePlay();
            }
          }}
          className="group/start absolute inset-0 z-[15] cursor-pointer overflow-hidden bg-[#060912]"
        >
          {(() => {
            const artUrl = !backdropFailed && backdropArt ? backdropArt : poster || previewFallback || '';
            const useCoverEdge = Boolean(!backdropFailed && backdropArt && !backdropIsPortrait && backdropArt !== poster);
            if (!artUrl) {
              return (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(var(--c-accent),0.28),transparent_65%)]"
                />
              );
            }
            return (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={artUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => {
                    if (!backdropFailed && backdropArt) {
                      setBackdropFailed(true);
                    }
                  }}
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                      setBackdropIsPortrait(img.naturalWidth < img.naturalHeight * 1.18);
                    }
                  }}
                  className={`h-full w-full transition-transform duration-700 ${
                    useCoverEdge
                      ? 'scale-[1.01] object-cover opacity-90 group-hover/start:scale-[1.04]'
                      : 'scale-110 object-cover opacity-50 blur-2xl brightness-75'
                  }`}
                />
                {!useCoverEdge && (poster || artUrl) && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(var(--c-accent),0.18),transparent_62%)]"
                  />
                )}
              </>
            );
          })()}

          {/* Cinematic vignette & bottom gradient scrim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/25"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/65 via-transparent to-black/25"
          />

          {/* Centered Luminous Play Button */}
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6">
            <span className="grid h-16 w-16 place-items-center rounded-full border border-white/30 bg-[rgb(var(--c-accent))]/90 text-white shadow-[0_12px_40px_rgba(var(--c-accent),0.55),0_0_0_8px_rgba(255,255,255,0.08)] backdrop-blur-md transition-all duration-300 group-hover/start:scale-110 group-hover/start:bg-[rgb(var(--c-accent-hi))] group-hover/start:shadow-[0_16px_48px_rgba(var(--c-accent),0.7),0_0_0_12px_rgba(255,255,255,0.12)] sm:h-20 sm:w-20">
              <Play className="h-7 w-7 fill-current ps-1 sm:h-8 sm:w-8" aria-hidden="true" />
            </span>
          </div>

          {/* Crisp Episode Metadata above bottom controls */}
          {(episodeLabel || mediaTitle) && (
            <div className="pointer-events-none absolute inset-x-4 bottom-16 flex items-end gap-3.5 sm:inset-x-6 sm:bottom-[4.75rem]">
              {poster && (backdropFailed || backdropIsPortrait || !backdropArt || backdropArt === poster) && (
                <div className="hidden aspect-[2/3] w-16 shrink-0 overflow-hidden rounded-xl border border-white/20 bg-black/40 shadow-2xl sm:block md:w-20">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={poster}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              )}
              <div className="min-w-0 max-w-xl">
                {episodeLabel && (
                  <p className="truncate font-mono text-[11px] font-bold uppercase tracking-wider text-[rgb(var(--c-accent-hi))] drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] sm:text-xs">
                    {episodeLabel}
                  </p>
                )}
                {mediaTitle && (
                  <p className="mt-0.5 line-clamp-1 text-base font-bold leading-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)] sm:text-xl md:text-2xl">
                    {mediaTitle}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Center Resume Overlay Button when paused mid-episode */}
      {!errorText && !playing && hasStarted && (
        <button
          type="button"
          onTouchStart={(e) => {
            lastTouchTimeRef.current = Date.now();
            e.stopPropagation();
          }}
          onTouchEnd={(e) => {
            lastTouchTimeRef.current = Date.now();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
          aria-label="Play"
          className="absolute left-1/2 top-1/2 z-20 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/25 bg-[rgb(var(--c-accent))]/85 text-white shadow-[0_10px_30px_rgba(0,0,0,0.65)] backdrop-blur-md transition-transform hover:scale-105 hover:bg-[rgb(var(--c-accent-hi))] sm:h-16 sm:w-16"
        >
          <Play className="h-6 w-6 fill-current ps-0.5" />
        </button>
      )}

      {/* Always-accessible On-Screen Next Episode Pill (Auto-hides cleanly with controls) */}
      {hasNextEp && onNextEp && !showUpNext && (
        <button
          type="button"
          onTouchStart={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onNextEp();
          }}
          className={`absolute end-3 top-3 z-20 inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-accent-hi/50 bg-surface/90 px-3 py-1.5 text-xs font-bold text-text shadow-lg backdrop-blur-md transition-all hover:border-accent-hi hover:bg-accent hover:text-white sm:end-4 sm:top-4 ${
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

      {/* Active Sleep Timer / Scene Loop HUD Indicators */}
      {(sleepMode !== 'off' || loopA !== null) && (
        <div className="absolute start-3 top-3 z-20 flex flex-wrap items-center gap-1.5 sm:start-4 sm:top-4">
          {sleepMode !== 'off' && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSleepMode('off');
                setSleepSecondsLeft(0);
                window.dispatchEvent(new CustomEvent('loft:hls-sleep-sync', { detail: 'off' }));
              }}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-accent-hi/50 bg-surface/90 px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums text-text shadow-lg backdrop-blur-md hover:bg-red-500/80 hover:text-white"
            >
              <Timer className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
              <span>
                {sleepMode === 'epEnd'
                  ? labels.sleepTimer || 'Sleep'
                  : `${Math.floor(sleepSecondsLeft / 60)}:${String(sleepSecondsLeft % 60).padStart(2, '0')}`}
              </span>
              <X className="h-3 w-3 opacity-75" aria-hidden="true" />
            </button>
          )}
          {loopA !== null && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLoopA(null);
                setLoopB(null);
              }}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-sky-400/50 bg-surface/90 px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums text-sky-300 shadow-lg backdrop-blur-md hover:bg-red-500/80 hover:text-white"
            >
              <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {formatTime(loopA)}
                {loopB !== null ? ` – ${formatTime(loopB)}` : ' → B?'}
              </span>
              <X className="h-3 w-3 opacity-75" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {seekFeedback && (
        <div
          key={seekFeedback.key}
          className={`pointer-events-none absolute top-1/2 z-20 -translate-y-1/2 rounded-xl border border-line/30 bg-surface/90 px-3.5 py-2 text-xs font-bold tabular-nums text-text shadow-lg ${
            seekFeedback.delta < 0 ? 'start-6' : 'end-6'
          }`}
        >
          {seekFeedback.label || (seekFeedback.delta < 0 ? `${seekFeedback.delta}s` : `+${seekFeedback.delta}s`)}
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

      {/* Prominent Floating Skip Intro / Skip Outro Button + Post-Credits Alert */}
      {activeSkip && aniSkipMode === 'button' && (
        <div className="animate-viewIn absolute bottom-24 end-4 z-20 flex flex-col items-end gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (videoRef.current) videoRef.current.currentTime = activeSkip.endTime;
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-accent-hi bg-surface/95 px-4 py-2 text-xs font-bold text-text shadow-[0_12px_32px_rgba(0,0,0,0.75)] transition-transform hover:scale-105 hover:bg-accent hover:text-white"
          >
            <FastForward className="h-4 w-4 text-accent-hi" aria-hidden="true" />
            <span>
              {activeSkip.type === 'op'
                ? labels.skipIntro
                : postCreditsInfo
                  ? labels.skipToPostCredits || `${labels.skipOutro} · +${postCreditsInfo.extraSec}s`
                  : labels.skipOutro}
            </span>
          </button>
          {activeSkip.type === 'ed' && postCreditsInfo && (
            <span className="text-[11px] font-semibold text-emerald-300 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
              {labels.postCredits || 'Post-credits'} (+{postCreditsInfo.extraSec}s)
            </span>
          )}
        </div>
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
              className="h-full bg-accent-hi transition-[width] duration-300"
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

      {/* 5s Post-Episode Cancelable Countdown Overlay */}
      {endCountdown !== null && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="animate-viewIn absolute inset-0 z-30 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-xs space-y-3 rounded-2xl border border-accent-hi/40 bg-surface/95 p-4 text-text shadow-2xl">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-accent-hi">
                {labels.nextEpCountdown || labels.upNext || 'Up Next'}
                {typeof nextEpNumber === 'number' ? ` · EP ${nextEpNumber}` : ''}
              </span>
              <span className="font-mono text-sm font-extrabold tabular-nums text-white">{endCountdown}s</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
              <div
                className="h-full bg-accent-hi transition-[width] duration-700"
                style={{ width: `${Math.min(100, Math.max(10, ((5 - endCountdown) / 5) * 100))}%` }}
              />
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEndCountdown(null);
                  if (onNextEp) onNextEp();
                  else onEndedRef.current?.();
                }}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{labels.watchNow || labels.nextEp || 'Next'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEndCountdown(null);
                  setUpNextDismissed(true);
                }}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-raised px-3.5 py-2 text-xs font-semibold text-muted transition-colors hover:bg-card hover:text-text"
              >
                {labels.cancel || 'Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Touch Screen Lock Overlay (double-tap to unlock) */}
      {touchLocked && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            const now = Date.now();
            if (now - lockTapRef.current < 360) {
              lockTapRef.current = 0;
              setTouchLocked(false);
              setUnlockHintVisible(false);
              setShowControls(true);
              scheduleHide();
              return;
            }
            lockTapRef.current = now;
            setUnlockHintVisible(true);
            if (lockHintTimerRef.current) clearTimeout(lockHintTimerRef.current);
            lockHintTimerRef.current = setTimeout(() => setUnlockHintVisible(false), 2600);
          }}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchEnd={(e) => {
            e.stopPropagation();
            const now = Date.now();
            if (now - lockTapRef.current < 360) {
              lockTapRef.current = 0;
              setTouchLocked(false);
              setUnlockHintVisible(false);
              setShowControls(true);
              scheduleHide();
              return;
            }
            lockTapRef.current = now;
            setUnlockHintVisible(true);
            if (lockHintTimerRef.current) clearTimeout(lockHintTimerRef.current);
            lockHintTimerRef.current = setTimeout(() => setUnlockHintVisible(false), 2600);
          }}
          className="absolute inset-0 z-40 flex items-start justify-center pt-5"
        >
          {unlockHintVisible && (
            <div className="animate-viewIn inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/80 px-4 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur-md">
              <Lock className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
              <span>{labels.touchUnlockHint || 'Tap twice to unlock'}</span>
            </div>
          )}
        </div>
      )}

      {/* Theater Controls Overlay (hover keeps open on desktop; auto-hides cleanly on mobile & fullscreen) */}
      <div
        onMouseEnter={() => {
          if (Date.now() - lastTouchTimeRef.current < 1000) return;
          controlsHoverRef.current = true;
        }}
        onMouseLeave={() => {
          controlsHoverRef.current = false;
          scheduleHide();
        }}
        onTouchStart={(e) => {
          lastTouchTimeRef.current = Date.now();
          controlsHoverRef.current = false;
          e.stopPropagation();
          scheduleHide();
        }}
        onTouchEnd={(e) => {
          lastTouchTimeRef.current = Date.now();
          e.stopPropagation();
        }}
        onClick={(e) => e.stopPropagation()}
        className={`absolute inset-x-0 bottom-0 z-20 bg-[linear-gradient(to_top,rgba(0,0,0,0.96)_0%,rgba(0,0,0,0.82)_55%,rgba(0,0,0,0.32)_82%,rgba(0,0,0,0)_100%)] px-2.5 pb-2 pt-14 transition-opacity duration-200 sm:px-3.5 sm:pb-3 ${
          showControls || !playing ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        {/* Mobile Compact Quick-Settings Popover (Quality, Speed, Audio, Subtitle Style/Pos) */}
        {showMobileGear && (
          <div className="mb-2 rounded-xl border border-line/30 bg-surface/95 p-2.5 text-xs text-text shadow-2xl backdrop-blur-md sm:hidden">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase text-muted">{labels.speed}</span>
                <select
                  value={speed}
                  onChange={(e) => changeSpeed(Number(e.target.value))}
                  className="min-h-[34px] rounded-lg border border-line/20 bg-card px-2 text-xs font-semibold text-text outline-none"
                >
                  {SPEED_OPTIONS.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}x
                    </option>
                  ))}
                </select>
              </label>

              {levels.length > 0 ? (
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold uppercase text-muted">{labels.quality}</span>
                  <select
                    value={activeLevel >= 0 ? activeLevel : levels[0].index}
                    onChange={(e) => changeQuality(Number(e.target.value))}
                    className="min-h-[34px] rounded-lg border border-line/20 bg-card px-2 text-xs font-semibold text-text outline-none"
                  >
                    {levels.map((lv) => (
                      <option key={lv.index} value={lv.index}>
                        {lv.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : mp4QualityOptions.length > 1 && onSelectMp4Quality ? (
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold uppercase text-muted">{labels.quality}</span>
                  <select
                    value={src}
                    onChange={(e) => {
                      pendingQualitySeekRef.current = videoRef.current?.currentTime || 0;
                      onSelectMp4Quality(e.target.value);
                    }}
                    className="min-h-[34px] rounded-lg border border-line/20 bg-card px-2 text-xs font-semibold text-text outline-none"
                  >
                    {mp4QualityOptions.map((opt) => (
                      <option key={opt.url} value={opt.url}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              {audioTracks.length > 1 && (
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold uppercase text-muted">{labels.audioTrack || 'Audio'}</span>
                  <select
                    value={activeAudioTrack}
                    onChange={(e) => changeAudioTrack(Number(e.target.value))}
                    className="min-h-[34px] rounded-lg border border-line/20 bg-card px-2 text-xs font-semibold text-text outline-none"
                  >
                    {audioTracks.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {orderedTracks.length > 0 && (
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold uppercase text-muted">{labels.subtitles}</span>
                  <select
                    value={activeTrack}
                    onChange={(e) => {
                      const nextIdx = Number(e.target.value);
                      setSubFallbackNotice(null);
                      setActiveTrack(nextIdx);
                      const picked = orderedTracks[nextIdx];
                      if (picked?.lang) onSelectSubLang?.(picked.lang);
                    }}
                    className="min-h-[34px] rounded-lg border border-line/20 bg-card px-2 text-xs font-semibold text-text outline-none"
                  >
                    <option value={-1}>{labels.subtitlesOff}</option>
                    {orderedTracks.map((tr, idx) => (
                      <option key={`${tr.url}-${idx}`} value={idx}>
                        {formatSubtitleDisplayLabel(tr.label, tr.lang)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            {activeTrack >= 0 && (
              <div className="mt-2 space-y-1.5 border-t border-line/15 pt-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={cycleSubStyle}
                    className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-card px-2 text-[11px] font-semibold text-text"
                  >
                    <Palette className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                    <span>
                      {subStyle === 'opaque'
                        ? preferredLang.startsWith('pt')
                          ? 'Caixa sólida'
                          : preferredLang.startsWith('es')
                            ? 'Caja sólida'
                            : 'Solid box'
                        : subStyle === 'soft'
                          ? preferredLang.startsWith('pt')
                            ? 'Suave'
                            : preferredLang.startsWith('es')
                              ? 'Suave'
                              : 'Soft'
                          : preferredLang.startsWith('pt')
                            ? 'Contorno'
                            : preferredLang.startsWith('es')
                              ? 'Contorno'
                              : 'Outline'}
                    </span>
                  </button>
                  {sameLangMirrors.length > 1 && (
                    <button
                      type="button"
                      onClick={cycleSubMirror}
                      title={
                        preferredLang.startsWith('pt')
                          ? 'Trocar espelho da legenda'
                          : preferredLang.startsWith('es')
                            ? 'Cambiar espejo del subtítulo'
                            : 'Switch subtitle mirror'
                      }
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg bg-card px-2.5 font-mono text-[11px] font-bold text-accent-hi transition-colors hover:bg-raised"
                    >
                      <RotateCw className="h-3 w-3" aria-hidden="true" />
                      <span>
                        {Math.max(1, sameLangMirrors.findIndex((p) => p.idx === activeTrack) + 1)}/{sameLangMirrors.length}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={cycleSubSize}
                    className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg bg-card px-2.5 font-mono text-[11px] font-bold text-text"
                  >
                    <span>{labels.subSize || 'Size'}:</span>
                    <span className="text-accent-hi">{subSize.toUpperCase()}</span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleSubPos}
                    className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-card px-2 text-[11px] font-semibold text-text"
                  >
                    {subPos === 'bottom' ? (
                      <ArrowUpToLine className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                    ) : (
                      <ArrowDownToLine className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                    )}
                    <span>{subPos === 'bottom' ? labels.subPosTop || 'Top' : labels.subPosBottom || 'Bottom'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleShowSigns}
                    aria-pressed={showSigns}
                    className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-semibold ${
                      showSigns ? 'bg-accent text-white' : 'bg-card text-muted'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{labels.subSigns || 'HUD'}</span>
                  </button>
                </div>

                {/* Mobile Sync Offset + Download + Audio Boost + Picture Preset */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => shiftSubOffset(-0.5)}
                    className="min-h-[34px] rounded-lg bg-card px-2 font-mono text-[11px] font-bold text-text"
                  >
                    -0.5s
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftSubOffset(-subOffset)}
                    className="min-h-[34px] rounded-lg bg-card px-2 font-mono text-[11px] font-bold text-accent-hi"
                  >
                    {subOffset === 0 ? '0s' : `${subOffset > 0 ? '+' : ''}${subOffset}s`}
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftSubOffset(0.5)}
                    className="min-h-[34px] rounded-lg bg-card px-2 font-mono text-[11px] font-bold text-text"
                  >
                    +0.5s
                  </button>
                  <button
                    type="button"
                    onClick={downloadActiveVtt}
                    aria-label={labels.downloadSub || 'Download .vtt'}
                    className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg bg-card px-2.5 text-[11px] font-semibold text-text"
                  >
                    <Download className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                    <span>.VTT</span>
                  </button>
                </div>
              </div>
            )}

            <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line/15 pt-2">
              <button
                type="button"
                onClick={toggleNightMode}
                aria-pressed={nightMode}
                className={`inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-semibold ${
                  nightMode ? 'bg-accent text-white' : 'bg-card text-muted'
                }`}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{labels.nightMode || 'Night'}</span>
              </button>
              <button
                type="button"
                onClick={cycleAudioBoost}
                className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg px-2.5 font-mono text-[11px] font-bold ${
                  audioBoost > 1 ? 'bg-accent text-white' : 'bg-card text-text'
                }`}
              >
                <span>{Math.round(audioBoost * 100)}%</span>
              </button>
              <button
                type="button"
                onClick={cycleVideoFilter}
                className={`inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-semibold capitalize ${
                  videoFilter !== 'normal' ? 'bg-accent text-white' : 'bg-card text-text'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{videoFilter}</span>
              </button>
              <button
                type="button"
                onClick={cycleVideoFit}
                className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold capitalize ${
                  videoFit !== 'contain' ? 'bg-accent text-white' : 'bg-card text-text'
                }`}
              >
                <Maximize className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{videoFit}</span>
              </button>
              <button
                type="button"
                onClick={toggleLoopPoint}
                className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg px-2.5 font-mono text-[11px] font-bold ${
                  loopA !== null ? 'bg-sky-600 text-white' : 'bg-card text-text'
                }`}
              >
                <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{loopA === null ? 'A-B' : loopB === null ? 'B?' : 'CLR'}</span>
              </button>
              {onQuickBookmark && (
                <button
                  type="button"
                  onClick={() => {
                    onQuickBookmark(videoRef.current?.currentTime || 0);
                    setShowMobileGear(false);
                  }}
                  className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg bg-card px-2.5 text-[11px] font-semibold text-text"
                >
                  <Bookmark className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span>{labels.bookmarkScene || 'Bookmark'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setTouchLocked(true);
                  setShowMobileGear(false);
                  setShowControls(false);
                }}
                className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg bg-card px-2.5 text-[11px] font-semibold text-text"
              >
                <LockOpen className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                <span>{labels.touchLock || 'Lock'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Seek Bar with Real Episode Frame Hover Thumbnail & Touch-Safe Scrubbing */}
        <div
          className="relative mb-2 flex touch-none items-center"
          onMouseMove={(e) => handleSeekBarHover(e.clientX, e.currentTarget.getBoundingClientRect())}
          onMouseLeave={() => {
            if (previewHoverTimerRef.current) {
              clearTimeout(previewHoverTimerRef.current);
              previewHoverTimerRef.current = null;
            }
            setHoverPreview(null);
          }}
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
              {hoverPreview.frameUrl || isHlsSource ? (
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
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-white ${
                          hoverPreview.chapter === 'post' ? 'bg-emerald-600' : 'bg-accent'
                        }`}
                      >
                        {hoverPreview.chapter === 'op' ? 'OP' : hoverPreview.chapter === 'ed' ? 'ED' : 'POST'}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-2.5 py-1">
                  <span className="font-mono text-[11px] font-bold tabular-nums text-white">
                    {formatTime(hoverPreview.time)}
                  </span>
                  {hoverPreview.chapter && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-white ${
                        hoverPreview.chapter === 'post' ? 'bg-emerald-600' : 'bg-accent'
                      }`}
                    >
                      {hoverPreview.chapter === 'op' ? 'OP' : hoverPreview.chapter === 'ed' ? 'ED' : 'POST'}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/25 transition-[height] group-hover:h-2">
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
            {duration > 0 && postCreditsInfo && (
              <div
                className="absolute inset-y-0 bg-emerald-400/85"
                style={{
                  left: `${Math.max(0, Math.min(99, (postCreditsInfo.start / duration) * 100))}%`,
                  width: `${Math.max(1, 100 - (postCreditsInfo.start / duration) * 100)}%`
                }}
              />
            )}
            {duration > 0 && loopA !== null && (
              <div
                className="absolute inset-y-0 bg-sky-400/85"
                style={{
                  left: `${Math.max(0, Math.min(99, (loopA / duration) * 100))}%`,
                  width: `${
                    loopB !== null && loopB > loopA
                      ? Math.max(1.5, ((loopB - loopA) / duration) * 100)
                      : 1.5
                  }%`
                }}
              />
            )}
            {duration > 0 &&
              sceneBookmarks.map((bm) => (
                <div
                  key={bm.id}
                  title={`${bm.label} (${formatTime(bm.time)})`}
                  className="absolute inset-y-0 w-1 rounded-full bg-amber-300 shadow-[0_0_6px_rgba(251,191,36,0.9)]"
                  style={{ left: `${Math.max(0, Math.min(99.2, (bm.time / duration) * 100))}%` }}
                />
              ))}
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
              scheduleHide();
            }}
            aria-label="Seek"
            className="absolute inset-0 h-6 w-full touch-none cursor-pointer opacity-0"
          />
        </div>

        {/* Single Clean Row on Mobile (< sm), Rich Ergonomic Controls on Tablet/Desktop/TV */}
        <div className="flex items-center justify-between gap-1.5 text-white sm:gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-1.5">
            {onPrevEp && (
              <button
                type="button"
                onClick={onPrevEp}
                disabled={!hasPrevEp}
                aria-label={labels.prevEp || 'Previous Episode'}
                title={labels.prevEp || 'Previous Episode'}
                className="hidden h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10 transition-colors hover:bg-white/20 disabled:opacity-35 sm:grid"
              >
                <SkipBack className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[rgb(var(--c-accent))] text-white transition-colors hover:bg-[rgb(var(--c-accent-hi))]"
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
                className="hidden h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10 transition-colors hover:bg-white/20 disabled:opacity-35 sm:grid"
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => seekBy(-15)}
              aria-label="-15s"
              title="-15s (←)"
              className="relative hidden h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-white/15 xl:grid"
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
              className="relative hidden h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-white/15 xl:grid"
            >
              <RotateCw className="h-5 w-5" aria-hidden="true" />
              <span className="pointer-events-none absolute mt-0.5 font-mono text-[8px] font-black leading-none tracking-tighter">
                15
              </span>
            </button>

            {/* Mute + Desktop Volume Slider (hidden on tight widths to prevent overlapping controls) */}
            <div className="flex shrink-0 items-center gap-1 rounded-lg px-0.5 py-0.5 hover:bg-white/10 sm:px-1">
              <button
                type="button"
                onClick={() => {
                  const v = videoRef.current;
                  const next = !muted;
                  setMuted(next);
                  localStorage.setItem('loft_hls_muted', next ? '1' : '0');
                  if (v) v.muted = Boolean(externalAudioUrl) || next;
                  const a = externalAudioRef.current;
                  if (a && externalAudioUrl) a.muted = next;
                  scheduleHide();
                }}
                aria-label={labels.volume || 'Volume'}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-white/15"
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
                className="hidden h-1.5 w-16 shrink-0 cursor-pointer accent-[rgb(var(--c-accent-hi))] xl:block"
              />
            </div>

            <span className="min-w-0 truncate px-1 text-[11px] font-medium tabular-nums text-white/85 sm:text-xs">
              {formatTime(currentTime)} / {formatTime(duration)}
              {measuredHeight > 0 && (
                <span className="hidden text-white/60 2xl:inline">
                  {' · '}
                  {measuredHeight}p{measuredHeight >= 720 ? ' HD' : ''}
                </span>
              )}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {/* Quick Mobile Subtitles Toggle */}
            {orderedTracks.length > 0 && (
              <button
                type="button"
                onClick={() => setShowMobileGear((v) => !v)}
                aria-label={labels.subtitles}
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg sm:hidden ${
                  activeTrack >= 0 ? 'bg-accent/35 text-accent-hi' : 'bg-white/10 text-white/85'
                }`}
              >
                <Captions className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            {/* Quick Mobile Settings Gear */}
            <button
              type="button"
              onClick={() => setShowMobileGear((v) => !v)}
              aria-label={labels.quality}
              aria-expanded={showMobileGear}
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg sm:hidden ${
                showMobileGear ? 'bg-accent text-white' : 'bg-white/10 text-white'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>

            {/* Desktop/Tablet Inline Controls */}
            <label className="hidden min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold transition-colors hover:bg-white/15 md:inline-flex">
              <Gauge className="h-3.5 w-3.5 shrink-0 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
              <select
                value={speed}
                aria-label={labels.speed}
                onChange={(e) => changeSpeed(Number(e.target.value))}
                className="cursor-pointer bg-transparent text-xs font-semibold text-white outline-none"
              >
                {SPEED_OPTIONS.map((sp) => (
                  <option key={sp} value={sp} className="bg-[#0d101c] text-white">
                    {sp}x
                  </option>
                ))}
              </select>
            </label>

            {audioTracks.length > 1 && (
              <label className="hidden min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold transition-colors hover:bg-white/15 sm:inline-flex">
                <AudioLines className="h-3.5 w-3.5 shrink-0 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                <select
                  value={activeAudioTrack}
                  aria-label={labels.audioTrack || 'Audio'}
                  onChange={(e) => changeAudioTrack(Number(e.target.value))}
                  className="max-w-[125px] cursor-pointer bg-transparent pr-1 text-xs font-semibold text-white outline-none xl:max-w-[155px]"
                >
                  {audioTracks.map((tr) => (
                    <option key={tr.id} value={tr.id} className="bg-[#0d101c] text-white">
                      {tr.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {levels.length > 1 ? (
              <label className="hidden min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold transition-colors hover:bg-white/15 sm:inline-flex">
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                <select
                  value={activeLevel >= 0 ? activeLevel : levels[0].index}
                  aria-label={labels.quality}
                  onChange={(e) => changeQuality(Number(e.target.value))}
                  className="cursor-pointer bg-transparent text-xs font-semibold text-white outline-none"
                >
                  {levels.map((lv) => (
                    <option key={lv.index} value={lv.index} className="bg-[#0d101c] text-white">
                      {lv.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : levels.length === 1 ? (
              <span className="hidden min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-white sm:inline-flex">
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                <span>{levels[0].label}</span>
              </span>
            ) : mp4QualityOptions.length > 1 && onSelectMp4Quality ? (
              <label className="hidden min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold transition-colors hover:bg-white/15 sm:inline-flex">
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                <select
                  value={src}
                  aria-label={labels.quality}
                  onChange={(e) => {
                    pendingQualitySeekRef.current = videoRef.current?.currentTime || 0;
                    onSelectMp4Quality(e.target.value);
                  }}
                  className="cursor-pointer bg-transparent text-xs font-semibold text-white outline-none"
                >
                  {mp4QualityOptions.map((opt) => (
                    <option key={opt.url} value={opt.url} className="bg-[#0d101c] text-white">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : mp4QualityOptions.length === 1 ? (
              <span className="hidden min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-white sm:inline-flex">
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                <span>{mp4QualityOptions[0].label}</span>
              </span>
            ) : null}

            {orderedTracks.length > 0 && (
              <div className="hidden shrink-0 items-center gap-1 sm:inline-flex">
                <label className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold transition-colors hover:bg-white/15">
                  <Captions className="h-3.5 w-3.5 shrink-0 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                  <select
                    value={activeTrack}
                    aria-label={labels.subtitles}
                    onChange={(e) => {
                      const nextIdx = Number(e.target.value);
                      setSubFallbackNotice(null);
                      setActiveTrack(nextIdx);
                      const picked = orderedTracks[nextIdx];
                      if (picked?.lang) onSelectSubLang?.(picked.lang);
                    }}
                    className="max-w-[152px] cursor-pointer bg-transparent pr-1 text-xs font-semibold text-white outline-none xl:max-w-[180px]"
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
                  <div className="hidden items-center gap-1 xl:inline-flex">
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
                      onClick={cycleSubSize}
                      title={`${labels.subSize || 'Subtitle size'}: ${subSize.toUpperCase()}`}
                      aria-label={`${labels.subSize || 'Subtitle size'}: ${subSize.toUpperCase()}`}
                      className="inline-flex h-[34px] min-w-[34px] items-center justify-center rounded-lg bg-white/10 px-1.5 font-mono text-[11px] font-bold text-white/95 transition-colors hover:bg-white/20"
                    >
                      {subSize.toUpperCase()}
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
                    <button
                      type="button"
                      onClick={toggleShowSigns}
                      aria-pressed={showSigns}
                      title={labels.subSigns || 'Screen Signs / RPG HUD'}
                      aria-label={labels.subSigns || 'Screen Signs / RPG HUD'}
                      className={`grid h-[34px] w-[34px] place-items-center rounded-lg transition-colors ${
                        showSigns ? 'bg-accent text-white' : 'bg-white/10 text-white/80 hover:bg-white/20'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {onQuickBookmark && (
              <button
                type="button"
                onClick={() => onQuickBookmark(videoRef.current?.currentTime || 0)}
                aria-label={labels.bookmarkScene || 'Bookmark scene'}
                title={labels.bookmarkScene || 'Bookmark scene'}
                className="hidden h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-white/15 sm:grid"
              >
                <Bookmark className="h-4 w-4 text-amber-400" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setTouchLocked(true);
                setShowMobileGear(false);
                setShowControls(false);
              }}
              aria-label={labels.touchLock || 'Lock touch'}
              title={labels.touchLock || 'Lock touch'}
              className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 hover:bg-white/20 sm:hidden"
            >
              <Lock className="h-4 w-4 text-white/90" aria-hidden="true" />
            </button>

            {onRequestCast && (
              <button
                type="button"
                onClick={() => onRequestCast(videoRef.current)}
                aria-label={labels.cast || 'Cast to TV'}
                title={labels.cast || 'Cast to TV'}
                className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 hover:bg-white/20 sm:bg-transparent"
              >
                <Cast className="h-4 w-4 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
              </button>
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
              onClick={() => {
                setShowMobileGear(false);
                controlsHoverRef.current = false;
                toggleFullscreen();
              }}
              aria-label={labels.fullscreen}
              className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 hover:bg-white/20 sm:bg-transparent"
            >
              {isFs ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
