'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from '@/i18n/navigation';
import { type SeasonId, getSavedSeasonPref, resolveSeason } from '@/lib/season';
import { type ParticlesLevel, loadPersonalization } from '@/lib/personalization';

interface Particle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
  hi: boolean;
  rot: number;
  vrot: number;
  depth: number;
  tintIdx: number;
}

function drawBranchedSnowflake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  rgb: string,
  alpha: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(0.9, r * 0.24);
  const arm = r * 1.95;
  const branchPos = arm * 0.56;
  const branchLen = arm * 0.34;

  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(arm, 0);
    if (r >= 2.7) {
      ctx.moveTo(branchPos, 0);
      ctx.lineTo(branchPos + branchLen * 0.65, -branchLen * 0.55);
      ctx.moveTo(branchPos, 0);
      ctx.lineTo(branchPos + branchLen * 0.65, branchLen * 0.55);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawSakuraPetal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  rgb: string,
  alpha: number
) {
  const s = r * 1.35;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.bezierCurveTo(s * 0.95, -s * 0.5, s * 0.85, s * 0.65, 0, s * 0.9);
  ctx.bezierCurveTo(-s * 0.85, s * 0.65, -s * 0.95, -s * 0.5, 0, -s);
  ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
  ctx.fill();
  ctx.restore();
}

function drawAutumnLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  rgb: string,
  alpha: number
) {
  const s = r * 1.45;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.35, -s * 0.35);
  ctx.lineTo(s * 0.95, -s * 0.25);
  ctx.lineTo(s * 0.45, s * 0.2);
  ctx.lineTo(s * 0.65, s * 0.78);
  ctx.lineTo(0, s * 0.45);
  ctx.lineTo(-s * 0.65, s * 0.78);
  ctx.lineTo(-s * 0.45, s * 0.2);
  ctx.lineTo(-s * 0.95, -s * 0.25);
  ctx.lineTo(-s * 0.35, -s * 0.35);
  ctx.closePath();
  ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
  ctx.fill();
  ctx.restore();
}

