'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, Film, Info, Play, X } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { CoverImage } from './cover-image';
import { ContentRatingBadge } from './content-rating-badge';
import { FavoriteButton } from './favorite-button';
import type { MediaTagLike } from '@/lib/content-rating';

export interface HeroSlide {
  id: number;
  title: string;
  image: string;
  cover: string;
  isLandscapeBanner?: boolean;
  synopsis: string;
  format: string | null;
  year: number | null;
  episodesText: string | null;
  score: string | null;
  isAdult?: boolean;
  genres?: string[];
  tags?: MediaTagLike[] | null;
  locale?: string;
  trailerYoutubeId?: string | null;
}

export function HeroCarousel({
  slides,
  labels
}: {
  slides: HeroSlide[];
  labels: { featured: string; watchNow: string; details: string; trailer: string };
}) {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [trailerId, setTrailerId] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!trailerId) return;
    function onEscape() {
      setTrailerId(null);
    }
    window.addEventListener('loft:escape', onEscape);
    return () => window.removeEventListener('loft:escape', onEscape);
  }, [trailerId]);

  useEffect(() => {
    if (paused || trailerId || slides.length <= 1) return;
    const timer = setInterval(() => {
      setIdx((i) => (i + 1) % slides.length);
    }, 7500);
    return () => clearInterval(timer);
  }, [paused, trailerId, slides.length]);

  if (!slides.length) return null;
  const m = slides[idx] || slides[0];
  const titleLen = m.title.length;
  const titleSizeClass =
    titleLen > 85
      ? 'text-base leading-snug sm:text-xl md:text-2xl md:leading-snug'
      : titleLen > 44
        ? 'text-lg leading-snug sm:text-2xl md:text-3xl md:leading-tight'
        : titleLen > 24
          ? 'text-xl leading-snug sm:text-3xl md:text-4xl md:leading-[1.15]'
          : 'text-2xl leading-[1.12] sm:text-4xl md:text-5xl md:leading-[1.1]';

  const hasLandscape = m.isLandscapeBanner !== false;

  return (
    <section
      className="mx-auto w-full max-w-[1600px] px-0 md:px-6 lg:px-8"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="group relative h-[clamp(380px,54vh,620px)] min-h-[380px] overflow-hidden bg-[#050b14] md:rounded-3xl md:border md:border-line/20 md:shadow-[0_28px_90px_rgba(0,0,0,0.55)] supports-[height:100svh]:h-[clamp(380px,54svh,620px)]">
        <AnimatePresence mode="wait">
          <motion.div
            key={m.id}
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0.45, scale: 1.02 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0.5 } : { opacity: 0.35 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
            {hasLandscape ? (
              <CoverImage
                src={m.image}
                fallbackSrc={m.cover}
                animeId={m.id}
                isAdult={m.isAdult}
                imageRole="banner"
                preferHighRes
                fallbackTitle={m.title}
                loading="eager"
                className="h-full w-full object-cover object-[center_22%] brightness-105 contrast-[1.03] transition-transform duration-[7000ms] group-hover:scale-105"
              />
            ) : (
              <>
                <CoverImage
                  src={m.cover}
                  fallbackSrc={m.image}
                  fallbackTitle={m.title}
                  loading="eager"
                  preferHighRes={false}
                  className="h-full w-full scale-110 object-cover object-center opacity-50 blur-xl brightness-95"
                />
                <div className="pointer-events-none absolute inset-y-6 end-8 hidden aspect-[2/3] overflow-hidden rounded-2xl border border-white/20 shadow-[0_24px_60px_rgba(0,0,0,0.75)] md:block lg:end-16">
                  <CoverImage
                    src={m.cover}
                    animeId={m.id}
                    fallbackTitle={m.title}
                    loading="eager"
                    className="h-full w-full object-cover"
                  />
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Cinema dark directional scrims so hero typography stays razor-sharp in all 11 themes including Light */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050b14]/95 via-[#050b14]/60 via-50% to-transparent" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050b14] via-[#050b14]/70 via-45% to-transparent" />

        {/* Slide switcher */}
        {slides.length > 1 && (
          <div className="absolute end-3 top-3 z-10 flex items-center gap-1 rounded-xl border border-white/15 bg-black/55 p-1 backdrop-blur-md md:end-6 md:top-6">
            <button
              type="button"
              onClick={() => setIdx((i) => (i - 1 + slides.length) % slides.length)}
              aria-label="Previous slide"
              className="grid h-8 w-8 place-items-center rounded-lg text-white transition-colors hover:bg-accent"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="px-1.5 text-xs font-semibold tabular-nums text-white/85">
              {idx + 1}/{slides.length}
            </span>
            <button
              type="button"
              onClick={() => setIdx((i) => (i + 1) % slides.length)}
              aria-label="Next slide"
              className="grid h-8 w-8 place-items-center rounded-lg text-white transition-colors hover:bg-accent"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col justify-end gap-4 p-4 pt-14 md:flex-row md:items-end md:justify-between md:p-10">
          <div className="flex max-w-2xl flex-col gap-2 text-white">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-white/90 md:text-[13px]">
              <span className="font-display text-sm font-extrabold tabular-nums text-amber-300 drop-shadow-[0_0_12px_rgba(252,211,77,0.55)] md:text-base">
                #{idx + 1}
              </span>
              <span className="text-accent-hi">
                {labels.featured}
              </span>
              {m.format && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{m.format}</span>
                </>
              )}
              {m.year && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{m.year}</span>
                </>
              )}
              {m.episodesText && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{m.episodesText}</span>
                </>
              )}
              {m.score && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums text-amber-300">★ {m.score}</span>
                </>
              )}
              {(m.genres?.length || m.isAdult) && (
                <ContentRatingBadge
                  isAdult={m.isAdult}
                  genres={m.genres}
                  tags={m.tags}
                  locale={m.locale}
                  size="xs"
                />
              )}
            </div>

            <h1
              title={m.title}
              className={`text-balance font-display font-bold drop-shadow-[0_2px_14px_rgba(0,0,0,0.9)] ${
                titleLen > 85 ? 'line-clamp-2' : 'line-clamp-3'
              } ${titleSizeClass}`}
            >
              {m.title}
            </h1>

            {m.synopsis && (
              <p className="clamp-2 max-w-xl text-xs leading-relaxed text-white/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)] sm:text-sm md:text-[15px]">
                {m.synopsis}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                href={`/watch/${m.id}`}
                className="loft-btn loft-btn-primary min-h-[46px] px-6 text-sm"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                {labels.watchNow}
              </Link>
              <Link
                href={`/anime/${m.id}`}
                className="loft-btn min-h-[46px] border border-white/20 bg-black/55 px-5 text-sm text-white backdrop-blur-md hover:border-white/35 hover:bg-white/15"
              >
                <Info className="h-4 w-4" aria-hidden="true" />
                {labels.details}
              </Link>
              {m.trailerYoutubeId && (
                <button
                  type="button"
                  onClick={() => setTrailerId(m.trailerYoutubeId || null)}
                  className="loft-btn min-h-[46px] border border-white/20 bg-black/55 px-4 text-sm text-white backdrop-blur-md hover:border-accent-hi/70 hover:bg-accent/20"
                >
                  <Film className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                  <span>{labels.trailer}</span>
                </button>
              )}
              <div className="flex items-center">
                <FavoriteButton id={m.id} title={m.title} cover={m.cover} />
              </div>
            </div>
          </div>

          {slides.length > 1 && (
            <div className="hidden items-center gap-2 rounded-2xl border border-white/15 bg-black/50 p-1.5 backdrop-blur-xl lg:flex">
              {slides.map((s, i) => {
                const active = i === idx;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setIdx(i)}
                    aria-label={`#${i + 1} ${s.title}`}
                    title={`#${i + 1} · ${s.title}`}
                    className={`relative h-14 w-10 overflow-hidden rounded-xl transition-all ${
                      active
                        ? 'scale-105 ring-2 ring-accent-hi shadow-lg'
                        : 'opacity-65 hover:opacity-95'
                    }`}
                  >
                    <CoverImage
                      src={s.cover}
                      animeId={s.id}
                      fallbackTitle={s.title}
                      className="h-full w-full object-cover"
                    />
                    <span
                      className={`pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent py-0.5 text-center font-mono text-[10px] font-extrabold tabular-nums ${
                        active ? 'text-amber-300' : 'text-white/90'
                      }`}
                    >
                      #{i + 1}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {slides.length > 1 && !prefersReducedMotion && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[2.5px] bg-white/10">
            <motion.div
              key={`${m.id}-${idx}-${paused || trailerId ? 'p' : 'r'}`}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: paused || trailerId ? 0 : 1 }}
              transition={{ duration: paused || trailerId ? 0.15 : 7.5, ease: 'linear' }}
              className="h-full w-full origin-left bg-gradient-to-r from-accent via-accent-hi to-accent"
            />
          </div>
        )}
      </div>

      {trailerId &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-loft-modal="true"
            role="dialog"
            aria-modal="true"
            aria-label={labels.trailer}
            className="fixed inset-0 z-[120] grid place-items-center bg-black/85 p-4 backdrop-blur-sm"
            onClick={() => setTrailerId(null)}
          >
            <div
              className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-black shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
            <button
              type="button"
              onClick={() => setTrailerId(null)}
              aria-label="Close trailer"
              className="absolute end-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-full bg-black/70 text-white hover:bg-black"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="aspect-video w-full">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${trailerId}?autoplay=1`}
                title={labels.trailer}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
}
