'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, Info, Play } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { CoverImage } from './cover-image';
import { FavoriteButton } from './favorite-button';

export interface HeroSlide {
  id: number;
  title: string;
  image: string;
  cover: string;
  synopsis: string;
  format: string | null;
  year: number | null;
  episodesText: string | null;
  score: string | null;
}

export function HeroCarousel({
  slides,
  labels
}: {
  slides: HeroSlide[];
  labels: { featured: string; watchNow: string; details: string };
}) {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (paused || slides.length <= 1) return;
    const timer = setInterval(() => {
      setIdx((i) => (i + 1) % slides.length);
    }, 7500);
    return () => clearInterval(timer);
  }, [paused, slides.length]);

  if (!slides.length) return null;
  const m = slides[idx] || slides[0];

  return (
    <section
      className="mx-auto w-full max-w-[1600px] px-0 md:px-6 lg:px-8"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="group relative h-[clamp(410px,65vh,650px)] overflow-hidden bg-card md:rounded-3xl md:border md:border-line/20 md:shadow-[0_28px_90px_rgba(0,0,0,0.55)] supports-[height:100svh]:h-[clamp(410px,65svh,650px)]">
        <AnimatePresence mode="wait">
          <motion.div
            key={m.id}
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0.4, scale: 1.02 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0.5 } : { opacity: 0.3 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
            <CoverImage
              src={m.image}
              fallbackTitle={m.title}
              loading="eager"
              className="h-full w-full object-cover transition-transform duration-[7000ms] group-hover:scale-105"
            />
          </motion.div>
        </AnimatePresence>

        {/* Multi-layer cinematic vignette melting into background */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/95 via-black/60 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-black/35 to-black/20" />

        {/* Floating slide navigation controls */}
        {slides.length > 1 && (
          <div className="absolute end-4 top-4 z-10 flex items-center gap-1.5 rounded-2xl border border-white/10 bg-black/40 p-1 backdrop-blur-xl md:end-6 md:top-6">
            <button
              type="button"
              onClick={() => setIdx((i) => (i - 1 + slides.length) % slides.length)}
              aria-label="Previous slide"
              className="grid h-9 w-9 place-items-center rounded-xl text-white transition-colors hover:bg-accent"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="px-1.5 text-xs font-semibold tabular-nums text-white/80">
              {idx + 1} / {slides.length}
            </span>
            <button
              type="button"
              onClick={() => setIdx((i) => (i + 1) % slides.length)}
              aria-label="Next slide"
              className="grid h-9 w-9 place-items-center rounded-xl text-white transition-colors hover:bg-accent"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col justify-end gap-5 p-5 md:flex-row md:items-end md:justify-between md:p-10">
          <div className="flex max-w-2xl flex-col gap-3 text-white">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-white/90">
              <span className="text-accent-hi uppercase tracking-wider">{labels.featured}</span>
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
            </div>

            <h1 className="clamp-2 text-balance text-2xl font-semibold leading-tight drop-shadow sm:text-4xl md:text-5xl">
              {m.title}
            </h1>

            {m.synopsis && (
              <p className="clamp-2 max-w-xl text-sm leading-relaxed text-white/80 md:text-base">
                {m.synopsis}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                href={`/watch/${m.id}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2.5 font-semibold text-white shadow-lg transition-transform hover:-translate-y-0.5 hover:bg-accent-hi"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                {labels.watchNow}
              </Link>
              <FavoriteButton id={m.id} title={m.title} cover={m.cover} />
              <Link
                href={`/anime/${m.id}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-black/45 px-4 py-2.5 font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/20"
              >
                <Info className="h-4 w-4" aria-hidden="true" />
                {labels.details}
              </Link>
            </div>
          </div>

          {/* Floating mini-poster dock on desktop + compact dots on mobile */}
          {slides.length > 1 && (
            <>
              <div className="hidden items-center gap-2 rounded-2xl border border-white/15 bg-black/50 p-1.5 backdrop-blur-xl lg:flex">
                {slides.map((s, i) => {
                  const active = i === idx;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setIdx(i)}
                      aria-label={s.title}
                      title={s.title}
                      className={`relative h-14 w-10 overflow-hidden rounded-xl transition-all ${
                        active
                          ? 'scale-105 ring-2 ring-accent-hi shadow-lg'
                          : 'opacity-55 hover:opacity-90'
                      }`}
                    >
                      <CoverImage
                        src={s.cover}
                        fallbackTitle={s.title}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 self-start lg:hidden">
                {slides.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setIdx(i)}
                    aria-label={s.title}
                    className={`h-2 rounded-full transition-all ${
                      i === idx ? 'w-8 bg-accent-hi' : 'w-2.5 bg-white/35 hover:bg-white/65'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
