'use client';

import { useEffect, useRef, useState } from 'react';
import { BookOpen, Film } from 'lucide-react';
import { isPlaceholderCoverUrl, upgradeCoverUrl } from '@/lib/anilist-helpers';

interface PosterResolution {
  poster: string | null;
  fanart: string | null;
  candidates: string[];
}

const posterClientCache = new Map<string, PosterResolution>();
const posterInFlight = new Map<string, Promise<PosterResolution | null>>();

function makeCoverProxyUrl(raw: string): string {
  return raw.includes('mangadex.org')
    ? `/api/v1/manga/image?url=${encodeURIComponent(raw)}`
    : `/api/v1/cover-proxy?url=${encodeURIComponent(raw)}`;
}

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
  imageRole = 'poster',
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
  imageRole?: 'poster' | 'banner';
  alt?: string;
  className?: string;
  fallbackTitle?: string;
  loading?: 'lazy' | 'eager';
}) {
  const safeSrc = isPlaceholderCoverUrl(src) ? '' : src;
  const safeFallback = isPlaceholderCoverUrl(fallbackSrc) ? '' : fallbackSrc || '';
  const upgradedSrc = upgradeCoverUrl(safeSrc) || safeSrc;
  const upgradedFallback = upgradeCoverUrl(safeFallback) || safeFallback;
  const [activeSrc, setActiveSrc] = useState(upgradedSrc || upgradedFallback || '');
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(!upgradedSrc && !upgradedFallback && !animeId);
  const triedSetRef = useRef<Set<string>>(new Set());
  const retriedOnceRef = useRef(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const upgradedRef = useRef(false);
  const prevKeyRef = useRef(`${src}|${fallbackSrc || ''}|${animeId || ''}|${mediaType}`);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const nextKey = `${src}|${fallbackSrc || ''}|${animeId || ''}|${mediaType}`;
    if (prevKeyRef.current === nextKey) return;
    prevKeyRef.current = nextKey;

    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    triedSetRef.current = new Set();
    retriedOnceRef.current = false;
    upgradedRef.current = false;
    setLoaded(false);
    const nextSafeSrc = isPlaceholderCoverUrl(src) ? '' : src;
    const nextSafeFallback = isPlaceholderCoverUrl(fallbackSrc) ? '' : fallbackSrc || '';
    const nextUpgradedSrc = upgradeCoverUrl(nextSafeSrc) || nextSafeSrc;
    const nextUpgradedFallback = upgradeCoverUrl(nextSafeFallback) || nextSafeFallback;
    if (nextUpgradedSrc) {
      setActiveSrc(nextUpgradedSrc);
      setFailed(false);
    } else if (nextUpgradedFallback) {
      setActiveSrc(nextUpgradedFallback);
      setFailed(false);
    } else {
      setActiveSrc('');
      setFailed(!animeId);
    }
  }, [src, fallbackSrc, animeId, mediaType]);

  useEffect(() => {
    if (!animeId || upgradedRef.current) return;
    const isBanner = imageRole === 'banner';
    const isMissingCover = !activeSrc || isPlaceholderCoverUrl(activeSrc);
    const natW = imgRef.current && imgRef.current.complete ? imgRef.current.naturalWidth : 0;
    const natH = imgRef.current && imgRef.current.complete ? imgRef.current.naturalHeight : 0;
    const isLikelyLowRes = isBanner
      ? Boolean(natW > 0 && natW < 1000) ||
        Boolean(natH > 0 && natH < 600) ||
        Boolean(
          safeSrc &&
            (safeSrc.includes('/banner/') ||
              safeSrc.includes('/cover/') ||
              safeSrc.includes('/small/') ||
              safeSrc.includes('/medium/'))
        )
      : Boolean(safeSrc && (safeSrc.includes('/cover/medium/') || safeSrc.includes('/cover/small/'))) ||
        (natW > 0 && natW < (loading === 'eager' ? 680 : 380));
    const alreadyHighResAniList = Boolean(
      !isBanner &&
        !isMissingCover &&
        loading !== 'eager' &&
        safeSrc &&
        safeSrc.includes('/cover/large/') &&
        !isLikelyLowRes
    );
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

      const pool = isBanner
        ? [res.fanart, ...(isMissingCover ? [res.poster, ...(res.candidates || [])] : [])].filter(
            (u): u is string => Boolean(u && !isPlaceholderCoverUrl(u) && u !== activeSrc && !triedSetRef.current.has(u))
          )
        : [res.poster, ...(res.candidates || []), ...(isMissingCover ? [res.fanart] : [])].filter(
            (u): u is string => Boolean(u && !isPlaceholderCoverUrl(u) && u !== activeSrc && !triedSetRef.current.has(u))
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

      if (isBanner) {
        for (const candidate of pool.slice(0, 2)) {
          if (cancelled) return;
          const upCand = upgradeCoverUrl(candidate) || candidate;
          const ok = await new Promise<boolean>((resolve) => {
            const pre = new window.Image();
            pre.referrerPolicy = 'no-referrer';
            pre.onload = () => {
              const isLandscape = pre.naturalWidth > pre.naturalHeight * 1.25;
              const isTallHd = pre.naturalHeight >= 540;
              const isBetter =
                pre.naturalWidth >= 960 &&
                (isTallHd || (natH > 0 && pre.naturalHeight > natH * 1.25) || natW === 0 || pre.naturalWidth >= natW);
              resolve(isLandscape && isBetter);
            };
            pre.onerror = () => resolve(false);
            pre.src = upCand;
          });
          if (ok && !cancelled) {
            setActiveSrc(upCand);
            setFailed(false);
            return;
          }
        }
        return;
      }

      const isSmallSource = safeSrc.includes('/cover/medium/') || safeSrc.includes('/cover/small/');
      const minWidth = isSmallSource ? 280 : loading === 'eager' ? 560 : 380;
      const minHeight = isSmallSource ? 380 : loading === 'eager' ? 760 : 500;

      for (const candidate of pool.slice(0, 3)) {
        if (cancelled) return;
        const ok = await new Promise<boolean>((resolve) => {
          const pre = new window.Image();
          pre.referrerPolicy = 'no-referrer';
          pre.onload = () => {
            const isPortrait = pre.naturalHeight >= pre.naturalWidth * 1.02;
            const isCrisp = pre.naturalWidth >= minWidth && pre.naturalHeight >= minHeight;
            resolve(isPortrait && isCrisp && (natW === 0 || pre.naturalWidth > natW * 1.15));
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
      void tryResolvePoster();
      return () => {
        cancelled = true;
      };
    }

    const node = imgRef.current || containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      void tryResolvePoster();
      return () => {
        cancelled = true;
      };
    }

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          void tryResolvePoster();
        }
      },
      { rootMargin: '320px' }
    );
    io.observe(node);

    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [animeId, mediaType, isAdult, preferHighRes, imageRole, loading, activeSrc, safeSrc, fallbackTitle]);

  useEffect(() => {
    const img = imgRef.current;
    if (!img || !activeSrc) return;
    if (img.complete && img.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [activeSrc]);

  async function handleImgError() {
    if (activeSrc) triedSetRef.current.add(activeSrc);

    const tryNext = (url: string): boolean => {
      if (!url || triedSetRef.current.has(url)) return false;
      triedSetRef.current.add(url);
      setLoaded(false);
      setActiveSrc(url);
      return true;
    };

    // 1. If we upgraded the URL (e.g. upgraded /cover/medium/), try the original raw non-placeholder URL too
    if (safeSrc && safeSrc !== activeSrc && tryNext(safeSrc)) return;

    // 2. Proxy the failed external URL via our same-origin cover/manga proxy
    if (activeSrc.startsWith('https://')) {
      if (tryNext(makeCoverProxyUrl(activeSrc))) return;
    }

    // 3. Try fallbackSrc directly and then proxied
    if (safeFallback) {
      const upFb = upgradeCoverUrl(safeFallback) || safeFallback;
      if (tryNext(upFb)) return;
      if (tryNext(safeFallback)) return;
      if (safeFallback.startsWith('https://') && tryNext(makeCoverProxyUrl(safeFallback))) return;
    }

    // 4. Resolve additional artwork candidates from AniList/Kitsu/MangaDex/Jikan/AniZip
    if (animeId) {
      const res = await fetchPosterResolution(animeId, mediaType, fallbackTitle);
      const rawPool = [res?.poster, ...(res?.candidates || []), res?.fanart].filter(
        (u): u is string => Boolean(u && !isPlaceholderCoverUrl(u))
      );
      for (const u of rawPool) {
        if (tryNext(u)) return;
        if (u.startsWith('https://') && tryNext(makeCoverProxyUrl(u))) return;
      }
    }

    // 5. One graceful delayed retry against proxied primary URL for transient rate limits / drops
    if (!retriedOnceRef.current && (safeSrc || safeFallback)) {
      retriedOnceRef.current = true;
      const base = safeSrc || safeFallback || '';
      const retryUrl = base.startsWith('https://')
        ? `${makeCoverProxyUrl(base)}&_r=1`
        : base;
      retryTimerRef.current = setTimeout(() => {
        setLoaded(false);
        setActiveSrc(retryUrl);
      }, 900);
      return;
    }

    setFailed(true);
  }

  if (failed || !activeSrc) {
    const initial = (fallbackTitle || alt || '?').trim().charAt(0).toUpperCase();
    const Icon = mediaType === 'manga' ? BookOpen : Film;
    return (
      <div
        ref={containerRef}
        className="relative flex h-full w-full flex-col items-center justify-center gap-2 overflow-hidden bg-gradient-to-br from-raised via-surface to-card p-3 text-center text-muted"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgb(var(--c-accent)/0.22),transparent_65%)]"
        />
        <span className="relative grid h-11 w-11 place-items-center rounded-2xl border border-line/20 bg-card/80 text-accent-hi shadow-inner">
          {initial && initial !== '?' ? (
            <span className="font-display text-lg font-extrabold">{initial}</span>
          ) : (
            <Icon className="h-5 w-5" aria-hidden="true" />
          )}
        </span>
        <Icon className="relative h-3.5 w-3.5 opacity-60" aria-hidden="true" />
        {fallbackTitle && (
          <span className="clamp-2 relative text-xs font-semibold leading-snug text-text/85">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-card">
      {!loaded && (
        <div
          aria-hidden="true"
          className="skeleton pointer-events-none absolute inset-0 z-0 !rounded-none opacity-75"
        />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={activeSrc}
        alt={alt}
        loading={loading}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={handleImgError}
        className={`relative z-[1] ${className}`}
      />
    </div>
  );
}
