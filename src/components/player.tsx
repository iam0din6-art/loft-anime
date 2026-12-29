'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  AudioLines,
  Bookmark,
  Captions,
  Cast,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FastForward,
  HardDriveDownload,
  LayoutGrid,
  LayoutList,
  Lightbulb,
  LightbulbOff,
  ListVideo,
  Maximize,
  Minimize,
  MessageSquare,
  Moon,
  MoreVertical,
  Play,
  Repeat,
  RotateCw,
  Send,
  Server,
  Settings2,
  Share2,
  Sparkles,
  Timer,
  Tv,
  TvMinimalPlay,
  Upload,
  Users,
  X
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { ADULT_EXTERNAL_SOURCES, DEFAULT_SERVERS, buildEmbedUrl } from '@/lib/servers';
import { loadPersonalization } from '@/lib/personalization';
import { logActivity, recordMediaGenres } from '@/lib/activity-log';
import {
  type OfflinePlayableSource,
  createOfflinePlayableSource,
  getOfflineEpisode,
  listOfflineEpisodesForAnime
} from '@/lib/offline-episodes';
import { resolveClientFallbackStream } from '@/lib/client-hls';
import { getAudioLanguageCodes, normalizeAudioLanguage, sourceHasAudioLanguage } from '@/lib/dubs';
import { watchUrlForEpisode } from '@/lib/watch-url';
import { ANILIST_STATUSES, type AniListStatus, useAuth } from './auth-provider';
import {
  type AudioBoostLevel,
  type AudioStreamTrack,
  formatSubtitleDisplayLabel,
  getLangRegex,
  HlsVideoPlayer,
  type HlsSubtitleTrack,
  SITE_LANGUAGES,
  type SleepTimerMode,
  SUB_COLOR_HEX,
  SUB_FONT_FAMILY,
  type SubBgOpacity,
  type SubColor,
  type SubFont,
  type SubSize,
  type VideoFilterPreset,
  type VideoFitMode
} from './hls-player';
import { AdblockTip } from './adblock-tip';
import { CoverImage } from './cover-image';
import { OfflineDownloadModal } from './offline-download-modal';
import { QrCodeBox } from './qr-code-box';
import { LeaderboardClaimButton } from './leaderboard-panel';
import { ContentAdvisoryBanner, ContentRatingBadge } from './content-rating-badge';
import type { MediaTagLike } from '@/lib/content-rating';
import { readAnimeSubOffset } from '@/lib/player-prefs';

export interface PlayerAnime {
  id: number;
  idMal: number | null;
  title: string;
  cover: string;
  banner?: string | null;
  format?: string | null;
  year?: number | null;
  score?: number | null;
  isAdult?: boolean;
  genres?: string[];
  tags?: MediaTagLike[] | null;
}

export interface PlayerEpisodeMeta {
  title: string | null;
  thumbnail: string | null;
  length: number | null;
}

interface AnimePerPref {
  audio?: 'sub' | 'dub';
  dubLang?: string;
  subLang?: string;
  speed?: number;
  hlsPreset?: 1 | 2 | 3;
  engine?: 'hls' | 'embed';
  serverId?: string;
}

function readSavedHlsPreset(animePref: AnimePerPref): 1 | 2 | 3 {
  const rawPrefPreset: number | undefined = animePref.hlsPreset;
  if (rawPrefPreset === 1 || rawPrefPreset === 2 || rawPrefPreset === 3) {
    return rawPrefPreset;
  }
  if (rawPrefPreset === 4) return 3;
  if (animePref.audio === 'dub') return 2;
  if (animePref.audio === 'sub') return 3;
  try {
    const rawGlobal = localStorage.getItem('loft_hls_preset');
    if (rawGlobal === '1' || rawGlobal === '2' || rawGlobal === '3') {
      return Number(rawGlobal) as 1 | 2 | 3;
    }
    if (rawGlobal === '4') return 3;
    if (localStorage.getItem('loft_audio') === 'dub') return 2;
  } catch {
    // ignore storage errors
  }
  return 3;
}

interface SceneBookmark {
  id: string;
  time: number;
  label: string;
}

const ANIME_PREFS_KEY = 'loft_anime_prefs_v1';
const SCENE_BOOKMARKS_KEY = 'loft_scene_bookmarks_v1';

