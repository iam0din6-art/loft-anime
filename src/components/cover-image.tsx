'use client';

import { useEffect, useState } from 'react';
import { Film } from 'lucide-react';

export function CoverImage({
  src,
  alt = '',
  className = 'h-full w-full object-cover',
  fallbackTitle,
  loading = 'lazy'
}: {
  src: string;
  alt?: string;
  className?: string;
  fallbackTitle?: string;
  loading?: 'lazy' | 'eager';
}) {
  const [failed, setFailed] = useState(!src);

  useEffect(() => {
    setFailed(!src);
  }, [src]);

  if (failed || !src) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-raised via-card to-surface p-3 text-center text-muted">
        <Film className="h-7 w-7 opacity-60" aria-hidden="true" />
        {fallbackTitle && <span className="clamp-2 text-xs font-medium text-text/80">{fallbackTitle}</span>}
      </div>
    );
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
