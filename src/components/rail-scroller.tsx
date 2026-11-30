'use client';

import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function RailScroller({ children }: { children: React.ReactNode }) {
  const trackRef = useRef<HTMLDivElement>(null);

  function scrollByDir(dir: -1 | 1) {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(300, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  }

  return (
    <div className="group/rail relative">
      <button
        type="button"
        onClick={() => scrollByDir(-1)}
        aria-label="Scroll left"
        className="absolute start-0 top-1/2 z-20 hidden h-12 w-10 -translate-y-8 place-items-center rounded-e-xl border border-line/20 bg-surface/90 text-text opacity-0 shadow-xl backdrop-blur transition-opacity hover:bg-accent hover:text-white group-hover/rail:opacity-100 focus-visible:opacity-100 md:grid"
      >
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      </button>

      <div
        ref={trackRef}
        className="no-scrollbar flex snap-x snap-mandatory gap-3.5 overflow-x-auto scroll-smooth pb-2 md:gap-4"
      >
        {children}
      </div>

      <button
        type="button"
        onClick={() => scrollByDir(1)}
        aria-label="Scroll right"
        className="absolute end-0 top-1/2 z-20 hidden h-12 w-10 -translate-y-8 place-items-center rounded-s-xl border border-line/20 bg-surface/90 text-text opacity-0 shadow-xl backdrop-blur transition-opacity hover:bg-accent hover:text-white group-hover/rail:opacity-100 focus-visible:opacity-100 md:grid"
      >
        <ChevronRight className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}
