'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { DEFAULT_SERVERS, buildEmbedUrl } from '@/lib/servers';

export interface PlayerAnime {
  id: number;
  idMal: number | null;
  title: string;
}

export function Player({ anime, episodes, initialEp = 1 }: { anime: PlayerAnime; episodes: number; initialEp?: number }) {
  const total = Math.max(1, episodes);
  const [ep, setEp] = useState(Math.min(initialEp, total));
  const [audio, setAudio] = useState<'sub' | 'dub'>('sub');
  const [serverId, setServerId] = useState(DEFAULT_SERVERS[0].id);
  const [auto, setAuto] = useState(true);
  const [loading, setLoading] = useState(true);
  const frameRef = useRef<HTMLIFrameElement>(null);

  const url = useMemo(() => {
    const srv = DEFAULT_SERVERS.find((s) => s.id === serverId) || DEFAULT_SERVERS[0];
    return buildEmbedUrl(srv, { anilistId: anime.id, malId: anime.idMal, ep, audio }) || '';
  }, [serverId, anime.id, anime.idMal, ep, audio]);

  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(() => {
      setLoading(false);
      if (auto) {
        const idx = DEFAULT_SERVERS.findIndex((s) => s.id === serverId);
        const next = DEFAULT_SERVERS[(idx + 1) % DEFAULT_SERVERS.length];
        if (next && next.id !== serverId && buildEmbedUrl(next, { anilistId: anime.id, malId: anime.idMal, ep, audio })) {
          setServerId(next.id);
        }
      }
    }, 15000);
    return () => clearTimeout(timer);
  }, [url, auto, serverId, anime.id, anime.idMal, ep, audio]);

  function go(delta: number) {
    setEp((e) => Math.min(total, Math.max(1, e + delta)));
  }

  return (
    <div className="flex min-h-screen flex-col bg-black text-white">
      <header className="flex items-center gap-3 px-4 py-3">
        <Link href={`/anime/${anime.id}`} className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 hover:bg-white/20">
          ←
        </Link>
        <div className="min-w-0 flex-1">
          <strong className="block truncate">{anime.title}</strong>
          <span className="text-sm text-white/60">
            Episode {ep}
            {total > 1 ? ` / ${total}` : ''}
          </span>
        </div>
      </header>

      <div className="relative flex-1 bg-black" style={{ minHeight: '50vh' }}>
        {url ? (
          <iframe
            ref={frameRef}
            src={url}
            title="Video player"
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture; clipboard-write"
            allowFullScreen
            referrerPolicy="origin"
            className="absolute inset-0 h-full w-full border-0 bg-black"
          />
        ) : (
          <div className="grid h-full place-items-center text-white/60">No source for this title.</div>
        )}
        {loading && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/60 text-white/70">Loading player…</div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#04121E] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => go(-1)} disabled={ep <= 1} className="rounded-lg bg-[#0E2A40] px-3 py-2 text-sm font-semibold disabled:opacity-40">
            ‹ Prev
          </button>
          <select
            value={ep}
            onChange={(e) => setEp(Number(e.target.value))}
            className="rounded-lg border border-line/20 bg-[#0E2A40] px-3 py-2 text-sm"
          >
            {Array.from({ length: total }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                Episode {i + 1}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => go(1)} disabled={ep >= total} className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">
            Next ›
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex overflow-hidden rounded-lg border border-line/20">
            {(['sub', 'dub'] as const).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setAudio(a)}
                className={`px-3 py-2 text-xs font-bold uppercase ${audio === a ? 'bg-accent text-white' : 'bg-[#0E2A40] text-white/70'}`}
              >
                {a}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              const f = frameRef.current;
              if (f) {
                f.src = 'about:blank';
                setTimeout(() => {
                  f.src = url;
                }, 60);
              }
            }}
            className="rounded-lg bg-[#0E2A40] px-3 py-2 text-sm font-semibold"
          >
            Reload
          </button>
          <a href={url} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#0E2A40] px-3 py-2 text-sm font-semibold">
            Open direct ↗
          </a>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 bg-[#04121E] px-4 pb-4">
        <label className="mr-2 inline-flex items-center gap-2 text-xs text-white/60">
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="accent-[rgb(var(--c-accent))]" />
          Auto-switch
        </label>
        {DEFAULT_SERVERS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setServerId(s.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              serverId === s.id ? 'bg-[rgb(var(--c-accent))] text-white' : 'bg-[#0E2A40] text-white/70'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}