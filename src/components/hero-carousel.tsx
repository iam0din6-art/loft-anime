'use client';

import { useEffect, useState } from 'react';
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
      <div className="group relative h-[clamp(400px,64vh,640px)] overflow-hidden bg-card md:rounded-3xl md:border md:border-line/15 md:shadow-[0_24px_80px_rgba(0,0,0,0.5)] supports-[height:100svh]:h-[clamp(400px,64svh,640px)]">
        <CoverImage
          src={m.image}
          fallbackTitle={m.title}
          loading="eager"
          className="h-full w-full object-cover transition-transform duration-[7000ms] group-hover:scale-105"
        />

        {/* Crunchyroll / Netflix style multi-layer vignette melting into page bg */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/95 via-black/60 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-black/35 to-black/20" />

        {/* Slide navigation controls */}
        {slides.length > 1 && (
          <div className="absolute end-4 top-4 z-10 flex items-center gap-1.5 md:end-6 md:top-6">
            <button
              type="button"
              onClick={() => setIdx((i) => (i - 1 + slides.length) % slides.length)}
              aria-label="Previous slide"
              className="grid h-10 w-10 place-items-center rounded-xl bg-black/55 text-white backdrop-blur transition-colors hover:bg-accent"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setIdx((i) => (i + 1) % slides.length)}
              aria-label="Next slide"
              className="grid h-10 w-10 place-items-center rounded-xl bg-black/55 text-white backdrop-blur transition-colors hover:bg-accent"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 flex flex-col justify-end gap-4 p-5 md:flex-row md:items-end md:justify-between md:p-10">
          <div className="flex max-w-2xl flex-col gap-3 text-white">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-white/90">
              <span className="rounded-md bg-accent px-2 py-0.5 font-bold uppercase tracking-wider text-white">
                {labels.featured}
              </span>
              {m.format && <span>{m.format}</span>}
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
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 font-semibold text-white backdrop-blur transition-colors hover:bg-white/25"
              >
                <Info className="h-4 w-4" aria-hidden="true" />
                {labels.details}
              </Link>
            </div>
          </div>

          {/* Slide switcher dots / mini indicators */}
          {slides.length > 1 && (
            <div className="flex items-center gap-2 self-start md:self-end">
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
          )}
        </div>
      </div>
    </section>
  );
}