function readAnimePref(animeId: number): AnimePerPref {
  try {
    const raw = localStorage.getItem(ANIME_PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, AnimePerPref>;
    return parsed?.[String(animeId)] || {};
  } catch {
    return {};
  }
}

function writeAnimePref(animeId: number, patch: AnimePerPref): void {
  try {
    const raw = localStorage.getItem(ANIME_PREFS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, AnimePerPref>) : {};
    const key = String(animeId);
    parsed[key] = { ...(parsed[key] || {}), ...patch };
    localStorage.setItem(ANIME_PREFS_KEY, JSON.stringify(parsed));
  } catch {
    // ignore quota errors
  }
}

function readSceneBookmarks(animeId: number, epNum: number): SceneBookmark[] {
  try {
    const raw = localStorage.getItem(SCENE_BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<string, SceneBookmark[]>;
    const list = parsed?.[`${animeId}:${epNum}`];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeSceneBookmarks(animeId: number, epNum: number, list: SceneBookmark[]): void {
  try {
    const raw = localStorage.getItem(SCENE_BOOKMARKS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, SceneBookmark[]>) : {};
    const key = `${animeId}:${epNum}`;
    if (list.length === 0) delete parsed[key];
    else parsed[key] = list.slice(0, 24);
    localStorage.setItem(SCENE_BOOKMARKS_KEY, JSON.stringify(parsed));
  } catch {
    // ignore quota errors
  }
}

interface ResolvedServerInfo {
  id: string;
  label: string;
  url: string;
  healthy: boolean;
}

interface HlsSourceMeta {
  url: string;
  isM3U8?: boolean;
  provider?: string;
  cleanRaw?: boolean;
  quality?: string;
  audioLang?: string;
  audioLangs?: string[];
  hasMultiAudio?: boolean;
}

interface SkipInterval {
  type: 'op' | 'ed';
  startTime: number;
  endTime: number;
}

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function convertClientSrtToVtt(raw: string): string {
  const cleaned = raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\{\\[^}]*\}/g, '')
    .trim();
  if (cleaned.startsWith('WEBVTT')) return `${cleaned}\n`;

  const lines = cleaned.split('\n');
  const out: string[] = ['WEBVTT', ''];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\d{1,2}:\d{2}:\d{2},\d{3}\s*-->\s*\d{1,2}:\d{2}:\d{2},\d{3}/.test(line)) {
      out.push(line.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2'));
    } else if (/^\d+$/.test(line.trim()) && i + 1 < lines.length && /-->/.test(lines[i + 1])) {
      continue;
    } else {
      out.push(line);
    }
  }
  return `${out.join('\n')}\n`;
}

export function Player({
  anime,
  episodes,
  initialEp = 1,
  unknownEpisodes = false,
  episodeMeta = {},
  episodeTitles
}: {
  anime: PlayerAnime;
  episodes: number;
  initialEp?: number;
  unknownEpisodes?: boolean;
  episodeMeta?: Record<number, PlayerEpisodeMeta>;
  episodeTitles?: Record<number, string>;
}) {
  const locale = useLocale();
  const t = useTranslations('player');
  const tt = useTranslations('tabs');
  const tAl = useTranslations('anilistSync');
  const tOff = useTranslations('offline');
  const {
    continueMap,
    saveContinue,
    token,
    anilistLists,
    syncAniListProgress,
    getAnimeStatus,
    setAnimeStatus,
    rpcEnabled,
    updatePresence
  } = useAuth();

  const total = Math.max(1, episodes);
  const maxEp = unknownEpisodes ? 5000 : total;

  const router = useRouter();
  const [ep, setEp] = useState(Math.min(Math.max(1, initialEp), maxEp));

  useEffect(() => {
    const currentHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const nextHref = watchUrlForEpisode(window.location.href, ep);
    if (nextHref !== currentHref) {
      window.history.replaceState(window.history.state, '', nextHref);
    }
  }, [ep]);

  const [audio, setAudio] = useState<'sub' | 'dub'>('sub');
  // Default to HLS-first Theater mode with instant silent fallback to healthy embed mirrors
  const [engine, setEngine] = useState<'embed' | 'hls'>('hls');
  const [serverId, setServerId] = useState(DEFAULT_SERVERS[0].id);
  const [auto, setAuto] = useState(true);
  const [autoNext, setAutoNext] = useState(true);
  const [loading, setLoading] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [showServerMenu, setShowServerMenu] = useState(false);
  const [dockPanel, setDockPanel] = useState<'none' | 'tracks' | 'more'>('none');
  const [showPartyModal, setShowPartyModal] = useState(false);
  const [watchPartyEnabled, setWatchPartyEnabled] = useState(true);
  const [partyRoom, setPartyRoom] = useState<string>('');
  const [partyIsHost, setPartyIsHost] = useState(false);
  const [partyJoinInput, setPartyJoinInput] = useState('');
  const [partyNickname, setPartyNickname] = useState('');
  const [partyCopied, setPartyCopied] = useState(false);
  const [partyStatus, setPartyStatus] = useState<{
    active: boolean;
    hostActive: boolean;
    hostName?: string;
    participantCount: number;
    members: Array<{ id: string; name: string; isHost: boolean }>;
    animeId?: number;
    ep?: number;
  } | null>(null);
  const [partyMessages, setPartyMessages] = useState<
    Array<{ id: string; sender: string; text: string; reaction?: string; ts: number }>
  >([]);
  const [partyChatInput, setPartyChatInput] = useState('');
  const [partySending, setPartySending] = useState(false);
  const [epMenuOpen, setEpMenuOpen] = useState<number | null>(null);
  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [showCastModal, setShowCastModal] = useState(false);
  const [castCopiedKey, setCastCopiedKey] = useState<'stream' | 'page' | null>(null);
  const [castPromptFeedback, setCastPromptFeedback] = useState<string | null>(null);
  const lastVideoElRef = useRef<HTMLVideoElement | null>(null);
  const [offlineMode, setOfflineMode] = useState(false);
  const [offlinePlayable, setOfflinePlayable] = useState<OfflinePlayableSource | null>(null);
  const [downloadedEpSet, setDownloadedEpSet] = useState<Set<number>>(new Set());
  const [lightsOff, setLightsOff] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [serverHealth, setServerHealth] = useState<Record<string, boolean>>({});
  const [manualOverride, setManualOverride] = useState(false);
  const [anilistSynced, setAnilistSynced] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [skipIntervals, setSkipIntervals] = useState<SkipInterval[]>([]);
  const [epView, setEpView] = useState<'list' | 'grid'>('list');
  const [epJump, setEpJump] = useState('');
  const [audioAvailability, setAudioAvailability] = useState<{
    sub: boolean;
    dub: boolean;
    dubLangs?: string[];
    officialDubLangs?: string[];
    allDubInitials?: string[];
  } | null>(null);
  const [dubFallbackNotice, setDubFallbackNotice] = useState(false);

  // Multi-source HLS (raw Japanese vs verified multi-lang Dub) & Serverless Subtitles state
  const [hlsSources, setHlsSources] = useState<HlsSourceMeta[]>([]);
  const [hlsRawSources, setHlsRawSources] = useState<HlsSourceMeta[]>([]);
  const [hlsDubSources, setHlsDubSources] = useState<HlsSourceMeta[]>([]);
  const [hlsSourceIdx, setHlsSourceIdx] = useState(0);
  const [customStreamUrl, setCustomStreamUrl] = useState('');
  const [customStreamInput, setCustomStreamInput] = useState('');
  const [externalAudioUrl, setExternalAudioUrl] = useState('');
  const [externalAudioLabel, setExternalAudioLabel] = useState('');
  const [externalAudioInput, setExternalAudioInput] = useState('');
  const [externalAudioOffset, setExternalAudioOffset] = useState(0);
  const [externalAudioError, setExternalAudioError] = useState(false);
  const [customSourceError, setCustomSourceError] = useState('');
  const [showExternalSourcePanel, setShowExternalSourcePanel] = useState(false);
  const externalAudioBlobRef = useRef('');
  const [hlsTracks, setHlsTracks] = useState<HlsSubtitleTrack[]>([]);
  const [communityTracks, setCommunityTracks] = useState<HlsSubtitleTrack[]>([]);
  const [uploadedTracks, setUploadedTracks] = useState<HlsSubtitleTrack[]>([]);
  const [autoTranslatedTracks, setAutoTranslatedTracks] = useState<HlsSubtitleTrack[]>([]);
  const [subLoading, setSubLoading] = useState(false);
  const [hlsResolving, setHlsResolving] = useState(true);
  const [hlsQuality, setHlsQuality] = useState('highest');
  const [hlsSpeed, setHlsSpeed] = useState(1);
  const [subSize, setSubSize] = useState<SubSize>('md');
  const [subOffset, setSubOffset] = useState(0);
  const [secondarySubUrl, setSecondarySubUrl] = useState('');
  const [subColor, setSubColor] = useState<SubColor>('white');
  const [subFont, setSubFont] = useState<SubFont>('sans');
  const [subBgOpacity, setSubBgOpacity] = useState<SubBgOpacity>('auto');
  const [videoFilter, setVideoFilter] = useState<VideoFilterPreset>('normal');
  const [videoFit, setVideoFit] = useState<VideoFitMode>('contain');
  const [audioBoost, setAudioBoost] = useState<AudioBoostLevel>(1);
  const [nightMode, setNightMode] = useState(false);
  const [sleepTimer, setSleepTimer] = useState<SleepTimerMode>('off');
  const [loopState, setLoopState] = useState<{ loopA: number | null; loopB: number | null }>({
    loopA: null,
    loopB: null
  });
  const [aniSkipMode, setAniSkipMode] = useState<'off' | 'button' | 'auto'>('button');
  const [autoSyncSubs, setAutoSyncSubs] = useState(true);
  const [autoSyncDub, setAutoSyncDub] = useState(true);
  const [preferredSubLang, setPreferredSubLang] = useState(locale);
  const [selectedDubLang, setSelectedDubLang] = useState<string>(
    locale === 'pt' || locale === 'en' || locale === 'it' || locale === 'es' || locale === 'fr' || locale === 'de'
      ? locale
      : 'en'
  );
  const [hlsPreset, setHlsPreset] = useState<1 | 2 | 3>(3);
  const [embeddedAudioTracks, setEmbeddedAudioTracks] = useState<AudioStreamTrack[]>([]);
  const [activeEmbeddedAudioId, setActiveEmbeddedAudioId] = useState<number>(-1);
  const [subNoticeDismissed, setSubNoticeDismissed] = useState(false);
  const [showExtraSubs, setShowExtraSubs] = useState(false);
  const [subLangSearch, setSubLangSearch] = useState('');
  const [showManualHlsForm, setShowManualHlsForm] = useState(false);
  const [streamRefreshNonce, setStreamRefreshNonce] = useState(0);
  const autoSyncedEpRef = useRef<Set<number>>(new Set());
  const prefetchedNextRef = useRef<Map<string, Promise<Record<string, unknown> | null>>>(new Map());
  const hostTokenRef = useRef<string>('');
  const pidRef = useRef<string>('');
  const playbackRef = useRef<{ time: number; playing: boolean; updatedAt: number }>({
    time: 0,
    playing: false,
    updatedAt: 0
  });
  const liveTimeRef = useRef<{ ep: number; time: number }>({ ep, time: 0 });
  const audioRef = useRef<'sub' | 'dub'>(audio);
  audioRef.current = audio;
  const selectedDubLangRef = useRef<string>(selectedDubLang);
  selectedDubLangRef.current = selectedDubLang;
  const triedDubFallbackRef = useRef<string>('');
  const serverMenuRef = useRef<HTMLDivElement>(null);
  const loggedWatchRef = useRef<Set<string>>(new Set());
  const [sceneBookmarks, setSceneBookmarks] = useState<SceneBookmark[]>([]);

  useEffect(() => {
    setSceneBookmarks(readSceneBookmarks(anime.id, ep));
  }, [anime.id, ep]);

  const addSceneBookmark = useCallback(
    (timeSec: number, customLabel?: string) => {
      const cleanSec = Math.max(0, Math.round(timeSec));
      const nextItem: SceneBookmark = {
        id: `${cleanSec}_${Date.now().toString(36)}`,
        time: cleanSec,
        label: (customLabel || '').trim() || `${t('sceneTag')} ${fmtSec(cleanSec)}`
      };
      setSceneBookmarks((prev) => {
        const deduped = prev.filter((b) => Math.abs(b.time - cleanSec) > 2);
        const updated = [...deduped, nextItem].sort((a, b) => a.time - b.time);
        writeSceneBookmarks(anime.id, ep, updated);
        return updated;
      });
    },
    [anime.id, ep, t]
  );

  const removeSceneBookmark = useCallback(
    (id: string) => {
      setSceneBookmarks((prev) => {
        const updated = prev.filter((b) => b.id !== id);
        writeSceneBookmarks(anime.id, ep, updated);
        return updated;
      });
    },
    [anime.id, ep]
  );

  const embeddedDubLangs = useMemo(() => {
    const found = new Set<string>();
    for (const tr of embeddedAudioTracks) {
      const code = normalizeAudioLanguage(tr.lang || tr.name);
      if (code && code !== 'ja') {
        found.add(code.toUpperCase());
      } else if (!code && /portugu|brazil|brasil/i.test(tr.name)) {
        found.add('PT');
      } else if (!code && /english/i.test(tr.name)) {
        found.add('EN');
      } else if (!code && /espa[nñ]ol|spanish|latino/i.test(tr.name)) {
        found.add('ES');
      } else if (!code && /italiano|italian/i.test(tr.name)) {
        found.add('IT');
      } else if (!code && /fran[cç]ais|french/i.test(tr.name)) {
        found.add('FR');
      }
    }
    return Array.from(found);
  }, [embeddedAudioTracks]);

  const hasEmbeddedDub = embeddedDubLangs.length > 0;
  const hasEmbeddedDubRef = useRef(hasEmbeddedDub);
  hasEmbeddedDubRef.current = hasEmbeddedDub;
  const hasAnyDub = Boolean(audioAvailability?.dub) || hlsDubSources.length > 0 || hasEmbeddedDub;

  const playableDubCodes = useMemo(() => {
    const found = new Set<string>();
    for (const s of hlsDubSources) {
      for (const code of getAudioLanguageCodes(s)) {
        if (code !== 'ja') found.add(code.toUpperCase());
      }
    }
    for (const l of audioAvailability?.dubLangs || []) {
      const code = normalizeAudioLanguage(l);
      if (code && code !== 'ja') found.add(code.toUpperCase());
    }
    for (const code of embeddedDubLangs) {
      found.add(code);
    }
    const order = ['PT', 'EN', 'IT', 'ES', 'FR', 'DE', 'BN', 'HI', 'KO'];
    return Array.from(found).sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b);
    });
  }, [hlsDubSources, audioAvailability?.dubLangs, embeddedDubLangs]);

  const activeDubCode = useMemo(() => {
    return normalizeAudioLanguage(selectedDubLang).toUpperCase() || 'EN';
  }, [selectedDubLang]);

  const selectedDubSources = useMemo(
    () => hlsDubSources.filter((source) => sourceHasAudioLanguage(source, activeDubCode)),
    [hlsDubSources, activeDubCode]
  );

  const dubInitials = useMemo(() => {
    const raw =
      audioAvailability?.allDubInitials && audioAvailability.allDubInitials.length > 0
        ? audioAvailability.allDubInitials
        : [
            ...(audioAvailability?.dubLangs || []),
            ...(audioAvailability?.officialDubLangs || [])
          ];
    const unique = Array.from(
      new Set([
        ...playableDubCodes,
        ...raw
          .map((code) => normalizeAudioLanguage(code).toUpperCase())
          .filter((code) => code && code !== 'JA')
      ])
    );
    return unique;
  }, [audioAvailability, playableDubCodes]);

  const userLangCode = normalizeAudioLanguage(locale).toUpperCase();
  const missingUserDubLang =
    audioAvailability !== null &&
    Boolean(userLangCode && userLangCode !== 'JA') &&
    !playableDubCodes.includes(userLangCode);
  const showExternalSourceTrigger =
    missingUserDubLang || Boolean(customStreamUrl) || Boolean(externalAudioUrl);

  const hasHealthyDubEmbed = useMemo(
    () =>
      !anime.isAdult &&
      DEFAULT_SERVERS.some(
        (s) =>
          serverHealth[s.id] !== false &&
          Boolean(buildEmbedUrl(s, { anilistId: anime.id, malId: anime.idMal, ep, audio: 'dub' }))
      ),
    [anime.id, anime.idMal, anime.isAdult, ep, serverHealth]
  );

  const applyHlsPreset = useCallback(
    (preset: 1 | 2 | 3, requestedDubLang = selectedDubLang) => {
      const curTime = videoStageRef.current?.querySelector('video')?.currentTime;
      if (typeof curTime === 'number' && Number.isFinite(curTime) && curTime > 1) {
        liveTimeRef.current = { ep, time: curTime };
      }
      setOfflineMode(false);
      setCustomStreamUrl('');
      setManualOverride(false);
      setDubFallbackNotice(false);
      setSubNoticeDismissed(false);
      setEngine('hls');
      localStorage.setItem('loft_player_engine', 'hls');
      localStorage.setItem('loft_hls_preset', String(preset));

      if (preset === 2) {
        let effectiveLang = normalizeAudioLanguage(requestedDubLang);
        let requestedSources = hlsDubSources.filter((source) =>
          sourceHasAudioLanguage(source, effectiveLang)
        );
        // If requested dub language has no verified stream, seamlessly pick the first available playable dub language
        if (requestedSources.length === 0 && hlsDubSources.length > 0) {
          const fallbackLang = hlsDubSources
            .flatMap(getAudioLanguageCodes)
            .find((code) => code && code !== 'ja');
          if (fallbackLang) {
            effectiveLang = fallbackLang;
            requestedSources = hlsDubSources.filter((source) =>
              sourceHasAudioLanguage(source, fallbackLang)
            );
            selectedDubLangRef.current = fallbackLang;
            setSelectedDubLang(fallbackLang);
          }
        }
        const requestedOfficialDub = (audioAvailability?.officialDubLangs || []).some(
          (language) => normalizeAudioLanguage(language) === effectiveLang
        );
        const embeddedHasRequested =
          embeddedDubLangs.includes(effectiveLang.toUpperCase()) || embeddedDubLangs.length > 0;
        const hasAnyHlsRaw = hlsRawSources.length > 0 || hlsSources.length > 0;
        if (!hlsResolving && requestedSources.length === 0 && !embeddedHasRequested && hlsDubSources.length === 0) {
          if (requestedOfficialDub && hasHealthyDubEmbed) {
            setDubFallbackNotice(false);
            setManualOverride(false);
            setEngine('embed');
            setAudio('dub');
            localStorage.setItem('loft_audio', 'dub');
            writeAnimePref(anime.id, { audio: 'dub', engine: 'embed', hlsPreset: 2 });
            return;
          }
          if (audioAvailability !== null && hasAnyHlsRaw) {
            setDubFallbackNotice(true);
            setHlsPreset(3);
            setAudio('sub');
            setAutoSyncSubs(true);
            setHlsSourceIdx(0);
            localStorage.setItem('loft_audio', 'sub');
            localStorage.setItem('loft_hls_preset', '3');
            writeAnimePref(anime.id, { audio: 'sub', engine: 'hls', hlsPreset: 3 });
            return;
          }
        }
        setHlsPreset(2);
        setHlsSourceIdx(0);
        setAudio('dub');
        setAutoSyncDub(true);
        setAutoSyncSubs(false);
        localStorage.setItem('loft_audio', 'dub');
        localStorage.setItem('loft_auto_sync_dub', '1');
        writeAnimePref(anime.id, { audio: 'dub', engine: 'hls', hlsPreset: 2 });
        window.dispatchEvent(new CustomEvent('loft:hls-select-audio', { detail: { lang: effectiveLang } }));
        window.dispatchEvent(new CustomEvent('loft:hls-select-track', { detail: { off: true } }));
      } else if (preset === 1) {
        // HLS 1: Pure Japanese audio without subtitles
        setHlsPreset(1);
        setHlsSourceIdx(0);
        setAudio('sub');
        setAutoSyncSubs(false);
        localStorage.setItem('loft_audio', 'sub');
        localStorage.setItem('loft_auto_sync_subs', '0');
        writeAnimePref(anime.id, { audio: 'sub', engine: 'hls', hlsPreset: 1 });
        window.dispatchEvent(new CustomEvent('loft:hls-select-audio', { detail: { lang: 'ja' } }));
        window.dispatchEvent(new CustomEvent('loft:hls-select-track', { detail: { off: true } }));
      } else {
        // HLS 3: Japanese audio with multi-language subtitles
        setHlsPreset(3);
        setHlsSourceIdx(0);
        setAudio('sub');
        setAutoSyncSubs(true);
        localStorage.setItem('loft_audio', 'sub');
        localStorage.setItem('loft_auto_sync_subs', '1');
        writeAnimePref(anime.id, { audio: 'sub', engine: 'hls', hlsPreset: 3 });
        window.dispatchEvent(new CustomEvent('loft:hls-select-audio', { detail: { lang: 'ja' } }));
        window.dispatchEvent(new CustomEvent('loft:hls-select-track', { detail: { lang: preferredSubLang } }));
      }
    },
    [
      anime.id,
      audioAvailability,
      embeddedDubLangs,
      ep,
      hasHealthyDubEmbed,
      hlsDubSources,
      hlsRawSources.length,
      hlsSources.length,
      hlsResolving,
      preferredSubLang,
      selectedDubLang
    ]
  );

  const selectDubLanguage = useCallback(
    (code: string) => {
      const iso = code.trim().toLowerCase();
      if (!iso || iso === 'ja') return;
      selectedDubLangRef.current = iso;
      setSelectedDubLang(iso);
      localStorage.setItem('loft_pref_dub_lang', iso);
      writeAnimePref(anime.id, { audio: 'dub', dubLang: iso });
      setHlsSourceIdx(0);
      applyHlsPreset(2, iso);
      window.dispatchEvent(new CustomEvent('loft:hls-select-audio', { detail: { lang: iso } }));
    },
    [anime.id, applyHlsPreset]
  );

  useEffect(() => {
    if (!showServerMenu && epMenuOpen === null) return;
    function onPointerDown(e: PointerEvent) {
      const target = e.target as HTMLElement | null;
      if (showServerMenu && serverMenuRef.current && !serverMenuRef.current.contains(target)) {
        setShowServerMenu(false);
      }
      if (epMenuOpen !== null && !target?.closest('[data-ep-menu-root]')) {
        setEpMenuOpen(null);
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [showServerMenu, epMenuOpen]);

  const activePresetPool = useMemo(() => {
    if (hlsPreset === 2) {
      if (selectedDubSources.length > 0) return selectedDubSources;
      if (hlsDubSources.length > 0) return hlsDubSources;
    }
    if (hlsRawSources.length > 0) return hlsRawSources;
    return hlsSources;
  }, [hlsPreset, selectedDubSources, hlsDubSources, hlsRawSources, hlsSources]);

  const activeHlsMeta = useMemo<HlsSourceMeta | null>(() => {
    if (!activePresetPool.length) return null;
    if (hlsSourceIdx > 0 && activePresetPool[hlsSourceIdx]) {
      return activePresetPool[hlsSourceIdx];
    }
    if (hlsPreset === 1 || hlsPreset === 3) {
      // Prefer clean raw stream without burned-in subtitles so soft captions never overlap hardsubs
      return activePresetPool.find((s) => s.cleanRaw !== false) || activePresetPool[0];
    }
    return activePresetPool[hlsSourceIdx] || activePresetPool[0];
  }, [activePresetPool, hlsPreset, hlsSourceIdx]);

  const activeHlsUrl = customStreamUrl || activeHlsMeta?.url || '';
  const forcedAudioLang: string = hlsPreset === 2 ? activeDubCode.toLowerCase() : 'ja';
  const isCleanRawStream = activeHlsMeta ? activeHlsMeta.cleanRaw !== false : true;

  const mp4QualityOptions = useMemo(() => {
    if (!activePresetPool.length || activeHlsMeta?.isM3U8 || customStreamUrl) return [];
    const lang = activeHlsMeta?.audioLang;
    const samePool = activePresetPool.filter((s) => !s.isM3U8 && (!lang || s.audioLang === lang));
    if (!samePool.length) return [];
    const seen = new Set<string>();
    const rawOpts: Array<{ label: string; url: string; height: number }> = [];
    for (const s of samePool) {
      let lbl = s.quality || '';
      if (!lbl) {
        try {
          const dec = decodeURIComponent(s.url);
          if (/[?&]itag=37\b/.test(dec)) lbl = '1080p';
          else if (/[?&]itag=22\b/.test(dec)) lbl = '720p';
          else if (/[?&]itag=59\b/.test(dec)) lbl = '480p';
          else if (/[?&]itag=18\b/.test(dec)) lbl = '360p';
          else lbl = 'HD';
        } catch {
          lbl = 'HD';
        }
      }
      const height = Number(lbl.replace(/\D/g, '')) || 0;
      const normLabel = height >= 900 ? '1080p' : height >= 650 ? '720p' : lbl;
      if (seen.has(normLabel)) continue;
      seen.add(normLabel);
      rawOpts.push({ label: normLabel, url: s.url, height: normLabel === '1080p' ? 1080 : normLabel === '720p' ? 720 : height });
    }
    rawOpts.sort((a, b) => b.height - a.height);
    const hdOnly = rawOpts.filter((o) => o.height >= 720);
    return (hdOnly.length > 0 ? hdOnly : rawOpts).slice(0, 2).map(({ label, url }) => ({ label, url }));
  }, [activePresetPool, activeHlsMeta, customStreamUrl]);

  const directCastStreamUrl = useMemo(() => {
    if (!activeHlsUrl) return '';
    if (activeHlsUrl.startsWith('/api/v1/stream-proxy')) {
      try {
        const qs = activeHlsUrl.split('?')[1] || '';
        const raw = new URLSearchParams(qs).get('url');
        if (raw && /^https:\/\//i.test(raw)) return raw;
      } catch {
        // ignore query decode error
      }
    }
    if (/^https?:\/\//i.test(activeHlsUrl)) return activeHlsUrl;
    if (typeof window !== 'undefined' && activeHlsUrl.startsWith('/')) {
      return `${window.location.origin}${activeHlsUrl}`;
    }
    return '';
  }, [activeHlsUrl]);

  const handleRequestCast = useCallback((videoEl: HTMLVideoElement | null) => {
    if (videoEl) lastVideoElRef.current = videoEl;
    setCastPromptFeedback(null);
    const target = videoEl || lastVideoElRef.current;
    const vid = target as (HTMLVideoElement & {
      webkitShowPlaybackTargetPicker?: () => void;
      remote?: { prompt?: () => Promise<void> };
    }) | null;

    if (vid?.webkitShowPlaybackTargetPicker) {
      try {
        vid.webkitShowPlaybackTargetPicker();
        return;
      } catch {
        // fall back to Remote Playback or modal
      }
    }
    if (vid?.remote && typeof vid.remote.prompt === 'function') {
      vid.remote.prompt().catch(() => {
        setShowCastModal(true);
      });
      return;
    }
    setShowCastModal(true);
  }, []);

  const combinedTracks = useMemo<HlsSubtitleTrack[]>(() => {
    const seen = new Set<string>();
    const fullTracks: HlsSubtitleTrack[] = [];
    const partialTracks: HlsSubtitleTrack[] = [];
    const isPartial = (label?: string) =>
      /\b(signs?\s*(?:&|and)?\s*songs?|forced|karaoke|op\/ed)\b/i.test(label || '');
    const offlineTracks = offlinePlayable?.tracks || [];
    for (const list of [uploadedTracks, offlineTracks, hlsTracks, communityTracks, autoTranslatedTracks]) {
      for (const tr of list) {
        if (!tr.url || seen.has(tr.url)) continue;
        seen.add(tr.url);
        if (isPartial(tr.label)) partialTracks.push(tr);
        else fullTracks.push(tr);
      }
    }
    return [...fullTracks, ...partialTracks];
  }, [uploadedTracks, offlinePlayable, hlsTracks, communityTracks, autoTranslatedTracks]);

  const handleAutoSyncNearEnd = useCallback(async () => {
    if (!token || autoSyncedEpRef.current.has(ep)) return;
    autoSyncedEpRef.current.add(ep);
    const ok = await syncAniListProgress(anime.id, ep);
    if (ok) {
      setAnilistSynced(true);
      setTimeout(() => setAnilistSynced(false), 3200);
    }
  }, [token, ep, anime.id, syncAniListProgress]);

  const handleHlsStreamError = useCallback(() => {
    const curTime = videoStageRef.current?.querySelector('video')?.currentTime;
    if (typeof curTime === 'number' && Number.isFinite(curTime) && curTime > 1) {
      liveTimeRef.current = { ep, time: curTime };
    }
    if (customStreamUrl) {
      setCustomStreamUrl('');
      return;
    }
    if (hlsSourceIdx + 1 < activePresetPool.length) {
      setHlsSourceIdx((idx) => idx + 1);
    } else if (hlsPreset === 2 && !hasHealthyDubEmbed && (hlsRawSources.length > 0 || hlsSources.length > 0)) {
      // Avoid dumping users into a broken embed when dub mirrors fail and native subbed HLS is healthy
      setDubFallbackNotice(true);
      setHlsPreset(3);
      setAudio('sub');
      setAutoSyncSubs(true);
      setHlsSourceIdx(0);
    } else {
      setEngine('embed');
    }
  }, [
    customStreamUrl,
    ep,
    hlsSourceIdx,
    activePresetPool.length,
    hlsPreset,
    hasHealthyDubEmbed,
    hlsRawSources.length,
    hlsSources.length
  ]);

  useEffect(() => {
    let active = true;
    let currentSource: OfflinePlayableSource | null = null;

    async function refreshOfflineState() {
      const [allForAnime, currentRec] = await Promise.all([
        listOfflineEpisodesForAnime(anime.id),
        getOfflineEpisode(anime.id, ep)
      ]);
      if (!active) return;

      setDownloadedEpSet(new Set(allForAnime.filter((i) => i.hasVideo).map((i) => i.ep)));

      if (currentRec) {
        const srcObj = createOfflinePlayableSource(currentRec);
        currentSource?.revoke();
        currentSource = srcObj;
        setOfflinePlayable(srcObj);
        if (srcObj.playUrl && typeof navigator !== 'undefined' && !navigator.onLine) {
          setOfflineMode(true);
        }
      } else {
        currentSource?.revoke();
        currentSource = null;
        setOfflinePlayable(null);
        setOfflineMode(false);
      }
    }

    refreshOfflineState();
    const onOfflineChange = () => {
      refreshOfflineState();
    };
    window.addEventListener('loft:offline-updated', onOfflineChange);
    window.addEventListener('offline', onOfflineChange);
    return () => {
      active = false;
      window.removeEventListener('loft:offline-updated', onOfflineChange);
      window.removeEventListener('offline', onOfflineChange);
      currentSource?.revoke();
    };
  }, [anime.id, ep]);

  const activeListStatus = getAnimeStatus(anime.id) || 'CURRENT';

  const { watchedUpTo } = useMemo(() => {
    let maxProgress = continueMap[String(anime.id)]?.ep ?? 0;
    for (const st of ANILIST_STATUSES) {
      const hit = anilistLists[st]?.find((item) => item.mediaId === anime.id);
      if (hit && typeof hit.progress === 'number') {
        maxProgress = Math.max(maxProgress, hit.progress);
      }
    }
    return { watchedUpTo: maxProgress };
  }, [anilistLists, anime.id, continueMap]);

  const savedContinueTime = useMemo(() => {
    const c = continueMap[String(anime.id)];
    return c && c.ep === ep && typeof c.time === 'number' ? c.time : 0;
  }, [continueMap, anime.id, ep]);

  const effectiveResumeTime =
    liveTimeRef.current.ep === ep && liveTimeRef.current.time > 1
      ? liveTimeRef.current.time
      : savedContinueTime;

  const EP_CHUNK = 50;
  const epChunks = useMemo(() => {
    if (unknownEpisodes || total <= EP_CHUNK) return [];
    const list: { label: string; start: number; end: number }[] = [];
    for (let s = 1; s <= total; s += EP_CHUNK) {
      list.push({
        label: `${s}–${Math.min(total, s + EP_CHUNK - 1)}`,
        start: s,
        end: Math.min(total, s + EP_CHUNK - 1)
      });
    }
    return list;
  }, [unknownEpisodes, total]);

  const [chunkIdx, setChunkIdx] = useState(() =>
    Math.floor((Math.min(Math.max(1, initialEp), maxEp) - 1) / EP_CHUNK)
  );

  useEffect(() => {
    setChunkIdx(Math.floor((ep - 1) / EP_CHUNK));
  }, [ep]);

  const visibleSidebarEpisodes = useMemo(() => {
    if (unknownEpisodes) {
      const start = Math.max(1, ep - 3);
      return Array.from({ length: 12 }, (_, i) => start + i);
    }
    const activeChunk = epChunks[chunkIdx] ?? { start: 1, end: total };
    const arr: number[] = [];
    for (let n = activeChunk.start; n <= activeChunk.end; n++) arr.push(n);
    return arr;
  }, [unknownEpisodes, ep, epChunks, chunkIdx, total]);

  const frameRef = useRef<HTMLIFrameElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const videoStageRef = useRef<HTMLDivElement>(null);
  const iframeLoadedRef = useRef(false);
  const playingRef = useRef(false);
  const autoRef = useRef(auto);
  const manualOverrideRef = useRef(manualOverride);
  const serverIdRef = useRef(serverId);

  useEffect(() => {
    autoRef.current = auto;
  }, [auto]);

  useEffect(() => {
    manualOverrideRef.current = manualOverride;
  }, [manualOverride]);

  useEffect(() => {
    serverIdRef.current = serverId;
  }, [serverId]);

  useEffect(() => {
    const animePref = readAnimePref(anime.id);
    const def = animePref.serverId || localStorage.getItem('loft_default_server');
    if (def && DEFAULT_SERVERS.some((s) => s.id === def)) setServerId(def);
    const savedPreset = readSavedHlsPreset(animePref);
    setHlsPreset(savedPreset);
    setAudio(savedPreset === 2 ? 'dub' : 'sub');
    setAutoSyncSubs(savedPreset === 3);
    const savedAuto = localStorage.getItem('loft_auto_switch');
    if (savedAuto === '0') setAuto(false);
    const savedNext = localStorage.getItem('loft_autonext');
    if (savedNext === '0') setAutoNext(false);
    if (animePref.engine === 'embed') {
      setEngine('embed');
      setManualOverride(true);
    } else {
      setEngine('hls');
    }
    const savedQ = localStorage.getItem('loft_hls_quality');
    if (savedQ) {
      const normalizedQ = savedQ === '480p' || savedQ === '360p' ? '720p' : savedQ;
      setHlsQuality(normalizedQ);
      if (normalizedQ !== savedQ) localStorage.setItem('loft_hls_quality', normalizedQ);
    }
    const savedSpd = animePref.speed ?? Number(localStorage.getItem('loft_hls_speed'));
    if (savedSpd >= 0.5 && savedSpd <= 2) setHlsSpeed(savedSpd);
    const savedSubSize = localStorage.getItem('loft_sub_size');
    if (savedSubSize === 'sm' || savedSubSize === 'md' || savedSubSize === 'lg' || savedSubSize === 'xl') {
      setSubSize(savedSubSize);
    }
    const savedSubColor = localStorage.getItem('loft_sub_color');
    if (savedSubColor === 'white' || savedSubColor === 'yellow' || savedSubColor === 'cyan') setSubColor(savedSubColor);
    const savedSubFont = localStorage.getItem('loft_sub_font');
    if (savedSubFont === 'sans' || savedSubFont === 'rounded' || savedSubFont === 'serif' || savedSubFont === 'mono') {
      setSubFont(savedSubFont);
    }
    const savedSubBg = localStorage.getItem('loft_sub_bg');
    if (savedSubBg === 'auto' || savedSubBg === '0' || savedSubBg === '45' || savedSubBg === '75' || savedSubBg === '95') {
      setSubBgOpacity(savedSubBg);
    }
    const savedFilter = localStorage.getItem('loft_video_filter');
    if (savedFilter === 'normal' || savedFilter === 'vivid' || savedFilter === 'warm' || savedFilter === 'bright' || savedFilter === 'sharp') {
      setVideoFilter(savedFilter);
    }
    const savedBoost = Number(localStorage.getItem('loft_audio_boost'));
    if (savedBoost === 1 || savedBoost === 1.25 || savedBoost === 1.5) setAudioBoost(savedBoost);
    setNightMode(localStorage.getItem('loft_audio_night') === '1');
    const savedFit = localStorage.getItem('loft_video_fit');
    if (savedFit === 'contain' || savedFit === 'cover' || savedFit === 'fill') setVideoFit(savedFit);
    const savedSkip = localStorage.getItem('loft_aniskip');
    if (savedSkip === 'off' || savedSkip === 'button' || savedSkip === 'auto') setAniSkipMode(savedSkip);
    const syncSubs = localStorage.getItem('loft_auto_sync_subs') !== '0';
    setAutoSyncSubs(syncSubs);
    const syncDub = localStorage.getItem('loft_auto_sync_dub') !== '0';
    setAutoSyncDub(syncDub);
    setWatchPartyEnabled(localStorage.getItem('loft_watch_party_enabled') !== '0');
    const customSub = animePref.subLang || localStorage.getItem('loft_pref_sub_lang');
    setPreferredSubLang(animePref.subLang ? animePref.subLang : syncSubs ? locale : customSub || locale);
    const savedDubPref = (animePref.dubLang || localStorage.getItem('loft_pref_dub_lang') || '').trim().toLowerCase();
    if (savedDubPref && savedDubPref !== 'auto' && savedDubPref !== 'ja') {
      setSelectedDubLang(savedDubPref);
    } else if (locale === 'pt' || locale === 'en' || locale === 'it' || locale === 'es' || locale === 'fr' || locale === 'de') {
      setSelectedDubLang(locale);
    } else {
      setSelectedDubLang('en');
    }

    if (!hostTokenRef.current) {
      hostTokenRef.current = Math.random().toString(36).slice(2, 12);
    }
    if (!pidRef.current) {
      try {
        const storedPid = sessionStorage.getItem('loft_party_pid');
        if (storedPid) pidRef.current = storedPid;
        else {
          pidRef.current = 'p_' + Math.random().toString(36).slice(2, 12);
          sessionStorage.setItem('loft_party_pid', pidRef.current);
        }
      } catch {
        pidRef.current = 'p_' + Math.random().toString(36).slice(2, 12);
      }
    }
    const savedPartyNick = localStorage.getItem('loft_party_nick') || loadPersonalization().nickname || '';
    if (savedPartyNick) setPartyNickname(savedPartyNick.slice(0, 24));

    const qs = new URLSearchParams(window.location.search);
    if (qs.get('download') === '1') {
      setShowDownloadModal(true);
    }
    const urlParty = (qs.get('party') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (urlParty.length >= 4 && urlParty.length <= 12) {
      setPartyRoom(urlParty);
      setPartyIsHost(false);
    }

    function onExternalSubSize(e: Event) {
      const next = (e as CustomEvent<SubSize>).detail;
      if (next === 'sm' || next === 'md' || next === 'lg' || next === 'xl') setSubSize(next);
    }
    function onSubOffsetSync(e: Event) {
      const val = (e as CustomEvent<number>).detail;
      if (typeof val === 'number' && Number.isFinite(val)) setSubOffset(val);
    }
    function onFitSync(e: Event) {
      const val = (e as CustomEvent<VideoFitMode>).detail;
      if (val === 'contain' || val === 'cover' || val === 'fill') setVideoFit(val);
    }
    function onSleepSync(e: Event) {
      const val = (e as CustomEvent<SleepTimerMode>).detail;
      if (val) setSleepTimer(val);
    }
    function onLoopSync(e: Event) {
      const d = (e as CustomEvent<{ loopA: number | null; loopB: number | null }>).detail;
      if (d) setLoopState(d);
    }
    function onHlsSpeedSync(e: Event) {
      const val = (e as CustomEvent<number>).detail;
      if (typeof val === 'number' && val >= 0.5 && val <= 2) {
        setHlsSpeed(val);
        writeAnimePref(anime.id, { speed: val });
      }
    }
    function onDualSwapped(e: Event) {
      const detail = (e as CustomEvent<{ primaryUrl?: string; secondaryUrl?: string }>).detail;
      if (detail?.secondaryUrl) {
        setSecondarySubUrl(detail.secondaryUrl);
      }
    }
    window.addEventListener('loft:sub-size', onExternalSubSize);
    window.addEventListener('loft:sub-offset-sync', onSubOffsetSync);
    window.addEventListener('loft:hls-video-fit-sync', onFitSync);
    window.addEventListener('loft:hls-sleep-sync', onSleepSync);
    window.addEventListener('loft:hls-loop-sync', onLoopSync);
    window.addEventListener('loft:hls-speed-sync', onHlsSpeedSync);
    window.addEventListener('loft:hls-dual-swapped', onDualSwapped);
    return () => {
      window.removeEventListener('loft:sub-size', onExternalSubSize);
      window.removeEventListener('loft:sub-offset-sync', onSubOffsetSync);
      window.removeEventListener('loft:hls-video-fit-sync', onFitSync);
      window.removeEventListener('loft:hls-sleep-sync', onSleepSync);
      window.removeEventListener('loft:hls-loop-sync', onLoopSync);
      window.removeEventListener('loft:hls-speed-sync', onHlsSpeedSync);
      window.removeEventListener('loft:hls-dual-swapped', onDualSwapped);
    };
  }, [locale, anime.id]);

  const sendPartyLeave = useCallback((room: string, asHost: boolean) => {
    if (!room) return;
    fetch(`/api/v1/party/${encodeURIComponent(room)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        action: 'leave',
        pid: pidRef.current,
        hostToken: asHost ? hostTokenRef.current : undefined
      })
    }).catch(() => {});
  }, []);

  const pushPlaybackToParty = useCallback(
    (timeSec: number, isPlaying: boolean) => {
      playbackRef.current = { time: timeSec, playing: isPlaying, updatedAt: Date.now() };
      if (!partyRoom || !partyIsHost) return;
      const senderName = (partyNickname || '').trim() || 'Host';
      fetch(`/api/v1/party/${encodeURIComponent(partyRoom)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sync',
          animeId: anime.id,
          ep,
          time: timeSec,
          playing: isPlaying,
          hostToken: hostTokenRef.current,
          sender: senderName,
          pid: pidRef.current
        })
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d) return;
          if (Array.isArray(d.messages)) setPartyMessages(d.messages);
          setPartyStatus({
            active: true,
            hostActive: true,
            hostName: d.hostName || senderName,
            participantCount: typeof d.participantCount === 'number' ? d.participantCount : 1,
            members: Array.isArray(d.members) ? d.members : [],
            animeId: d.animeId,
            ep: d.ep
          });
        })
        .catch(() => {});
    },
    [partyRoom, partyIsHost, partyNickname, anime.id, ep]
  );

  // Authoritative Watch Party synchronization, member presence & live chat
  useEffect(() => {
    if (!partyRoom) {
      setPartyMessages([]);
      setPartyStatus(null);
      return;
    }
    let alive = true;
    const roomSnapshot = partyRoom;
    const hostSnapshot = partyIsHost;

    async function syncRoom() {
      if (!alive || !roomSnapshot) return;
      const senderName = (partyNickname || '').trim() || (hostSnapshot ? 'Host' : 'Viewer');
      if (hostSnapshot) {
        const snap = playbackRef.current;
        const extrapolatedTime = snap.playing && snap.updatedAt > 0
          ? snap.time + Math.max(0, (Date.now() - snap.updatedAt) / 1000)
          : snap.time;
        try {
          const r = await fetch(`/api/v1/party/${encodeURIComponent(roomSnapshot)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'sync',
              animeId: anime.id,
              ep,
              time: extrapolatedTime,
              playing: snap.playing,
              hostToken: hostTokenRef.current,
              sender: senderName,
              pid: pidRef.current
            })
          });
          if (r.ok && alive) {
            const d = (await r.json()) as {
              hostName?: string;
              participantCount?: number;
              members?: Array<{ id: string; name: string; isHost: boolean }>;
              messages?: Array<{ id: string; sender: string; text: string; reaction?: string; ts: number }>;
            };
            if (Array.isArray(d.messages)) setPartyMessages(d.messages);
            setPartyStatus({
              active: true,
              hostActive: true,
              hostName: d.hostName || senderName,
              participantCount: typeof d.participantCount === 'number' ? d.participantCount : 1,
              members: Array.isArray(d.members) ? d.members : []
            });
          }
        } catch {
          // ignore transient error
        }
      } else {
        try {
          const qs = new URLSearchParams({
            pid: pidRef.current || 'guest',
            name: senderName
          });
          const reqStart = Date.now();
          const r = await fetch(`/api/v1/party/${encodeURIComponent(roomSnapshot)}?${qs.toString()}`, {
            cache: 'no-store'
          });
          if (!r.ok || !alive) return;
          const reqEnd = Date.now();
          const d = (await r.json()) as {
            active?: boolean;
            hostActive?: boolean;
            hostName?: string;
            participantCount?: number;
            members?: Array<{ id: string; name: string; isHost: boolean }>;
            animeId?: number;
            ep?: number;
            time?: number;
            projectedTime?: number;
            playing?: boolean;
            messages?: Array<{ id: string; sender: string; text: string; reaction?: string; ts: number }>;
          };
          if (Array.isArray(d.messages)) setPartyMessages(d.messages);
          setPartyStatus({
            active: Boolean(d.active),
            hostActive: Boolean(d.hostActive),
            hostName: d.hostName,
            participantCount: typeof d.participantCount === 'number' ? d.participantCount : 0,
            members: Array.isArray(d.members) ? d.members : [],
            animeId: d.animeId,
            ep: d.ep
          });
          if (d.active && typeof d.animeId === 'number' && d.animeId > 0 && d.animeId !== anime.id) {
            router.replace(`/watch/${d.animeId}?ep=${d.ep || 1}&party=${encodeURIComponent(roomSnapshot)}`);
            return;
          }
          if (d.active && typeof d.ep === 'number' && d.ep >= 1 && d.ep <= maxEp && d.ep !== ep) {
            setEp(d.ep);
          }
          if (d.active && engine === 'hls') {
            const halfRtt = (reqEnd - reqStart) / 2000;
            const baseTime = typeof d.projectedTime === 'number' ? d.projectedTime : d.time ?? 0;
            const targetTime = d.playing ? baseTime + Math.min(2, halfRtt) : baseTime;
            window.dispatchEvent(
              new CustomEvent('loft:party-apply', {
                detail: { time: targetTime, playing: Boolean(d.playing), driftThreshold: 2.2 }
              })
            );
          }
        } catch {
          // ignore
        }
      }
    }

    syncRoom();
    const interval = setInterval(syncRoom, 2000);
    const onPageHide = () => {
      sendPartyLeave(roomSnapshot, hostSnapshot);
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      alive = false;
      clearInterval(interval);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [partyRoom, partyIsHost, partyNickname, anime.id, ep, maxEp, engine, router, sendPartyLeave]);

  const availableServers = useMemo(() => {
    return DEFAULT_SERVERS.filter((s) =>
      Boolean(buildEmbedUrl(s, { anilistId: anime.id, malId: anime.idMal, ep, audio }))
    );
  }, [anime.id, anime.idMal, ep, audio]);

  const url = useMemo(() => {
    const srv = availableServers.find((s) => s.id === serverId) || availableServers[0] || DEFAULT_SERVERS[0];
    return buildEmbedUrl(srv, { anilistId: anime.id, malId: anime.idMal, ep, audio }) || '';
  }, [availableServers, serverId, anime.id, anime.idMal, ep, audio]);

  const activeEpTitle = episodeMeta[ep]?.title || episodeTitles?.[ep] || null;
  const activeOpInterval = useMemo(() => skipIntervals.find((s) => s.type === 'op') || null, [skipIntervals]);

  // Save continue-watching in local library & activity diary
  useEffect(() => {
    saveContinue({
      id: anime.id,
      title: anime.title,
      cover: anime.cover,
      ep,
      updated: Date.now(),
      format: anime.format ?? null,
      year: anime.year ?? null,
      score: anime.score ?? null,
      totalEpisodes: unknownEpisodes ? null : total,
      epTitle: activeEpTitle || null
    });
    const sessionKey = `${anime.id}:${ep}`;
    if (!loggedWatchRef.current.has(sessionKey)) {
      loggedWatchRef.current.add(sessionKey);
      logActivity({
        mediaType: 'anime',
        mediaId: anime.id,
        title: anime.title,
        cover: anime.cover,
        unitNumber: ep,
        unitLabel: activeEpTitle || undefined
      });
     if (anime.genres?.length) {
  recordMediaGenres(anime.id, anime.genres);
}
    }
  }, [anime.id, anime.title, anime.cover, anime.format, anime.year, anime.score, anime.genres, ep, activeEpTitle, unknownEpisodes, total, saveContinue]);

  // Live Discord Rich Presence while watching
  useEffect(() => {
    if (!rpcEnabled) return;
    updatePresence({
      mode: 'watching',
      animeId: anime.id,
      episode: ep,
      audio,
      details: anime.title,
      state: `${t('episode')} ${ep}${!unknownEpisodes && total > 1 ? ` / ${total}` : ''} · ${t(audio)}`,
      cover: anime.cover,
      url: typeof window !== 'undefined' ? window.location.href : undefined
    });
  }, [rpcEnabled, anime.id, anime.title, anime.cover, ep, audio, total, unknownEpisodes, t, updatePresence]);

  // Restore user's preferred audio mode cleanly on episode change (respecting per-anime override)
  useEffect(() => {
    setDubFallbackNotice(false);
    setSubNoticeDismissed(false);
    setAudioAvailability(null);
    setEmbeddedAudioTracks([]);
    setActiveEmbeddedAudioId(-1);
    const animePref = readAnimePref(anime.id);
    const savedPreset = readSavedHlsPreset(animePref);
    setHlsPreset(savedPreset);
    if (savedPreset === 2) {
      setAudio('dub');
      setAutoSyncSubs(false);
    } else if (savedPreset === 1) {
      setAudio('sub');
      setAutoSyncSubs(false);
    } else {
      setAudio('sub');
      setAutoSyncSubs(true);
    }
    if (animePref.engine === 'embed') {
      setEngine('embed');
      setManualOverride(true);
    } else {
      setEngine('hls');
      setManualOverride(false);
    }
    if (animePref.serverId && DEFAULT_SERVERS.some((s) => s.id === animePref.serverId)) {
      setServerId(animePref.serverId);
    }
    if (animePref.dubLang) {
      setSelectedDubLang(animePref.dubLang);
    }
  }, [anime.id, ep]);

  // Fetch unified stream package (HLS direct streams + health + multi-language subtitles + AniSkip + dub availability)
  useEffect(() => {
    let alive = true;
    const customEndpoint = (localStorage.getItem('loft_hls_api') || '').trim();
    const customHentaiEndpoint = anime.isAdult ? (localStorage.getItem('loft_hentai_api') || '').trim() : '';
    const animePref = readAnimePref(anime.id);
    const savedAudioPref = animePref.audio || localStorage.getItem('loft_audio');
    const initialAudio: 'sub' | 'dub' = savedAudioPref === 'dub' ? 'dub' : audioRef.current;
    const storedDubPref = (
      animePref.dubLang ||
      localStorage.getItem('loft_pref_dub_lang') ||
      selectedDubLangRef.current ||
      ''
    )
      .trim()
      .toLowerCase();
    const resolvedDubLang =
      storedDubPref && storedDubPref !== 'auto' && storedDubPref !== 'ja' ? storedDubPref : locale;
    const params = new URLSearchParams({
      audio: initialAudio,
      lang: locale,
      dubLang: resolvedDubLang,
      title: anime.title,
      mode: 'all'
    });
    if (anime.format) params.set('format', anime.format);
    if (customEndpoint) params.set('endpoint', customEndpoint);
    if (customHentaiEndpoint) params.set('hentaiEndpoint', customHentaiEndpoint);
    if (streamRefreshNonce > 0) params.set('fresh', '1');

    triedDubFallbackRef.current = '';
    setSubLoading(true);
    setHlsResolving(true);
    setHlsSources([]);
    setHlsRawSources([]);
    setHlsDubSources([]);
    setHlsSourceIdx(0);
    setCustomStreamUrl('');
    if (externalAudioBlobRef.current) {
      URL.revokeObjectURL(externalAudioBlobRef.current);
      externalAudioBlobRef.current = '';
    }
    setExternalAudioUrl('');
    setExternalAudioLabel('');
    setExternalAudioOffset(0);
    setExternalAudioError(false);
    setCustomSourceError('');
    setSubOffset(readAnimeSubOffset(anime.id));
    setSecondarySubUrl('');
    setAutoTranslatedTracks([]);

    const reqUrl = `/api/v1/stream/${anime.id}/${ep}?${params.toString()}`;
    const cachedPrefetch = streamRefreshNonce === 0 ? prefetchedNextRef.current.get(reqUrl) : undefined;
    if (cachedPrefetch) prefetchedNextRef.current.delete(reqUrl);

    (cachedPrefetch ?? fetch(reqUrl).then((r) => (r.ok ? r.json() : null)).catch(() => null))
      .then(
        async (
          d: {
            audioAvailability?: {
              sub: boolean;
              dub: boolean;
              dubLangs?: string[];
              officialDubLangs?: string[];
              allDubInitials?: string[];
            };
            servers?: ResolvedServerInfo[];
            hls?: {
              configured?: boolean;
              sources?: HlsSourceMeta[];
              rawSources?: HlsSourceMeta[];
              dubSources?: HlsSourceMeta[];
              tracks?: HlsSubtitleTrack[];
            };
            subtitles?: Array<{ url: string; label: string; lang: string }>;
            skipIntervals?: SkipInterval[];
          } | null
        ) => {
          if (!alive) return;

          const curAudio = audioRef.current;
          let resolvedList = Array.isArray(d?.hls?.sources) ? d.hls.sources : [];
          let resolvedRaw = Array.isArray(d?.hls?.rawSources) ? d.hls.rawSources : resolvedList;
          let resolvedDub = Array.isArray(d?.hls?.dubSources) ? d.hls.dubSources : [];
          let hlsTracksList: HlsSubtitleTrack[] = Array.isArray(d?.hls?.tracks) ? d.hls.tracks : [];
          let subsList = Array.isArray(d?.subtitles) ? d.subtitles : [];
          let skipList = Array.isArray(d?.skipIntervals) ? d.skipIntervals : [];

          const needSubHlsFallback = resolvedRaw.length === 0;
          const needDubHlsFallback = curAudio === 'dub' && resolvedDub.length === 0;
          const needHlsFallback = needSubHlsFallback || needDubHlsFallback;
          const needSubsFallback = subsList.length === 0 && hlsTracksList.length === 0;

          if (!customEndpoint && (needHlsFallback || needSubsFallback || !d)) {
            if (needDubHlsFallback) triedDubFallbackRef.current = `${anime.id}:${ep}`;
            const fb = await resolveClientFallbackStream({
              anilistId: anime.id,
              malId: anime.idMal,
              title: anime.title,
              ep,
              format: anime.format,
              preferredLang: locale,
              isAdult: anime.isAdult,
              needHls: needHlsFallback,
              needSub: needSubHlsFallback,
              needDub: needDubHlsFallback,
              needSubs: subsList.length === 0,
              needSkips: skipList.length === 0
            }).catch(() => null);

            if (!alive) return;
            if (fb) {
              if (needHlsFallback) {
                if (needSubHlsFallback && fb.rawSources.length > 0) resolvedRaw = fb.rawSources;
                if (needDubHlsFallback && fb.dubSources.length > 0) resolvedDub = fb.dubSources;
                resolvedList =
                  curAudio === 'dub' ? (resolvedDub.length > 0 ? resolvedDub : resolvedRaw) : resolvedRaw;
              }
              if (hlsTracksList.length === 0 && fb.tracks.length > 0) {
                hlsTracksList = fb.tracks;
              }
              if (subsList.length === 0 && fb.subtitles.length > 0) {
                subsList = fb.subtitles;
              }
              if (skipList.length === 0 && fb.skipIntervals.length > 0) {
                skipList = fb.skipIntervals;
              }
            }
          }

          const fallbackDubLangs = Array.from(
            new Set(
              resolvedDub
                .flatMap(getAudioLanguageCodes)
                .filter((language) => language !== 'ja')
            )
          );
          const requestedDubLang = normalizeAudioLanguage(selectedDubLangRef.current);
          const hasRequestedFallbackDub = resolvedDub.some((source) =>
            sourceHasAudioLanguage(source, requestedDubLang)
          );

          if (d?.audioAvailability) {
            setAudioAvailability({
              ...d.audioAvailability,
              dub: d.audioAvailability.dub || hasRequestedFallbackDub,
              dubLangs: Array.from(new Set([...(d.audioAvailability.dubLangs || []), ...fallbackDubLangs])),
              allDubInitials: Array.from(
                new Set([...(d.audioAvailability.allDubInitials || []), ...fallbackDubLangs])
              )
            });
          } else if (resolvedRaw.length > 0 || resolvedDub.length > 0) {
            setAudioAvailability({
              sub: true,
              dub: hasRequestedFallbackDub,
              dubLangs: fallbackDubLangs,
              officialDubLangs: [],
              allDubInitials: fallbackDubLangs
            });
          }

          let anyHealthyEmbed = false;
          if (Array.isArray(d?.servers) && d.servers.length > 0) {
            const healthMap: Record<string, boolean> = {};
            for (const s of d.servers) {
              healthMap[s.id] = s.healthy;
              if (s.healthy) anyHealthyEmbed = true;
            }
            setServerHealth(healthMap);

            if (autoRef.current && !manualOverrideRef.current && !playingRef.current) {
              const activeId = serverIdRef.current;
              if (healthMap[activeId] === false) {
                const firstHealthy = d.servers.find((s) => s.healthy);
                if (firstHealthy && firstHealthy.id !== activeId) {
                  setServerId(firstHealthy.id);
                }
              }
            }
          }

          // Honest auto-fallback when Dub is requested on load — stay on HLS whenever any HLS stream exists (multi-audio .m3u8!)
          const hasAnyHlsStream = resolvedRaw.length > 0 || resolvedDub.length > 0 || resolvedList.length > 0;
          const hasResolvedRequestedDub = resolvedDub.some((source) =>
            sourceHasAudioLanguage(source, selectedDubLangRef.current)
          );
          if (audioRef.current === 'dub' && !hasResolvedRequestedDub && !hasEmbeddedDubRef.current) {
            if (hasAnyHlsStream) {
              // Stay on HLS 2 so HlsVideoPlayer can load the manifest and select the embedded dub track
              setEngine('hls');
            } else if (d?.audioAvailability?.dub && !anime.isAdult && anyHealthyEmbed && !manualOverrideRef.current) {
              setEngine('embed');
            } else if (d?.audioAvailability?.dub === false) {
              setDubFallbackNotice(true);
              setHlsPreset(3);
              setAutoSyncSubs(true);
              setAudio('sub');
            }
          }

          if (subsList.length > 0) {
            setCommunityTracks(
              subsList.map((tr) => ({
                url: tr.url,
                label: tr.label,
                lang: tr.lang,
                kind: 'subtitles'
              }))
            );
          } else {
            setCommunityTracks([]);
          }

          setSkipIntervals(skipList);

          setHlsSources(resolvedList);
          setHlsRawSources(resolvedRaw);
          setHlsDubSources(resolvedDub);
          setHlsSourceIdx(0);
          setHlsTracks(hlsTracksList);
          if (resolvedRaw.length > 0 || resolvedList.length > 0) {
            setCustomStreamInput((resolvedRaw[0] || resolvedList[0]).url);
          }

          const animePrefAfter = readAnimePref(anime.id);
          if (!manualOverrideRef.current && !hasAnyHlsStream) {
            if (!anime.isAdult || anyHealthyEmbed) {
              setEngine('embed');
            } else {
              setEngine('hls');
            }
          } else if (!manualOverrideRef.current && hasAnyHlsStream) {
            if (animePrefAfter.engine !== 'embed' || anime.isAdult) {
              setEngine('hls');
            }
          }
        }
      )
      .catch(() => {
        if (!alive) return;
        setCommunityTracks([]);
        setSkipIntervals([]);
        if (!manualOverrideRef.current && !anime.isAdult) setEngine('embed');
      })
      .finally(() => {
        if (!alive) return;
        setSubLoading(false);
        setHlsResolving(false);
      });

    return () => {
      alive = false;
    };
  }, [
    anime.id,
    anime.idMal,
    anime.title,
    anime.format,
    anime.isAdult,
    ep,
    locale,
    streamRefreshNonce
  ]);

  // If user starts on Sub and toggles to Dub later without cached dubSources, try VidNest client dub fallback without wiping sub streams
  useEffect(() => {
    const epKey = `${anime.id}:${ep}`;
    if (
      audio !== 'dub' ||
      hlsResolving ||
      hlsDubSources.length > 0 ||
      hasEmbeddedDub ||
      triedDubFallbackRef.current === epKey
    ) {
      return;
    }
    triedDubFallbackRef.current = epKey;
    let alive = true;
    resolveClientFallbackStream({
      anilistId: anime.id,
      malId: anime.idMal,
      title: anime.title,
      ep,
      format: anime.format,
      preferredLang: locale,
      isAdult: anime.isAdult,
      needHls: true,
      needSub: false,
      needDub: true,
      needSubs: false,
      needSkips: false
    })
      .then((fb) => {
        if (!alive) return;
        if (fb.dubSources.length > 0) {
          const fallbackDubLangs = Array.from(
            new Set(
              fb.dubSources
                .flatMap(getAudioLanguageCodes)
                .filter((language) => language !== 'ja')
            )
          );
          const hasRequestedFallbackDub = fb.dubSources.some((source) =>
            sourceHasAudioLanguage(source, normalizeAudioLanguage(selectedDubLangRef.current))
          );
          setHlsDubSources(fb.dubSources);
          setHlsSourceIdx(0);
          setAudioAvailability((prev) =>
            prev
              ? {
                  ...prev,
                  dub: prev.dub || hasRequestedFallbackDub,
                  dubLangs: Array.from(new Set([...(prev.dubLangs || []), ...fallbackDubLangs])),
                  allDubInitials: Array.from(
                    new Set([...(prev.allDubInitials || []), ...fallbackDubLangs])
                  )
                }
              : {
                  sub: true,
                  dub: hasRequestedFallbackDub,
                  dubLangs: fallbackDubLangs,
                  officialDubLangs: [],
                  allDubInitials: fallbackDubLangs
                }
          );
        } else if (audioAvailability !== null && !audioAvailability.dub && !hasEmbeddedDubRef.current) {
          setDubFallbackNotice(true);
          setHlsPreset(3);
          setAutoSyncSubs(true);
          setAudio('sub');
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [
    audio,
    hlsResolving,
    hlsDubSources.length,
    hasEmbeddedDub,
    anime.id,
    anime.idMal,
    anime.title,
    anime.format,
    anime.isAdult,
    ep,
    locale,
    audioAvailability
  ]);

  // Embed loading timeout & auto-switch
  useEffect(() => {
    if (engine !== 'embed') {
      setLoading(false);
      return;
    }
    setLoading(true);
    iframeLoadedRef.current = false;
    playingRef.current = false;

    const timer = setTimeout(() => {
      setLoading(false);
      if (!auto || iframeLoadedRef.current || playingRef.current) return;
      const idx = availableServers.findIndex((s) => s.id === serverId);
      const next = availableServers[(idx + 1) % Math.max(1, availableServers.length)];
      if (next && next.id !== serverId) {
        setServerId(next.id);
      }
    }, 10000);

    return () => clearTimeout(timer);
  }, [engine, url, reloadNonce, auto, availableServers, serverId]);

  useEffect(() => {
    function onBlur() {
      if (document.activeElement === frameRef.current) {
        playingRef.current = true;
        setLoading(false);
      }
    }
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, []);

  // Listen to embed provider postMessage events
  useEffect(() => {
    function onMessage(e: MessageEvent) {
      let data: unknown = e.data;
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }
      if (!data || typeof data !== 'object') return;
      const d = data as {
        event?: string;
        type?: string;
        data?: { event?: string; currentTime?: number; duration?: number };
        currentTime?: number;
        duration?: number;
      };

      const evt = d.event || d.type || d.data?.event;
      if (
        evt === 'time' ||
        evt === 'play' ||
        evt === 'playing' ||
        evt === 'watching-log' ||
        evt === 'PLAYER_EVENT' ||
        evt === 'MEDIA_DATA'
      ) {
        playingRef.current = true;
        iframeLoadedRef.current = true;
        setLoading(false);

        const curTime = d.currentTime ?? d.data?.currentTime;
        const dur = d.duration ?? d.data?.duration;
        if (typeof curTime === 'number' || typeof dur === 'number') {
          saveContinue({
            id: anime.id,
            title: anime.title,
            cover: anime.cover,
            ep,
            time: curTime,
            duration: dur,
            updated: Date.now(),
            format: anime.format ?? null,
            year: anime.year ?? null,
            score: anime.score ?? null,
            totalEpisodes: unknownEpisodes ? null : total,
            epTitle: activeEpTitle || null
          });
        }
      }
      if ((evt === 'complete' || evt === 'ended') && autoNext) {
        setEp((e) => Math.min(maxEp, e + 1));
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [anime.id, anime.title, anime.cover, anime.format, anime.year, anime.score, ep, maxEp, total, unknownEpisodes, activeEpTitle, saveContinue, autoNext]);

  const go = useCallback((delta: number) => setEp((e) => Math.min(maxEp, Math.max(1, e + delta))), [maxEp]);

  const toggleFullscreen = useCallback(() => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const stageEl = (videoStageRef.current || shellRef.current) as (HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    }) | null;

    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      if (doc.exitFullscreen) doc.exitFullscreen().catch(() => {});
      else doc.webkitExitFullscreen?.();
    } else if (stageEl?.requestFullscreen) {
      stageEl.requestFullscreen().catch(() => {});
    } else if (stageEl?.webkitRequestFullscreen) {
      stageEl.webkitRequestFullscreen();
    }
  }, []);

  useEffect(() => {
    function onFsChange() {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    }
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  useEffect(() => {
    function closeAllModals() {
      setShowSettings(false);
      setShowServerMenu(false);
      setShowCastModal(false);
      setShowPartyModal(false);
      setShowDownloadModal(false);
      setEpMenuOpen(null);
      setLightsOff(false);
    }
    function onGamepadEp(e: Event) {
      const delta = (e as CustomEvent<number>).detail;
      if (delta === 1 || delta === -1) go(delta);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        closeAllModals();
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') {
        if (engine === 'hls' || offlineMode) {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('loft:hls-seek-delta', { detail: 15 }));
        }
      } else if (e.key === 'ArrowLeft') {
        if (engine === 'hls' || offlineMode) {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('loft:hls-seek-delta', { detail: -15 }));
        }
      } else if (e.key.toLowerCase() === 'n') go(1);
      else if (e.key.toLowerCase() === 'p') go(-1);
      else if (e.key.toLowerCase() === 'f') toggleFullscreen();
      else if (e.key.toLowerCase() === 'r') setReloadNonce((n) => n + 1);
      else if (e.key.toLowerCase() === 's' && !e.defaultPrevented && engine === 'embed' && !offlineMode) {
        setShowSettings((v) => !v);
      } else if (e.key.toLowerCase() === 'l') setLightsOff((v) => !v);
    }
    window.addEventListener('keydown', onKey);
    window.addEventListener('loft:escape', closeAllModals);
    window.addEventListener('loft:gamepad-ep', onGamepadEp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('loft:escape', closeAllModals);
      window.removeEventListener('loft:gamepad-ep', onGamepadEp);
    };
  }, [go, toggleFullscreen, engine, offlineMode]);

  function reload() {
    setReloadNonce((n) => n + 1);
    const f = frameRef.current;
    if (f && url) {
      f.src = 'about:blank';
      setTimeout(() => {
        if (frameRef.current) frameRef.current.src = url;
      }, 60);
    }
  }

  function isSafeExternalMediaUrl(raw: string): string | null {
    const cleaned = raw.trim();
    if (!cleaned) return null;
    if (cleaned.startsWith('/api/')) return cleaned;
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
      return null;
    } catch {
      return null;
    }
  }

  function applyDirectHlsUrl(e: React.FormEvent) {
    e.preventDefault();
    const safeUrl = isSafeExternalMediaUrl(customStreamInput);
    if (!safeUrl) {
      setCustomSourceError(t('customInvalidUrl'));
      return;
    }
    setCustomSourceError('');
    setOfflineMode(false);
    setCustomStreamUrl(safeUrl);
    if (engine !== 'hls') setEngine('hls');
  }

  function applyExternalAudioUrl(e: React.FormEvent) {
    e.preventDefault();
    const safeUrl = isSafeExternalMediaUrl(externalAudioInput);
    if (!safeUrl || safeUrl.startsWith('/api/')) {
      setCustomSourceError(t('customInvalidUrl'));
      return;
    }
    if (externalAudioBlobRef.current) {
      URL.revokeObjectURL(externalAudioBlobRef.current);
      externalAudioBlobRef.current = '';
    }
    setCustomSourceError('');
    setExternalAudioError(false);
    setExternalAudioUrl(safeUrl);
    try {
      const host = new URL(safeUrl).hostname.replace(/^www\./, '');
      setExternalAudioLabel(host.slice(0, 24));
    } catch {
      setExternalAudioLabel(t('customAudioActive'));
    }
    if (engine !== 'hls' && activeHlsUrl) setEngine('hls');
  }

  function handleExternalAudioUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (externalAudioBlobRef.current) {
      URL.revokeObjectURL(externalAudioBlobRef.current);
    }
    const blobUrl = URL.createObjectURL(file);
    externalAudioBlobRef.current = blobUrl;
    setCustomSourceError('');
    setExternalAudioError(false);
    setExternalAudioUrl(blobUrl);
    setExternalAudioLabel(file.name.replace(/\.[^.]+$/, '').slice(0, 24) || t('customAudioActive'));
    if (engine !== 'hls' && activeHlsUrl) setEngine('hls');
  }

  function clearExternalAudio() {
    if (externalAudioBlobRef.current) {
      URL.revokeObjectURL(externalAudioBlobRef.current);
      externalAudioBlobRef.current = '';
    }
    setExternalAudioUrl('');
    setExternalAudioLabel('');
    setExternalAudioOffset(0);
    setExternalAudioError(false);
    setCustomSourceError('');
  }

  useEffect(() => {
    return () => {
      if (externalAudioBlobRef.current) {
        URL.revokeObjectURL(externalAudioBlobRef.current);
        externalAudioBlobRef.current = '';
      }
    };
  }, []);

  function handleSubtitleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const vtt = convertClientSrtToVtt(String(reader.result || ''));
      const blob = new Blob([vtt], { type: 'text/vtt;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const label = file.name.replace(/\.(srt|vtt)$/i, '').slice(0, 26) || 'Custom Sub';
      setUploadedTracks((prev) => [{ url: blobUrl, label: `${label} (${locale.toUpperCase()})`, lang: locale, kind: 'subtitles' }, ...prev]);
      if (engine !== 'hls' && activeHlsUrl) {
        setEngine('hls');
      }
    };
    reader.readAsText(file);
  }

  function jumpToEpisode(e: React.FormEvent) {
    e.preventDefault();
    const num = Number(epJump.trim());
    if (Number.isInteger(num) && num >= 1 && num <= maxEp) {
      setEp(num);
      setEpJump('');
    }
  }

  const hasPrevEp = ep > 1;
  const hasNextEp = unknownEpisodes || ep < total;

  return (
    <div
      ref={shellRef}
      className="relative flex min-h-screen flex-col bg-bg text-text supports-[height:100svh]:min-h-[100svh]"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(60%_100%_at_50%_0%,rgb(var(--c-accent)/0.2),transparent)]" />

      {lightsOff && (
        <div
          onClick={() => setLightsOff(false)}
          aria-hidden="true"
          className="fixed inset-0 z-20 bg-black/92 transition-opacity"
        />
      )}

      {/* Refined Blue Loft Top Theater Bar */}
      <header
        className={`relative z-20 mx-auto flex w-full max-w-[1440px] items-center justify-between gap-3 border-b border-line/15 bg-bg/80 px-3 py-2.5 backdrop-blur-md transition-opacity md:px-6 ${
          lightsOff ? 'opacity-25 hover:opacity-100' : ''
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Link
            href={`/anime/${anime.id}`}
            className="grid h-10 w-10 flex-none place-items-center rounded-xl border border-line/20 bg-surface text-text transition-colors hover:border-accent-hi hover:bg-accent hover:text-white"
            aria-label={t('back')}
            title={t('viewAnimePage')}
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Link>

          <Link
            href={`/anime/${anime.id}`}
            className="hidden h-10 w-8 shrink-0 overflow-hidden rounded-lg border border-line/20 bg-card sm:block"
            title={t('viewAnimePage')}
          >
            <CoverImage
              src={anime.cover}
              animeId={anime.id}
              isAdult={Boolean(anime.isAdult)}
              alt=""
              fallbackTitle={anime.title}
              className="h-full w-full object-cover"
            />
          </Link>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Link
                href={`/anime/${anime.id}`}
                className="truncate text-sm font-bold text-text transition-colors hover:text-accent-hi md:text-base"
              >
                {anime.title}
              </Link>
              <ContentRatingBadge
                isAdult={anime.isAdult}
                genres={anime.genres}
                tags={anime.tags}
                locale={locale}
                size="xs"
              />
            </div>
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted tabular-nums">
              <span className="font-semibold text-accent-hi">
                {t('episode')} {ep}
                {!unknownEpisodes && total > 1 ? ` / ${total}` : ''}
              </span>
              {activeEpTitle && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="max-w-[260px] truncate text-text/85">{activeEpTitle}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>
                {offlineMode
                  ? tOff('offlineReady')
                  : engine === 'hls'
                    ? 'Theater HD'
                    : DEFAULT_SERVERS.find((s) => s.id === serverId)?.label}
              </span>
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Quick Audio Switch + Dubbed Initials in Top Bar */}
          <div className="hidden items-center gap-1.5 sm:inline-flex">
            {dubInitials.length > 0 && (
              <span
                title={t('dubLangsLabel')}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2 py-1 font-mono text-[10px] font-extrabold tracking-wider text-emerald-300"
              >
                DUB: {dubInitials.slice(0, 6).join(' · ')}
              </span>
            )}
            <div className="inline-flex overflow-hidden rounded-xl border border-line/20 bg-surface p-0.5">
              {(['sub', 'dub'] as const).map((a) => {
                const dubUnavailable = a === 'dub' && audioAvailability !== null && !hasAnyDub;
                return (
                  <button
                    key={a}
                    type="button"
                    title={dubUnavailable ? t('dubUnavailable') : undefined}
                    onClick={() => {
                      if (engine === 'hls') {
                        applyHlsPreset(a === 'dub' ? 2 : hlsPreset === 2 ? 3 : hlsPreset);
                      } else {
                        setDubFallbackNotice(false);
                        setAudio(a);
                        localStorage.setItem('loft_audio', a);
                      }
                    }}
                    disabled={dubUnavailable}
                    className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-3 py-1 text-xs font-bold uppercase transition-colors ${
                      audio === a
                        ? 'bg-accent text-white shadow-sm'
                        : dubUnavailable
                          ? 'text-muted/50 hover:text-muted'
                          : 'text-muted hover:text-text'
                    }`}
                  >
                    <span>
                      {a === 'dub' && audio === 'dub' && playableDubCodes.length > 0
                        ? `${t(a)} · ${activeDubCode}`
                        : t(a)}
                    </span>
                    {a === 'dub' && hasAnyDub && (
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowCastModal(true)}
            className="grid h-10 w-10 place-items-center rounded-xl border border-line/20 bg-surface text-text transition-colors hover:border-accent-hi hover:bg-raised"
            aria-label={t('castToTv')}
            title={t('castToTv')}
          >
            <Cast className="h-5 w-5 text-accent-hi" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setLightsOff((v) => !v)}
            className={`grid h-10 w-10 place-items-center rounded-xl border transition-colors ${
              lightsOff
                ? 'border-accent-hi bg-accent text-white'
                : 'border-line/20 bg-surface text-text hover:bg-raised'
            }`}
            aria-label={t('cinemaMode')}
            title={t('cinemaMode')}
            aria-pressed={lightsOff}
          >
            {lightsOff ? <LightbulbOff className="h-5 w-5" aria-hidden="true" /> : <Lightbulb className="h-5 w-5" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className="grid h-10 w-10 place-items-center rounded-xl border border-line/20 bg-surface text-text transition-colors hover:bg-raised"
            aria-label={t('settings')}
            aria-expanded={showSettings}
          >
            <Settings2 className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="grid h-10 w-10 place-items-center rounded-xl border border-line/20 bg-surface text-text transition-colors hover:bg-raised"
            aria-label={t('fullscreen')}
          >
            {isFullscreen ? (
              <Minimize className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Maximize className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Settings popover */}
      {showSettings && (
        <div className="absolute end-3 top-16 z-30 w-[min(360px,calc(100vw-24px))] rounded-2xl border border-line/25 bg-surface p-4 text-text shadow-2xl md:end-6">
          <div className="mb-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{t('autoSwitch')}</p>
              <p className="text-xs text-muted">{t('autoSwitchSub')}</p>
            </div>
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => {
                const next = e.target.checked;
                setAuto(next);
                localStorage.setItem('loft_auto_switch', next ? '1' : '0');
              }}
              className="relative h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full border border-line/25 bg-raised transition-colors checked:border-accent checked:bg-accent before:absolute before:left-0.5 before:top-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
            />
          </div>
          <div className="mb-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{t('autoNext')}</p>
              <p className="text-xs text-muted">{t('autoNextSub')}</p>
            </div>
            <input
              type="checkbox"
              checked={autoNext}
              onChange={(e) => {
                const next = e.target.checked;
                setAutoNext(next);
                localStorage.setItem('loft_autonext', next ? '1' : '0');
              }}
              className="relative h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full border border-line/25 bg-raised transition-colors checked:border-accent checked:bg-accent before:absolute before:left-0.5 before:top-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
            />
          </div>
          <div className="mb-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{t('autoSyncDub')}</p>
              <p className="text-xs text-muted">{t('autoSyncDubSub')}</p>
            </div>
            <input
              type="checkbox"
              checked={autoSyncDub}
              onChange={(e) => {
                const next = e.target.checked;
                setAutoSyncDub(next);
                localStorage.setItem('loft_auto_sync_dub', next ? '1' : '0');
              }}
              className="relative h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full border border-line/25 bg-raised transition-colors checked:border-accent checked:bg-accent before:absolute before:left-0.5 before:top-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
            />
          </div>
          <div className="mb-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{t('watchPartyToggle')}</p>
              <p className="text-xs text-muted">{t('watchPartyToggleSub')}</p>
            </div>
            <input
              type="checkbox"
              checked={watchPartyEnabled}
              onChange={(e) => {
                const next = e.target.checked;
                setWatchPartyEnabled(next);
                localStorage.setItem('loft_watch_party_enabled', next ? '1' : '0');
                if (!next) {
                  setPartyRoom('');
                  setPartyIsHost(false);
                }
              }}
              className="relative h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full border border-line/25 bg-raised transition-colors checked:border-accent checked:bg-accent before:absolute before:left-0.5 before:top-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
            />
          </div>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{t('subtitles')}</p>
              <p className="text-xs text-muted">{locale.toUpperCase()} · {preferredSubLang.toUpperCase()}</p>
            </div>
            <select
              value={preferredSubLang}
              onChange={(e) => {
                setPreferredSubLang(e.target.value);
                setAutoSyncSubs(false);
                localStorage.setItem('loft_auto_sync_subs', '0');
                localStorage.setItem('loft_pref_sub_lang', e.target.value);
              }}
              aria-label={t('subtitles')}
              className="loft-select min-h-[36px] rounded-lg border border-line/25 bg-card px-2.5 text-xs font-semibold text-text outline-none"
            >
              <option value="pt">Português (BR)</option>
              <option value="en">English</option>
              <option value="bn">বাংলা (Bengali)</option>
              <option value="hi">हिन्दी (Hindi)</option>
              <option value="es">Español</option>
              <option value="fr">Français</option>
              <option value="de">Deutsch</option>
              <option value="ja">日本語</option>
              <option value="ko">한국어</option>
              <option value="ru">Русский</option>
              <option value="zh">中文</option>
              <option value="ar">العربية</option>
            </select>
          </div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{t('servers')}</p>
          <div className="flex flex-wrap gap-1.5">
            {availableServers.map((s) => {
              const offline = serverHealth[s.id] === false;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setOfflineMode(false);
                    setEngine('embed');
                    localStorage.setItem('loft_player_engine', 'embed');
                    writeAnimePref(anime.id, { engine: 'embed', serverId: s.id });
                    setManualOverride(true);
                    setServerId(s.id);
                    setShowSettings(false);
                  }}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-semibold transition-colors ${
                    engine === 'embed' && serverId === s.id
                      ? 'bg-accent text-white'
                      : offline
                        ? 'bg-raised/40 text-muted/60 line-through hover:bg-raised'
                        : 'bg-raised text-text hover:bg-card'
                  }`}
                >
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-3.5 border-t border-line/15 pt-2.5 text-[11px] text-muted">{t('shortcuts')}</p>
        </div>
      )}

      {/* Theater Grid */}
      <div className="relative mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-5 px-2 pb-6 pt-3 md:px-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-3">
          {/* Stage: Offline Local Vault, Native HLS Theater Player (Default), or Clean Embed Fallback */}
          <div ref={videoStageRef} className={lightsOff ? 'relative z-30' : 'relative z-10'}>
            {offlineMode && offlinePlayable?.playUrl ? (
              <HlsVideoPlayer
                src={offlinePlayable.playUrl}
                forceHls={offlinePlayable.isHls}
                poster={anime.cover}
                backdropArt={episodeMeta[ep]?.thumbnail || anime.banner || undefined}
                mediaTitle={anime.title}
                episodeLabel={`EP ${String(ep).padStart(2, '0')}${episodeMeta[ep]?.title ? ` · ${episodeMeta[ep].title}` : ''}`}
                previewFallback={episodeMeta[ep]?.thumbnail || anime.banner || anime.cover}
                tracks={combinedTracks}
                skipIntervals={skipIntervals}
                aniSkipMode={aniSkipMode}
                defaultQuality={hlsQuality}
                defaultSpeed={hlsSpeed}
                initialTime={effectiveResumeTime}
                preferredLang={preferredSubLang}
                autoSyncSubs={autoSyncSubs}
                autoSyncDub={autoSyncDub}
                forcedAudioLang={forcedAudioLang}
                isCleanRawStream={isCleanRawStream}
                autoNext={autoNext}
                hasPrevEp={hasPrevEp}
                hasNextEp={hasNextEp}
                nextEpNumber={ep + 1}
                onPrevEp={() => go(-1)}
                onNextEp={() => go(1)}
                onNearEnd={handleAutoSyncNearEnd}
                onAudioTracksChange={(trs, activeId) => {
                  setEmbeddedAudioTracks(trs);
                  setActiveEmbeddedAudioId(activeId);
                }}
                onSelectSubLang={(lang) => {
                  setPreferredSubLang(lang);
                  localStorage.setItem('loft_pref_sub_lang', lang);
                  writeAnimePref(anime.id, { subLang: lang });
                }}
                onProgress={(time, dur) => {
                  liveTimeRef.current = { ep, time };
                  saveContinue({
                    id: anime.id,
                    title: anime.title,
                    cover: anime.cover,
                    ep,
                    time,
                    duration: dur,
                    updated: Date.now(),
                    format: anime.format ?? null,
                    year: anime.year ?? null,
                    score: anime.score ?? null,
                    totalEpisodes: unknownEpisodes ? null : total,
                    epTitle: activeEpTitle || null
                  });
                }}
                onPlaybackSync={pushPlaybackToParty}
                dubInitials={dubInitials}
                sceneBookmarks={sceneBookmarks}
                onQuickBookmark={(sec) => addSceneBookmark(sec)}
                onRequestCast={handleRequestCast}
                labels={{
                  quality: t('quality'),
                  speed: t('speed'),
                  auto: t('auto'),
                  subtitles: t('subtitles'),
                  subtitlesOff: t('subtitlesOff'),
                  subSize: t('subSize'),
                  subSigns: t('subSignsToggle'),
                  subSync: t('subSync'),
                  subDual: t('subDual'),
                  subDualOff: t('subDualOff'),
                  downloadSub: t('downloadVtt'),
                  nightMode: t('nightMode'),
                  audioBoost: t('audioBoost'),
                  picturePreset: t('picturePreset'),
                  fitMode: t('fitMode'),
                  sleepTimer: t('sleepTimer'),
                  loopScene: t('loopScene'),
                  postCredits: t('postCredits'),
                  skipToPostCredits: t('skipToPostCredits'),
                  skipIntro: t('skipIntro'),
                  skipIntroFallback: t('skipIntroFallback'),
                  skipOutro: t('skipOutro'),
                  subPosTop: t('subPosTop'),
                  subPosBottom: t('subPosBottom'),
                  audioTrack: t('audioTrack'),
                  prevEp: t('prev'),
                  nextEp: t('next'),
                  upNext: t('upNext'),
                  watchNow: t('watchNowBtn'),
                  cancel: tOff('cancelDownload'),
                  volume: t('volume'),
                  cast: t('castToTv'),
                  pip: t('pip'),
                  fullscreen: t('fullscreen'),
                  streamError: t('hlsError'),
                  touchLock: t('touchLock'),
                  touchUnlockHint: t('touchUnlockHint'),
                  bookmarkScene: t('bookmarkScene'),
                  nextEpCountdown: t('nextEpCountdown')
                }}
                onEnded={() => {
                  if (autoNext) setEp((e) => Math.min(maxEp, e + 1));
                }}
              />
            ) : engine === 'hls' ? (
              activeHlsUrl ? (
                <HlsVideoPlayer
                  animeId={anime.id}
                  src={activeHlsUrl}
                  forceHls={
                    customStreamUrl
                      ? /\.m3u8(\?|#|$)/i.test(customStreamUrl)
                      : activeHlsMeta?.isM3U8 !== false
                  }
                  externalAudioUrl={externalAudioUrl || undefined}
                  externalAudioOffset={externalAudioOffset}
                  onExternalAudioError={setExternalAudioError}
                  poster={anime.cover}
                  backdropArt={episodeMeta[ep]?.thumbnail || anime.banner || undefined}
                  mediaTitle={anime.title}
                  episodeLabel={`EP ${String(ep).padStart(2, '0')}${episodeMeta[ep]?.title ? ` · ${episodeMeta[ep].title}` : ''}`}
                  previewFallback={episodeMeta[ep]?.thumbnail || anime.banner || anime.cover}
                  tracks={combinedTracks}
                  skipIntervals={skipIntervals}
                  aniSkipMode={aniSkipMode}
                  defaultQuality={hlsQuality}
                  defaultSpeed={hlsSpeed}
                  initialTime={effectiveResumeTime}
                  preferredLang={preferredSubLang}
                  autoSyncSubs={autoSyncSubs}
                  autoSyncDub={autoSyncDub}
                  forcedAudioLang={forcedAudioLang}
                  isCleanRawStream={isCleanRawStream}
                  strictPreferredLang={false}
                  autoNext={autoNext}
                  hasPrevEp={hasPrevEp}
                  hasNextEp={hasNextEp}
                  nextEpNumber={ep + 1}
                  onPrevEp={() => go(-1)}
                  onNextEp={() => go(1)}
                  onNearEnd={handleAutoSyncNearEnd}
                  onStreamError={handleHlsStreamError}
                  onPlaybackSync={pushPlaybackToParty}
                  dubInitials={dubInitials}
                  mp4QualityOptions={mp4QualityOptions}
                  onSelectMp4Quality={(selectedUrl) => {
                    const curTime = videoStageRef.current?.querySelector('video')?.currentTime;
                    if (typeof curTime === 'number' && Number.isFinite(curTime) && curTime > 1) {
                      liveTimeRef.current = { ep, time: curTime };
                    }
                    const idx = activePresetPool.findIndex((s) => s.url === selectedUrl);
                    if (idx >= 0) setHlsSourceIdx(idx);
                  }}
                  onRequestCast={handleRequestCast}
                  onAudioTracksChange={(trs, activeId) => {
                    setEmbeddedAudioTracks(trs);
                    setActiveEmbeddedAudioId(activeId);
                  }}
                  onSelectSubLang={(lang) => {
                    setPreferredSubLang(lang);
                    localStorage.setItem('loft_pref_sub_lang', lang);
                    writeAnimePref(anime.id, { subLang: lang });
                  }}
                  sceneBookmarks={sceneBookmarks}
                  onQuickBookmark={(sec) => addSceneBookmark(sec)}
                  labels={{
                    quality: t('quality'),
                    speed: t('speed'),
                    auto: t('auto'),
                    subtitles: t('subtitles'),
                    subtitlesOff: t('subtitlesOff'),
                    subSize: t('subSize'),
                    subSigns: t('subSignsToggle'),
                    subSync: t('subSync'),
                    subDual: t('subDual'),
                    subDualOff: t('subDualOff'),
                    downloadSub: t('downloadVtt'),
                    nightMode: t('nightMode'),
                    audioBoost: t('audioBoost'),
                    picturePreset: t('picturePreset'),
                    fitMode: t('fitMode'),
                    sleepTimer: t('sleepTimer'),
                    loopScene: t('loopScene'),
                    postCredits: t('postCredits'),
                    skipToPostCredits: t('skipToPostCredits'),
                    skipIntro: t('skipIntro'),
                    skipIntroFallback: t('skipIntroFallback'),
                    skipOutro: t('skipOutro'),
                    subPosTop: t('subPosTop'),
                    subPosBottom: t('subPosBottom'),
                    audioTrack: t('audioTrack'),
                    prevEp: t('prev'),
                    nextEp: t('next'),
                    upNext: t('upNext'),
                    watchNow: t('watchNowBtn'),
                    cancel: tOff('cancelDownload'),
                    volume: t('volume'),
                    cast: t('castToTv'),
                    pip: t('pip'),
                    fullscreen: t('fullscreen'),
                    streamError: t('hlsError'),
                    touchLock: t('touchLock'),
                    touchUnlockHint: t('touchUnlockHint'),
                    bookmarkScene: t('bookmarkScene'),
                    nextEpCountdown: t('nextEpCountdown')
                  }}
                  onProgress={(time, dur) => {
                    liveTimeRef.current = { ep, time };
                    saveContinue({
                      id: anime.id,
                      title: anime.title,
                      cover: anime.cover,
                      ep,
                      time,
                      duration: dur,
                      updated: Date.now(),
                      format: anime.format ?? null,
                      year: anime.year ?? null,
                      score: anime.score ?? null,
                      totalEpisodes: unknownEpisodes ? null : total,
                      epTitle: activeEpTitle || null
                    });
                    if (hasNextEp && dur > 60 && (time / dur >= 0.72 || dur - time <= 180)) {
                      const customEndpoint = (localStorage.getItem('loft_hls_api') || '').trim();
                      const customHentaiEndpoint = anime.isAdult ? (localStorage.getItem('loft_hentai_api') || '').trim() : '';
                      const storedDubPref = (localStorage.getItem('loft_pref_dub_lang') || '').trim().toLowerCase();
                      const resolvedDubLang =
                        storedDubPref && storedDubPref !== 'auto' && storedDubPref !== 'ja' ? storedDubPref : locale;
                      const p = new URLSearchParams({
                        audio,
                        lang: locale,
                        dubLang: resolvedDubLang,
                        title: anime.title,
                        mode: 'all'
                      });
                      if (anime.format) p.set('format', anime.format);
                      if (customEndpoint) p.set('endpoint', customEndpoint);
                      if (customHentaiEndpoint) p.set('hentaiEndpoint', customHentaiEndpoint);
                      const nextReqUrl = `/api/v1/stream/${anime.id}/${ep + 1}?${p.toString()}`;
                      if (!prefetchedNextRef.current.has(nextReqUrl)) {
                        const promise = fetch(nextReqUrl)
                          .then((r) => (r.ok ? r.json() : null))
                          .then((nextData) => {
                            const tracks = [
                              ...(Array.isArray(nextData?.hls?.tracks) ? nextData.hls.tracks : []),
                              ...(Array.isArray(nextData?.subtitles) ? nextData.subtitles : [])
                            ] as HlsSubtitleTrack[];
                            const rx = getLangRegex(preferredSubLang);
                            const prefTr = tracks.find((tr) => rx.test(tr.label) || (tr.lang ? rx.test(tr.lang) : false));
                            if (prefTr?.url) fetch(prefTr.url).catch(() => {});
                            return nextData as Record<string, unknown> | null;
                          })
                          .catch(() => null);
                        prefetchedNextRef.current.set(nextReqUrl, promise);
                      }
                    }
                  }}
                  onEnded={() => {
                    if (autoNext) setEp((e) => Math.min(maxEp, e + 1));
                  }}
                />
              ) : (
                <div
                  className={`flex aspect-video w-full flex-col items-center justify-center gap-4 rounded-2xl border p-5 text-center shadow-2xl sm:p-7 ${
                    anime.isAdult
                      ? 'border-red-500/30 bg-gradient-to-b from-red-950/30 via-surface/95 to-surface'
                      : 'border-line/20 bg-surface/95'
                  }`}
                >
                  <TvMinimalPlay
                    className={`h-10 w-10 ${anime.isAdult ? 'text-red-400' : 'text-accent-hi'}`}
                    aria-hidden="true"
                  />
                  <div className="max-w-lg space-y-1.5">
                    <h2 className="text-base font-bold text-text sm:text-lg">
                      {anime.isAdult ? t('adultTitle') : t('hlsTitle')}
                    </h2>
                    <p className="text-xs leading-relaxed text-muted sm:text-sm">
                      {hlsResolving ? t('loading') : anime.isAdult ? t('adultSub') : t('hlsSub')}
                    </p>
                  </div>
                  {!hlsResolving && (
                    <>
                      {anime.isAdult ? (
                        <div className="flex w-full max-w-xl flex-wrap items-center justify-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setStreamRefreshNonce((n) => n + 1)}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-accent-hi"
                          >
                            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t('reload')}</span>
                          </button>
                          {ADULT_EXTERNAL_SOURCES.map((src) => (
                            <a
                              key={src.id}
                              href={src.buildUrl(anime.title)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-500/35 bg-red-500/12 px-3.5 py-2 text-xs font-semibold text-red-500 transition-colors hover:bg-red-600 hover:text-white"
                            >
                              <span>{src.label}</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                      ) : (
                        <form onSubmit={applyDirectHlsUrl} className="flex w-full max-w-md gap-2">
                          <input
                            value={customStreamInput}
                            onChange={(e) => setCustomStreamInput(e.target.value)}
                            placeholder="https://.../master.m3u8"
                            className="min-h-[44px] flex-1 rounded-xl border border-line/25 bg-card px-3 text-xs text-text outline-none focus-visible:border-accent-hi"
                          />
                          <button
                            type="submit"
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hi"
                          >
                            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                            {t('hlsLoad')}
                          </button>
                        </form>
                      )}

                      {anime.isAdult && showManualHlsForm && (
                        <form onSubmit={applyDirectHlsUrl} className="flex w-full max-w-md gap-2 pt-1">
                          <input
                            value={customStreamInput}
                            onChange={(e) => setCustomStreamInput(e.target.value)}
                            placeholder="https://.../master.m3u8"
                            className="min-h-[44px] flex-1 rounded-xl border border-line/25 bg-card px-3 text-xs text-text outline-none focus-visible:border-accent-hi"
                          />
                          <button
                            type="submit"
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hi"
                          >
                            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                            {t('hlsLoad')}
                          </button>
                        </form>
                      )}

                      <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
                        {anime.isAdult && (
                          <a
                            href={`/api/v1/hentai?id=${anime.id}&ep=${ep}&audio=${audio}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-red-500 underline-offset-2 hover:underline"
                          >
                            <span>{t('adultApiOpen')}</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                        {anime.isAdult && (
                          <button
                            type="button"
                            onClick={() => setShowManualHlsForm((v) => !v)}
                            className="min-h-[36px] text-xs font-medium text-muted underline-offset-2 hover:text-text hover:underline"
                          >
                            .m3u8 / .mp4
                          </button>
                        )}
                        {(!anime.isAdult || Object.values(serverHealth).some(Boolean)) && (
                          <button
                            type="button"
                            onClick={() => {
                              setManualOverride(true);
                              setEngine('embed');
                            }}
                            className="min-h-[36px] text-xs font-semibold text-accent-hi underline-offset-2 hover:underline"
                          >
                            {t('useEmbed')}
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )
            ) : (
              <div
                onDoubleClick={toggleFullscreen}
                className="group relative aspect-video w-full overflow-hidden rounded-2xl border border-text/[0.1] bg-black shadow-[0_18px_48px_rgba(0,0,0,0.5)]"
              >
                {url ? (
                  <iframe
                    key={`${url}-${reloadNonce}`}
                    ref={frameRef}
                    src={url}
                    title={t('videoPlayer')}
                    allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                    referrerPolicy="origin"
                    onLoad={() => {
                      iframeLoadedRef.current = true;
                      setLoading(false);
                    }}
                    className="absolute inset-0 h-full w-full border-0"
                  />
                ) : (
                  <div className="grid h-full place-items-center text-muted">{t('noSource')}</div>
                )}

                {loading && (
                  <div className="pointer-events-none absolute inset-0 grid place-items-center bg-bg/85 backdrop-blur-sm">
                    <div className="flex flex-col items-center gap-3">
                      <div className="h-9 w-9 animate-spin rounded-full border-2 border-line/25 border-t-accent-hi" />
                      <span className="text-sm text-text/85">{t('loading')}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {dubFallbackNotice && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-amber-500">
              <span>{t('dubUnavailable')}</span>
              <button
                type="button"
                onClick={() => setDubFallbackNotice(false)}
                aria-label="Dismiss"
                className="text-amber-500/75 hover:text-amber-500"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {!subNoticeDismissed &&
            !subLoading &&
            engine === 'hls' &&
            autoSyncSubs &&
            !combinedTracks.some((tr) => {
              const rx = getLangRegex(preferredSubLang);
              return rx.test(tr.label) || (tr.lang ? rx.test(tr.lang) : false);
            }) && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2 text-xs font-medium text-sky-500">
                <span>{t('subLangUnavailable', { lang: preferredSubLang.toUpperCase() })}</span>
                <button
                  type="button"
                  onClick={() => setSubNoticeDismissed(true)}
                  aria-label="Dismiss"
                  className="text-sky-500/75 hover:text-sky-500"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

          {/* Calm, Uncluttered Primary Theater Dock (overflow-visible so Server Switcher never clips) */}
          <div className="relative z-30 divide-y divide-text/[0.08] rounded-2xl border border-text/[0.08] bg-surface/95 shadow-[0_12px_32px_rgba(0,0,0,0.22)]">
            <div className="flex flex-col gap-2.5 rounded-2xl px-3 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-4">
              {/* Cohesive Segmented Episode Transport Control */}
              <div className="inline-flex w-full items-center justify-between overflow-hidden rounded-xl border border-text/[0.1] bg-card sm:w-auto sm:justify-start">
                <button
                  type="button"
                  onClick={() => go(-1)}
                  disabled={!hasPrevEp}
                  className="inline-flex min-h-[40px] items-center gap-1 border-e border-line/15 px-3 py-1.5 text-xs font-semibold text-text transition-colors hover:bg-raised disabled:pointer-events-none disabled:opacity-35 sm:px-3.5 sm:text-sm"
                >
                  <ChevronLeft className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                  <span>{t('prev')}</span>
                </button>

                {unknownEpisodes ? (
                  <input
                    type="number"
                    min={1}
                    value={ep}
                    onChange={(e) => setEp(Math.min(maxEp, Math.max(1, Number(e.target.value) || 1)))}
                    className="min-h-[40px] w-20 flex-1 border-e border-line/15 bg-transparent px-3 py-1.5 text-center font-mono text-sm font-bold tabular-nums text-accent-hi outline-none sm:flex-none"
                    aria-label={t('episode')}
                  />
                ) : (
                  <select
                    value={ep}
                    onChange={(e) => setEp(Number(e.target.value))}
                    aria-label={t('episode')}
                    className="loft-select min-h-[40px] flex-1 cursor-pointer border-e border-line/15 bg-transparent py-1.5 ps-3.5 text-xs font-bold tabular-nums text-text outline-none transition-colors hover:bg-raised sm:flex-none sm:text-sm"
                  >
                    {Array.from({ length: total }, (_, i) => (
                      <option key={i + 1} value={i + 1} className="bg-surface text-text">
                        {t('episode')} {i + 1}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => go(1)}
                  disabled={!hasNextEp}
                  className="inline-flex min-h-[40px] items-center gap-1 bg-accent px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-accent-hi disabled:pointer-events-none disabled:opacity-40 sm:px-4 sm:text-sm"
                >
                  <span>{t('next')}</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Clean Compact Primary Action Pills */}
              <div className="flex flex-wrap items-center gap-2">
                {activeOpInterval && engine === 'hls' && (
                  <button
                    type="button"
                    onClick={() =>
                      window.dispatchEvent(new CustomEvent('loft:hls-seek', { detail: activeOpInterval.endTime }))
                    }
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-accent-hi/40 bg-accent/15 px-3 py-1.5 text-xs font-semibold tabular-nums text-text transition-colors hover:bg-accent hover:text-white"
                  >
                    <FastForward className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                    <span>{t('skipIntro')}</span>
                  </button>
                )}

                <div ref={serverMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setShowServerMenu((v) => !v)}
                    aria-expanded={showServerMenu}
                    aria-haspopup="menu"
                  className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold text-text transition-colors ${
                    showServerMenu
                      ? 'border-accent-hi bg-raised ring-1 ring-accent-hi/50'
                      : 'border-line/20 bg-card hover:border-accent-hi/50 hover:bg-raised'
                  }`}
                >
                  <Server className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                  <span>
                    {offlineMode
                      ? tOff('offlineReady')
                      : engine === 'hls'
                        ? `HLS ${hlsPreset}`
                        : DEFAULT_SERVERS.find((s) => s.id === serverId)?.label || t('servers')}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-muted transition-transform ${showServerMenu ? 'rotate-180 text-accent-hi' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                {showServerMenu && (
                  <div
                    role="menu"
                    className="absolute bottom-full start-0 z-50 mb-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-text/[0.12] bg-surface p-2 shadow-[0_18px_44px_rgba(0,0,0,0.48)]"
                  >
                    <p className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold text-accent-hi">
                      <span>HLS HD</span>
                      <span className="font-mono text-[10px] font-semibold text-muted">720p–1080p</span>
                    </p>
                    <div className="space-y-1">
                      {(
                        [
                          { id: 1 as const, badge: 'JP', label: t('hlsRawClean') },
                          {
                            id: 2 as const,
                            badge: 'DUB',
                            label:
                              playableDubCodes.length > 0
                                ? `${t('hlsLocaleDub')} (${playableDubCodes.join(' · ')})`
                                : hasAnyDub && dubInitials.length > 0
                                  ? `${t('hlsLocaleDub')} (${dubInitials.slice(0, 6).join(' · ')})`
                                  : t('hlsLocaleDub')
                          },
                          { id: 3 as const, badge: 'SUB', label: t('hlsRaw1') }
                        ]
                      ).map((preset) => {
                        const active = !offlineMode && engine === 'hls' && hlsPreset === preset.id && !customStreamUrl;
                        const dubDisabled = preset.id === 2 && audioAvailability !== null && !hasAnyDub;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            disabled={dubDisabled}
                            onClick={() => {
                              applyHlsPreset(preset.id);
                              setShowServerMenu(false);
                            }}
                            className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                              active
                                ? 'border-accent-hi/70 bg-accent text-white shadow-[0_6px_18px_rgb(var(--c-accent)/0.35)]'
                                : dubDisabled
                                  ? 'border-transparent text-muted/50'
                                  : 'border-transparent text-text hover:border-line/20 hover:bg-raised'
                            }`}
                          >
                            <span className="inline-flex min-w-0 items-center gap-2 text-start">
                              <span
                                className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                  active ? 'bg-white/20 text-white' : 'bg-raised text-accent-hi'
                                }`}
                              >
                                {preset.badge}
                              </span>
                              <span className="truncate">{preset.label}</span>
                            </span>
                            {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </div>
                    <div className="my-1.5 h-px bg-text/[0.08]" />
                    <p className="px-2.5 py-1 text-[11px] font-semibold text-muted">
                      {t('servers')} (Embed)
                    </p>
                    <div className="max-h-52 space-y-0.5 overflow-y-auto">
                      {availableServers.map((s) => {
                        const active = engine === 'embed' && serverId === s.id;
                        const offline = serverHealth[s.id] === false;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setOfflineMode(false);
                              setEngine('embed');
                              localStorage.setItem('loft_player_engine', 'embed');
                              writeAnimePref(anime.id, { engine: 'embed', serverId: s.id });
                              setManualOverride(true);
                              setServerId(s.id);
                              setShowServerMenu(false);
                            }}
                            className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                              active
                                ? 'bg-accent text-white shadow-sm'
                                : offline
                                  ? 'text-muted/50 hover:bg-raised'
                                  : 'text-text hover:bg-raised'
                            }`}
                          >
                            <span>{s.label}</span>
                            <span className={`text-[10px] font-bold ${active ? 'text-white/90' : offline ? 'text-red-400/70' : 'text-emerald-400'}`}>
                              {active ? '✓' : offline ? 'Offline' : 'Online'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Audio & 12-Language Subtitle Drawer Toggle */}
              <button
                type="button"
                onClick={() => setDockPanel((cur) => (cur === 'tracks' ? 'none' : 'tracks'))}
                aria-expanded={dockPanel === 'tracks'}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  dockPanel === 'tracks'
                    ? 'border-accent-hi bg-accent text-white shadow-sm'
                    : 'border-line/20 bg-card text-text hover:border-accent-hi/50 hover:bg-raised'
                }`}
              >
                <Captions className={`h-3.5 w-3.5 ${dockPanel === 'tracks' ? 'text-white' : 'text-accent-hi'}`} aria-hidden="true" />
                <span>
                  {audio === 'dub' ? `DUB (${activeDubCode})` : 'JA'} ·{' '}
                  {autoSyncSubs ? preferredSubLang.toUpperCase() : t('subtitlesOff')}
                </span>
              </button>

              {/* Extra Tools Drawer Toggle (My List Status, Offline Download, Watch Party, Embed Actions) */}
              <button
                type="button"
                onClick={() => setDockPanel((cur) => (cur === 'more' ? 'none' : 'more'))}
                aria-expanded={dockPanel === 'more'}
                aria-label={t('moreTools')}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  dockPanel === 'more'
                    ? 'border-accent-hi bg-accent text-white shadow-sm'
                    : 'border-line/20 bg-card text-text hover:border-accent-hi/50 hover:bg-raised'
                }`}
              >
                <MoreVertical className={`h-3.5 w-3.5 ${dockPanel === 'more' ? 'text-white' : 'text-accent-hi'}`} aria-hidden="true" />
                <span>{t('moreTools')}</span>
              </button>

                {offlinePlayable?.playUrl && (
                  <button
                    type="button"
                    onClick={() => setOfflineMode((v) => !v)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                      offlineMode
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/30'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tOff('offlineReady')}</span>
                  </button>
                )}

                {partyRoom && (
                  <button
                    type="button"
                    onClick={() => setShowPartyModal(true)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold text-white ${
                      partyStatus && !partyStatus.hostActive && !partyIsHost
                        ? 'border-amber-400 bg-amber-600'
                        : 'border-emerald-400 bg-emerald-600'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="font-mono">{partyRoom}</span>
                    {typeof partyStatus?.participantCount === 'number' && partyStatus.participantCount > 0 && (
                      <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums">
                        {partyStatus.participantCount}
                      </span>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Expandable Panel 1: Audio Track Switcher, 12-Language Subtitles & Upload */}
            {dockPanel === 'tracks' && (
              <div className="space-y-3 rounded-b-2xl bg-card/45 px-3 py-3 text-xs sm:px-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-text/90">
                      <AudioLines className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                      <span>{t('audioTrack')}:</span>
                    </span>
                    <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-line/20 bg-surface p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (engine === 'hls') applyHlsPreset(hlsPreset === 2 ? 3 : hlsPreset);
                          else {
                            setAudio('sub');
                            localStorage.setItem('loft_audio', 'sub');
                            writeAnimePref(anime.id, { audio: 'sub', hlsPreset: 3 });
                          }
                        }}
                        className={`min-h-[32px] rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          audio === 'sub' ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-text'
                        }`}
                      >
                        日本語 (Original)
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(audioAvailability && !hasAnyDub)}
                        onClick={() => {
                          if (engine === 'hls') applyHlsPreset(2);
                          else {
                            setAudio('dub');
                            localStorage.setItem('loft_audio', 'dub');
                            writeAnimePref(anime.id, { audio: 'dub', hlsPreset: 2 });
                          }
                        }}
                        title={audioAvailability && !hasAnyDub ? t('dubUnavailable') : undefined}
                        className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          audio === 'dub'
                            ? 'bg-accent text-white shadow-sm'
                            : audioAvailability && !hasAnyDub
                              ? 'text-muted/45 hover:text-muted'
                              : 'text-muted hover:text-text'
                        }`}
                      >
                        <span>
                          {playableDubCodes.length
                            ? `Dub · ${playableDubCodes.slice(0, 6).join(' · ')}`
                            : 'Dub'}
                        </span>
                        {hasAnyDub && (
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    {dubInitials.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        {dubInitials.map((code) => {
                          const isStreamVerified = playableDubCodes.includes(code);
                          const isActiveLang = audio === 'dub' && activeDubCode === code;
                          if (!isStreamVerified) {
                            return (
                              <span
                                key={code}
                                title={`${t('dubLangsLabel')}: ${code} (${locale === 'pt' ? 'sem mirror HLS ativo agora' : 'no active HLS mirror'})`}
                                className="rounded-lg border border-line/15 bg-surface/40 px-2 py-1 font-mono text-[10px] font-bold text-muted/55"
                              >
                                {code}
                              </span>
                            );
                          }
                          return (
                            <button
                              key={code}
                              type="button"
                              onClick={() => selectDubLanguage(code)}
                              aria-pressed={isActiveLang}
                              title={`${t('audioTrack')}: Dub ${code}`}
                              className={`inline-flex min-h-[28px] items-center gap-1 rounded-lg border px-2.5 py-0.5 font-mono text-[11px] font-extrabold transition-colors ${
                                isActiveLang
                                  ? 'border-accent-hi bg-accent text-white shadow-sm'
                                  : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/30'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isActiveLang ? 'bg-white' : 'bg-emerald-400'
                                }`}
                                aria-hidden="true"
                              />
                              <span>{code}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {embeddedAudioTracks.length > 1 && (
                      <select
                        value={activeEmbeddedAudioId}
                        aria-label={t('audioTrack')}
                        onChange={(e) => {
                          const trackId = Number(e.target.value);
                          setActiveEmbeddedAudioId(trackId);
                          window.dispatchEvent(new CustomEvent('loft:hls-select-audio', { detail: { trackId } }));
                        }}
                        className="loft-select min-h-[34px] rounded-xl border border-line/20 bg-surface py-1 ps-2.5 text-[11px] font-semibold text-text outline-none"
                      >
                        {embeddedAudioTracks.map((tr) => (
                          <option key={tr.id} value={tr.id} className="bg-surface text-text">
                            {tr.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Subtitle Font Size Quick Selector */}
                    <div className="inline-flex items-center gap-1 rounded-xl border border-line/20 bg-surface p-0.5">
                      <span className="px-2 text-[10px] font-bold uppercase tracking-wider text-muted">
                        {t('subSize')}
                      </span>
                      {(['sm', 'md', 'lg', 'xl'] as const).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => {
                            setSubSize(sz);
                            localStorage.setItem('loft_sub_size', sz);
                            window.dispatchEvent(new CustomEvent('loft:sub-size', { detail: sz }));
                          }}
                          className={`min-h-[28px] rounded-lg px-2 font-mono text-[11px] font-bold uppercase transition-colors ${
                            subSize === sz ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-text'
                          }`}
                        >
                          {sz.toUpperCase()}
                        </button>
                      ))}
                    </div>

                    {showExternalSourceTrigger && (
                      <button
                        type="button"
                        onClick={() => setShowExternalSourcePanel((v) => !v)}
                        aria-expanded={showExternalSourcePanel}
                        className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-3 py-1 font-semibold transition-colors ${
                          customStreamUrl || externalAudioUrl || showExternalSourcePanel
                            ? 'border-accent-hi/60 bg-accent/20 text-accent-hi'
                            : 'border-line/20 bg-surface text-text hover:bg-raised'
                        }`}
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('customAudioBtn')}</span>
                      </button>
                    )}

                    <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-3 py-1 font-semibold text-text transition-colors hover:bg-raised">
                      <Upload className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                      <span>{t('uploadSub')}</span>
                      <input type="file" accept=".srt,.vtt,text/vtt" onChange={handleSubtitleUpload} className="sr-only" />
                    </label>
                  </div>
                </div>

                {/* Contextual External Video URL / Audio Track Panel (only when user language dub is missing or active) */}
                {showExternalSourceTrigger && (showExternalSourcePanel || customStreamUrl || externalAudioUrl) && (
                  <div className="space-y-2.5 rounded-xl border border-line/20 bg-surface/80 p-3">
                    {missingUserDubLang && !customStreamUrl && !externalAudioUrl && (
                      <p className="text-[11px] leading-relaxed text-muted">{t('customAudioHint')}</p>
                    )}

                    {(customStreamUrl || externalAudioUrl) && (
                      <div className="flex flex-wrap items-center gap-2">
                        {customStreamUrl && (
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-accent-hi/40 bg-accent/15 px-2.5 py-1 text-[11px] font-semibold text-text">
                            <span>{t('customVideoActive')}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setCustomStreamUrl('');
                                setCustomSourceError('');
                              }}
                              aria-label={t('customClear')}
                              className="text-muted hover:text-text"
                            >
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </span>
                        )}
                        {externalAudioUrl && (
                          <div className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200">
                            <span>
                              {t('customAudioActive')}: {externalAudioLabel}
                            </span>
                            <span className="text-muted">|</span>
                            <span className="text-[10px] text-muted">{t('customAudioSync')}</span>
                            <button
                              type="button"
                              onClick={() => setExternalAudioOffset((o) => Math.round((o - 0.5) * 10) / 10)}
                              className="rounded border border-line/20 bg-surface px-1.5 py-0.5 font-mono text-[10px] text-text hover:bg-raised"
                            >
                              −0.5s
                            </button>
                            <span className="min-w-[34px] text-center font-mono text-[10px] text-text">
                              {externalAudioOffset > 0 ? `+${externalAudioOffset.toFixed(1)}` : externalAudioOffset.toFixed(1)}s
                            </span>
                            <button
                              type="button"
                              onClick={() => setExternalAudioOffset((o) => Math.round((o + 0.5) * 10) / 10)}
                              className="rounded border border-line/20 bg-surface px-1.5 py-0.5 font-mono text-[10px] text-text hover:bg-raised"
                            >
                              +0.5s
                            </button>
                            <button
                              type="button"
                              onClick={clearExternalAudio}
                              aria-label={t('customClear')}
                              className="ms-1 text-muted hover:text-text"
                            >
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {showExternalSourcePanel && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <form onSubmit={applyDirectHlsUrl} className="flex items-center gap-1.5">
                          <input
                            type="url"
                            value={customStreamInput}
                            onChange={(e) => setCustomStreamInput(e.target.value)}
                            placeholder={t('customVideoPlaceholder')}
                            className="min-h-[34px] min-w-0 flex-1 rounded-lg border border-line/20 bg-card px-2.5 text-[11px] text-text placeholder:text-muted/70 outline-none focus:border-accent-hi"
                          />
                          <button
                            type="submit"
                            className="min-h-[34px] shrink-0 rounded-lg bg-accent px-3 text-[11px] font-bold text-white hover:bg-accent-hi"
                          >
                            {t('customApply')}
                          </button>
                        </form>

                        <form onSubmit={applyExternalAudioUrl} className="flex items-center gap-1.5">
                          <input
                            type="url"
                            value={externalAudioInput}
                            onChange={(e) => setExternalAudioInput(e.target.value)}
                            placeholder={t('customAudioPlaceholder')}
                            className="min-h-[34px] min-w-0 flex-1 rounded-lg border border-line/20 bg-card px-2.5 text-[11px] text-text placeholder:text-muted/70 outline-none focus:border-accent-hi"
                          />
                          <button
                            type="submit"
                            className="min-h-[34px] shrink-0 rounded-lg bg-accent px-3 text-[11px] font-bold text-white hover:bg-accent-hi"
                          >
                            {t('customApply')}
                          </button>
                          <label className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-line/20 bg-card px-2.5 text-[11px] font-semibold text-text hover:bg-raised">
                            <Upload className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                            <span className="hidden md:inline">{t('customAudioFile')}</span>
                            <input
                              type="file"
                              accept="audio/*"
                              onChange={handleExternalAudioUpload}
                              className="sr-only"
                            />
                          </label>
                        </form>
                      </div>
                    )}

                    {customSourceError && (
                      <p className="text-[11px] font-medium text-amber-300">{customSourceError}</p>
                    )}
                    {externalAudioError && externalAudioUrl && (
                      <p className="text-[11px] font-medium text-red-300">{t('customAudioError')}</p>
                    )}
                  </div>
                )}

                {/* 12-Language Subtitle Switcher */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="me-1 inline-flex items-center gap-1.5 font-semibold text-text/90">
                    <Captions className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                    <span>{t('subtitles')}:</span>
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      setAutoSyncSubs(false);
                      setSubNoticeDismissed(true);
                      localStorage.setItem('loft_auto_sync_subs', '0');
                      window.dispatchEvent(new CustomEvent('loft:hls-select-track', { detail: { off: true } }));
                    }}
                    className={`min-h-[30px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      !autoSyncSubs ? 'bg-raised text-text ring-1 ring-line/40' : 'bg-surface text-muted hover:text-text'
                    }`}
                  >
                    {t('subtitlesOff')}
                  </button>

                  {SITE_LANGUAGES.map((langObj) => {
                    const rx = getLangRegex(langObj.code);
                    const nativeTrack = combinedTracks.find(
                      (tr) =>
                        !tr.url.startsWith('/api/player/subtitles/translate?') &&
                        (rx.test(tr.label) || (tr.lang ? rx.test(tr.lang) : false))
                    );
                    const autoTrack = !nativeTrack
                      ? autoTranslatedTracks.find(
                          (tr) => rx.test(tr.label) || (tr.lang ? rx.test(tr.lang) : false)
                        )
                      : undefined;
                    const matchedTrack = nativeTrack || autoTrack;
                    const translatableBase = !nativeTrack
                      ? (() => {
                          const extractExt = (u: string): string | null => {
                            if (
                              u.startsWith('/api/player/subtitles/vtt?') ||
                              u.startsWith('/api/v1/stream-proxy?')
                            ) {
                              try {
                                const parsed = new URL(u, 'http://localhost');
                                const inner = parsed.searchParams.get('url') || '';
                                return inner.startsWith('https://') ? inner : null;
                              } catch {
                                return null;
                              }
                            }
                            return u.startsWith('https://') ? u : null;
                          };
                          const pool = [...communityTracks, ...hlsTracks].filter(
                            (tr) => !tr.url.startsWith('/api/player/subtitles/translate?') && Boolean(extractExt(tr.url))
                          );
                          const enBase = pool.find((tr) => getLangRegex('en').test(`${tr.label} ${tr.lang || ''}`));
                          const jaBase = pool.find((tr) => getLangRegex('ja').test(`${tr.label} ${tr.lang || ''}`));
                          const chosen = enBase || jaBase || pool[0];
                          if (!chosen) return null;
                          const extUrl = extractExt(chosen.url);
                          return extUrl ? { url: extUrl, lang: (chosen.lang || 'auto').slice(0, 2).toLowerCase() } : null;
                        })()
                      : null;
                    const isSelected =
                      autoSyncSubs && preferredSubLang.toLowerCase().slice(0, 2) === langObj.code;
                    const btnTitle = nativeTrack
                      ? langObj.label
                      : translatableBase
                        ? locale === 'pt'
                          ? `${langObj.label} — tradução automática (${translatableBase.lang.toUpperCase()} → ${langObj.short})`
                          : locale === 'es'
                            ? `${langObj.label} — traducción automática (${translatableBase.lang.toUpperCase()} → ${langObj.short})`
                            : `${langObj.label} — auto-translate (${translatableBase.lang.toUpperCase()} → ${langObj.short})`
                        : langObj.label;
                    return (
                      <button
                        key={langObj.code}
                        type="button"
                        title={btnTitle}
                        onClick={() => {
                          setPreferredSubLang(langObj.code);
                          setAutoSyncSubs(true);
                          setSubNoticeDismissed(false);
                          localStorage.setItem('loft_pref_sub_lang', langObj.code);
                          localStorage.setItem('loft_auto_sync_subs', '1');
                          if (engine !== 'hls' && activeHlsUrl) {
                            setManualOverride(false);
                            setEngine('hls');
                          }
                          if (matchedTrack) {
                            window.dispatchEvent(
                              new CustomEvent('loft:hls-select-track', {
                                detail: { url: matchedTrack.url, lang: langObj.code }
                              })
                            );
                          } else if (translatableBase) {
                            const qs = new URLSearchParams({
                              url: translatableBase.url,
                              target: langObj.code,
                              sourceLang: translatableBase.lang
                            });
                            const trUrl = `/api/player/subtitles/translate?${qs.toString()}`;
                            const nextTrack: HlsSubtitleTrack = {
                              url: trUrl,
                              label: `${langObj.label} (Auto)`,
                              lang: langObj.code,
                              kind: 'subtitles'
                            };
                            setAutoTranslatedTracks((prev) =>
                              prev.some((p) => p.url === trUrl) ? prev : [...prev, nextTrack]
                            );
                            window.setTimeout(() => {
                              window.dispatchEvent(
                                new CustomEvent('loft:hls-select-track', {
                                  detail: { url: trUrl, lang: langObj.code }
                                })
                              );
                            }, 30);
                          } else {
                            window.dispatchEvent(
                              new CustomEvent('loft:hls-select-track', { detail: { lang: langObj.code } })
                            );
                          }
                        }}
                        className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          isSelected
                            ? 'bg-accent/25 text-accent-hi ring-1 ring-accent-hi/60'
                            : nativeTrack
                              ? 'bg-surface text-text hover:bg-raised'
                              : autoTrack || translatableBase
                                ? 'bg-surface/65 text-muted hover:bg-surface hover:text-text'
                                : 'bg-surface/45 text-muted/60 hover:bg-surface hover:text-muted'
                        }`}
                      >
                        {nativeTrack ? (
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                        ) : autoTrack ? (
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                        ) : null}
                        <span>{langObj.short}</span>
                      </button>
                    );
                  })}

                  {(() => {
                    const extraTracks = combinedTracks.filter((tr) => {
                      const hay = `${tr.label} ${tr.lang || ''}`;
                      return !SITE_LANGUAGES.some((l) => getLangRegex(l.code).test(hay));
                    });
                    const uniqueExtraByLang = new Map<string, HlsSubtitleTrack>();
                    for (const tr of extraTracks) {
                      const key = (tr.lang || tr.label).toLowerCase().trim();
                      if (!uniqueExtraByLang.has(key)) uniqueExtraByLang.set(key, tr);
                    }
                    const extraList = Array.from(uniqueExtraByLang.values());
                    if (!extraList.length) return null;

                    const activeExtra = extraList.find(
                      (tr) =>
                        autoSyncSubs &&
                        tr.lang &&
                        preferredSubLang.toLowerCase() === tr.lang.toLowerCase()
                    );
                    const q = subLangSearch.trim().toLowerCase();
                    const filteredExtra = q
                      ? extraList.filter((tr) => `${tr.label} ${tr.lang || ''}`.toLowerCase().includes(q))
                      : extraList;

                    return (
                      <div className="inline-flex flex-wrap items-center gap-1.5">
                        {activeExtra && !showExtraSubs && (
                          <span className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-accent/25 px-2.5 py-1 text-[11px] font-semibold text-accent-hi ring-1 ring-accent-hi/60">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                            <span>{activeExtra.label.replace(/\s*\(\d+\)$/, '')}</span>
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setShowExtraSubs((prev) => !prev);
                            setSubLangSearch('');
                          }}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-line/20 bg-surface px-2.5 py-1 text-[11px] font-semibold text-text/90 transition-colors hover:border-accent-hi hover:text-accent-hi"
                        >
                          <span>
                            {showExtraSubs
                              ? locale === 'pt'
                                ? 'Ocultar extras'
                                : locale === 'es'
                                  ? 'Ocultar extras'
                                  : 'Hide extra'
                              : `+${extraList.length} ${
                                  locale === 'pt' ? 'idiomas' : locale === 'es' ? 'idiomas' : 'more'
                                }`}
                          </span>
                        </button>
                        {showExtraSubs && (
                          <div className="mt-1 flex w-full flex-wrap items-center gap-1.5 rounded-xl border border-line/15 bg-surface/60 p-2">
                            <input
                              type="search"
                              value={subLangSearch}
                              onChange={(e) => setSubLangSearch(e.target.value)}
                              placeholder={
                                locale === 'pt'
                                  ? 'Buscar idioma…'
                                  : locale === 'es'
                                    ? 'Buscar idioma…'
                                    : 'Search language…'
                              }
                              className="min-h-[30px] w-40 rounded-lg border border-line/20 bg-card px-2.5 text-[11px] text-text outline-none placeholder:text-muted/70 focus:border-accent-hi"
                            />
                            {filteredExtra.map((tr) => {
                              const labelClean = tr.label.replace(/\s*\(\d+\)$/, '');
                              const isSelected =
                                autoSyncSubs &&
                                tr.lang &&
                                preferredSubLang.toLowerCase() === tr.lang.toLowerCase();
                              return (
                                <button
                                  key={tr.url}
                                  type="button"
                                  title={labelClean}
                                  onClick={() => {
                                    if (tr.lang) {
                                      setPreferredSubLang(tr.lang.toLowerCase());
                                      localStorage.setItem('loft_pref_sub_lang', tr.lang.toLowerCase());
                                      writeAnimePref(anime.id, { subLang: tr.lang.toLowerCase() });
                                    }
                                    setAutoSyncSubs(true);
                                    setSubNoticeDismissed(false);
                                    localStorage.setItem('loft_auto_sync_subs', '1');
                                    if (engine !== 'hls' && activeHlsUrl) {
                                      setManualOverride(false);
                                      setEngine('hls');
                                    }
                                    window.dispatchEvent(
                                      new CustomEvent('loft:hls-select-track', {
                                        detail: { url: tr.url, lang: tr.lang || undefined }
                                      })
                                    );
                                    setShowExtraSubs(false);
                                    setSubLangSearch('');
                                  }}
                                  className={`inline-flex min-h-[28px] items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                                    isSelected
                                      ? 'bg-accent/25 text-accent-hi ring-1 ring-accent-hi/60'
                                      : 'bg-card text-text hover:bg-raised'
                                  }`}
                                >
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                                  <span>{labelClean}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {subLoading && <span className="ms-1 text-[11px] text-muted">{t('searchingSubs')}</span>}
                </div>

                {/* Subtitle Sync Offset, Mirror Switch, Dual Study Subtitles, Color/Font/Opacity & VTT Download */}
                {engine === 'hls' && combinedTracks.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-line/15 pt-2.5">
                    {(() => {
                      const rx = getLangRegex(preferredSubLang);
                      const mirrorCount = combinedTracks.filter(
                        (tr) => rx.test(tr.label) || (tr.lang ? rx.test(tr.lang) : false)
                      ).length;
                      if (mirrorCount < 2 || !autoSyncSubs) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => window.dispatchEvent(new CustomEvent('loft:hls-cycle-sub-mirror'))}
                          title={
                            locale === 'pt'
                              ? 'Trocar para outro espelho de legenda do mesmo idioma'
                              : locale === 'es'
                                ? 'Cambiar a otro espejo del mismo idioma'
                                : 'Switch to another subtitle mirror in this language'
                          }
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-line/20 bg-surface px-2.5 py-1 text-[11px] font-semibold text-accent-hi transition-colors hover:border-accent-hi hover:bg-raised"
                        >
                          <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {locale === 'pt'
                              ? `Espelho (${mirrorCount})`
                              : locale === 'es'
                                ? `Espejo (${mirrorCount})`
                                : `Mirror (${mirrorCount})`}
                          </span>
                        </button>
                      );
                    })()}
                    <div className="inline-flex items-center gap-1 rounded-xl border border-line/20 bg-surface p-0.5">
                      <span className="px-2 text-[10px] font-bold uppercase tracking-wider text-muted">
                        {t('subSync')}
                      </span>
                      <button
                        type="button"
                        onClick={() => window.dispatchEvent(new CustomEvent('loft:hls-sub-offset', { detail: { delta: -0.5 } }))}
                        className="min-h-[30px] rounded-lg px-2 font-mono text-[11px] font-bold text-text hover:bg-raised"
                      >
                        -0.5s
                      </button>
                      <button
                        type="button"
                        onClick={() => window.dispatchEvent(new CustomEvent('loft:hls-sub-offset', { detail: { reset: true } }))}
                        className="min-h-[30px] rounded-lg px-2 font-mono text-[11px] font-bold text-accent-hi hover:bg-raised"
                      >
                        {subOffset === 0 ? '0.0s' : `${subOffset > 0 ? '+' : ''}${subOffset.toFixed(1)}s`}
                      </button>
                      <button
                        type="button"
                        onClick={() => window.dispatchEvent(new CustomEvent('loft:hls-sub-offset', { detail: { delta: 0.5 } }))}
                        className="min-h-[30px] rounded-lg px-2 font-mono text-[11px] font-bold text-text hover:bg-raised"
                      >
                        +0.5s
                      </button>
                    </div>

                    {combinedTracks.length > 1 && (
                      <div className="inline-flex items-center gap-1">
                        <select
                          value={secondarySubUrl}
                          aria-label={t('subDual')}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSecondarySubUrl(val);
                            if (!val) {
                              window.dispatchEvent(new CustomEvent('loft:hls-select-secondary-track', { detail: { off: true } }));
                            } else {
                              window.dispatchEvent(new CustomEvent('loft:hls-select-secondary-track', { detail: { url: val } }));
                            }
                          }}
                          className="loft-select min-h-[34px] rounded-xl border border-line/20 bg-surface py-1 ps-2.5 text-[11px] font-semibold text-text outline-none"
                        >
                          <option value="" className="bg-surface text-text">
                            {t('subDual')}: {t('subDualOff')}
                          </option>
                          {combinedTracks.map((tr, i) => (
                            <option key={`${tr.url}-sec-${i}`} value={tr.url} className="bg-surface text-text">
                              {formatSubtitleDisplayLabel(tr.label, tr.lang)}
                            </option>
                          ))}
                        </select>
                        {secondarySubUrl && (
                          <button
                            type="button"
                            onClick={() => window.dispatchEvent(new CustomEvent('loft:hls-swap-dual'))}
                            title={
                              locale === 'pt'
                                ? 'Inverter legenda principal e secundária'
                                : locale === 'es'
                                  ? 'Invertir subtítulo principal y secundario'
                                  : 'Swap primary and secondary subtitles'
                            }
                            aria-label={
                              locale === 'pt'
                                ? 'Inverter legendas'
                                : locale === 'es'
                                  ? 'Invertir subtítulos'
                                  : 'Swap subtitles'
                            }
                            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-xl border border-line/20 bg-surface text-accent-hi transition-colors hover:border-accent-hi hover:bg-raised"
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}

                    <div className="inline-flex items-center gap-1 rounded-xl border border-line/20 bg-surface p-0.5">
                      {(['white', 'yellow', 'cyan'] as const).map((clr) => (
                        <button
                          key={clr}
                          type="button"
                          onClick={() => {
                            setSubColor(clr);
                            localStorage.setItem('loft_sub_color', clr);
                            window.dispatchEvent(new CustomEvent('loft:sub-style-ext', { detail: { color: clr } }));
                          }}
                          aria-label={clr}
                          className={`grid h-7 w-7 place-items-center rounded-lg transition-colors ${
                            subColor === clr ? 'bg-accent/25 ring-1 ring-accent-hi' : 'hover:bg-raised'
                          }`}
                        >
                          <span className="h-3 w-3 rounded-full border border-white/30" style={{ backgroundColor: SUB_COLOR_HEX[clr] }} />
                        </button>
                      ))}
                    </div>

                    <select
                      value={subFont}
                      aria-label={t('subFont')}
                      onChange={(e) => {
                        const next = e.target.value as SubFont;
                        setSubFont(next);
                        localStorage.setItem('loft_sub_font', next);
                        window.dispatchEvent(new CustomEvent('loft:sub-style-ext', { detail: { font: next } }));
                      }}
                      className="loft-select min-h-[34px] rounded-xl border border-line/20 bg-surface py-1 ps-2.5 text-[11px] font-semibold text-text outline-none"
                    >
                      <option value="sans" className="bg-surface text-text">Sans</option>
                      <option value="rounded" className="bg-surface text-text">Rounded</option>
                      <option value="serif" className="bg-surface text-text">Serif</option>
                      <option value="mono" className="bg-surface text-text">Mono</option>
                    </select>

                    <select
                      value={subBgOpacity}
                      aria-label={t('subBg')}
                      onChange={(e) => {
                        const next = e.target.value as SubBgOpacity;
                        setSubBgOpacity(next);
                        localStorage.setItem('loft_sub_bg', next);
                        window.dispatchEvent(new CustomEvent('loft:sub-style-ext', { detail: { bgOpacity: next } }));
                      }}
                      className="loft-select min-h-[34px] rounded-xl border border-line/20 bg-surface py-1 ps-2.5 text-[11px] font-semibold text-text outline-none"
                    >
                      <option value="auto" className="bg-surface text-text">{t('subBg')}: Auto</option>
                      <option value="0" className="bg-surface text-text">0%</option>
                      <option value="45" className="bg-surface text-text">45%</option>
                      <option value="75" className="bg-surface text-text">75%</option>
                      <option value="95" className="bg-surface text-text">95%</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('loft:hls-download-vtt'))}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-3 py-1 font-semibold text-text transition-colors hover:border-accent-hi hover:bg-raised"
                    >
                      <Download className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                      <span>{t('downloadVtt')}</span>
                    </button>

                    <div className="mt-1 flex w-full items-center justify-center rounded-xl border border-line/15 bg-gradient-to-r from-zinc-900/90 via-slate-800/85 to-zinc-900/90 px-4 py-2.5">
                      <span
                        className={`rounded-md px-2.5 py-0.5 text-center font-bold leading-snug ${
                          subSize === 'sm'
                            ? 'text-xs'
                            : subSize === 'lg'
                              ? 'text-base'
                              : subSize === 'xl'
                                ? 'text-lg'
                                : 'text-sm'
                        }`}
                        style={{
                          color: SUB_COLOR_HEX[subColor],
                          fontFamily: SUB_FONT_FAMILY[subFont],
                          backgroundColor:
                            subBgOpacity === '0'
                              ? 'transparent'
                              : subBgOpacity === '95'
                                ? '#000000'
                                : subBgOpacity === 'auto'
                                  ? 'rgba(0,0,0,0.68)'
                                  : `rgba(0,0,0,${Number(subBgOpacity) / 100})`,
                          textShadow:
                            subBgOpacity === '0' || subBgOpacity === '45' || subBgOpacity === 'auto'
                              ? '0 2px 4px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.95)'
                              : 'none'
                        }}
                      >
                        {locale === 'pt'
                          ? 'Prévia ao vivo da legenda — boa sessão!'
                          : locale === 'es'
                            ? 'Vista previa en vivo del subtítulo — ¡disfruta!'
                            : 'Live subtitle preview — enjoy the episode!'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Expandable Panel 2: My List Status, Offline Download, Watch Party, Audio Enhancer & Picture Presets */}
            {dockPanel === 'more' && (
              <div className="flex flex-wrap items-center gap-2 rounded-b-2xl bg-card/45 px-3 py-3 text-xs sm:px-4">
                <select
                  value={activeListStatus}
                  disabled={statusSaving}
                  onChange={async (e) => {
                    const nextStatus = e.target.value as AniListStatus;
                    setStatusSaving(true);
                    const ok = await setAnimeStatus({
                      mediaId: anime.id,
                      status: nextStatus,
                      title: anime.title,
                      cover: anime.cover,
                      ep,
                      totalEpisodes: unknownEpisodes ? null : episodes
                    });
                    setStatusSaving(false);
                    if (ok && token) {
                      setAnilistSynced(true);
                      setTimeout(() => setAnilistSynced(false), 3000);
                    }
                  }}
                  aria-label="Status"
                  className="loft-select min-h-[38px] rounded-xl border border-line/20 bg-surface py-1.5 ps-3 text-xs font-semibold text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi disabled:opacity-50"
                >
                  {ANILIST_STATUSES.map((st) => (
                    <option key={st} value={st} className="bg-surface text-text">
                      {tAl(`statuses.${st}`)}
                    </option>
                  ))}
                </select>

                {token && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await syncAniListProgress(anime.id, ep);
                      if (ok) {
                        setAnilistSynced(true);
                        setTimeout(() => setAnilistSynced(false), 3000);
                      }
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-3 py-1.5 text-xs font-semibold text-text transition-colors hover:bg-raised"
                  >
                    {anilistSynced ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                        <span>{t('syncedAnilist', { ep })}</span>
                      </>
                    ) : (
                      <>
                        <CloudUpload className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                        <span>{t('syncAnilist')}</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowDownloadModal(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-3.5 py-1.5 text-xs font-semibold text-text transition-colors hover:border-accent-hi hover:bg-accent hover:text-white"
                >
                  <HardDriveDownload className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                  <span>{tOff('downloadBtn')}</span>
                </button>

                {(watchPartyEnabled || Boolean(partyRoom)) && (
                  <button
                    type="button"
                    onClick={() => setShowPartyModal(true)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      partyRoom
                        ? 'border-emerald-400 bg-emerald-600 text-white'
                        : 'border-line/20 bg-surface text-text hover:bg-raised'
                    }`}
                  >
                    <Users className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                    <span>{partyRoom || t('watchParty')}</span>
                  </button>
                )}

                {engine === 'hls' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !nightMode;
                        setNightMode(next);
                        localStorage.setItem('loft_audio_night', next ? '1' : '0');
                        window.dispatchEvent(new CustomEvent('loft:hls-audio-enhance', { detail: { nightMode: next } }));
                      }}
                      aria-pressed={nightMode}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        nightMode
                          ? 'border-accent-hi bg-accent text-white'
                          : 'border-line/20 bg-surface text-text hover:bg-raised'
                      }`}
                    >
                      <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('nightMode')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next: AudioBoostLevel = audioBoost === 1 ? 1.25 : audioBoost === 1.25 ? 1.5 : 1;
                        setAudioBoost(next);
                        localStorage.setItem('loft_audio_boost', String(next));
                        window.dispatchEvent(new CustomEvent('loft:hls-audio-enhance', { detail: { boost: next } }));
                      }}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                        audioBoost > 1
                          ? 'border-accent-hi bg-accent text-white'
                          : 'border-line/20 bg-surface text-text hover:bg-raised'
                      }`}
                    >
                      <span>{t('audioBoost')}: {Math.round(audioBoost * 100)}%</span>
                    </button>

                    <label className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-2.5 text-xs font-semibold text-text">
                      <Sparkles className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                      <select
                        value={videoFilter}
                        aria-label={t('picturePreset')}
                        onChange={(e) => {
                          const next = e.target.value as VideoFilterPreset;
                          setVideoFilter(next);
                          localStorage.setItem('loft_video_filter', next);
                          window.dispatchEvent(new CustomEvent('loft:hls-video-filter', { detail: next }));
                        }}
                        className="bg-transparent text-xs font-semibold text-text outline-none"
                      >
                        <option value="normal" className="bg-surface text-text">{t('pictureNormal')}</option>
                        <option value="vivid" className="bg-surface text-text">{t('pictureVivid')}</option>
                        <option value="warm" className="bg-surface text-text">{t('pictureWarm')}</option>
                        <option value="bright" className="bg-surface text-text">{t('pictureBright')}</option>
                        <option value="sharp" className="bg-surface text-text">{t('pictureSharp')}</option>
                      </select>
                    </label>

                    <label className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-2.5 text-xs font-semibold text-text">
                      <Maximize className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                      <select
                        value={videoFit}
                        aria-label={t('fitMode')}
                        onChange={(e) => {
                          const next = e.target.value as VideoFitMode;
                          setVideoFit(next);
                          localStorage.setItem('loft_video_fit', next);
                          window.dispatchEvent(new CustomEvent('loft:hls-video-fit', { detail: next }));
                        }}
                        className="bg-transparent text-xs font-semibold text-text outline-none"
                      >
                        <option value="contain" className="bg-surface text-text">{t('fitContain')}</option>
                        <option value="cover" className="bg-surface text-text">{t('fitCover')}</option>
                        <option value="fill" className="bg-surface text-text">{t('fitFill')}</option>
                      </select>
                    </label>

                    <label className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-2.5 text-xs font-semibold text-text">
                      <Timer className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                      <select
                        value={sleepTimer}
                        aria-label={t('sleepTimer')}
                        onChange={(e) => {
                          const next = e.target.value as SleepTimerMode;
                          setSleepTimer(next);
                          window.dispatchEvent(new CustomEvent('loft:hls-sleep-timer', { detail: next }));
                        }}
                        className="bg-transparent text-xs font-semibold text-text outline-none"
                      >
                        <option value="off" className="bg-surface text-text">{t('sleepTimer')}: {t('sleepOff')}</option>
                        <option value="15" className="bg-surface text-text">15 min</option>
                        <option value="30" className="bg-surface text-text">30 min</option>
                        <option value="60" className="bg-surface text-text">60 min</option>
                        <option value="epEnd" className="bg-surface text-text">{t('sleepEpEnd')}</option>
                      </select>
                    </label>

                    <div className="inline-flex min-h-[38px] items-center overflow-hidden rounded-xl border border-line/20 bg-surface text-xs font-semibold text-text">
                      <span className="inline-flex items-center gap-1 px-2.5 text-[11px] text-muted">
                        <Repeat className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                        {t('loopScene')}
                      </span>
                      <button
                        type="button"
                        onClick={() => window.dispatchEvent(new CustomEvent('loft:hls-loop', { detail: { action: 'setA' } }))}
                        className={`min-h-[38px] px-2.5 font-mono text-[11px] font-bold transition-colors ${
                          loopState.loopA !== null ? 'bg-sky-500/20 text-sky-300' : 'hover:bg-raised'
                        }`}
                      >
                        A
                      </button>
                      <button
                        type="button"
                        onClick={() => window.dispatchEvent(new CustomEvent('loft:hls-loop', { detail: { action: 'setB' } }))}
                        className={`min-h-[38px] px-2.5 font-mono text-[11px] font-bold transition-colors ${
                          loopState.loopB !== null ? 'bg-sky-600 text-white' : 'hover:bg-raised'
                        }`}
                      >
                        B
                      </button>
                      {loopState.loopA !== null && (
                        <button
                          type="button"
                          onClick={() => window.dispatchEvent(new CustomEvent('loft:hls-loop', { detail: { action: 'clear' } }))}
                          aria-label={t('loopClear')}
                          className="min-h-[38px] px-2 text-muted hover:bg-red-500/20 hover:text-red-300"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const cur = videoStageRef.current?.querySelector('video')?.currentTime ?? liveTimeRef.current.time ?? 0;
                          addSceneBookmark(cur);
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/12 px-3 py-1.5 text-xs font-semibold text-amber-500 transition-colors hover:bg-amber-500/20"
                      >
                        <Bookmark className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                        <span>{t('bookmarkScene')}</span>
                      </button>
                      {sceneBookmarks.map((bm) => (
                        <span
                          key={bm.id}
                          className="inline-flex min-h-[36px] items-center overflow-hidden rounded-xl border border-line/20 bg-surface text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => window.dispatchEvent(new CustomEvent('loft:hls-seek', { detail: bm.time }))}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 font-mono font-semibold tabular-nums text-amber-300 hover:bg-raised"
                          >
                            {fmtSec(bm.time)}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeSceneBookmark(bm.id)}
                            aria-label={t('removeBookmark')}
                            className="px-1.5 py-1.5 text-muted hover:bg-red-500/20 hover:text-red-300"
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </>
                )}

                {engine === 'embed' && (
                  <>
                    <button
                      type="button"
                      onClick={reload}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-3 py-1.5 font-semibold text-text transition-colors hover:bg-raised"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('reload')}</span>
                    </button>
                    {url && (
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-3 py-1.5 font-semibold text-text transition-colors hover:bg-raised"
                      >
                        <span>{t('openDirect')}</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                    {combinedTracks.length > 0 && activeHlsUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setManualOverride(false);
                          setEngine('hls');
                        }}
                        className="text-xs font-semibold text-accent-hi hover:underline"
                      >
                        {t('openInHls')}
                      </button>
                    )}
                  </>
                )}

                {activeOpInterval && engine === 'embed' && (
                  <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-3 py-1.5 text-xs font-medium tabular-nums text-muted">
                    <FastForward className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                    <span>{t('introAt', { start: fmtSec(activeOpInterval.startTime), end: fmtSec(activeOpInterval.endTime) })}</span>
                  </span>
                )}
              </div>
            )}
          </div>

          {engine === 'embed' && <AdblockTip variant="player" dismissible />}

          <ContentAdvisoryBanner
            isAdult={anime.isAdult}
            genres={anime.genres}
            tags={anime.tags}
            locale={locale}
            compact
          />

          {/* Dedicated 18+ Integrated API & External Fallback Bar */}
          {anime.isAdult && !(engine === 'hls' && !activeHlsUrl && !hlsResolving) && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-text">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" aria-hidden="true" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-text">{t('adultTitle')}</p>
                      <span className="rounded-md border border-red-500/35 bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-red-500">
                        {t('adultApiBadge')}
                      </span>
                    </div>
                    <p className="text-muted">{t('adultSub')}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/api/v1/hentai?id=${anime.id}&ep=${ep}&audio=${audio}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/15 px-3 py-1.5 font-semibold text-red-500 transition-colors hover:bg-red-600 hover:text-white"
                  >
                    <span>{t('adultApiOpen')}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                  {ADULT_EXTERNAL_SOURCES.map((src) => (
                    <a
                      key={src.id}
                      href={src.buildUrl(anime.title)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 font-semibold text-text transition-colors hover:bg-red-500 hover:text-white"
                    >
                      <span>{src.label}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sleek Blue Loft Episodes Sidebar */}
        <aside className="divide-y divide-line/15 overflow-hidden rounded-2xl border border-line/20 bg-surface/95 text-text shadow-2xl lg:sticky lg:top-4">
          {/* Flush Anime Page Banner Link */}
          <Link
            href={`/anime/${anime.id}`}
            className="group flex items-center gap-3 bg-card/55 px-4 py-3.5 transition-colors hover:bg-raised"
          >
            <div className="h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-card shadow-md ring-1 ring-line/25">
              <CoverImage
                src={anime.cover}
                animeId={anime.id}
                isAdult={Boolean(anime.isAdult)}
                alt={anime.title}
                fallbackTitle={anime.title}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-accent-hi">
                {t('viewAnimePage')}
              </span>
              <strong className="clamp-2 mt-0.5 text-sm font-bold leading-snug text-text transition-colors group-hover:text-accent-hi">
                {anime.title}
              </strong>
            </div>
            <ArrowUpRight
              className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-text"
              aria-hidden="true"
            />
          </Link>

          {/* Episodes Toolbar & Optional Jump/Chunk Filters */}
          <div className="space-y-2.5 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <ListVideo className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                <span>{tt('episodes')}</span>
                <span className="text-xs font-medium tabular-nums text-muted">
                  {unknownEpisodes
                    ? visibleSidebarEpisodes.length > 1
                      ? `(EP ${ep} · ${visibleSidebarEpisodes.length})`
                      : `(EP ${ep})`
                    : `(${ep}${total > 1 ? `/${total}` : ''})`}
                </span>
              </h2>

              <div className="inline-flex items-center gap-0.5 rounded-lg border border-line/15 bg-card p-0.5">
                <button
                  type="button"
                  onClick={() => setEpView('list')}
                  aria-label="List view"
                  aria-pressed={epView === 'list'}
                  className={`grid h-7 w-7 place-items-center rounded-md transition-colors ${
                    epView === 'list' ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-text'
                  }`}
                >
                  <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setEpView('grid')}
                  aria-label="Grid view"
                  aria-pressed={epView === 'grid'}
                  className={`grid h-7 w-7 place-items-center rounded-md transition-colors ${
                    epView === 'grid' ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-text'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {(unknownEpisodes || total > 24) && (
              <form onSubmit={jumpToEpisode} className="flex gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={maxEp}
                  value={epJump}
                  onChange={(e) => setEpJump(e.target.value)}
                  placeholder={`${t('jumpToEp')} (1–${unknownEpisodes ? '?' : total})`}
                  className="min-h-[36px] flex-1 rounded-lg border border-line/20 bg-card px-3 text-xs text-text outline-none focus-visible:border-accent-hi"
                />
                <button
                  type="submit"
                  className="min-h-[36px] rounded-lg bg-raised px-3 text-xs font-semibold text-text transition-colors hover:bg-accent hover:text-white"
                >
                  OK
                </button>
              </form>
            )}

            {epChunks.length > 0 && (
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {epChunks.map((c, idx) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => setChunkIdx(idx)}
                    className={`min-h-[30px] shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors ${
                      chunkIdx === idx
                        ? 'bg-accent text-white'
                        : 'bg-card text-muted hover:bg-raised hover:text-text'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Clean Bordered Number Grid or Thumbnail List */}
          {epView === 'list' ? (
            <div className="no-scrollbar flex max-h-[360px] scroll-pt-1 flex-col divide-y divide-line/10 overflow-y-auto border-t border-line/10 lg:max-h-[520px]">
              {visibleSidebarEpisodes.map((n, idx) => {
                const active = n === ep;
                const watched = watchedUpTo > 0 && n <= watchedUpTo;
                const meta = episodeMeta[n];
                const epTitle = meta?.title || episodeTitles?.[n];
                const thumbSrc = meta?.thumbnail || anime.cover;
                const openUpward = visibleSidebarEpisodes.length > 2 && idx >= visibleSidebarEpisodes.length - 2;
                return (
                  <div
                    key={n}
                    className={`group relative flex min-h-[60px] w-full items-center gap-2 px-4 py-2.5 transition-colors ${
                      active ? 'bg-accent/15 text-text' : 'text-text/90 hover:bg-raised/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setEp(n)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-start"
                    >
                      <div className="relative h-11 w-[72px] shrink-0 overflow-hidden rounded-lg bg-card ring-1 ring-line/15">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={thumbSrc}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (anime.cover && img.src !== anime.cover) {
                              img.src = anime.cover;
                            } else {
                              img.style.display = 'none';
                            }
                          }}
                          className={`h-full w-full object-cover transition-transform duration-200 group-hover:scale-105 ${
                            meta?.thumbnail ? '' : 'opacity-65'
                          }`}
                        />
                        <span
                          className={`absolute inset-0 flex items-center justify-center ${
                            active ? 'bg-black/45' : meta?.thumbnail ? 'bg-black/15 opacity-0 group-hover:opacity-100' : 'bg-black/35'
                          } transition-opacity`}
                        >
                          {active ? (
                            <Play className="h-4 w-4 fill-accent-hi text-accent-hi" aria-hidden="true" />
                          ) : (
                            <span className="font-mono text-[11px] font-bold tabular-nums text-white drop-shadow">
                              {String(n).padStart(2, '0')}
                            </span>
                          )}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-[13px] font-semibold leading-snug ${
                            active ? 'text-accent-hi' : 'text-text'
                          }`}
                        >
                          {epTitle || `${t('episode')} ${n}`}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] font-medium tabular-nums text-muted">
                          <span>EP {String(n).padStart(2, '0')}</span>
                          {typeof meta?.length === 'number' && meta.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{meta.length}m</span>
                            </>
                          )}
                          {watched && (
                            <>
                              <span aria-hidden="true">·</span>
                              <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                            </>
                          )}
                          {downloadedEpSet.has(n) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <HardDriveDownload className="h-3 w-3 text-sky-400" aria-hidden="true" />
                            </>
                          )}
                        </div>
                      </div>
                    </button>

                    <div data-ep-menu-root className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => setEpMenuOpen((cur) => (cur === n ? null : n))}
                        aria-label="Episode actions"
                        className="grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-text"
                      >
                        <MoreVertical className="h-4 w-4" aria-hidden="true" />
                      </button>

                      {epMenuOpen === n && (
                        <div
                          className={`absolute end-0 z-40 w-52 overflow-hidden rounded-xl border border-line/25 bg-surface p-1 shadow-2xl ${
                            openUpward ? 'bottom-9' : 'top-9'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setEp(n);
                              setEpMenuOpen(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-text hover:bg-raised"
                          >
                            <Play className="h-3.5 w-3.5 text-accent-hi" />
                            <span>{t('episode')} {n}</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              saveContinue({
                                id: anime.id,
                                title: anime.title,
                                cover: anime.cover,
                                ep: n,
                                time: 0,
                                duration: 0,
                                updated: Date.now(),
                                format: anime.format ?? null,
                                year: anime.year ?? null,
                                score: anime.score ?? null,
                                totalEpisodes: unknownEpisodes ? null : total,
                                epTitle: episodeMeta[n]?.title || episodeTitles?.[n] || null
                              });
                              if (token) await syncAniListProgress(anime.id, n);
                              setEpMenuOpen(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-text hover:bg-raised"
                          >
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            <span>{t('markWatched')}</span>
                          </button>
                          <LeaderboardClaimButton
                            mediaType="anime"
                            mediaId={anime.id}
                            unitKey={`episode:${n}`}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setEp(n);
                              setShowDownloadModal(true);
                              setEpMenuOpen(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-text hover:bg-raised"
                          >
                            <HardDriveDownload className="h-3.5 w-3.5 text-accent-hi" />
                            <span>{tOff('downloadBtn')}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="no-scrollbar grid max-h-[320px] scroll-pt-1 grid-cols-5 gap-2 overflow-y-auto border-t border-line/10 p-3.5 sm:grid-cols-8 lg:max-h-[500px] lg:grid-cols-4">
              {visibleSidebarEpisodes.map((n) => {
                const active = n === ep;
                const watched = watchedUpTo > 0 && n <= watchedUpTo;
                const savedOffline = downloadedEpSet.has(n);
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setEp(n)}
                    title={episodeMeta[n]?.title || `${t('episode')} ${n}`}
                    className={`relative grid min-h-[42px] place-items-center rounded-xl border text-xs font-bold tabular-nums transition-colors ${
                      active
                        ? 'border-accent-hi bg-accent text-white shadow-md'
                        : savedOffline
                          ? 'border-sky-500/40 bg-sky-500/12 text-sky-500 hover:bg-raised hover:text-text'
                          : watched
                            ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-500 hover:bg-raised hover:text-text'
                            : 'border-text/[0.08] bg-card text-text/85 hover:border-text/[0.2] hover:bg-raised hover:text-text'
                    }`}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          )}
        </aside>
      </div>

      <OfflineDownloadModal
        open={showDownloadModal}
        onClose={() => setShowDownloadModal(false)}
        anime={anime}
        currentEp={ep}
        totalEpisodes={total}
        episodeMeta={episodeMeta}
        activeHlsUrl={activeHlsUrl}
        audio={audio}
        subtitles={combinedTracks}
        downloadedSet={downloadedEpSet}
        onPlayOffline={(targetEp) => {
          if (targetEp !== ep) setEp(targetEp);
          setOfflineMode(true);
        }}
      />

      {showPartyModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={t('watchParty')}
        >
          <div className="max-h-[92vh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-line/25 bg-surface p-5 text-text shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-accent-hi" aria-hidden="true" />
                <h2 className="text-base font-bold">{t('watchParty')}</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPartyModal(false)}
                className="grid h-8 w-8 place-items-center rounded-lg bg-raised text-muted hover:text-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-muted">{t('watchPartyDesc')}</p>

            {/* Editable Watch Party Nickname */}
            <label className="block space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted">{t('partyNick')}</span>
              <input
                value={partyNickname}
                onChange={(e) => {
                  const next = e.target.value.slice(0, 24);
                  setPartyNickname(next);
                  localStorage.setItem('loft_party_nick', next);
                }}
                placeholder={partyIsHost ? 'Host' : 'Viewer'}
                className="min-h-[38px] w-full rounded-xl border border-line/20 bg-card px-3 text-xs font-semibold text-text outline-none focus-visible:border-accent-hi"
              />
            </label>

            {partyRoom ? (
              <div className="space-y-3">
                <div
                  className={`space-y-3 rounded-xl border p-3.5 ${
                    partyStatus && !partyStatus.active && !partyIsHost
                      ? 'border-red-500/35 bg-red-500/10'
                      : partyStatus && !partyStatus.hostActive && !partyIsHost
                        ? 'border-amber-500/35 bg-amber-500/10'
                        : 'border-emerald-500/30 bg-emerald-500/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-text">
                      {partyIsHost
                        ? t('partyHosting')
                        : !partyStatus?.active
                          ? t('partyNotFound')
                          : !partyStatus.hostActive
                            ? t('partyWaitingHost')
                            : t('partyHostActive', { name: partyStatus.hostName || 'Host' })}
                    </span>
                    <span className="font-mono text-sm font-extrabold tracking-widest text-text">
                      {partyRoom}
                    </span>
                  </div>

                  {partyStatus && partyStatus.members.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-line/15 pt-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
                        {t('partyActiveUsers', { count: partyStatus.participantCount })}:
                      </span>
                      {partyStatus.members.map((mem) => (
                        <span
                          key={mem.id}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            mem.isHost
                              ? 'bg-accent/25 text-accent-hi'
                              : 'bg-surface/80 text-text/90'
                          }`}
                        >
                          {mem.name}
                          {mem.isHost ? ' ★' : ''}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const inviteUrl = `${window.location.origin}${window.location.pathname}?ep=${ep}&party=${partyRoom}`;
                        navigator.clipboard?.writeText(inviteUrl);
                        setPartyCopied(true);
                        setTimeout(() => setPartyCopied(false), 2200);
                      }}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-bold text-white hover:bg-accent-hi"
                    >
                      {partyCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{partyCopied ? t('partyCopied') : t('partyCopyLink')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sendPartyLeave(partyRoom, partyIsHost);
                        setPartyRoom('');
                        setPartyIsHost(false);
                        setPartyMessages([]);
                        setPartyStatus(null);
                      }}
                      className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-raised px-3 text-xs font-semibold text-text hover:bg-red-500/30"
                    >
                      {t('partyLeave')}
                    </button>
                  </div>
                </div>

                {/* Ephemeral Interactive Watch Party Chat & Quick Reactions */}
                <div className="rounded-xl border border-line/20 bg-card/70 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-text">
                      <MessageSquare className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                      <span>{t('partyChatTitle')}</span>
                    </span>
                    <div className="flex items-center gap-1">
                      {(['🔥', '😂', '😭', '🤯', '❤️', '👏'] as const).map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          disabled={partySending}
                          onClick={async () => {
                            if (!partyRoom) return;
                            setPartySending(true);
                            try {
                              const senderName = (partyNickname || '').trim() || (partyIsHost ? 'Host' : 'Viewer');
                              const r = await fetch(`/api/v1/party/${encodeURIComponent(partyRoom)}`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  action: 'chat',
                                  animeId: anime.id,
                                  ep,
                                  sender: senderName,
                                  pid: pidRef.current,
                                  reaction: emoji
                                })
                              });
                              if (r.ok) {
                                const d = (await r.json()) as {
                                  messages?: Array<{ id: string; sender: string; text: string; reaction?: string; ts: number }>;
                                };
                                if (Array.isArray(d.messages)) setPartyMessages(d.messages);
                              }
                            } finally {
                              setPartySending(false);
                            }
                          }}
                          className="grid h-7 w-7 place-items-center rounded-lg bg-surface text-xs transition-transform hover:scale-110 hover:bg-raised"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="no-scrollbar mb-2.5 max-h-40 space-y-1.5 overflow-y-auto rounded-lg bg-bg/50 p-2">
                    {partyMessages.length === 0 ? (
                      <p className="py-3 text-center text-[11px] text-muted">{t('partyChatEmpty')}</p>
                    ) : (
                      partyMessages.map((m) => (
                        <div key={m.id} className="flex items-baseline gap-1.5 text-xs">
                          <span className="shrink-0 font-bold text-accent-hi">{m.sender}:</span>
                          <span className="break-words text-text/90">{m.text}</span>
                        </div>
                      ))
                    )}
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const clean = partyChatInput.trim();
                      if (!clean || !partyRoom || partySending) return;
                      setPartySending(true);
                      try {
                        const senderName = (partyNickname || '').trim() || (partyIsHost ? 'Host' : 'Viewer');
                        const r = await fetch(`/api/v1/party/${encodeURIComponent(partyRoom)}`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            action: 'chat',
                            animeId: anime.id,
                            ep,
                            sender: senderName,
                            pid: pidRef.current,
                            text: clean
                          })
                        });
                        if (r.ok) {
                          const d = (await r.json()) as {
                            messages?: Array<{ id: string; sender: string; text: string; reaction?: string; ts: number }>;
                          };
                          if (Array.isArray(d.messages)) setPartyMessages(d.messages);
                          setPartyChatInput('');
                        }
                      } finally {
                        setPartySending(false);
                      }
                    }}
                    className="flex gap-1.5"
                  >
                    <input
                      value={partyChatInput}
                      onChange={(e) => setPartyChatInput(e.target.value.slice(0, 240))}
                      placeholder={t('partyChatPlaceholder')}
                      className="min-h-[36px] flex-1 rounded-lg border border-line/20 bg-surface px-2.5 text-xs text-text outline-none focus-visible:border-accent-hi"
                    />
                    <button
                      type="submit"
                      disabled={!partyChatInput.trim() || partySending}
                      aria-label={t('partyChatSend')}
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent text-white transition-colors hover:bg-accent-hi disabled:opacity-40"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    const code = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6).padEnd(6, 'X');
                    setPartyRoom(code);
                    setPartyIsHost(true);
                  }}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
                >
                  <Users className="h-4 w-4" />
                  <span>{t('partyCreate')}</span>
                </button>
                <div className="flex gap-2">
                  <input
                    value={partyJoinInput}
                    onChange={(e) => setPartyJoinInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12))}
                    placeholder={t('partyCodePlaceholder')}
                    className="min-h-[40px] flex-1 rounded-xl border border-line/25 bg-card px-3 font-mono text-xs uppercase text-text outline-none focus-visible:border-accent-hi"
                  />
                  <button
                    type="button"
                    disabled={partyJoinInput.length < 4}
                    onClick={() => {
                      setPartyRoom(partyJoinInput);
                      setPartyIsHost(false);
                    }}
                    className="min-h-[40px] rounded-xl bg-raised px-4 text-xs font-semibold text-text hover:bg-card disabled:opacity-40"
                  >
                    {t('partyJoin')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {showCastModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={t('castTitle')}
          onClick={() => setShowCastModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl border border-line/25 bg-surface p-5 text-text shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Cast className="h-5 w-5 text-accent-hi" aria-hidden="true" />
                <h2 className="text-base font-bold">{t('castTitle')}</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCastModal(false)}
                className="grid h-8 w-8 place-items-center rounded-lg bg-raised text-muted hover:text-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-muted">{t('castDesc')}</p>

            {lastVideoElRef.current && (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCastPromptFeedback(null);
                    const vid = lastVideoElRef.current as (HTMLVideoElement & {
                      webkitShowPlaybackTargetPicker?: () => void;
                      remote?: { prompt?: () => Promise<void> };
                    }) | null;
                    if (vid?.webkitShowPlaybackTargetPicker) {
                      try {
                        vid.webkitShowPlaybackTargetPicker();
                        return;
                      } catch {
                        // fallback below
                      }
                    }
                    if (vid?.remote && typeof vid.remote.prompt === 'function') {
                      vid.remote.prompt().catch(() => {
                        setCastPromptFeedback(t('castTipChrome'));
                      });
                      return;
                    }
                    setCastPromptFeedback(t('castTipChrome'));
                  }}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
                >
                  <Tv className="h-4 w-4" aria-hidden="true" />
                  <span>{t('castBrowserBtn')}</span>
                </button>
                {castPromptFeedback && (
                  <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-500">
                    {castPromptFeedback}
                  </p>
                )}
              </div>
            )}

            {directCastStreamUrl && (
              <div className="space-y-1.5 rounded-xl border border-text/[0.08] bg-card/70 p-3">
                <p className="text-[11px] font-semibold text-muted">{t('castStreamUrl')}</p>
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={directCastStreamUrl}
                    className="min-h-[36px] flex-1 rounded-lg border border-line/20 bg-surface px-2.5 font-mono text-[11px] text-text/90 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(directCastStreamUrl);
                      setCastCopiedKey('stream');
                      setTimeout(() => setCastCopiedKey((cur) => (cur === 'stream' ? null : cur)), 2000);
                    }}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-raised px-3 text-xs font-semibold text-text hover:bg-accent hover:text-white"
                  >
                    {castCopiedKey === 'stream' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{castCopiedKey === 'stream' ? t('castCopied') : t('castCopy')}</span>
                  </button>
                </div>
                <a
                  href={`wvc-x-callback://open?url=${encodeURIComponent(directCastStreamUrl)}`}
                  className="mt-1 inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-lg border border-line/20 bg-surface px-3 text-xs font-semibold text-accent-hi hover:bg-raised"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Web Video Caster (Android TV / Roku / Fire TV)</span>
                </a>
              </div>
            )}

            <div className="space-y-1.5 rounded-xl border border-line/20 bg-card/70 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{t('castPageUrl')}</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const pageUrl = `${window.location.origin}${window.location.pathname}?ep=${ep}`;
                    navigator.clipboard?.writeText(pageUrl);
                    setCastCopiedKey('page');
                    setTimeout(() => setCastCopiedKey((cur) => (cur === 'page' ? null : cur)), 2000);
                  }}
                  className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-raised px-3 text-xs font-semibold text-text hover:bg-card"
                >
                  {castCopiedKey === 'page' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{castCopiedKey === 'page' ? t('castCopied') : t('castCopy')}</span>
                </button>
                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    onClick={() => {
                      const pageUrl = `${window.location.origin}${window.location.pathname}?ep=${ep}`;
                      navigator.share({ title: `${anime.title} · EP ${ep}`, url: pageUrl }).catch(() => {});
                    }}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-raised px-3 text-xs font-semibold text-text hover:bg-card"
                  >
                    <Share2 className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                    <span>{t('castShare')}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col items-center gap-2 rounded-xl border border-line/20 bg-card/70 p-3">
              <QrCodeBox
                value={
                  directCastStreamUrl ||
                  (typeof window !== 'undefined'
                    ? `${window.location.origin}${window.location.pathname}?ep=${ep}`
                    : '')
                }
                size={136}
                label={t('castQrHint')}
              />
            </div>

            <div className="space-y-1.5 rounded-xl border border-line/15 bg-bg/50 p-3 text-[11px] leading-relaxed text-muted">
              <p>• {t('castTipChrome')}</p>
              <p>• {t('castTipTvApp')}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
