'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { CoverImage } from './cover-image';

function buildDownloadHref(url: string, mediaType: 'anime' | 'manga'): string {
  if (!url) return '';
  if (url.startsWith('/api/')) return url;
  return mediaType === 'manga' || url.includes('mangadex.org')
    ? `/api/v1/manga/image?url=${encodeURIComponent(url)}`
    : `/api/v1/cover-proxy?url=${encodeURIComponent(url)}`;
}

export function ArtworkLightbox({
  poster,
  banner,
  title,
  animeId,
  mediaType = 'anime',
  isAdult = false,
  className = '',
  children
}: {
  poster: string;
  banner?: string | null;
  title: string;
  animeId?: number;
  mediaType?: 'anime' | 'manga';
  isAdult?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [mode, setMode] = useState<'poster' | 'banner'>('poster');
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const hasBanner = Boolean(banner && banner !== poster);
  const activeUrl = mode === 'banner' && hasBanner ? (banner as string) : poster;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!poster && !banner) {
    return <div className={className}>{children}</div>;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setMode('poster');
          setZoomed(false);
          setOpen(true);
        }}
        aria-label={title}
        className={`group/art relative block w-full cursor-zoom-in overflow-hidden text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi ${className}`}
      >
        {children}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 end-2 grid h-8 w-8 place-items-center rounded-lg border border-white/20 bg-black/65 text-white opacity-0 backdrop-blur-sm transition-opacity duration-200 group-hover/art:opacity-100"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </span>
      </button>

      {open &&
        mounted &&
        createPortal(
          <div
            data-loft-modal="true"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-black/90 p-4 backdrop-blur-md"
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-5xl flex-col gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-white">
              <div className="flex min-w-0 items-center gap-2">
                <p className="truncate text-sm font-semibold sm:text-base">{title}</p>
                {hasBanner && (
                  <div className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-white/15 bg-white/10 p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('poster');
                        setZoomed(false);
                      }}
                      className={`rounded-md px-2.5 py-1 transition-colors ${
                        mode === 'poster' ? 'bg-accent text-white' : 'text-white/80 hover:text-white'
                      }`}
                    >
                      Capa
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('banner');
                        setZoomed(false);
                      }}
                      className={`rounded-md px-2.5 py-1 transition-colors ${
                        mode === 'banner' ? 'bg-accent text-white' : 'text-white/80 hover:text-white'
                      }`}
                    >
                      Banner
                    </button>
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  aria-label={zoomed ? 'Reduzir zoom' : 'Ampliar zoom'}
                  className="grid h-9 w-9 place-items-center rounded-lg border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20"
                >
                  {zoomed ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
                </button>
                <a
                  href={buildDownloadHref(activeUrl, mediaType)}
                  download={`${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'cover'}-${mode}.jpg`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-accent"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Baixar HD</span>
                </a>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fechar"
                  className="grid h-9 w-9 place-items-center rounded-lg border border-white/15 bg-white/10 text-white transition-colors hover:bg-red-500/80"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex max-h-[82vh] items-center justify-center overflow-auto rounded-2xl border border-white/10 bg-[#05080f] p-2">
              <div
                onClick={() => setZoomed((z) => !z)}
                className={`overflow-hidden rounded-xl transition-transform duration-200 ${
                  zoomed ? 'cursor-zoom-out scale-125 sm:scale-150 origin-center' : 'cursor-zoom-in'
                } ${
                  mode === 'banner' && hasBanner
                    ? 'aspect-[16/7] w-full max-w-4xl'
                    : 'aspect-[2/3] h-[72vh] max-h-[760px] w-auto'
                }`}
              >
                <CoverImage
                  src={activeUrl}
                  fallbackSrc={poster}
                  animeId={animeId}
                  mediaType={mediaType}
                  isAdult={isAdult}
                  alt={title}
                  fallbackTitle={title}
                  loading="eager"
                  imageRole={mode === 'banner' && hasBanner ? 'banner' : 'poster'}
                  preferHighRes
                  className="h-full w-full object-contain"
                />
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
