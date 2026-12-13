'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  AudioLines,
  Captions,
  Cast,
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

const VTT_DRAWING_PATH_RE = /^m\s+-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?(?:\s+[lbspc]\s+-?\d+(?:\.\d+)?){2,}/im;
const VTT_SIGN_TAG_RE = /\{\\[^}]*(?:an[4-9]|pos\(|move\(|org\(|clip\(|iclip\()/i;
const VTT_HUD_PREFIX_RE =
  /^(?:\[[^\]]{1,56}\]|【[^】]{1,56}】|《[^》]{1,56}》|(?:item|skill|status|habilidade|sistema|miss[aã]o|quest|informa[cç][aã]o|informa[cç][oõ]es|objetivo|objective|goal|aviso|alerta|warning|alert|notifica[cç][aã]o|recompensa|reward|penalidade|penalty|dificuldade|atributo|efeito|dano|n[ií]vel|lv\.?|hp|mp|xp|exp|for[cç]a|agilidade|vitalidade|intelig[eê]ncia|mana)\b(?:\s+da\s+miss[aã]o)?\s*(?:[:+\-0-9]|$))/i;
const VTT_STAT_ROW_RE = /^.{1,36}\s*(?:·|\t|:)\s*(?:\[\d+\s*\/\s*\d+\]|[+-]\d+%?|\d+\s*\/\s*\d+)$/m;
const VTT_SPOKEN_DIALOGUE_RE = /^[-–—"“'‘¡¿]/;

function cleanCueText(raw: string): string {
  const noTags = raw
    .replace(/\u200B/g, '')
    .replace(/\[SIGN\]/gi, '')
    .replace(/\{\*\}[^{}\n]*\{\*([^}\n]+)\}/g, '$1')
    .replace(/\{\*([^}\n]*)\}/g, '$1')
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]{3,}/g, ' · ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!noTags || VTT_DRAWING_PATH_RE.test(noTags)) return '';
  return noTags;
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
    const hasSignMarker =
      rawBody.includes('\u200B') ||
      VTT_SIGN_TAG_RE.test(rawBody) ||
      isTopPositionCueSetting(settingsTail);

    const cueText = cleanCueText(rawBody);
    if (!cueText) continue;

    const isSign = hasSignMarker || VTT_HUD_PREFIX_RE.test(cueText) || VTT_STAT_ROW_RE.test(cueText);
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

  // Detect crowded multi-cue HUD/skill panels (e.g. Overgeared / Solo Leveling quest & skill windows)
  for (let i = 0; i < filteredCues.length; i++) {
    const c = filteredCues[i];
    if (c.isSign || c.text.length > 115 || VTT_SPOKEN_DIALOGUE_RE.test(c.text) || /[?!]$/.test(c.text)) {
      continue;
    }
    let simultaneousCount = 0;
    let sameStartSignNeighbors = 0;
    for (let j = Math.max(0, i - 10); j < Math.min(filteredCues.length, i + 11); j++) {
      const other = filteredCues[j];
      if (
        other.start <= c.end &&
        other.end >= c.start &&
        Math.abs(other.start - c.start) <= 0.45 &&
        other.text.length <= 115 &&
        !VTT_SPOKEN_DIALOGUE_RE.test(other.text)
      ) {
        simultaneousCount += 1;
        if (Math.abs(other.start - c.start) <= 0.2 && other.isSign) {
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
  labels: {
    quality: string;
    speed: string;
    auto: string;
    subtitles: string;
    subtitlesOff: string;
    subSize?: string;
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
  const previewHoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const parsedCuesCacheRef = useRef<Map<string, ParsedVttCue[]>>(new Map());
  const failedSubUrlsRef = useRef<Set<string>>(new Set());
  const activeCuesRef = useRef<ParsedVttCue[]>([]);
  const lastRenderedCaptionRef = useRef<string>('');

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
  const [showMobileGear, setShowMobileGear] = useState(false);
  const mobileGearRef = useRef<boolean>(false);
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
  const [subSize, setSubSize] = useState<SubSize>('md');
  const [captionLines, setCaptionLines] = useState<string[]>([]);
  const [signLines, setSignLines] = useState<string[]>([]);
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
  const speedRef = useRef(speed);
  speedRef.current = speed;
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
  const appliedInitialSeekRef = useRef(false);
  const pendingQualitySeekRef = useRef(0);
  const nativeRetryCountRef = useRef(0);
  const mediaRecoveryCountRef = useRef(0);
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
    const rx = getLangRegex(preferredLang);
    return [...tracks].sort((a, b) => {
      const aMatch = rx.test(a.label) || (a.lang ? rx.test(a.lang) : false) ? 0 : 1;
      const bMatch = rx.test(b.label) || (b.lang ? rx.test(b.lang) : false) ? 0 : 1;
      return aMatch - bMatch;
    });
  }, [tracks, preferredLang]);

  // Helper to resolve ideal embedded audio track inside multi-audio .m3u8 manifests
  const pickTargetAudioTrackId = useCallback(
    (mapped: AudioStreamTrack[], currentTrackId: number): number => {
      if (!mapped.length) return -1;
      const mode = (forcedAudioLangRef.current || 'auto').toLowerCase();

      if (mode === 'ja') {
        const jaHit = mapped.find((m) => LANG_MATCH_MAP.ja.test(m.lang) || LANG_MATCH_MAP.ja.test(m.name));
        return jaHit ? jaHit.id : mapped[0].id;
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

  // Immediately re-sync embedded audio track if user switches HLS preset between JA and EN Dub on same multi-audio manifest
  useEffect(() => {
    const hls = hlsRef.current;
    if (!hls || !audioTracks.length) return;
    const nextAudioId = pickTargetAudioTrackId(audioTracks, hls.audioTrack);
    if (nextAudioId >= 0 && hls.audioTrack !== nextAudioId) {
      hls.audioTrack = nextAudioId;
      setActiveAudioTrack(nextAudioId);
    }
  }, [forcedAudioLang, audioTracks, pickTargetAudioTrackId]);

  // Restore saved volume, mute state, subtitle position, size & explicit style on mount
  useEffect(() => {
    const savedVol = Number(localStorage.getItem('loft_hls_volume'));
    const savedMute = localStorage.getItem('loft_hls_muted') === '1';
    const savedSubPos = localStorage.getItem('loft_sub_pos');
    const savedSubStyle = localStorage.getItem('loft_sub_style');
    const savedSubSize = localStorage.getItem('loft_sub_size');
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
    window.addEventListener('loft:sub-size', onSubSizeExternal);
    return () => window.removeEventListener('loft:sub-size', onSubSizeExternal);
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
    setAudioTracks([]);
    setActiveAudioTrack(-1);
    activeCuesRef.current = [];
    lastRenderedCaptionRef.current = '';
    lastRenderedSignRef.current = '';
    setCaptionLines([]);
    setSignLines([]);
    setUpNextDismissed(false);
    nearEndFiredRef.current = false;
    networkRetryCountRef.current = 0;
    mediaRecoveryCountRef.current = 0;
    nativeRetryCountRef.current = 0;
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
        backBufferLength: 60,
        maxBufferLength: 45,
        maxMaxBufferLength: 90,
        maxBufferHole: 0.5,
        highBufferWatchdogPeriod: 3,
        nudgeOffset: 0.05,
        nudgeMaxRetry: 2,
        maxFragLookUpTolerance: 0.25,
        manifestLoadingTimeOut: 15000,
        manifestLoadingMaxRetry: 4,
        levelLoadingTimeOut: 15000,
        levelLoadingMaxRetry: 4,
        fragLoadingTimeOut: 22000,
        fragLoadingMaxRetry: 6,
        fragLoadingRetryDelay: 500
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

        const qSeek = pendingQualitySeekRef.current;
        const resumeAt = qSeek > 1 ? qSeek : initialTimeRef.current;
        if (qSeek > 1) {
          video.currentTime = qSeek;
          appliedInitialSeekRef.current = true;
          pendingQualitySeekRef.current = 0;
          initialTimeRef.current = 0;
        } else if (!appliedInitialSeekRef.current) {
          if (resumeAt > 5 && (!video.duration || resumeAt < video.duration - 15)) {
            video.currentTime = resumeAt;
          }
          appliedInitialSeekRef.current = true;
          initialTimeRef.current = 0;
        }
        video.playbackRate = speedRef.current;
        video.play().catch(() => {});
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetryCountRef.current < 4) {
          networkRetryCountRef.current += 1;
          const resumePos = video.currentTime;
          hls.startLoad(resumePos > 0 ? resumePos : -1);
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveryCountRef.current < 2) {
          const savedPos = video.currentTime;
          mediaRecoveryCountRef.current += 1;
          if (savedPos > 1) {
            pendingQualitySeekRef.current = savedPos;
          }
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

    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let activeNative = true;
    video.src = src;
    video.playbackRate = speedRef.current;
    const onNativeMeta = () => {
      if (!activeNative) return;
      const qSeek = pendingQualitySeekRef.current;
      const resumeAt = qSeek > 1 ? qSeek : initialTimeRef.current;
      if (qSeek > 1 && (!video.duration || qSeek < video.duration - 2)) {
        video.currentTime = qSeek;
        pendingQualitySeekRef.current = 0;
        appliedInitialSeekRef.current = true;
        initialTimeRef.current = 0;
      } else if (!appliedInitialSeekRef.current) {
        if (resumeAt > 5 && video.duration && resumeAt < video.duration - 15) {
          video.currentTime = resumeAt;
        }
        if (video.duration > 0) {
          appliedInitialSeekRef.current = true;
          initialTimeRef.current = 0;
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
    video.addEventListener('loadedmetadata', onNativeMeta);
    video.addEventListener('error', onNativeErr);
    return () => {
      activeNative = false;
      if (retryTimer) clearTimeout(retryTimer);
      video.removeEventListener('loadedmetadata', onNativeMeta);
      video.removeEventListener('error', onNativeErr);
      video.removeAttribute('src');
      video.load();
    };
  }, [src, isHlsSource, defaultQuality, pickTargetAudioTrackId]);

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

  const updateCaptionsForTime = useCallback((timeSec: number) => {
    const cues = activeCuesRef.current;
    if (!cues.length) {
      if (lastRenderedCaptionRef.current !== '') {
        lastRenderedCaptionRef.current = '';
        setCaptionLines([]);
      }
      if (lastRenderedSignRef.current !== '') {
        lastRenderedSignRef.current = '';
        setSignLines([]);
      }
      return;
    }

    const dialogueList: string[] = [];
    const signList: string[] = [];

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

    for (let i = 0; i < cues.length; i++) {
      const c = cues[i];
      if (timeSec >= c.start && timeSec <= c.end) {
        if (c.isSign) {
          addUniqueClean(signList, c.text);
        } else {
          addUniqueClean(dialogueList, c.text);
        }
      } else if (c.start > timeSec + 2) {
        break;
      }
    }

    // Keep dialogue crisp and readable (max 2 simultaneous spoken cues) and strip any duplicate HUD lines
    const finalSigns = signList
      .filter((s) => s.length <= 72)
      .slice(0, 2);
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
  }, []);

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
      const detail = (e as CustomEvent<{ url?: string; lang?: string; off?: boolean }>).detail;
      if (!detail) return;
      if (detail.off) {
        setActiveTrack(-1);
        return;
      }
      if (!orderedTracks.length) return;
      const byUrl = detail.url ? orderedTracks.findIndex((tr) => tr.url === detail.url) : -1;
      if (byUrl >= 0) {
        setActiveTrack(byUrl);
        return;
      }
      if (detail.lang) {
        const rx = getLangRegex(detail.lang);
        const byLang = orderedTracks.findIndex(
          (tr) => !failedSubUrlsRef.current.has(tr.url) && (rx.test(tr.label) || (tr.lang ? rx.test(tr.lang) : false))
        );
        if (byLang >= 0) setActiveTrack(byLang);
      }
    }
    function onSelectAudioEvent(e: Event) {
      const detail = (e as CustomEvent<{ trackId?: number; lang?: string }>).detail;
      if (!detail || !hlsRef.current || !audioTracks.length) return;
      if (typeof detail.trackId === 'number' && detail.trackId >= 0) {
        hlsRef.current.audioTrack = detail.trackId;
        setActiveAudioTrack(detail.trackId);
        return;
      }
      if (detail.lang) {
        const rx = getLangRegex(detail.lang);
        const hit = audioTracks.find((tr) => rx.test(tr.lang) || rx.test(tr.name));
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

    window.addEventListener('loft:hls-seek', onExternalSeek);
    window.addEventListener('loft:hls-seek-delta', onExternalSeekDelta);
    window.addEventListener('loft:hls-select-track', onSelectTrackEvent);
    window.addEventListener('loft:hls-select-audio', onSelectAudioEvent);
    window.addEventListener('loft:party-apply', onPartyApply);
    return () => {
      window.removeEventListener('loft:hls-seek', onExternalSeek);
      window.removeEventListener('loft:hls-seek-delta', onExternalSeekDelta);
      window.removeEventListener('loft:hls-select-track', onSelectTrackEvent);
      window.removeEventListener('loft:hls-select-audio', onSelectAudioEvent);
      window.removeEventListener('loft:party-apply', onPartyApply);
    };
  }, [seekBy, orderedTracks, audioTracks, updateCaptionsForTime]);

  // Reset failed track memory when episode tracks refresh
  useEffect(() => {
    failedSubUrlsRef.current.clear();
  }, [tracks]);

  // Select default subtitle track based on autoSyncSubs + strictPreferredLang + cleanRaw default styling
  useEffect(() => {
    if (!autoSyncSubs || !orderedTracks.length) {
      setActiveTrack(-1);
      return;
    }
    const rx = getLangRegex(preferredLang);
    const matchTrack = (tr: HlsSubtitleTrack, pattern: RegExp) =>
      !failedSubUrlsRef.current.has(tr.url) && (pattern.test(tr.label) || (tr.lang ? pattern.test(tr.lang) : false));

    const preferredIdx = orderedTracks.findIndex((tr) => matchTrack(tr, rx));
    if (preferredIdx >= 0) {
      setActiveTrack(preferredIdx);
      if (!hasExplicitSubStyleRef.current) {
        const tr = orderedTracks[preferredIdx];
        const trIso = normalizeLangIso(tr?.lang);
        setSubStyle(isCleanRawStream || trIso === 'en' ? 'outline' : 'opaque');
      }
      return;
    }

    if (strictPreferredLang) {
      setActiveTrack(-1);
      return;
    }

    const fallbackIdx = orderedTracks.findIndex((tr) => matchTrack(tr, LANG_MATCH_MAP.en));
    const chosenIdx = fallbackIdx >= 0 ? fallbackIdx : orderedTracks.findIndex((tr) => !failedSubUrlsRef.current.has(tr.url));
    setActiveTrack(chosenIdx);
    if (!hasExplicitSubStyleRef.current && chosenIdx >= 0) {
      const tr = orderedTracks[chosenIdx];
      const trIso = normalizeLangIso(tr?.lang) || (LANG_MATCH_MAP.en.test(tr?.label || '') ? 'en' : '');
      setSubStyle(isCleanRawStream || trIso === 'en' ? 'outline' : 'opaque');
    }
  }, [orderedTracks, preferredLang, autoSyncSubs, isCleanRawStream, strictPreferredLang]);

  // Direct WebVTT Fetch + Parse + Auto-Fallback Engine (eliminates silent <track> failures & index drift)
  useEffect(() => {
    const track = activeTrack >= 0 && activeTrack < orderedTracks.length ? orderedTracks[activeTrack] : null;
    if (!track) {
      activeCuesRef.current = [];
      lastRenderedCaptionRef.current = '';
      lastRenderedSignRef.current = '';
      setCaptionLines([]);
      setSignLines([]);
      return;
    }

    const activeIso = normalizeLangIso(track.lang) || normalizeLangIso(preferredLangRef.current);
    if (!hasExplicitSubStyleRef.current) {
      setSubStyle(isCleanRawStream || activeIso === 'en' ? 'outline' : 'opaque');
    }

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

        // Automatically try next working mirror in the same language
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
        }
      }
    }

    loadVttTrack(track);

    return () => {
      alive = false;
      controller.abort();
    };
  }, [activeTrack, orderedTracks, isCleanRawStream, updateCaptionsForTime]);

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

  const showFallbackSkipIntro =
    aniSkipMode !== 'off' &&
    !activeSkip &&
    currentTime < 180 &&
    (duration === 0 || duration > 120) &&
    (showControls || !playing);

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

  const previewSafeSrc = useMemo(() => {
    if (!src) return '';
    if (src.startsWith('/') || src.startsWith('blob:')) return src;
    if (/^https:\/\//i.test(src)) {
      return `/api/v1/stream-proxy?url=${encodeURIComponent(src)}`;
    }
    return src;
  }, [src]);

  const initScrubberPreviewEngine = useCallback(() => {
    // Never open a second competing download connection for single-stream direct MP4s (causes stalls on HD playback)
    if (!isHlsSource || previewInitStartedRef.current || !previewSafeSrc) return;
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
        chapter: hitSkip ? hitSkip.type : null,
        frameUrl: frameUrl || null
      });
    },
    [duration, initScrubberPreviewEngine, skipIntervals, findNearestCachedFrame, currentTime, isHlsSource]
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
        onPlay={() => {
          setPlaying(true);
          const v = videoRef.current;
          if (v && Date.now() > remoteApplyingUntilRef.current) {
            onPlaybackSyncRef.current?.(v.currentTime, true);
          }
        }}
        onPause={() => {
          setPlaying(false);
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
          if (Math.abs(v.currentTime - lastSavedProgressTimeRef.current) >= 3) {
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
          v.volume = volume;
          v.muted = muted;
          if (pendingQualitySeekRef.current > 1 && (!v.duration || pendingQualitySeekRef.current < v.duration - 2)) {
            v.currentTime = pendingQualitySeekRef.current;
            pendingQualitySeekRef.current = 0;
            appliedInitialSeekRef.current = true;
            initialTimeRef.current = 0;
          } else if (!appliedInitialSeekRef.current) {
            if (
              initialTimeRef.current > 5 &&
              v.duration &&
              initialTimeRef.current < v.duration - 15
            ) {
              v.currentTime = initialTimeRef.current;
            }
            if (v.duration > 0) {
              appliedInitialSeekRef.current = true;
              initialTimeRef.current = 0;
            }
          }
          updateCaptionsForTime(v.currentTime);
        }}
        onEnded={() => {
          setPlaying(false);
          if (autoNext && !upNextDismissed) onEndedRef.current?.();
        }}
        className="h-full w-full bg-black object-contain"
      />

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

      {/* Discreet Top HUD / Screen Sign Overlay (kept separate from bottom spoken dialogue so RPG panels never overlap speech) */}
      {signLines.length > 0 && subPos !== 'top' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 top-12 z-10 flex justify-center text-center sm:top-4"
        >
          <p className="max-w-[78%] whitespace-pre-line rounded-lg border border-white/15 bg-black/60 px-2.5 py-1 text-[11px] font-medium leading-snug text-white/85 backdrop-blur-sm sm:text-xs">
            {signLines.join(' · ')}
          </p>
        </div>
      )}

      {/* Cinema-Grade Spoken Dialogue Subtitle Overlay */}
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
            className={`whitespace-pre-line font-sans font-bold tracking-[0.012em] leading-[1.35] text-white ${SUB_SIZE_CLASSES[subSize]} ${
              subStyle === 'opaque'
                ? 'w-full max-w-[94%] rounded-xl bg-black/95 px-5 py-2.5 shadow-[0_10px_32px_rgba(0,0,0,0.96)] sm:max-w-[82%]'
                : subStyle === 'soft'
                  ? 'max-w-[92%] rounded-md bg-black/65 px-4 py-1 backdrop-blur-[2px] sm:max-w-[82%]'
                  : 'max-w-[92%] px-2 py-0.5 sm:max-w-[82%]'
            }`}
          >
            {captionLines.join('\n')}
          </p>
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

      {/* Center Play Overlay Button (only shown when paused so mobile video taps never mis-pause!) */}
      {!errorText && !playing && (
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
          className="absolute left-1/2 top-1/2 z-20 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/25 bg-black/65 text-white shadow-2xl backdrop-blur-md transition-transform hover:scale-105 hover:bg-accent sm:h-16 sm:w-16"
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
        className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-2.5 pb-2 pt-8 transition-opacity duration-200 sm:px-3.5 sm:pb-3 ${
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
                    value={activeLevel}
                    onChange={(e) => changeQuality(Number(e.target.value))}
                    className="min-h-[34px] rounded-lg border border-line/20 bg-card px-2 text-xs font-semibold text-text outline-none"
                  >
                    <option value={-1}>{labels.auto}</option>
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
              <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line/15 pt-2">
                <button
                  type="button"
                  onClick={cycleSubStyle}
                  className="inline-flex min-h-[32px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-card px-2 text-[11px] font-semibold text-text"
                >
                  <Palette className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                  <span className="capitalize">{subStyle}</span>
                </button>
                <button
                  type="button"
                  onClick={cycleSubSize}
                  className="inline-flex min-h-[32px] items-center justify-center gap-1 rounded-lg bg-card px-2.5 font-mono text-[11px] font-bold text-text"
                >
                  <span>{labels.subSize || 'Size'}:</span>
                  <span className="text-accent-hi">{subSize.toUpperCase()}</span>
                </button>
                <button
                  type="button"
                  onClick={toggleSubPos}
                  className="inline-flex min-h-[32px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-card px-2 text-[11px] font-semibold text-text"
                >
                  {subPos === 'bottom' ? (
                    <ArrowUpToLine className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                  ) : (
                    <ArrowDownToLine className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                  )}
                  <span>{subPos === 'bottom' ? labels.subPosTop || 'Top' : labels.subPosBottom || 'Bottom'}</span>
                </button>
              </div>
            )}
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
                      <span className="rounded bg-accent px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-white">
                        {hoverPreview.chapter === 'op' ? 'OP' : 'ED'}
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
                    <span className="rounded bg-accent px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-white">
                      {hoverPreview.chapter === 'op' ? 'OP' : 'ED'}
                    </span>
                  )}
                </div>
              )}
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
              scheduleHide();
            }}
            aria-label="Seek"
            className="absolute inset-0 h-6 w-full touch-none cursor-pointer opacity-0"
          />
        </div>

        {/* Single Clean Row on Mobile (< sm), Rich Ergonomic Controls on Tablet/Desktop/TV */}
        <div className="flex items-center justify-between gap-1.5 text-white">
          <div className="flex min-w-0 items-center gap-1 sm:gap-1.5">
            {onPrevEp && (
              <button
                type="button"
                onClick={onPrevEp}
                disabled={!hasPrevEp}
                aria-label={labels.prevEp || 'Previous Episode'}
                title={labels.prevEp || 'Previous Episode'}
                className="hidden h-9 w-9 place-items-center rounded-lg bg-white/10 transition-colors hover:bg-white/20 disabled:opacity-35 sm:grid"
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
                className="hidden h-9 w-9 place-items-center rounded-lg bg-white/10 transition-colors hover:bg-white/20 disabled:opacity-35 sm:grid"
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => seekBy(-15)}
              aria-label="-15s"
              title="-15s (←)"
              className="relative hidden h-9 w-9 place-items-center rounded-lg hover:bg-white/15 md:grid"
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
              className="relative hidden h-9 w-9 place-items-center rounded-lg hover:bg-white/15 md:grid"
            >
              <RotateCw className="h-5 w-5" aria-hidden="true" />
              <span className="pointer-events-none absolute mt-0.5 font-mono text-[8px] font-black leading-none tracking-tighter">
                15
              </span>
            </button>

            {/* Mute + Desktop Volume Slider */}
            <div className="flex items-center gap-1 rounded-lg px-0.5 py-0.5 hover:bg-white/10 sm:px-1">
              <button
                type="button"
                onClick={() => {
                  const v = videoRef.current;
                  const next = !muted;
                  setMuted(next);
                  localStorage.setItem('loft_hls_muted', next ? '1' : '0');
                  if (v) v.muted = next;
                  scheduleHide();
                }}
                aria-label={labels.volume || 'Volume'}
                className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/15"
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

            <span className="truncate px-1 text-[11px] font-medium tabular-nums text-white/85 sm:text-xs">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {/* Quick Mobile Subtitles Toggle */}
            {orderedTracks.length > 0 && (
              <button
                type="button"
                onClick={() => setShowMobileGear((v) => !v)}
                aria-label={labels.subtitles}
                className={`grid h-9 w-9 place-items-center rounded-lg sm:hidden ${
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
              className={`grid h-9 w-9 place-items-center rounded-lg sm:hidden ${
                showMobileGear ? 'bg-accent text-white' : 'bg-white/10 text-white'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>

            {/* Desktop/Tablet Inline Controls */}
            <label className="hidden min-h-[34px] items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold sm:inline-flex">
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

            {audioTracks.length > 1 && (
              <label className="hidden min-h-[34px] items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold sm:inline-flex">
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

            {levels.length > 0 ? (
              <label className="hidden min-h-[34px] items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold sm:inline-flex">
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
            ) : mp4QualityOptions.length > 1 && onSelectMp4Quality ? (
              <label className="hidden min-h-[34px] items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold sm:inline-flex">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                <select
                  value={src}
                  aria-label={labels.quality}
                  onChange={(e) => {
                    pendingQualitySeekRef.current = videoRef.current?.currentTime || 0;
                    onSelectMp4Quality(e.target.value);
                  }}
                  className="bg-transparent text-xs font-semibold text-white outline-none"
                >
                  {mp4QualityOptions.map((opt) => (
                    <option key={opt.url} value={opt.url} className="bg-[#0d101c] text-white">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : mp4QualityOptions.length === 1 ? (
              <span className="hidden min-h-[34px] items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-white sm:inline-flex">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                <span>{mp4QualityOptions[0].label}</span>
              </span>
            ) : null}

            {orderedTracks.length > 0 && (
              <div className="hidden items-center gap-1 sm:inline-flex">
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
                  </>
                )}
              </div>
            )}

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
