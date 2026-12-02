'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Captions,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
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
  Play,
  RotateCw,
  Server,
  Settings2,
  TvMinimalPlay,
  Upload
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { ADULT_EXTERNAL_SOURCES, DEFAULT_SERVERS, buildEmbedUrl } from '@/lib/servers';
import {
  type OfflinePlayableSource,
  createOfflinePlayableSource,
  getOfflineEpisode,
  listOfflineEpisodesForAnime
} from '@/lib/offline-episodes';
import { ANILIST_STATUSES, type AniListStatus, useAuth } from './auth-provider';
import { HlsVideoPlayer, type HlsSubtitleTrack } from './hls-player';
import { AdblockTip } from './adblock-tip';
import { OfflineDownloadModal } from './offline-download-modal';

export interface PlayerAnime {
  id: number;
  idMal: number | null;
  title: string;
  cover: string;
  format?: string | null;
  isAdult?: boolean;
}

export interface PlayerEpisodeMeta {
  title: string | null;
  thumbnail: string | null;
  length: number | null;
}

interface ResolvedServerInfo {
  id: string;
  label: string;
  url: string;
  healthy: boolean;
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
    updateAniListEntry,
    rpcEnabled,
    updatePresence
  } = useAuth();

  const total = Math.max(1, episodes);
  const maxEp = unknownEpisodes ? 5000 : total;

  const [ep, setEp] = useState(Math.min(Math.max(1, initialEp), maxEp));
  const [audio, setAudio] = useState<'sub' | 'dub'>('sub');
  const [engine, setEngine] = useState<'embed' | 'hls'>('embed');
  const [serverId, setServerId] = useState(DEFAULT_SERVERS[0].id);
  const [auto, setAuto] = useState(true);
  const [autoNext, setAutoNext] = useState(true);
  const [loading, setLoading] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [showDownloadModal, setShowDownloadModal] = useState(false);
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
  const [epView, setEpView] = useState<'list' | 'grid'>(() =>
    total <= 120 ? 'list' : 'grid'
  );
  const [epJump, setEpJump] = useState('');

  // HLS & Serverless Subtitles state
  const [hlsUrl, setHlsUrl] = useState('');
  const [customStreamInput, setCustomStreamInput] = useState('');
  const [hlsTracks, setHlsTracks] = useState<HlsSubtitleTrack[]>([]);
  const [communityTracks, setCommunityTracks] = useState<HlsSubtitleTrack[]>([]);
  const [uploadedTracks, setUploadedTracks] = useState<HlsSubtitleTrack[]>([]);
  const [subLoading, setSubLoading] = useState(false);
  const [hlsResolving, setHlsResolving] = useState(false);
  const [hlsQuality, setHlsQuality] = useState('highest');
  const [hlsSpeed, setHlsSpeed] = useState(1);
  const [aniSkipMode, setAniSkipMode] = useState<'off' | 'button' | 'auto'>('button');
  const [autoSyncSubs, setAutoSyncSubs] = useState(true);
  const [preferredSubLang, setPreferredSubLang] = useState(locale);
  const autoSyncedEpRef = useRef<Set<number>>(new Set());

  const combinedTracks = useMemo<HlsSubtitleTrack[]>(() => {
    const seen = new Set<string>();
    const merged: HlsSubtitleTrack[] = [];
    const offlineTracks = offlinePlayable?.tracks || [];
    for (const list of [uploadedTracks, offlineTracks, hlsTracks, communityTracks]) {
      for (const tr of list) {
        if (!tr.url || seen.has(tr.url)) continue;
        seen.add(tr.url);
        merged.push(tr);
      }
    }
    return merged;
  }, [uploadedTracks, offlinePlayable, hlsTracks, communityTracks]);

  const handleAutoSyncNearEnd = useCallback(async () => {
    if (!token || autoSyncedEpRef.current.has(ep)) return;
    autoSyncedEpRef.current.add(ep);
    const ok = await syncAniListProgress(anime.id, ep);
    if (ok) {
      setAnilistSynced(true);
      setTimeout(() => setAnilistSynced(false), 3200);
    }
  }, [token, ep, anime.id, syncAniListProgress]);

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

  const { currentAniListStatus, watchedUpTo } = useMemo(() => {
    let foundStatus: AniListStatus = 'CURRENT';
    let maxProgress = continueMap[String(anime.id)]?.ep ?? 0;
    for (const st of ANILIST_STATUSES) {
      const hit = anilistLists[st]?.find((item) => item.mediaId === anime.id);
      if (hit) {
        foundStatus = st;
        if (typeof hit.progress === 'number') {
          maxProgress = Math.max(maxProgress, hit.progress);
        }
      }
    }
    return { currentAniListStatus: foundStatus, watchedUpTo: maxProgress };
  }, [anilistLists, anime.id, continueMap]);

  const savedContinueTime = useMemo(() => {
    const c = continueMap[String(anime.id)];
    return c && c.ep === ep && typeof c.time === 'number' ? c.time : 0;
  }, [continueMap, anime.id, ep]);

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
    const def = localStorage.getItem('loft_default_server');
    if (def && DEFAULT_SERVERS.some((s) => s.id === def)) setServerId(def);
    const savedAudio = localStorage.getItem('loft_audio');
    if (savedAudio === 'dub' || savedAudio === 'sub') setAudio(savedAudio);
    const savedAuto = localStorage.getItem('loft_auto_switch');
    if (savedAuto === '0') setAuto(false);
    const savedNext = localStorage.getItem('loft_autonext');
    if (savedNext === '0') setAutoNext(false);
    const savedEng = localStorage.getItem('loft_player_engine');
    if (savedEng === 'hls') setEngine('hls');
    const savedQ = localStorage.getItem('loft_hls_quality');
    if (savedQ) setHlsQuality(savedQ);
    const savedSpd = Number(localStorage.getItem('loft_hls_speed'));
    if (savedSpd >= 0.5 && savedSpd <= 2) setHlsSpeed(savedSpd);
    const savedSkip = localStorage.getItem('loft_aniskip');
    if (savedSkip === 'off' || savedSkip === 'button' || savedSkip === 'auto') setAniSkipMode(savedSkip);
    const syncSubs = localStorage.getItem('loft_auto_sync_subs') !== '0';
    setAutoSyncSubs(syncSubs);
    const customSub = localStorage.getItem('loft_pref_sub_lang');
    setPreferredSubLang(syncSubs ? customSub || locale : locale);
  }, [locale]);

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

  // Save continue-watching in local library
  useEffect(() => {
    saveContinue({
      id: anime.id,
      title: anime.title,
      cover: anime.cover,
      ep,
      updated: Date.now()
    });
  }, [anime.id, anime.title, anime.cover, ep, saveContinue]);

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

  // Fetch unified stream package (servers health, HLS sources, multi-language subtitles & AniSkip) from Anime Loft API v1
  useEffect(() => {
    let alive = true;
    const customEndpoint = (localStorage.getItem('loft_hls_api') || '').trim();
    const params = new URLSearchParams({
      audio,
      title: anime.title,
      mode: engine
    });
    if (anime.format) params.set('format', anime.format);
    if (customEndpoint) params.set('endpoint', customEndpoint);

    setSubLoading(true);
    if (engine === 'hls') setHlsResolving(true);

    fetch(`/api/v1/stream/${anime.id}/${ep}?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            servers?: ResolvedServerInfo[];
            hls?: {
              configured?: boolean;
              sources?: Array<{ url: string }>;
              tracks?: HlsSubtitleTrack[];
            };
            subtitles?: Array<{ url: string; label: string; lang: string }>;
            skipIntervals?: SkipInterval[];
          } | null
        ) => {
          if (!alive || !d) return;

          if (Array.isArray(d.subtitles)) {
            setCommunityTracks(
              d.subtitles.map((tr) => ({
                url: tr.url,
                label: tr.label,
                lang: tr.lang,
                kind: 'subtitles'
              }))
            );
          } else {
            setCommunityTracks([]);
          }

          setSkipIntervals(Array.isArray(d.skipIntervals) ? d.skipIntervals : []);

          if (engine === 'hls') {
            if (d.hls?.sources?.length) {
              setHlsUrl(d.hls.sources[0].url);
              setCustomStreamInput(d.hls.sources[0].url);
              setHlsTracks(Array.isArray(d.hls.tracks) ? d.hls.tracks : []);
            } else {
              setHlsTracks([]);
            }
          }

          if (engine === 'embed' && Array.isArray(d.servers) && d.servers.length > 0) {
            const healthMap: Record<string, boolean> = {};
            for (const s of d.servers) healthMap[s.id] = s.healthy;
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
        }
      )
      .catch(() => {
        if (!alive) return;
        setCommunityTracks([]);
        setSkipIntervals([]);
      })
      .finally(() => {
        if (!alive) return;
        setSubLoading(false);
        setHlsResolving(false);
      });

    return () => {
      alive = false;
    };
  }, [anime.id, anime.title, anime.format, ep, audio, engine]);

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
    }, 12000);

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
            updated: Date.now()
          });
        }
      }
      if ((evt === 'complete' || evt === 'ended') && autoNext) {
        setEp((e) => Math.min(maxEp, e + 1));
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [anime.id, anime.title, anime.cover, ep, maxEp, saveContinue, autoNext]);

  const go = useCallback((delta: number) => setEp((e) => Math.min(maxEp, Math.max(1, e + delta))), [maxEp]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      shellRef.current?.requestFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    function onFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setShowSettings(false);
        setLightsOff(false);
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'n') go(1);
      else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'p') go(-1);
      else if (e.key.toLowerCase() === 'f') toggleFullscreen();
      else if (e.key.toLowerCase() === 'r') setReloadNonce((n) => n + 1);
      else if (e.key.toLowerCase() === 's') setShowSettings((v) => !v);
      else if (e.key.toLowerCase() === 'l') setLightsOff((v) => !v);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, toggleFullscreen]);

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

  function applyDirectHlsUrl(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = customStreamInput.trim();
    if (/^https?:\/\//i.test(cleaned)) {
      setHlsUrl(cleaned);
    }
  }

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
      if (engine !== 'hls' && hlsUrl) {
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
      className="relative flex min-h-screen flex-col bg-[#06070d] text-white supports-[height:100svh]:min-h-[100svh]"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(60%_100%_at_50%_0%,rgb(var(--c-accent)/0.22),transparent)]" />

      {lightsOff && (
        <div
          onClick={() => setLightsOff(false)}
          aria-hidden="true"
          className="fixed inset-0 z-20 bg-black/92 transition-opacity"
        />
      )}

      {/* Refined Top Theater Bar */}
      <header
        className={`relative z-20 mx-auto flex w-full max-w-[1440px] items-center justify-between gap-3 border-b border-white/10 px-3 py-2.5 transition-opacity md:px-6 ${
          lightsOff ? 'opacity-25 hover:opacity-100' : ''
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Link
            href={`/anime/${anime.id}`}
            className="grid h-10 w-10 flex-none place-items-center rounded-xl border border-white/15 bg-white/10 transition-colors hover:border-[rgb(var(--c-accent-hi))] hover:bg-[rgb(var(--c-accent))]"
            aria-label={t('back')}
            title={t('viewAnimePage')}
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Link>

          <Link
            href={`/anime/${anime.id}`}
            className="hidden h-10 w-8 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-white/10 sm:block"
            title={t('viewAnimePage')}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={anime.cover}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </Link>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Link
                href={`/anime/${anime.id}`}
                className="truncate text-sm font-bold text-white transition-colors hover:text-[rgb(var(--c-accent-hi))] md:text-base"
              >
                {anime.title}
              </Link>
              {anime.isAdult && (
                <span className="shrink-0 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">18+</span>
              )}
            </div>
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-white/65 tabular-nums">
              <span className="font-semibold text-[rgb(var(--c-accent-hi))]">
                {t('episode')} {ep}
                {!unknownEpisodes && total > 1 ? ` / ${total}` : ''}
              </span>
              {activeEpTitle && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate max-w-[260px] text-white/80">{activeEpTitle}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>
                {engine === 'hls'
                  ? 'HLS Theater'
                  : DEFAULT_SERVERS.find((s) => s.id === serverId)?.label}
              </span>
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Quick Audio Switch in Top Bar */}
          <div className="hidden overflow-hidden rounded-xl border border-white/15 sm:inline-flex">
            {(['sub', 'dub'] as const).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => {
                  setAudio(a);
                  localStorage.setItem('loft_audio', a);
                }}
                className={`min-h-[38px] px-3 py-1 text-xs font-bold uppercase transition-colors ${
                  audio === a ? 'bg-[rgb(var(--c-accent))] text-white' : 'bg-white/10 text-white/75 hover:bg-white/20'
                }`}
              >
                {t(a)}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setLightsOff((v) => !v)}
            className={`grid h-10 w-10 place-items-center rounded-xl transition-colors ${
              lightsOff ? 'bg-[rgb(var(--c-accent))] text-white' : 'bg-white/10 hover:bg-white/20'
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
            className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 transition-colors hover:bg-white/20"
            aria-label={t('settings')}
            aria-expanded={showSettings}
          >
            <Settings2 className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 transition-colors hover:bg-white/20"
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
        <div className="absolute end-3 top-16 z-30 w-[min(360px,calc(100vw-24px))] rounded-2xl border border-white/20 bg-[#0d101c] p-4 text-white shadow-2xl md:end-6">
          <div className="mb-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{t('autoSwitch')}</p>
              <p className="text-xs text-white/60">{t('autoSwitchSub')}</p>
            </div>
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => {
                const next = e.target.checked;
                setAuto(next);
                localStorage.setItem('loft_auto_switch', next ? '1' : '0');
              }}
              className="relative h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full bg-white/25 transition-colors checked:bg-[rgb(var(--c-accent))] before:absolute before:left-0.5 before:top-0.5 before:h-5 before:w-5 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
            />
          </div>
          <div className="mb-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{t('autoNext')}</p>
              <p className="text-xs text-white/60">{t('autoNextSub')}</p>
            </div>
            <input
              type="checkbox"
              checked={autoNext}
              onChange={(e) => {
                const next = e.target.checked;
                setAutoNext(next);
                localStorage.setItem('loft_autonext', next ? '1' : '0');
              }}
              className="relative h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full bg-white/25 transition-colors checked:bg-[rgb(var(--c-accent))] before:absolute before:left-0.5 before:top-0.5 before:h-5 before:w-5 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
            />
          </div>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{t('subtitles')}</p>
              <p className="text-xs text-white/60">{locale.toUpperCase()} · {preferredSubLang.toUpperCase()}</p>
            </div>
            <select
              value={preferredSubLang}
              onChange={(e) => {
                setPreferredSubLang(e.target.value);
                localStorage.setItem('loft_pref_sub_lang', e.target.value);
              }}
              aria-label={t('subtitles')}
              className="min-h-[36px] rounded-lg border border-white/15 bg-white/10 px-2.5 text-xs font-semibold text-white outline-none"
            >
              <option value="pt" className="bg-[#0d101c]">Português (BR)</option>
              <option value="en" className="bg-[#0d101c]">English</option>
              <option value="bn" className="bg-[#0d101c]">বাংলা (Bengali)</option>
              <option value="hi" className="bg-[#0d101c]">हिन्दी (Hindi)</option>
              <option value="es" className="bg-[#0d101c]">Español</option>
              <option value="fr" className="bg-[#0d101c]">Français</option>
              <option value="de" className="bg-[#0d101c]">Deutsch</option>
              <option value="ja" className="bg-[#0d101c]">日本語</option>
              <option value="ko" className="bg-[#0d101c]">한국어</option>
              <option value="ru" className="bg-[#0d101c]">Русский</option>
              <option value="zh" className="bg-[#0d101c]">中文</option>
              <option value="ar" className="bg-[#0d101c]">العربية</option>
            </select>
          </div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/55">{t('servers')}</p>
          <div className="flex flex-wrap gap-2">
            {availableServers.map((s) => {
              const offline = serverHealth[s.id] === false;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setEngine('embed');
                    setManualOverride(true);
                    setServerId(s.id);
                    setShowSettings(false);
                  }}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    engine === 'embed' && serverId === s.id
                      ? 'bg-[rgb(var(--c-accent))] text-white'
                      : offline
                        ? 'bg-white/5 text-white/40 line-through hover:bg-white/15 hover:text-white/75'
                        : 'bg-white/10 text-white/80 hover:bg-white/20'
                  }`}
                >
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-3.5 border-t border-white/10 pt-2.5 text-[11px] text-white/50">{t('shortcuts')}</p>
        </div>
      )}

      {/* Theater Grid */}
      <div className="relative mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-5 px-2 pb-6 pt-3 md:px-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-3">
          {/* Stage: Offline Local Vault, Native HLS Player, or Cloud Embed */}
          <div className={lightsOff ? 'relative z-30' : 'relative z-10'}>
            {offlineMode && offlinePlayable?.playUrl ? (
              <HlsVideoPlayer
                src={offlinePlayable.playUrl}
                forceHls={offlinePlayable.isHls}
                poster={anime.cover}
                tracks={combinedTracks}
                skipIntervals={skipIntervals}
                aniSkipMode={aniSkipMode}
                defaultQuality={hlsQuality}
                defaultSpeed={hlsSpeed}
                initialTime={savedContinueTime}
                preferredLang={preferredSubLang}
                autoSyncSubs={autoSyncSubs}
                autoNext={autoNext}
                hasPrevEp={hasPrevEp}
                hasNextEp={hasNextEp}
                nextEpNumber={ep + 1}
                onPrevEp={() => go(-1)}
                onNextEp={() => go(1)}
                onNearEnd={handleAutoSyncNearEnd}
                onSelectSubLang={(lang) => {
                  setPreferredSubLang(lang);
                  localStorage.setItem('loft_pref_sub_lang', lang);
                }}
                labels={{
                  quality: t('quality'),
                  speed: t('speed'),
                  auto: t('auto'),
                  subtitles: t('subtitles'),
                  subtitlesOff: t('subtitlesOff'),
                  skipIntro: t('skipIntro'),
                  skipOutro: t('skipOutro'),
                  prevEp: t('prev'),
                  nextEp: t('next'),
                  upNext: t('upNext'),
                  watchNow: t('watchNowBtn'),
                  cancel: tOff('cancelDownload'),
                  volume: t('volume'),
                  pip: t('pip'),
                  fullscreen: t('fullscreen'),
                  streamError: t('hlsError')
                }}
                onProgress={(time, dur) => {
                  saveContinue({
                    id: anime.id,
                    title: anime.title,
                    cover: anime.cover,
                    ep,
                    time,
                    duration: dur,
                    updated: Date.now()
                  });
                }}
                onEnded={() => {
                  if (autoNext) setEp((e) => Math.min(maxEp, e + 1));
                }}
              />
            ) : engine === 'hls' ? (
              hlsUrl ? (
                <HlsVideoPlayer
                  src={hlsUrl}
                  poster={anime.cover}
                  tracks={combinedTracks}
                  skipIntervals={skipIntervals}
                  aniSkipMode={aniSkipMode}
                  defaultQuality={hlsQuality}
                  defaultSpeed={hlsSpeed}
                  initialTime={savedContinueTime}
                  preferredLang={preferredSubLang}
                  autoSyncSubs={autoSyncSubs}
                  autoNext={autoNext}
                  hasPrevEp={hasPrevEp}
                  hasNextEp={hasNextEp}
                  nextEpNumber={ep + 1}
                  onPrevEp={() => go(-1)}
                  onNextEp={() => go(1)}
                  onNearEnd={handleAutoSyncNearEnd}
                  onSelectSubLang={(lang) => {
                    setPreferredSubLang(lang);
                    localStorage.setItem('loft_pref_sub_lang', lang);
                  }}
                  labels={{
                    quality: t('quality'),
                    speed: t('speed'),
                    auto: t('auto'),
                    subtitles: t('subtitles'),
                    subtitlesOff: t('subtitlesOff'),
                    skipIntro: t('skipIntro'),
                    skipOutro: t('skipOutro'),
                    prevEp: t('prev'),
                    nextEp: t('next'),
                    upNext: t('upNext'),
                    watchNow: t('watchNowBtn'),
                    cancel: tOff('cancelDownload'),
                    volume: t('volume'),
                    pip: t('pip'),
                    fullscreen: t('fullscreen'),
                    streamError: t('hlsError')
                  }}
                  onProgress={(time, dur) => {
                    saveContinue({
                      id: anime.id,
                      title: anime.title,
                      cover: anime.cover,
                      ep,
                      time,
                      duration: dur,
                      updated: Date.now()
                    });
                  }}
                  onEnded={() => {
                    if (autoNext) setEp((e) => Math.min(maxEp, e + 1));
                  }}
                />
              ) : (
                <div className="flex aspect-video w-full flex-col items-center justify-center gap-4 rounded-2xl border border-white/10 bg-black/90 p-6 text-center">
                  <TvMinimalPlay className="h-10 w-10 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                  <div className="max-w-md space-y-1">
                    <h2 className="text-base font-semibold text-white">{t('hlsTitle')}</h2>
                    <p className="text-xs text-white/65">
                      {hlsResolving ? t('loading') : t('hlsSub')}
                    </p>
                  </div>
                  <form onSubmit={applyDirectHlsUrl} className="flex w-full max-w-md gap-2">
                    <input
                      value={customStreamInput}
                      onChange={(e) => setCustomStreamInput(e.target.value)}
                      placeholder="https://.../master.m3u8"
                      className="min-h-[42px] flex-1 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-white outline-none focus-visible:border-[rgb(var(--c-accent-hi))]"
                    />
                    <button
                      type="submit"
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[rgb(var(--c-accent))] px-4 text-xs font-semibold text-white hover:bg-[rgb(var(--c-accent-hi))]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      {t('hlsLoad')}
                    </button>
                  </form>
                  <button
                    type="button"
                    onClick={() => setEngine('embed')}
                    className="text-xs font-semibold text-[rgb(var(--c-accent-hi))] underline-offset-2 hover:underline"
                  >
                    {t('useEmbed')}
                  </button>
                </div>
              )
            ) : (
              <div
                onDoubleClick={toggleFullscreen}
                className="group relative aspect-video w-full overflow-hidden rounded-2xl border border-white/15 bg-black shadow-[0_20px_60px_rgba(0,0,0,0.65)]"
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
                  <div className="grid h-full place-items-center text-white/60">{t('noSource')}</div>
                )}

                {/* In-Screen Floating Prev / Next Episode Arrows on Embed Stage */}
                {(hasPrevEp || hasNextEp) && (
                  <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex items-center justify-between opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-within:opacity-100">
                    {hasPrevEp ? (
                      <button
                        type="button"
                        onClick={() => go(-1)}
                        className="pointer-events-auto inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-white/20 bg-black/80 px-3 py-1.5 text-xs font-bold text-white shadow-lg transition-colors hover:bg-[rgb(var(--c-accent))]"
                        aria-label={t('prev')}
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        <span>EP {ep - 1}</span>
                      </button>
                    ) : (
                      <span />
                    )}
                    {hasNextEp && (
                      <button
                        type="button"
                        onClick={() => go(1)}
                        className="pointer-events-auto inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-white/20 bg-black/80 px-3 py-1.5 text-xs font-bold text-white shadow-lg transition-colors hover:bg-[rgb(var(--c-accent))]"
                        aria-label={t('next')}
                      >
                        <span>EP {ep + 1}</span>
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}

                {loading && (
                  <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/80">
                    <div className="flex flex-col items-center gap-3">
                      <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/20 border-t-[rgb(var(--c-accent-hi))]" />
                      <span className="text-sm text-white/80">{t('loading')}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Unified Theater Control Dock */}
          <div className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-[#0b0e18] shadow-xl">
            {/* Primary Episode Navigation & Quick Actions Row */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => go(-1)}
                  disabled={!hasPrevEp}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-white/[0.07] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/[0.14] disabled:pointer-events-none disabled:opacity-35 sm:text-sm"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>{t('prev')}</span>
                </button>

                {unknownEpisodes ? (
                  <input
                    type="number"
                    min={1}
                    value={ep}
                    onChange={(e) => setEp(Math.min(maxEp, Math.max(1, Number(e.target.value) || 1)))}
                    className="min-h-[40px] w-24 rounded-xl border border-white/15 bg-[#121728] px-3 py-1.5 text-sm font-semibold tabular-nums text-white outline-none focus-visible:border-[rgb(var(--c-accent-hi))]"
                    aria-label={t('episode')}
                  />
                ) : (
                  <select
                    value={ep}
                    onChange={(e) => setEp(Number(e.target.value))}
                    aria-label={t('episode')}
                    className="min-h-[40px] cursor-pointer rounded-xl border border-white/15 bg-[#121728] px-3 py-1.5 text-xs font-semibold tabular-nums text-white outline-none transition-colors hover:border-white/25 focus-visible:border-[rgb(var(--c-accent-hi))] sm:text-sm"
                  >
                    {Array.from({ length: total }, (_, i) => (
                      <option key={i + 1} value={i + 1} className="bg-[#0b0e18]">
                        {t('episode')} {i + 1}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => go(1)}
                  disabled={!hasNextEp}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[rgb(var(--c-accent))] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[rgb(var(--c-accent-hi))] disabled:pointer-events-none disabled:opacity-35 sm:text-sm"
                >
                  <span>{t('next')}</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {/* AniSkip Interactive / Inline Timestamps */}
                {skipIntervals.map((iv) =>
                  engine === 'hls' ? (
                    <button
                      key={`${iv.type}-${iv.startTime}`}
                      type="button"
                      onClick={() =>
                        window.dispatchEvent(new CustomEvent('loft:hls-seek', { detail: iv.endTime }))
                      }
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[rgb(var(--c-accent-hi))]/35 bg-[rgb(var(--c-accent))]/15 px-3 py-1.5 text-xs font-semibold tabular-nums text-white transition-colors hover:bg-[rgb(var(--c-accent))]"
                    >
                      <FastForward className="h-3.5 w-3.5 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                      <span>{iv.type === 'op' ? t('skipIntro') : t('skipOutro')}</span>
                      <span className="text-[11px] text-white/65">
                        {fmtSec(iv.startTime)}–{fmtSec(iv.endTime)}
                      </span>
                    </button>
                  ) : (
                    <span
                      key={`${iv.type}-${iv.startTime}`}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium tabular-nums text-white/75"
                    >
                      <FastForward className="h-3.5 w-3.5 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                      <span>
                        {iv.type === 'op'
                          ? t('introAt', { start: fmtSec(iv.startTime), end: fmtSec(iv.endTime) })
                          : t('outroAt', { start: fmtSec(iv.startTime), end: fmtSec(iv.endTime) })}
                      </span>
                    </span>
                  )
                )}

                {token && (
                  <>
                    <select
                      value={currentAniListStatus}
                      disabled={statusSaving}
                      onChange={async (e) => {
                        const nextStatus = e.target.value as AniListStatus;
                        setStatusSaving(true);
                        const ok = await updateAniListEntry(anime.id, nextStatus, ep);
                        setStatusSaving(false);
                        if (ok) {
                          setAnilistSynced(true);
                          setTimeout(() => setAnilistSynced(false), 3000);
                        }
                      }}
                      aria-label="AniList status"
                      className="min-h-[40px] rounded-xl border border-white/15 bg-[#121728] px-3 py-1.5 text-xs font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--c-accent-hi))] disabled:opacity-50"
                    >
                      {ANILIST_STATUSES.map((st) => (
                        <option key={st} value={st} className="bg-[#0b0e18]">
                          {tAl(`statuses.${st}`)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await syncAniListProgress(anime.id, ep);
                        if (ok) {
                          setAnilistSynced(true);
                          setTimeout(() => setAnilistSynced(false), 3000);
                        }
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/[0.07] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/[0.14] sm:text-sm"
                    >
                      {anilistSynced ? (
                        <>
                          <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                          <span>{t('syncedAnilist', { ep })}</span>
                        </>
                      ) : (
                        <>
                          <CloudUpload className="h-4 w-4 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                          <span>{t('syncAnilist')}</span>
                        </>
                      )}
                    </button>
                  </>
                )}

                {engine === 'embed' && (
                  <button
                    type="button"
                    onClick={reload}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/[0.07] px-3 py-1.5 text-xs font-semibold text-white/90 transition-colors hover:bg-white/[0.14]"
                  >
                    <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('reload')}</span>
                  </button>
                )}

                {url && engine === 'embed' && (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/[0.07] px-3 py-1.5 text-xs font-semibold text-white/90 transition-colors hover:bg-white/[0.14]"
                  >
                    <span>{t('openDirect')}</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>

            {/* Source Servers, Engine & Subtitles Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white/[0.02] px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="me-1 inline-flex items-center gap-1.5 text-xs font-medium text-white/55">
                  <Server className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('servers')}</span>
                </span>
                {availableServers.map((s) => {
                  const active = engine === 'embed' && serverId === s.id;
                  const offline = serverHealth[s.id] === false;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setEngine('embed');
                        setManualOverride(true);
                        setServerId(s.id);
                      }}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[rgb(var(--c-accent))] text-white shadow-sm'
                          : offline
                            ? 'bg-white/[0.04] text-white/40 line-through hover:bg-white/10 hover:text-white/75'
                            : 'bg-white/[0.07] text-white/80 hover:bg-white/[0.14] hover:text-white'
                      }`}
                    >
                      <span>{s.label}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setOfflineMode(false);
                    setEngine('hls');
                  }}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                    !offlineMode && engine === 'hls'
                      ? 'bg-[rgb(var(--c-accent))] text-white shadow-sm'
                      : 'bg-white/[0.07] text-white/80 hover:bg-white/[0.14] hover:text-white'
                  }`}
                >
                  <TvMinimalPlay className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>HLS</span>
                </button>

                {offlinePlayable?.playUrl && (
                  <button
                    type="button"
                    onClick={() => setOfflineMode((v) => !v)}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                      offlineMode
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/30'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tOff('offlineReady')}</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex overflow-hidden rounded-lg bg-white/[0.07] p-0.5 sm:hidden">
                  {(['sub', 'dub'] as const).map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => {
                        setAudio(a);
                        localStorage.setItem('loft_audio', a);
                      }}
                      className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-bold uppercase transition-colors ${
                        audio === a ? 'bg-[rgb(var(--c-accent))] text-white' : 'text-white/70 hover:text-white'
                      }`}
                    >
                      {t(a)}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowDownloadModal(true)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-white/[0.07] px-3 py-1 text-xs font-semibold text-white/90 transition-colors hover:bg-[rgb(var(--c-accent))] hover:text-white"
                >
                  <HardDriveDownload className="h-3.5 w-3.5 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                  <span>{tOff('downloadBtn')}</span>
                </button>

                <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg bg-white/[0.07] px-3 py-1 text-xs font-semibold text-white/85 transition-colors hover:bg-white/[0.14]">
                  <Upload className="h-3.5 w-3.5 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                  <span>{t('uploadSub')}</span>
                  <input type="file" accept=".srt,.vtt,text/vtt" onChange={handleSubtitleUpload} className="sr-only" />
                </label>
              </div>
            </div>

            {/* Community Multi-Language Subtitles Strip */}
            {(subLoading || combinedTracks.length > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white/[0.015] px-3.5 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-white/80">
                    <Captions className="h-4 w-4 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                    <span>{t('subtitles')}:</span>
                  </span>
                  {subLoading ? (
                    <span className="text-white/55">{t('searchingSubs')}</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {combinedTracks.slice(0, 8).map((tr, i) => (
                        <a
                          key={`${tr.url}-${i}`}
                          href={tr.url}
                          download={`${anime.id}-ep${ep}-${tr.lang || 'sub'}.vtt`}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            tr.lang === preferredSubLang
                              ? 'bg-[rgb(var(--c-accent))]/25 text-white ring-1 ring-[rgb(var(--c-accent-hi))]/60'
                              : 'bg-white/[0.07] text-white/75 hover:bg-white/[0.14] hover:text-white'
                          }`}
                        >
                          <span>{tr.label}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
                {engine === 'embed' && combinedTracks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setEngine('hls')}
                    className="text-[11px] font-semibold text-[rgb(var(--c-accent-hi))] hover:underline"
                  >
                    {t('openInHls')}
                  </button>
                )}
              </div>
            )}
          </div>

          {engine === 'embed' && <AdblockTip variant="player" dismissible />}

          {/* Dedicated 18+ External Fallback Bar */}
          {anime.isAdult && (
            <div className="rounded-2xl border border-red-500/30 bg-red-950/30 p-3.5 text-xs text-white/90">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-white">{t('adultTitle')}</p>
                    <p className="text-white/65">{t('adultSub')}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {ADULT_EXTERNAL_SOURCES.map((src) => (
                    <a
                      key={src.id}
                      href={src.buildUrl(anime.title)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 font-semibold text-white transition-colors hover:bg-red-500/80"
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

        {/* Sleek Animeflix / Anilili Episodes Sidebar (Single-Surface, Hairline Dividers) */}
        <aside className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-[#0b0e18] text-white shadow-2xl lg:sticky lg:top-4">
          {/* Flush Anime Page Banner Link */}
          <Link
            href={`/anime/${anime.id}`}
            className="group flex items-center gap-3 bg-white/[0.025] px-4 py-3.5 transition-colors hover:bg-white/[0.07]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={anime.cover}
              alt={anime.title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-14 w-10 shrink-0 rounded-lg object-cover shadow-md ring-1 ring-white/10"
            />
            <div className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold text-[rgb(var(--c-accent-hi))]">
                {t('viewAnimePage')}
              </span>
              <strong className="clamp-2 mt-0.5 text-sm font-bold leading-snug text-white transition-colors group-hover:text-[rgb(var(--c-accent-hi))]">
                {anime.title}
              </strong>
            </div>
            <ArrowUpRight
              className="h-4 w-4 shrink-0 text-white/55 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white"
              aria-hidden="true"
            />
          </Link>

          {/* Episodes Toolbar & Optional Jump/Chunk Filters */}
          <div className="space-y-2.5 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <ListVideo className="h-4 w-4 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                <span>{tt('episodes')}</span>
                <span className="text-xs font-medium tabular-nums text-white/55">
                  {ep}
                  {!unknownEpisodes && total > 1 ? ` / ${total}` : ''}
                </span>
              </h2>

              <div className="inline-flex items-center gap-0.5 rounded-lg bg-white/[0.06] p-0.5">
                <button
                  type="button"
                  onClick={() => setEpView('list')}
                  aria-label="List view"
                  aria-pressed={epView === 'list'}
                  className={`grid h-7 w-7 place-items-center rounded-md transition-colors ${
                    epView === 'list' ? 'bg-[rgb(var(--c-accent))] text-white shadow-sm' : 'text-white/60 hover:text-white'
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
                    epView === 'grid' ? 'bg-[rgb(var(--c-accent))] text-white shadow-sm' : 'text-white/60 hover:text-white'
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
                  className="min-h-[36px] flex-1 rounded-lg border border-white/10 bg-white/[0.05] px-3 text-xs text-white outline-none focus-visible:border-[rgb(var(--c-accent-hi))]"
                />
                <button
                  type="submit"
                  className="min-h-[36px] rounded-lg bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-[rgb(var(--c-accent))]"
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
                        ? 'bg-[rgb(var(--c-accent))] text-white'
                        : 'bg-white/[0.06] text-white/65 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Flush Episode Rows or Clean Compact Grid */}
          {epView === 'list' ? (
            <div className="no-scrollbar flex max-h-[360px] flex-col divide-y divide-white/[0.06] overflow-y-auto lg:max-h-[520px]">
              {visibleSidebarEpisodes.map((n) => {
                const active = n === ep;
                const watched = watchedUpTo > 0 && n <= watchedUpTo;
                const meta = episodeMeta[n];
                const epTitle = meta?.title || episodeTitles?.[n];
                const thumbSrc = meta?.thumbnail || anime.cover;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setEp(n)}
                    className={`group flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-start transition-colors ${
                      active
                        ? 'bg-[rgb(var(--c-accent))]/15 text-white'
                        : 'hover:bg-white/[0.05] text-white/90'
                    }`}
                  >
                    <div className="relative h-11 w-[72px] shrink-0 overflow-hidden rounded-lg bg-black/60 ring-1 ring-white/10">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={thumbSrc}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className={`h-full w-full object-cover transition-transform duration-200 group-hover:scale-105 ${
                          meta?.thumbnail ? '' : 'opacity-60'
                        }`}
                      />
                      <span
                        className={`absolute inset-0 flex items-center justify-center ${
                          active ? 'bg-black/40' : meta?.thumbnail ? 'bg-black/15 opacity-0 group-hover:opacity-100' : 'bg-black/35'
                        } transition-opacity`}
                      >
                        {active ? (
                          <Play className="h-4 w-4 fill-[rgb(var(--c-accent-hi))] text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
                        ) : (
                          <span className="text-[11px] font-bold tabular-nums text-white drop-shadow">
                            {String(n).padStart(2, '0')}
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate text-[13px] font-semibold leading-snug ${
                          active ? 'text-[rgb(var(--c-accent-hi))]' : 'text-white/95'
                        }`}
                      >
                        {epTitle || `${t('episode')} ${n}`}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium tabular-nums text-white/50">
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
                );
              })}
            </div>
          ) : (
            <div className="no-scrollbar grid max-h-[320px] grid-cols-5 gap-1.5 overflow-y-auto p-3.5 sm:grid-cols-8 lg:max-h-[500px] lg:grid-cols-4">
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
                    className={`relative grid min-h-[42px] place-items-center rounded-xl text-xs font-semibold tabular-nums transition-colors ${
                      active
                        ? 'bg-[rgb(var(--c-accent))] text-white shadow-md'
                        : savedOffline
                          ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40 hover:bg-white/15 hover:text-white'
                          : watched
                            ? 'bg-emerald-500/15 text-emerald-300 hover:bg-white/15 hover:text-white'
                            : 'bg-white/[0.06] text-white/80 hover:bg-white/15 hover:text-white'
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
        activeHlsUrl={hlsUrl}
        audio={audio}
        subtitles={combinedTracks}
        downloadedSet={downloadedEpSet}
        onPlayOffline={(targetEp) => {
          if (targetEp !== ep) setEp(targetEp);
          setOfflineMode(true);
        }}
      />
    </div>
  );
}