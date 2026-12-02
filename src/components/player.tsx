'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  ExternalLink,
  Lightbulb,
  LightbulbOff,
  ListVideo,
  Maximize,
  Minimize,
  Play,
  RotateCw,
  Server,
  Settings2,
  TvMinimalPlay
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { ADULT_EXTERNAL_SOURCES, DEFAULT_SERVERS, buildEmbedUrl } from '@/lib/servers';
import { ANILIST_STATUSES, type AniListStatus, useAuth } from './auth-provider';
import { HlsVideoPlayer, type HlsSubtitleTrack } from './hls-player';
import { AdblockTip } from './adblock-tip';

export interface PlayerAnime {
  id: number;
  idMal: number | null;
  title: string;
  cover: string;
  isAdult?: boolean;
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

export function Player({
  anime,
  episodes,
  initialEp = 1,
  unknownEpisodes = false,
  episodeTitles
}: {
  anime: PlayerAnime;
  episodes: number;
  initialEp?: number;
  unknownEpisodes?: boolean;
  episodeTitles?: Record<number, string>;
}) {
  const locale = useLocale();
  const t = useTranslations('player');
  const tt = useTranslations('tabs');
  const tAl = useTranslations('anilistSync');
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
  const [lightsOff, setLightsOff] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [serverHealth, setServerHealth] = useState<Record<string, boolean>>({});
  const [manualOverride, setManualOverride] = useState(false);
  const [anilistSynced, setAnilistSynced] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [skipIntervals, setSkipIntervals] = useState<SkipInterval[]>([]);

  // HLS state
  const [hlsUrl, setHlsUrl] = useState('');
  const [customStreamInput, setCustomStreamInput] = useState('');
  const [hlsTracks, setHlsTracks] = useState<HlsSubtitleTrack[]>([]);
  const [hlsResolving, setHlsResolving] = useState(false);
  const [hlsQuality, setHlsQuality] = useState('highest');
  const [hlsSpeed, setHlsSpeed] = useState(1);
  const [aniSkipMode, setAniSkipMode] = useState<'off' | 'button' | 'auto'>('button');
  const [autoSyncSubs, setAutoSyncSubs] = useState(true);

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
    setAutoSyncSubs(localStorage.getItem('loft_auto_sync_subs') !== '0');
  }, []);

  const availableServers = useMemo(() => {
    return DEFAULT_SERVERS.filter((s) =>
      Boolean(buildEmbedUrl(s, { anilistId: anime.id, malId: anime.idMal, ep, audio }))
    );
  }, [anime.id, anime.idMal, ep, audio]);

  const url = useMemo(() => {
    const srv = availableServers.find((s) => s.id === serverId) || availableServers[0] || DEFAULT_SERVERS[0];
    return buildEmbedUrl(srv, { anilistId: anime.id, malId: anime.idMal, ep, audio }) || '';
  }, [availableServers, serverId, anime.id, anime.idMal, ep, audio]);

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

  // Try resolving HLS stream when HLS Theater mode is active
  useEffect(() => {
    if (engine !== 'hls') return;
    const customEndpoint = (localStorage.getItem('loft_hls_api') || '').trim();
    let alive = true;
    setHlsResolving(true);
    const params = new URLSearchParams({ title: anime.title, ep: String(ep), audio });
    if (customEndpoint) params.set('endpoint', customEndpoint);

    fetch(`/api/player/hls?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            configured?: boolean;
            sources?: Array<{ url: string }>;
            tracks?: HlsSubtitleTrack[];
            intro?: { start?: number; end?: number };
            outro?: { start?: number; end?: number };
          } | null
        ) => {
          if (!alive) return;
          if (d?.sources?.length) {
            setHlsUrl(d.sources[0].url);
            setCustomStreamInput(d.sources[0].url);
            setHlsTracks(Array.isArray(d.tracks) ? d.tracks : []);
            const extraSkips: SkipInterval[] = [];
            if (typeof d.intro?.start === 'number' && typeof d.intro?.end === 'number') {
              extraSkips.push({ type: 'op', startTime: d.intro.start, endTime: d.intro.end });
            }
            if (typeof d.outro?.start === 'number' && typeof d.outro?.end === 'number') {
              extraSkips.push({ type: 'ed', startTime: d.outro.start, endTime: d.outro.end });
            }
            if (extraSkips.length) setSkipIntervals((prev) => (prev.length ? prev : extraSkips));
          } else {
            setHlsTracks([]);
          }
        }
      )
      .catch(() => {})
      .finally(() => {
        if (alive) setHlsResolving(false);
      });

    return () => {
      alive = false;
    };
  }, [engine, anime.title, ep, audio]);

  // Built-in embed server health check
  useEffect(() => {
    if (engine !== 'embed') return;
    let alive = true;
    const params = new URLSearchParams({
      anilistId: String(anime.id),
      ep: String(ep),
      audio
    });
    if (anime.idMal) params.set('malId', String(anime.idMal));

    fetch(`/api/servers/resolve?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { servers?: ResolvedServerInfo[] } | null) => {
        if (!alive || !data?.servers?.length) return;
        const healthMap: Record<string, boolean> = {};
        for (const s of data.servers) {
          healthMap[s.id] = s.healthy;
        }
        setServerHealth(healthMap);

        if (autoRef.current && !manualOverrideRef.current && !playingRef.current) {
          const activeId = serverIdRef.current;
          const currentHealthy = healthMap[activeId];
          if (currentHealthy === false) {
            const firstHealthy = data.servers.find((s) => s.healthy);
            if (firstHealthy && firstHealthy.id !== activeId) {
              setServerId(firstHealthy.id);
            }
          }
        }
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, [engine, anime.id, anime.idMal, ep, audio]);

  // Fetch AniSkip OP/ED Intro & Outro timestamps
  useEffect(() => {
    if (!anime.idMal) {
      setSkipIntervals([]);
      return;
    }
    let alive = true;
    fetch(`/api/player/skip-times?malId=${anime.idMal}&ep=${ep}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { intervals?: SkipInterval[] } | null) => {
        if (alive) setSkipIntervals(Array.isArray(d?.intervals) ? d.intervals : []);
      })
      .catch(() => {
        if (alive) setSkipIntervals([]);
      });
    return () => {
      alive = false;
    };
  }, [anime.idMal, ep]);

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
          className="fixed inset-0 z-20 bg-black/92 backdrop-blur-xs transition-opacity"
        />
      )}

      {/* Top Theater Bar */}
      <header
        className={`relative z-20 flex items-center gap-2.5 px-3 py-3 transition-opacity md:px-6 ${
          lightsOff ? 'opacity-25 hover:opacity-100' : ''
        }`}
      >
        <Link
          href={`/anime/${anime.id}`}
          className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-white/10 transition-colors hover:bg-white/20"
          aria-label={t('back')}
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0 flex-1">
          <strong className="block truncate text-sm md:text-base">{anime.title}</strong>
          <span className="flex flex-wrap items-center gap-2 text-xs text-white/65 tabular-nums">
            <span>
              {t('episode')} {ep}
              {!unknownEpisodes && total > 1 ? ` / ${total}` : ''}
              {episodeTitles?.[ep] ? ` — ${episodeTitles[ep]}` : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {engine === 'hls'
                ? 'HLS Theater'
                : DEFAULT_SERVERS.find((s) => s.id === serverId)?.label}
            </span>
            {anime.isAdult && (
              <>
                <span aria-hidden="true">·</span>
                <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">18+</span>
              </>
            )}
          </span>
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
      </header>

      {/* Settings popover */}
      {showSettings && (
        <div className="absolute end-3 top-16 z-30 w-[min(360px,calc(100vw-24px))] rounded-2xl border border-white/15 bg-[#0d101c] p-4 text-white shadow-2xl md:end-6">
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
          <div className="mb-4 flex items-center justify-between gap-3">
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
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/55">{t('servers')}</p>
          <div className="flex flex-wrap gap-2">
            {availableServers.map((s) => {
              const healthy = serverHealth[s.id];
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
                      : 'bg-white/10 text-white/80 hover:bg-white/20'
                  }`}
                >
                  <span>{s.label}</span>
                  {healthy !== undefined && (
                    <span
                      className={`h-2 w-2 rounded-full ${healthy ? 'bg-emerald-400' : 'bg-amber-400'}`}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
          <p className="mt-3.5 border-t border-white/10 pt-2.5 text-[11px] text-white/50">{t('shortcuts')}</p>
        </div>
      )}

      {/* Theater Grid */}
      <div className="relative mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-5 px-2 pb-6 md:px-6 lg:grid-cols-[minmax(0,1fr)_310px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-3">
          {/* Stage: Embed or Native HLS Player */}
          <div className={lightsOff ? 'relative z-30' : 'relative z-10'}>
          {engine === 'hls' ? (
            hlsUrl ? (
              <HlsVideoPlayer
                src={hlsUrl}
                poster={anime.cover}
                tracks={hlsTracks}
                skipIntervals={skipIntervals}
                aniSkipMode={aniSkipMode}
                defaultQuality={hlsQuality}
                defaultSpeed={hlsSpeed}
                initialTime={savedContinueTime}
                preferredLang={locale}
                autoSyncSubs={autoSyncSubs}
                autoNext={autoNext}
                labels={{
                  quality: t('quality'),
                  speed: t('speed'),
                  auto: t('auto'),
                  subtitles: t('subtitles'),
                  subtitlesOff: t('subtitlesOff'),
                  skipIntro: t('skipIntro'),
                  skipOutro: t('skipOutro'),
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
              className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-black shadow-[0_20px_60px_rgba(0,0,0,0.65)]"
            >
              {url ? (
                <iframe
                  key={`${url}-${reloadNonce}`}
                  ref={frameRef}
                  src={url}
                  title={t('videoPlayer')}
                  allow="autoplay; fullscreen; encrypted-media; picture-in-picture; clipboard-write"
                  allowFullScreen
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
              {loading && (
                <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/75 backdrop-blur-xs">
                  <div className="flex flex-col items-center gap-3">
                    <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/20 border-t-[rgb(var(--c-accent-hi))]" />
                    <span className="text-sm text-white/80">{t('loading')}</span>
                  </div>
                </div>
              )}
            </div>
          )}
          </div>

          {/* Quick Server & Engine Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="me-1 inline-flex items-center gap-1 text-xs font-medium text-white/60">
                <Server className="h-3.5 w-3.5" aria-hidden="true" />
                {t('servers')}:
              </span>
              {availableServers.map((s) => {
                const active = engine === 'embed' && serverId === s.id;
                const healthy = serverHealth[s.id];
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setEngine('embed');
                      setManualOverride(true);
                      setServerId(s.id);
                    }}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[rgb(var(--c-accent))] text-white shadow-sm'
                        : healthy === false
                          ? 'bg-white/5 text-white/40 hover:bg-white/15 hover:text-white/75'
                          : 'bg-white/10 text-white/80 hover:bg-white/20'
                    }`}
                  >
                    {healthy !== undefined && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${healthy ? 'bg-emerald-400' : 'bg-amber-400'}`}
                        aria-hidden="true"
                      />
                    )}
                    <span>{s.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setEngine('hls')}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  engine === 'hls'
                    ? 'bg-[rgb(var(--c-accent))] text-white shadow-sm'
                    : 'bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                <TvMinimalPlay className="h-3.5 w-3.5" aria-hidden="true" />
                <span>HLS</span>
              </button>
            </div>

            <div className="inline-flex overflow-hidden rounded-xl border border-white/15">
              {(['sub', 'dub'] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => {
                    setAudio(a);
                    localStorage.setItem('loft_audio', a);
                  }}
                  className={`min-h-[34px] px-3 py-1 text-xs font-bold uppercase transition-colors ${
                    audio === a ? 'bg-[rgb(var(--c-accent))] text-white' : 'bg-white/10 text-white/75 hover:bg-white/20'
                  }`}
                >
                  {t(a)}
                </button>
              ))}
            </div>
          </div>

          {/* Episode & Action Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => go(-1)}
                disabled={ep <= 1}
                className="inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-white/10 px-3.5 py-2 text-sm font-semibold hover:bg-white/20 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                {t('prev')}
              </button>

              {unknownEpisodes ? (
                <input
                  type="number"
                  min={1}
                  value={ep}
                  onChange={(e) => setEp(Math.min(maxEp, Math.max(1, Number(e.target.value) || 1)))}
                  className="min-h-[42px] w-24 rounded-xl border border-white/15 bg-[#0e1322] px-3 py-2 text-sm tabular-nums text-white"
                  aria-label={t('episode')}
                />
              ) : (
                <select
                  value={ep}
                  onChange={(e) => setEp(Number(e.target.value))}
                  aria-label={t('episode')}
                  className="min-h-[42px] rounded-xl border border-white/15 bg-[#0e1322] px-3 py-2 text-sm tabular-nums text-white"
                >
                  {Array.from({ length: total }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {t('episode')} {i + 1}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => go(1)}
                disabled={!unknownEpisodes && ep >= total}
                className="inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-[rgb(var(--c-accent))] px-4 py-2 text-sm font-semibold text-white hover:bg-[rgb(var(--c-accent-hi))] disabled:opacity-40"
              >
                {t('next')}
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
                    className="min-h-[42px] rounded-xl border border-white/15 bg-[#0e1322] px-3 py-2 text-xs font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--c-accent-hi))] disabled:opacity-50"
                  >
                    {ANILIST_STATUSES.map((st) => (
                      <option key={st} value={st}>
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
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-sm font-semibold hover:bg-white/20"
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
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-sm font-semibold hover:bg-white/20"
                >
                  <RotateCw className="h-4 w-4" aria-hidden="true" />
                  {t('reload')}
                </button>
              )}

              {url && engine === 'embed' && (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-sm font-semibold hover:bg-white/20"
                >
                  {t('openDirect')}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          {/* AniSkip OP/ED Intro & Outro timestamps */}
          {skipIntervals.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-white/75 tabular-nums">
              {skipIntervals.map((iv) => (
                <span key={`${iv.type}-${iv.startTime}`}>
                  {iv.type === 'op'
                    ? t('introAt', { start: fmtSec(iv.startTime), end: fmtSec(iv.endTime) })
                    : t('outroAt', { start: fmtSec(iv.startTime), end: fmtSec(iv.endTime) })}
                </span>
              ))}
            </div>
          )}

          {/* Adblock / Brave recommendation banner */}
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

        {/* Episodes Sidebar Drawer */}
        <aside className="rounded-2xl border border-white/10 bg-[#0d101c]/90 p-3.5 text-white lg:sticky lg:top-4">
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <ListVideo className="h-4 w-4 text-[rgb(var(--c-accent-hi))]" aria-hidden="true" />
              <span>{tt('episodes')}</span>
            </h2>
            <span className="text-xs font-semibold tabular-nums text-white/75">
              {ep}
              {!unknownEpisodes && total > 1 ? ` / ${total}` : ''}
            </span>
          </div>

          {epChunks.length > 0 && (
            <div className="no-scrollbar mb-3 flex items-center gap-1.5 overflow-x-auto pb-1">
              {epChunks.map((c, idx) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => setChunkIdx(idx)}
                  className={`min-h-[32px] shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors ${
                    chunkIdx === idx
                      ? 'bg-[rgb(var(--c-accent))] text-white'
                      : 'bg-white/10 text-white/70 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}

          <div className="no-scrollbar grid max-h-[300px] grid-cols-5 gap-1.5 overflow-y-auto sm:grid-cols-8 lg:max-h-[480px] lg:grid-cols-4">
            {visibleSidebarEpisodes.map((n) => {
              const active = n === ep;
              const watched = watchedUpTo > 0 && n <= watchedUpTo;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => setEp(n)}
                  className={`relative grid min-h-[42px] place-items-center rounded-xl border text-xs font-semibold tabular-nums transition-colors ${
                    active
                      ? 'border-[rgb(var(--c-accent-hi))] bg-[rgb(var(--c-accent))] text-white shadow'
                      : watched
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:border-white/30 hover:bg-white/15 hover:text-white'
                        : 'border-white/10 bg-white/5 text-white/75 hover:border-white/30 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  {n}
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}