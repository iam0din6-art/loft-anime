'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import {
  ANILIST_API,
  WATCH_MEDIA_QUERY,
  coverOf,
  titleOf,
  type Media,
  type StreamingEpisodeInfo
} from '@/lib/anilist-helpers';
import { fallbackAnimeDetail, resolveEffectiveAdultBrowser } from '@/lib/catalog-fallback';
import { Player, type PlayerEpisodeMeta } from './player';

type WatchMedia = Media & {
  streamingEpisodes?: StreamingEpisodeInfo[] | null;
};

export function WatchClientFallback({
  id,
  locale,
  initialEp,
  allowAdult
}: {
  id: number;
  locale: string;
  initialEp: number;
  allowAdult: boolean;
}) {
  const tt = useTranslations();
  const [media, setMedia] = useState<WatchMedia | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'notFound' | 'error'>('loading');

  const load = useCallback(async () => {
    setStatus('loading');
    const effectiveAdult = resolveEffectiveAdultBrowser(allowAdult);
    const tryFallback = async () => {
      const fb = await fallbackAnimeDetail(id, true).catch(() => null);
      if (!fb) return false;
      if (fb.isAdult && !effectiveAdult) {
        setStatus('notFound');
        return true;
      }
      setMedia(fb as WatchMedia);
      setStatus('ready');
      return true;
    };

    try {
      const res = await fetch(ANILIST_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: WATCH_MEDIA_QUERY, variables: { id } })
      });
      if (!res.ok) {
        if (await tryFallback()) return;
        setStatus('error');
        return;
      }
      const json = (await res.json()) as { data?: { Media?: WatchMedia | null } };
      const m = json.data?.Media ?? null;
      if (!m || (m.isAdult && !effectiveAdult)) {
        setStatus('notFound');
        return;
      }
      setMedia(m);
      setStatus('ready');
    } catch {
      if (await tryFallback()) return;
      setStatus('error');
    }
  }, [id, allowAdult]);

  useEffect(() => {
    void load();
  }, [load]);

  if (status === 'loading') {
    return (
      <div className="wrap py-12" aria-busy="true">
        <div className="aspect-video w-full animate-pulse rounded-2xl bg-surface/70" />
      </div>
    );
  }

  if (status === 'notFound') {
    return (
      <div className="wrap py-20 text-center">
        <p className="font-display text-5xl font-bold text-accent-hi">404</p>
        <h1 className="mt-3 text-xl font-bold text-text">{tt('notFound.title')}</h1>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/" className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white">
            {tt('notFound.home')}
          </Link>
        </div>
      </div>
    );
  }

  if (status === 'error' || !media) {
    return (
      <div className="wrap py-20 text-center text-muted">
        <p className="mb-4">{tt('browse.failed')}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2.5 font-semibold text-white transition-colors hover:bg-accent-hi"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>{tt('browse.retry')}</span>
        </button>
      </div>
    );
  }

  const episodeMeta: Record<number, PlayerEpisodeMeta> = {};
  (media.streamingEpisodes || []).forEach((ep, idx) => {
    const raw = (ep.title || '').trim();
    const numMatch = raw.match(/(?:Episode|Episódio|Ep\.?)\s*(\d+)/i);
    const num = numMatch ? Number(numMatch[1]) : idx + 1;
    if (Number.isInteger(num) && num > 0) {
      episodeMeta[num] = {
        title: raw.replace(/^(?:Episode|Episódio|Ep\.?)\s*\d+\s*[-–—:]?\s*/i, '').trim() || raw || null,
        thumbnail: ep.thumbnail || null,
        length: null
      };
    }
  });

  return (
    <Player
      anime={{
        id: media.id,
        idMal: media.idMal,
        title: titleOf(media, locale),
        cover: coverOf(media),
        banner: media.bannerImage || null,
        format: media.format,
        year: media.seasonYear,
        score: media.averageScore,
        genres: media.genres,
        tags: media.tags,
        isAdult: media.isAdult
      }}
      episodes={media.episodes || 1}
      initialEp={initialEp}
      unknownEpisodes={!media.episodes}
      episodeMeta={episodeMeta}
    />
  );
}
