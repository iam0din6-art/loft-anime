'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from '@/i18n/navigation';

interface Particle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
  hi: boolean;
}

export function AmbientBackdrop() {
  const pathname = usePathname();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const disabled = pathname.startsWith('/watch');

  useEffect(() => {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduced = motionQuery.matches;
    let raf = 0;
    let width = 0;
    let height = 0;
    let accent = '1, 147, 233';
    let accentHi = '56, 203, 248';
    let isLight = false;

    function syncThemeColors() {
      const cs = getComputedStyle(document.documentElement);
      const rawA = cs.getPropertyValue('--c-accent').trim();
      const rawHi = cs.getPropertyValue('--c-accent-hi').trim();
      if (rawA) accent = rawA.split(/\s+/).join(', ');
      if (rawHi) accentHi = rawHi.split(/\s+/).join(', ');
      isLight = document.documentElement.getAttribute('data-theme') === 'light';
    }

    const particles: Particle[] = [];

    function resize() {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = Math.min(82, Math.max(32, Math.floor((width * height) / 21000)));
      while (particles.length < targetCount) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          r: 1 + Math.random() * 2.1,
          vx: (Math.random() - 0.5) * 0.28,
          vy: -0.12 - Math.random() * 0.34,
          alpha: 0.2 + Math.random() * 0.4,
          phase: Math.random() * Math.PI * 2,
          hi: Math.random() > 0.42
        });
      }
      if (particles.length > targetCount) {
        particles.length = targetCount;
      }
    }

    syncThemeColors();
    resize();

    const themeObs = new MutationObserver(() => {
      syncThemeColors();
    });
    themeObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme']
    });

    function onMotionChange(e: MediaQueryListEvent) {
      reduced = e.matches;
    }
    motionQuery.addEventListener('change', onMotionChange);
    window.addEventListener('resize', resize, { passive: true });

    let lastTick = performance.now();

    function drawFrame(now: number) {
      if (!ctx) return;
      const dt = Math.min(48, now - lastTick) / 16.666;
      lastTick = now;

      ctx.clearRect(0, 0, width, height);

      const opacityScale = isLight ? 0.5 : 1;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!reduced) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.phase += 0.02 * dt;
          if (p.y < -14) {
            p.y = height + 14;
            p.x = Math.random() * width;
          }
          if (p.x < -14) p.x = width + 14;
          if (p.x > width + 14) p.x = -14;
        }
        const twinkle = 0.65 + 0.35 * Math.sin(p.phase);
        const a = p.alpha * twinkle * opacityScale;
        const rgb = p.hi ? accentHi : accent;
        if (p.r > 2.15) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 2.5, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${(a * 0.2).toFixed(3)})`;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
        ctx.fill();
      }

      if (!reduced && !document.hidden) {
        raf = requestAnimationFrame(drawFrame);
      }
    }

    raf = requestAnimationFrame(drawFrame);

    function onVisibility() {
      if (!document.hidden && !reduced) {
        lastTick = performance.now();
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(drawFrame);
      }
    }
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      themeObs.disconnect();
      motionQuery.removeEventListener('change', onMotionChange);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [disabled]);

  if (disabled) return null;

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <div className="loft-aurora-top" />
      <div className="loft-aurora-side" />
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
