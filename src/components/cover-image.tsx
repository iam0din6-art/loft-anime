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
  mediaType: 'anime' | 'manga' = 'anime'
): Promise<PosterResolution | null> {
  const key = `${mediaType}:${mediaId}`;
  const cached = posterClientCache.get(key);
  if (cached) return Promise.resolve(cached);

  const pending = posterInFlight.get(key);
  if (pending) return pending;

  const qs = mediaType === 'manga' ? '?type=manga' : '';
  const p = fetch(`/api/v1/poster/${mediaId}${qs}`)
    .then((r) => (r.ok ? (r.json() as Promise<PosterResolution>) : null))
    .then((data) => {
      if (data) posterClientCache.set(key, data);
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
  const [activeSrc, setActiveSrc] = useState(src);
  const [failed, setFailed] = useState(!src && !fallbackSrc);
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
      setFailed(true);
    }
  }, [src, fallbackSrc, animeId, mediaType]);

  useEffect(() => {
    // Preserve authentic AniList extraLarge (/cover/large/) posters and all +18 titles without firing extra poster API upgrades
    const alreadyHighResAniList = Boolean(src && src.includes('/cover/large/'));
    if (!animeId || !preferHighRes || isAdult || alreadyHighResAniList || upgradedRef.current) return;
    let cancelled = false;

    const tryUpgradeHighRes = async () => {
      if (cancelled || upgradedRef.current) return;
      upgradedRef.current = true;
      const res = await fetchPosterResolution(animeId, mediaType);
      if (cancelled || !res) return;

      const pool = [res.poster, ...(res.candidates || [])].filter(
        (u): u is string => Boolean(u && u !== activeSrc && !triedSetRef.current.has(u))
      );
      if (!pool.length) return;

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

    if (loading === 'eager') {
      tryUpgradeHighRes();
      return () => {
        cancelled = true;
      };
    }

    const node = imgRef.current || containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      tryUpgradeHighRes();
      return () => {
        cancelled = true;
      };
    }

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          tryUpgradeHighRes();
        }
      },
      { rootMargin: '260px' }
    );
    io.observe(node);

    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [animeId, mediaType, isAdult, preferHighRes, loading, activeSrc, src]);

  async function handleImgError() {
    if (activeSrc) triedSetRef.current.add(activeSrc);

    if (fallbackSrc && !triedSetRef.current.has(fallbackSrc)) {
      triedSetRef.current.add(fallbackSrc);
      setActiveSrc(fallbackSrc);
      return;
    }

    if (animeId) {
      const res = await fetchPosterResolution(animeId, mediaType);
      const pool = [res?.poster, ...(res?.candidates || []), res?.fanart].filter(
        (u): u is string => Boolean(u && !triedSetRef.current.has(u))
      );
      if (pool.length > 0) {
        triedSetRef.current.add(pool[0]);
        setActiveSrc(pool[0]);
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
