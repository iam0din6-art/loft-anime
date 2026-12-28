'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function RailScroller({ children }: { children: React.ReactNode }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateScroll = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanLeft(el.scrollLeft > 8);
    setCanRight(maxScroll > 8 && el.scrollLeft < maxScroll - 8);
  }, []);

  useEffect(() => {
    updateScroll();
    const el = trackRef.current;
    if (!el) return;
    el.addEventListener('scroll', updateScroll, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScroll) : null;
    ro?.observe(el);
    window.addEventListener('resize', updateScroll);
    return () => {
      el.removeEventListener('scroll', updateScroll);
      ro?.disconnect();
      window.removeEventListener('resize', updateScroll);
    };
  }, [updateScroll]);

  function scrollByDir(dir: -1 | 1) {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(320, Math.round(el.clientWidth * 0.8));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  }

  return (
    <div className="group/rail relative">
      {canLeft && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 start-0 z-10 hidden w-14 bg-gradient-to-r from-bg via-bg/50 to-transparent md:block"
          />
          <button
            type="button"
            onClick={() => scrollByDir(-1)}
            aria-label="Scroll left"
            className="absolute start-1.5 top-[38%] z-20 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-text/[0.12] bg-surface/95 text-text opacity-0 shadow-[0_10px_24px_rgba(0,0,0,0.3)] transition-[opacity,transform,background-color,border-color,color] duration-200 hover:scale-105 hover:border-accent-hi hover:bg-accent hover:text-white group-hover/rail:opacity-100 focus-visible:opacity-100 md:grid"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
        </>
      )}

      <div
        ref={trackRef}
        className="no-scrollbar flex snap-x snap-mandatory gap-3.5 overflow-x-auto scroll-smooth pb-2 md:gap-4"
      >
        {children}
      </div>

      {canRight && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 end-0 z-10 hidden w-14 bg-gradient-to-l from-bg via-bg/50 to-transparent md:block"
          />
          <button
            type="button"
            onClick={() => scrollByDir(1)}
            aria-label="Scroll right"
            className="absolute end-1.5 top-[38%] z-20 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-text/[0.12] bg-surface/95 text-text opacity-0 shadow-[0_10px_24px_rgba(0,0,0,0.3)] transition-[opacity,transform,background-color,border-color,color] duration-200 hover:scale-105 hover:border-accent-hi hover:bg-accent hover:text-white group-hover/rail:opacity-100 focus-visible:opacity-100 md:grid"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}