export function AmbientBackdrop() {
  const pathname = usePathname();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const disabled = pathname.startsWith('/watch');
  const [activeSeason, setActiveSeason] = useState<SeasonId>(() => resolveSeason(getSavedSeasonPref()));
  const [introActive, setIntroActive] = useState(false);
  const [seasonalDecor, setSeasonalDecor] = useState(true);
  const [wallpaperUrl, setWallpaperUrl] = useState('');
  const [wallpaperOpacity, setWallpaperOpacity] = useState(20);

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
    let isCafe = false;
    let season: SeasonId = resolveSeason(getSavedSeasonPref());
    let particlesLevel: ParticlesLevel = loadPersonalization().particles;
    let introTimer: number | null = null;
    let gustUntil = 0;

    function syncThemeAndSeason(triggerGust = false) {
      const cs = getComputedStyle(document.documentElement);
      const rawA = cs.getPropertyValue('--c-accent').trim();
      const rawHi = cs.getPropertyValue('--c-accent-hi').trim();
      if (rawA) accent = rawA.split(/\s+/).join(', ');
      if (rawHi) accentHi = rawHi.split(/\s+/).join(', ');
      const themeAttr = document.documentElement.getAttribute('data-theme');
      isLight = themeAttr === 'light';
      isCafe = themeAttr === 'cafe';
      const seasonAttr = document.documentElement.getAttribute('data-season');
      if (seasonAttr === 'winter' || seasonAttr === 'spring' || seasonAttr === 'summer' || seasonAttr === 'autumn') {
        season = seasonAttr;
      } else {
        season = resolveSeason(getSavedSeasonPref());
      }
      setActiveSeason(season);

      const pState = loadPersonalization();
      particlesLevel = pState.particles;
      setSeasonalDecor(pState.seasonalDecor);
      setWallpaperUrl(pState.wallpaperUrl);
      setWallpaperOpacity(pState.wallpaperOpacity);

      if (triggerGust && !reduced && particlesLevel !== 'off') {
        startSeasonalGust();
      }
    }

    const particles: Particle[] = [];
    const gustParticles: Particle[] = [];

    function makeParticle(randomY = false, isGust = false): Particle {
      const depth = 0.55 + Math.random() * 0.75;
      return {
        x: isGust ? -40 + Math.random() * (width + 80) : Math.random() * (width || 1200),
        y: isGust ? -20 - Math.random() * (height * 0.45) : randomY ? Math.random() * (height || 800) : -20,
        r: isGust ? 2 + Math.random() * 3.1 : 1.3 + Math.random() * 2.8 * depth,
        vx: isGust ? 1.1 + Math.random() * 2.1 : (Math.random() - 0.5) * 0.42 * depth,
        vy: isGust ? 1.7 + Math.random() * 2.2 : (0.4 + Math.random() * 0.75) * depth,
        alpha: isGust ? 0.42 + Math.random() * 0.45 : 0.28 + Math.random() * 0.46,
        phase: Math.random() * Math.PI * 2,
        hi: Math.random() > 0.38,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.036,
        depth,
        tintIdx: Math.floor(Math.random() * 3)
      };
    }

    function startSeasonalGust() {
      if (reduced) return;
      gustUntil = performance.now() + 2800;
      gustParticles.length = 0;
      const count = Math.min(64, Math.max(28, Math.floor((width || 1000) / 22)));
      for (let i = 0; i < count; i++) {
        gustParticles.push(makeParticle(false, true));
      }
      setIntroActive(true);
      if (introTimer) window.clearTimeout(introTimer);
      introTimer = window.setTimeout(() => setIntroActive(false), 2600);
    }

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

      const multiplier =
        particlesLevel === 'off' ? 0 : particlesLevel === 'subtle' ? 0.45 : particlesLevel === 'rich' ? 1.65 : 1;
      const baseCount = Math.min(118, Math.max(52, Math.floor((width * height) / 14500)));
      const targetCount = Math.round(baseCount * multiplier);
      while (particles.length < targetCount) {
        particles.push(makeParticle(true));
      }
      if (particles.length > targetCount) {
        particles.length = targetCount;
      }
    }

    syncThemeAndSeason(false);
    resize();

    try {
      const pInit = loadPersonalization();
      if (!window.sessionStorage.getItem('loft_season_intro_v1') && pInit.entranceEffect && particlesLevel !== 'off') {
        window.sessionStorage.setItem('loft_season_intro_v1', '1');
        startSeasonalGust();
      }
    } catch {
      if (particlesLevel !== 'off') startSeasonalGust();
    }

    const themeObs = new MutationObserver(() => {
      syncThemeAndSeason(false);
    });
    themeObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-season']
    });

    function onSeasonChanged() {
      syncThemeAndSeason(loadPersonalization().entranceEffect);
    }
    function onReplayEntrance() {
      syncThemeAndSeason(true);
    }
    function onPersonalizationChanged() {
      syncThemeAndSeason(false);
      resize();
    }
    window.addEventListener('loft:season-changed', onSeasonChanged);
    window.addEventListener('loft:replay-entrance', onReplayEntrance);
    window.addEventListener('loft:personalization-changed', onPersonalizationChanged);

    function onMotionChange(e: MediaQueryListEvent) {
      reduced = e.matches;
    }
    motionQuery.addEventListener('change', onMotionChange);
    window.addEventListener('resize', resize, { passive: true });

    let lastTick = performance.now();

    function renderParticle(p: Particle, a: number) {
      if (!ctx) return;
      if (season === 'winter') {
        const snowPalette = ['240, 249, 255', '224, 242, 254', '255, 255, 255'];
        const snowRgb = snowPalette[p.tintIdx] || '240, 249, 255';
        if (p.r > 2.2) {
          drawBranchedSnowflake(ctx, p.x, p.y, p.r, p.rot, snowRgb, a);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 0.95, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${snowRgb}, ${a.toFixed(3)})`;
          ctx.fill();
        }
      } else if (season === 'spring') {
        const petalPalette = ['251, 207, 232', '244, 114, 182', '253, 242, 248'];
        const petalRgb = petalPalette[p.tintIdx] || '251, 207, 232';
        drawSakuraPetal(ctx, p.x, p.y, p.r, p.rot, petalRgb, a * 0.92);
      } else if (season === 'autumn') {
        const leafPalette = ['251, 146, 60', '234, 88, 12', '245, 158, 11'];
        const leafRgb = leafPalette[p.tintIdx] || '251, 146, 60';
        drawAutumnLeaf(ctx, p.x, p.y, p.r, p.rot, leafRgb, a * 0.9);
      } else {
        const rgb = isCafe ? (p.hi ? '245, 182, 96' : '217, 119, 6') : p.hi ? accentHi : accent;
        if (p.r > 2.1) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 2.7, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${(a * 0.2).toFixed(3)})`;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
        ctx.fill();
      }
    }

    function drawFrame(now: number) {
      if (!ctx) return;
      const dt = Math.min(48, now - lastTick) / 16.666;
      lastTick = now;

      ctx.clearRect(0, 0, width, height);

      const opacityScale = isLight ? 0.56 : 1;
      const falling = season === 'winter' || season === 'spring' || season === 'autumn';

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!reduced) {
          p.phase += 0.022 * dt;
          p.rot += p.vrot * dt;

          if (falling) {
            const sway = Math.sin(p.phase) * (season === 'spring' ? 0.55 : season === 'autumn' ? 0.62 : 0.38);
            const speedY = season === 'winter' ? p.vy * 0.88 : season === 'spring' ? p.vy * 0.92 : p.vy * 1.05;
            p.x += (p.vx + sway) * dt;
            p.y += speedY * dt;
            if (p.y > height + 20) {
              p.y = -18;
              p.x = Math.random() * width;
            }
          } else {
            p.x += (p.vx + Math.sin(p.phase) * 0.2) * dt;
            p.y -= (0.22 + (p.vy % 0.44)) * dt;
            if (p.y < -18) {
              p.y = height + 18;
              p.x = Math.random() * width;
            }
          }
          if (p.x < -20) p.x = width + 20;
          if (p.x > width + 20) p.x = -20;
        }

        const twinkle = 0.72 + 0.28 * Math.sin(p.phase);
        renderParticle(p, p.alpha * twinkle * opacityScale);
      }

      // Render non-blocking seasonal entrance flurry ("nevasca de leve")
      if (!reduced && now < gustUntil && gustParticles.length > 0) {
        const remainingRatio = Math.max(0, (gustUntil - now) / 2800);
        const fade = remainingRatio > 0.7 ? 1 : remainingRatio / 0.7;
        for (let i = 0; i < gustParticles.length; i++) {
          const gp = gustParticles[i];
          gp.phase += 0.04 * dt;
          gp.rot += gp.vrot * 1.8 * dt;
          gp.x += (gp.vx + Math.sin(gp.phase) * 0.9) * dt;
          gp.y += (season === 'summer' ? -gp.vy * 0.85 : gp.vy) * dt;
          renderParticle(gp, gp.alpha * fade * opacityScale);
        }
      } else if (gustParticles.length > 0) {
        gustParticles.length = 0;
      }

      if (isCafe && !reduced) {
        ctx.strokeStyle = `rgba(245, 182, 96, ${(0.08 * opacityScale).toFixed(3)})`;
        ctx.lineWidth = 1;
        const rainShift = (now * 0.25) % 90;
        for (let r = 0; r < 16; r++) {
          const rx = ((r * 137) % Math.max(400, width)) + 10;
          const ry = ((r * 89 + rainShift * (1.2 + (r % 3) * 0.25)) % (height + 80)) - 40;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 4, ry + 18);
          ctx.stroke();
        }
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
      if (introTimer) window.clearTimeout(introTimer);
      themeObs.disconnect();
      window.removeEventListener('loft:season-changed', onSeasonChanged);
      window.removeEventListener('loft:replay-entrance', onReplayEntrance);
      window.removeEventListener('loft:personalization-changed', onPersonalizationChanged);
      motionQuery.removeEventListener('change', onMotionChange);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [disabled]);

  if (disabled) return null;

  return (
    <>
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        {wallpaperUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={wallpaperUrl}
            alt=""
            onError={() => setWallpaperUrl('')}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-500"
            style={{ opacity: Math.max(0.08, Math.min(0.45, wallpaperOpacity / 100)) }}
          />
        )}
        <div className="loft-aurora-top" />
        <div className="loft-aurora-side" />
        <canvas ref={canvasRef} className="block h-full w-full" />

        {/* Subtle, zero-interference bottom corner seasonal snow/petals silhouettes */}
        {seasonalDecor && activeSeason === 'winter' && (
          <>
            <svg
              viewBox="0 0 240 64"
              className="pointer-events-none fixed bottom-0 start-0 h-14 w-52 opacity-50 sm:h-16 sm:w-64"
              preserveAspectRatio="none"
            >
              <path
                d="M0 64 L0 26 Q38 8 84 28 T168 38 Q208 42 240 64 Z"
                fill="rgba(224,242,254,0.16)"
              />
              <path
                d="M0 64 L0 40 Q48 26 98 44 T192 54 Q218 56 240 64 Z"
                fill="rgba(248,250,255,0.22)"
              />
            </svg>
            <svg
              viewBox="0 0 240 64"
              className="pointer-events-none fixed bottom-0 end-0 h-14 w-52 -scale-x-100 opacity-50 sm:h-16 sm:w-64"
              preserveAspectRatio="none"
            >
              <path
                d="M0 64 L0 26 Q38 8 84 28 T168 38 Q208 42 240 64 Z"
                fill="rgba(224,242,254,0.16)"
              />
              <path
                d="M0 64 L0 40 Q48 26 98 44 T192 54 Q218 56 240 64 Z"
                fill="rgba(248,250,255,0.22)"
              />
            </svg>
          </>
        )}
      </div>

      {/* Gentle non-blocking entrance breeze shimmer halo */}
      {introActive && (
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-[55] transition-opacity duration-1000 ${
            activeSeason === 'winter'
              ? 'shadow-[inset_0_0_95px_rgba(186,230,253,0.34)]'
              : activeSeason === 'spring'
                ? 'shadow-[inset_0_0_95px_rgba(244,114,182,0.24)]'
                : activeSeason === 'autumn'
                  ? 'shadow-[inset_0_0_95px_rgba(249,115,22,0.24)]'
                  : 'shadow-[inset_0_0_95px_rgba(251,191,36,0.22)]'
          }`}
        />
      )}
    </>
  );
}
