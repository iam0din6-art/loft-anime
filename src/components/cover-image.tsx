'use client';

import { useEffect, useRef, useState } from 'react';
import { Film } from 'lucide-react';

interface PosterResolution {
  poster: string | null;
  fanart: string | null;
  candidates: string[];
}

const posterClientCache = new Map<string, PosterResolution>();
const posterInFlight = new Map<string, Promise<PosterResolution | null>>();

function fetchPosterResolution(
  mediaId: number,
  mediaType: 'anime' | 'manga' = 'anime',
  fallbackTitle?: string
): Promise<PosterResolution | null> {
  const key = `${mediaType}:${mediaId}`;
  const cached = posterClientCache.get(key);
  if (cached) return Promise.resolve(cached);

  const pending = posterInFlight.get(key);
  if (pending) return pending;

  const qs = new URLSearchParams();
  if (mediaType === 'manga') qs.set('type', 'manga');
  if (fallbackTitle?.trim()) qs.set('title', fallbackTitle.trim().slice(0, 120));
  const queryStr = qs.toString() ? `?${qs.toString()}` : '';

  const p = fetch(`/api/v1/poster/${mediaId}${queryStr}`)
    .then((r) => (r.ok ? (r.json() as Promise<PosterResolution>) : null))
    .then((data) => {
      if (data && (data.poster || data.fanart || (Array.isArray(data.candidates) && data.candidates.length > 0))) {
        posterClientCache.set(key, data);
      }
      return data;
    })
    .catch(() => null)
    .finally(() => {
      posterInFlight.delete(key);
    });

  posterInFlight.set(key, p);
  return p;
}

export function CoverImage({
  src,
  fallbackSrc,
  animeId,
  mediaType = 'anime',
  isAdult = false,
  preferHighRes = true,
  alt = '',
  className = 'h-full w-full object-cover',
  fallbackTitle,
  loading = 'lazy'
}: {
  src: string;
  fallbackSrc?: string | null;
  animeId?: number;
  mediaType?: 'anime' | 'manga';
  isAdult?: boolean;
  preferHighRes?: boolean;
  alt?: string;
  className?: string;
  fallbackTitle?: string;
  loading?: 'lazy' | 'eager';
}) {
  const [activeSrc, setActiveSrc] = useState(src || fallbackSrc || '');
  const [failed, setFailed] = useState(!src && !fallbackSrc && !animeId);
  const triedSetRef = useRef<Set<string>>(new Set());
  const imgRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const upgradedRef = useRef(false);

  useEffect(() => {
    triedSetRef.current = new Set();
    upgradedRef.current = false;
    if (src) {
      setActiveSrc(src);
      setFailed(false);
    } else if (fallbackSrc) {
      setActiveSrc(fallbackSrc);
      setFailed(false);
    } else {
      setActiveSrc('');
      setFailed(!animeId);
    }
  }, [src, fallbackSrc, animeId, mediaType]);

  useEffect(() => {
    if (!animeId || upgradedRef.current) return;
    const isMissingCover = !activeSrc;
    const alreadyHighResAniList = Boolean(src && src.includes('/cover/large/'));
    if (!isMissingCover && (!preferHighRes || isAdult || alreadyHighResAniList)) return;

    let cancelled = false;

    const tryResolvePoster = async () => {
      if (cancelled || upgradedRef.current) return;
      upgradedRef.current = true;
      const res = await fetchPosterResolution(animeId, mediaType, fallbackTitle);
      if (cancelled || !res) {
        if (isMissingCover && !cancelled) setFailed(true);
        return;
      }

      const pool = [res.poster, ...(res.candidates || []), ...(isMissingCover ? [res.fanart] : [])].filter(
        (u): u is string => Boolean(u && u !== activeSrc && !triedSetRef.current.has(u))
      );
      if (!pool.length) {
        if (isMissingCover && !cancelled) setFailed(true);
        return;
      }

      if (isMissingCover) {
        triedSetRef.current.add(pool[0]);
        setActiveSrc(pool[0]);
        setFailed(false);
        return;
      }

      const isSmallSource = src.includes('/cover/medium/') || src.includes('/cover/small/');
      const minWidth = isSmallSource ? 420 : 540;

      for (const candidate of pool.slice(0, 3)) {
        if (cancelled) return;
        const ok = await new Promise<boolean>((resolve) => {
          const pre = new window.Image();
          pre.referrerPolicy = 'no-referrer';
          pre.onload = () => {
            const isPortrait = pre.naturalHeight >= pre.naturalWidth * 1.12;
            const isCrisp = pre.naturalWidth >= minWidth && pre.naturalHeight >= 680;
            resolve(isPortrait && isCrisp);
          };
          pre.onerror = () => resolve(false);
          pre.src = candidate;
        });
        if (ok && !cancelled) {
          setActiveSrc(candidate);
          setFailed(false);
          return;
        }
      }
    };

    if (loading === 'eager' || isMissingCover) {
      tryResolvePoster();
      return () => {
        cancelled = true;
      };
    }

    const node = imgRef.current || containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      tryResolvePoster();
      return () => {
        cancelled = true;
      };
    }

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          tryResolvePoster();
        }
      },
      { rootMargin: '260px' }
    );
    io.observe(node);

    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [animeId, mediaType, isAdult, preferHighRes, loading, activeSrc, src, fallbackTitle]);

  useEffect(() => {
    const img = imgRef.current;
    if (img && activeSrc && img.complete && img.naturalWidth === 0) {
      void handleImgError();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSrc]);

  async function handleImgError() {
    if (activeSrc) triedSetRef.current.add(activeSrc);

    const makeProxyUrl = (raw: string) =>
      raw.includes('mangadex.org')
        ? `/api/v1/manga/image?url=${encodeURIComponent(raw)}`
        : `/api/v1/cover-proxy?url=${encodeURIComponent(raw)}`;

    if (activeSrc.startsWith('https://')) {
      const proxied = makeProxyUrl(activeSrc);
      if (!triedSetRef.current.has(proxied)) {
        triedSetRef.current.add(proxied);
        setActiveSrc(proxied);
        return;
      }
    }

    if (fallbackSrc && !triedSetRef.current.has(fallbackSrc)) {
      triedSetRef.current.add(fallbackSrc);
      setActiveSrc(fallbackSrc);
      return;
    }

    if (animeId) {
      const res = await fetchPosterResolution(animeId, mediaType, fallbackTitle);
      const rawPool = [res?.poster, ...(res?.candidates || []), res?.fanart].filter(
        (u): u is string => Boolean(u)
      );
      const expanded: string[] = [];
      for (const u of rawPool) {
        if (!triedSetRef.current.has(u)) expanded.push(u);
        if (u.startsWith('https://')) {
          const proxied = makeProxyUrl(u);
          if (!triedSetRef.current.has(proxied)) expanded.push(proxied);
        }
      }
      if (expanded.length > 0) {
        triedSetRef.current.add(expanded[0]);
        setActiveSrc(expanded[0]);
        return;
      }
    }

    setFailed(true);
  }

  if (failed || !activeSrc) {
    return (
      <div
        ref={containerRef}
        className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-raised via-card to-surface p-3 text-center text-muted"
      >
        <Film className="h-7 w-7 opacity-60" aria-hidden="true" />
        {fallbackTitle && <span className="clamp-2 text-xs font-medium text-text/80">{fallbackTitle}</span>}
      </div>
    );
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      ref={imgRef}
      src={activeSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={handleImgError}
      className={className}
    />
  );
}
