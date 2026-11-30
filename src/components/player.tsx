'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { DEFAULT_SERVERS, buildEmbedUrl } from '@/lib/servers';

export interface PlayerAnime {
  id: number;
  idMal: number | null;
  title: string;
  cover: string;
}

const LS_CONTINUE = 'loft_continue';

export function Player({
  anime,
  episodes,
  initialEp = 1,
  unknownEpisodes = false
}: {
  anime: PlayerAnime;
  episodes: number;
  initialEp?: number;
  unknownEpisodes?: boolean;
}) {
  const t = useTranslations('player');
  const total = Math.max(1, episodes);
  const maxEp = unknownEpisodes ? 5000 : total;
  const [ep, setEp] = useState(Math.min(initialEp, total));
  const [audio, setAudio] = useState<'sub' | 'dub'>('sub');
  const [serverId, setServerId] = useState(DEFAULT_SERVERS[0].id);
  const [auto, setAuto] = useState(true);
  const [loading, setLoading] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const playingRef = useRef(false);

  useEffect(() => {
    const def = localStorage.getItem('loft_default_server');
    if (def && DEFAULT_SERVERS.some((s) => s.id === def)) setServerId(def);
    setAudio((localStorage.getItem('loft_audio') as 'sub' | 'dub') || 'sub');
  }, []);

  const url = useMemo(() => {
    const srv = DEFAULT_SERVERS.find((s) => s.id === serverId) || DEFAULT_SERVERS[0];
    return buildEmbedUrl(srv, { anilistId: anime.id, malId: anime.idMal, ep, audio }) || '';
  }, [serverId, anime.id, anime.idMal, ep, audio]);

  // Save continue-watching locally
  useEffect(() => {
    try {
      const all = JSON.parse(localStorage.getItem(LS_CONTINUE) || '{}');
      all[anime.id] = { id: anime.id, title: anime.title, cover: anime.cover, ep, updated: Date.now() };
      localStorage.setItem(LS_CONTINUE, JSON.stringify(all));
    } catch {
      /* ignore */
    }
  }, [anime.id, anime.title, anime.cover, ep]);

  // Loading + auto server switch (only when nothing is actually playing)
  useEffect(() => {
    setLoading(true);
    playingRef.current = false;
    const timer = setTimeout(() => {
      setLoading(false);
      if (!auto || playingRef.current) return;
      const idx = DEFAULT_SERVERS.findIndex((s) => s.id === serverId);
      const next = DEFAULT_SERVERS[(idx + 1) % DEFAULT_SERVERS.length];
      if (next && next.id !== serverId && buildEmbedUrl(next, { anilistId: anime.id, malId: anime.idMal, ep, audio })) {
        setServerId(next.id);
      }
    }, 15000);
    return () => clearTimeout(timer);
  }, [url, auto, serverId, anime.id, anime.idMal, ep, audio]);

  // Listen to provider events (MegaPlay forwards postMessage): progress + auto-next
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
      const d = data as { event?: string; type?: string; currentTime?: number; duration?: number };
      if (!d || typeof d !== 'object') return;
      if (d.event === 'time' || d.type === 'watching-log') {
        playingRef.current = true;
        try {
          const all = JSON.parse(localStorage.getItem(LS_CONTINUE) || '{}');
          all[anime.id] = {
            id: anime.id,
            title: anime.title,
            cover: anime.cover,
            ep,
            time: d.currentTime ?? all[anime.id]?.time ?? 0,
            duration: d.duration ?? all[anime.id]?.duration ?? 0,
            updated: Date.now()
          };
          localStorage.setItem(LS_CONTINUE, JSON.stringify(all));
        } catch {
          /* ignore */
        }
      }
      if (d.event === 'complete') {
        setEp((e) => Math.min(maxEp, e + 1));
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [anime.id, anime.title, anime.cover, ep, maxEp]);

  const go = useCallback((delta: number) => setEp((e) => Math.min(maxEp, Math.max(1, e + delta))), [maxEp]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else shellRef.current?.requestFullscreen?.().catch(() => {});
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key.toLowerCase() === 'f') toggleFullscreen();
      else if (e.key.toLowerCase() === 'n') go(1);
      else if (e.key.toLowerCase() === 'p') go(-1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, toggleFullscreen]);

  function reload() {
    setLoading(true);
    const f = frameRef.current;
    if (f) {
      f.src = 'about:blank';
      setTimeout(() => {
        f.src = url;
      }, 60);
    }
  }

  return (
    <div ref={shellRef} className="relative flex min-h-screen flex-col bg-[#05080d] text-white supports-[height:100svh]:min-h-[100svh]">
      {/* ambient glow */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(60%_100%_at_50%_0%,rgba(1,147,233,0.25),transparent)]" />

      {/* Top bar */}
      <header className="relative z-10 flex items-center gap-3 px-4 py-3 md:px-6">
        <Link
          href={`/anime/${anime.id}`}
          className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-white/10 text-lg hover:bg-white/15"
          aria-label={t('back')}
        >
          ←
        </Link>
        <div className="min-w-0 flex-1">
          <strong className="block truncate text-sm md:text-base">{anime.title}</strong>
          <span className="flex items-center gap-2 text-xs text-white/55">
            {t('episode')} {ep}
            {!unknownEpisodes && total > 1 ? ` / ${total}` : ''}
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white/70">
              {DEFAULT_SERVERS.find((s) => s.id === serverId)?.label}
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowSettings((v) => !v)}
          className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 hover:bg-white/15"
          aria-label={t('settings')}
          aria-expanded={showSettings}
        >
          ⚙
        </button>
        <button
          type="button"
          onClick={toggleFullscreen}
          className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 hover:bg-white/15"
          aria-label={t('fullscreen')}
        >
          ⛶
        </button>
      </header>

      {/* Settings popover */}
      {showSettings && (
        <div className="absolute end-4 top-16 z-20 w-[min(360px,calc(100vw-32px))] rounded-2xl border border-white/10 bg-[#0B2235] p-4 shadow-2xl md:end-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{t('autoSwitch')}</p>
              <p className="text-xs text-white/55">{t('autoSwitchSub')}</p>
            </div>
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => setAuto(e.target.checked)}
              className="h-5 w-9 appearance-none rounded-full bg-white/20 transition-colors checked:bg-[rgb(var(--c-accent))] relative before:absolute before:top-0.5 before:left-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
            />
          </div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/50">{t('servers')}</p>
          <div className="flex flex-wrap gap-2">
            {DEFAULT_SERVERS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setServerId(s.id);
                  setShowSettings(false);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  serverId === s.id ? 'bg-[rgb(var(--c-accent))] text-white' : 'bg-white/10 text-white/70 hover:bg-white/15'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Stage */}
      <div className="relative z-10 flex flex-1 items-center justify-center px-2 md:px-6">
        <div
          onDoubleClick={toggleFullscreen}
          className="relative aspect-video w-full max-w-5xl overflow-hidden rounded-2xl border border-white/10 bg-black shadow-[0_20px_60px_rgba(0,0,0,0.6)]"
        >
          {url ? (
            <iframe
              ref={frameRef}
              src={url}
              title={t('videoPlayer')}
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture; clipboard-write"
              allowFullScreen
              referrerPolicy="origin"
              className="absolute inset-0 h-full w-full border-0"
            />
          ) : (
            <div className="grid h-full place-items-center text-white/60">{t('noSource')}</div>
          )}
          {loading && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/70">
              <div className="flex flex-col items-center gap-3">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-[rgb(var(--c-accent-hi))]" />
                <span className="text-sm text-white/70">{t('loading')}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="relative z-10 mt-3 flex flex-wrap items-center justify-center gap-2 px-3 pb-4 md:gap-3">
        <button
          type="button"
          onClick={() => go(-1)}
          disabled={ep <= 1}
          className="rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold hover:bg-white/15 disabled:opacity-40"
        >
          ‹ {t('prev')}
        </button>
        {unknownEpisodes ? (
          <input
            type="number"
            min={1}
            value={ep}
            onChange={(e) => setEp(Math.min(maxEp, Math.max(1, Number(e.target.value) || 1)))}
            className="w-24 rounded-xl border border-white/10 bg-[#0E2A40] px-3 py-2 text-sm"
            aria-label={t('episode')}
          />
        ) : (
          <select
            value={ep}
            onChange={(e) => setEp(Number(e.target.value))}
            className="rounded-xl border border-white/10 bg-[#0E2A40] px-3 py-2 text-sm"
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
          className="rounded-xl bg-[rgb(var(--c-accent))] px-4 py-2 text-sm font-semibold text-white hover:bg-[rgb(var(--c-accent-hi))] disabled:opacity-40"
        >
          {t('next')} ›
        </button>

        <span className="mx-1 hidden h-6 w-px bg-white/10 sm:block" />

        <div className="inline-flex overflow-hidden rounded-xl border border-white/10">
          {(['sub', 'dub'] as const).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => {
                setAudio(a);
                localStorage.setItem('loft_audio', a);
              }}
              className={`px-3 py-2 text-xs font-bold uppercase transition-colors ${
                audio === a ? 'bg-[rgb(var(--c-accent))] text-white' : 'bg-white/10 text-white/70 hover:bg-white/15'
              }`}
            >
              {t(a)}
            </button>
          ))}
        </div>

        <button type="button" onClick={reload} className="rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold hover:bg-white/15">
          ⟳ {t('reload')}
        </button>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold hover:bg-white/15"
        >
          {t('openDirect')} ↗
        </a>
      </div>
    </div>
  );
}