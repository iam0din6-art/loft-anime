'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from '@/i18n/navigation';
import { type SeasonId, getSavedSeasonPref, resolveSeason } from '@/lib/season';
import { type ParticlesLevel, loadPersonalization } from '@/lib/personalization';
import { type HolidayId, getNewYearTargetYear, getSavedHolidayPref, resolveHoliday } from '@/lib/holidays';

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

interface FireworkSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  rgb: string;
  size: number;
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
  // Subtle icy bokeh halo behind larger flakes
  if (r >= 2.6) {
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.4, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${rgb}, ${(alpha * 0.14).toFixed(3)})`;
    ctx.fill();
  }
  ctx.rotate(rot);
  ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, r * 0.23);
  const arm = r * 2.15;
  const branchPos = arm * 0.5;
  const branchLen = arm * 0.38;

  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(arm, 0);
    if (r >= 2.2) {
      ctx.moveTo(branchPos, 0);
      ctx.lineTo(branchPos + branchLen * 0.65, -branchLen * 0.58);
      ctx.moveTo(branchPos, 0);
      ctx.lineTo(branchPos + branchLen * 0.65, branchLen * 0.58);
    }
    if (r >= 3.4) {
      const tipPos = arm * 0.78;
      const tipLen = arm * 0.22;
      ctx.moveTo(tipPos, 0);
      ctx.lineTo(tipPos + tipLen * 0.6, -tipLen * 0.55);
      ctx.moveTo(tipPos, 0);
      ctx.lineTo(tipPos + tipLen * 0.6, tipLen * 0.55);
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
  const s = r * 1.55;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  // Authentic notched sakura petal silhouette
  ctx.beginPath();
  ctx.moveTo(0, s * 0.85);
  ctx.bezierCurveTo(s * 0.95, s * 0.45, s * 1.05, -s * 0.55, s * 0.32, -s * 0.95);
  ctx.lineTo(0, -s * 0.62);
  ctx.lineTo(-s * 0.32, -s * 0.95);
  ctx.bezierCurveTo(-s * 1.05, -s * 0.55, -s * 0.95, s * 0.45, 0, s * 0.85);
  ctx.closePath();
  ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, s * 0.52, Math.max(0.8, s * 0.16), 0, Math.PI * 2);
  ctx.fillStyle = `rgba(253, 224, 71, ${(alpha * 0.65).toFixed(3)})`;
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
  const s = r * 1.6;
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
  ctx.strokeStyle = `rgba(120, 53, 15, ${(alpha * 0.55).toFixed(3)})`;
  ctx.lineWidth = Math.max(0.8, s * 0.12);
  ctx.beginPath();
  ctx.moveTo(0, s * 0.45);
  ctx.lineTo(0, -s * 0.72);
  ctx.stroke();
  ctx.restore();
}

function drawHeart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  rgb: string,
  alpha: number
) {
  const s = r * 1.25;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot * 0.25);
  ctx.beginPath();
  ctx.moveTo(0, s * 0.35);
  ctx.bezierCurveTo(-s * 1.1, -s * 0.5, -s * 0.4, -s * 1.2, 0, -s * 0.45);
  ctx.bezierCurveTo(s * 0.4, -s * 1.2, s * 1.1, -s * 0.5, 0, s * 0.35);
  ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
  ctx.fill();
  ctx.restore();
}

function drawConfetti(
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
  ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
  ctx.fillRect(-r * 1.1, -r * 0.55, r * 2.2, r * 1.1);
  ctx.restore();
}

function drawStarSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot: number,
  rgb: string,
  alpha: number
) {
  const s = r * 1.9;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot * 0.25);
  ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.quadraticCurveTo(s * 0.14, -s * 0.14, s, 0);
  ctx.quadraticCurveTo(s * 0.14, s * 0.14, 0, s);
  ctx.quadraticCurveTo(-s * 0.14, s * 0.14, -s, 0);
  ctx.quadraticCurveTo(-s * 0.14, -s * 0.14, 0, -s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const FESTIVE_PALETTE = ['251, 191, 36', '244, 63, 94', '56, 189, 248', '52, 211, 153', '192, 132, 252'];
const NEW_YEAR_PALETTE = ['253, 230, 138', '251, 191, 36', '255, 251, 235', '245, 208, 138', '253, 186, 116'];

export function AmbientBackdrop() {
  const pathname = usePathname();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const introCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const disabled = pathname?.startsWith('/watch') ?? false;
  const [activeSeason, setActiveSeason] = useState<SeasonId>('winter');
  const [activeHoliday, setActiveHoliday] = useState<HolidayId | null>(null);
  const [allowSnowOverlay, setAllowSnowOverlay] = useState(true);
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
    let holiday: HolidayId | null = resolveHoliday(getSavedHolidayPref());
    let particlesLevel: ParticlesLevel = loadPersonalization().particles;
    let introTimer: number | null = null;
    let gustUntil = 0;
    let nextFireworkAt = 0;

    let isSyncing = false;

    function isSnowyState(): boolean {
      if (holiday === 'newyear') return false;
      if (season === 'winter') return true;
      if (holiday !== 'christmas') return false;
      const seasonPref = getSavedSeasonPref();
      const holidayPref = getSavedHolidayPref();
      // If user explicitly picked Spring/Summer/Autumn, do not force snowflakes over their choice unless Christmas itself was manually selected
      return holidayPref === 'christmas' || seasonPref === 'auto' || seasonPref === 'winter';
    }

    function syncThemeAndSeason(triggerGust = false, syncDomAttr = true) {
      if (isSyncing) return;
      isSyncing = true;
      try {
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

        holiday = resolveHoliday(getSavedHolidayPref());
        setActiveHoliday(holiday);
        setAllowSnowOverlay(isSnowyState());
        if (syncDomAttr) {
          const curHol = document.documentElement.getAttribute('data-holiday');
          if (holiday) {
            if (curHol !== holiday) {
              document.documentElement.setAttribute('data-holiday', holiday);
            }
          } else if (curHol !== null) {
            document.documentElement.removeAttribute('data-holiday');
          }
        }

        const pState = loadPersonalization();
        particlesLevel = pState.particles;
        setSeasonalDecor(pState.seasonalDecor);
        setWallpaperUrl(pState.wallpaperUrl);
        setWallpaperOpacity(pState.wallpaperOpacity);

        if (triggerGust && !reduced && particlesLevel !== 'off') {
          startSeasonalGust();
        }
      } finally {
        isSyncing = false;
      }
    }

    const particles: Particle[] = [];
    const gustParticles: Particle[] = [];
    const fireworkSparks: FireworkSpark[] = [];

    function makeParticle(randomY = false, isGust = false): Particle {
      const depth = 0.6 + Math.random() * 0.8;
      const isSnow = isSnowyState();
      const vw = width || 1200;
      const vh = height || 800;
      return {
        x: isGust ? -vw * 0.15 + Math.random() * (vw * 1.15) : Math.random() * vw,
        y: isGust ? -40 + Math.random() * (vh * 0.94) : randomY ? Math.random() * vh : -20,
        r: isSnow
          ? isGust
            ? 1.5 + Math.random() * 2.5
            : 1.5 + Math.random() * 3.1 * depth
          : isGust
            ? 1.8 + Math.random() * 2.7
            : 1.4 + Math.random() * 2.9 * depth,
        vx: isGust ? 1.9 + Math.random() * 2.5 : (Math.random() - 0.5) * 0.44 * depth,
        vy: isGust ? 1.6 + Math.random() * 2.2 : (0.42 + Math.random() * 0.78) * depth,
        alpha: isGust ? 0.54 + Math.random() * 0.36 : 0.34 + Math.random() * 0.48,
        phase: Math.random() * Math.PI * 2,
        hi: Math.random() > 0.35,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.042,
        depth,
        tintIdx: Math.floor(Math.random() * 5)
      };
    }

    function spawnFireworkBurst(cx?: number, cy?: number) {
      if (fireworkSparks.length > 260) return;
      const originX = cx ?? width * (0.14 + Math.random() * 0.72);
      const originY = cy ?? height * (0.12 + Math.random() * 0.36);
      const palette = holiday === 'newyear' ? NEW_YEAR_PALETTE : FESTIVE_PALETTE;
      const baseRgb = palette[Math.floor(Math.random() * palette.length)];
      const count = holiday === 'newyear' ? 30 + Math.floor(Math.random() * 14) : 26 + Math.floor(Math.random() * 14);
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
        const speed = 1.5 + Math.random() * 2.8;
        fireworkSparks.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 52 + Math.random() * 26,
          rgb: Math.random() > 0.25 ? baseRgb : '255, 251, 235',
          size: 1.5 + Math.random() * 1.6
        });
      }
    }

    function resetParticlePools() {
      particles.length = 0;
      gustParticles.length = 0;
      fireworkSparks.length = 0;
      ctx?.clearRect(0, 0, width, height);
      const introCanvas = introCanvasRef.current;
      const ictx = introCanvas?.getContext('2d');
      ictx?.clearRect(0, 0, width, height);
    }

    function startSeasonalGust() {
      if (reduced) return;
      gustUntil = performance.now() + 4200;
      gustParticles.length = 0;
      const isSnowy = isSnowyState();
      const count = Math.min(isSnowy ? 98 : 80, Math.max(48, Math.floor((width || 1000) / (isSnowy ? 13 : 17))));
      for (let i = 0; i < count; i++) {
        gustParticles.push(makeParticle(false, true));
      }
      if (holiday === 'newyear') {
        spawnFireworkBurst(width * 0.28, height * 0.24);
        spawnFireworkBurst(width * 0.72, height * 0.22);
      }
      setIntroActive(true);
      if (introTimer) window.clearTimeout(introTimer);
      introTimer = window.setTimeout(() => setIntroActive(false), 4300);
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

      const introCanvas = introCanvasRef.current;
      if (introCanvas) {
        introCanvas.width = Math.floor(width * dpr);
        introCanvas.height = Math.floor(height * dpr);
        introCanvas.style.width = `${width}px`;
        introCanvas.style.height = `${height}px`;
        const ictx = introCanvas.getContext('2d');
        ictx?.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      const multiplier =
        particlesLevel === 'off' ? 0 : particlesLevel === 'subtle' ? 0.48 : particlesLevel === 'rich' ? 1.7 : 1.08;
      const seasonBoost = isSnowyState() ? 1.25 : 1;
      const baseCount = Math.min(130, Math.max(58, Math.floor((width * height) / 13000)));
      const targetCount = Math.round(baseCount * multiplier * seasonBoost);
      while (particles.length < targetCount) {
        particles.push(makeParticle(true));
      }
      if (particles.length > targetCount) {
        particles.length = targetCount;
      }
    }

    syncThemeAndSeason(false);
    resize();

    const pInit = loadPersonalization();
    if (pInit.entranceEffect && particlesLevel !== 'off') {
      startSeasonalGust();
    }

    const themeObs = new MutationObserver(() => {
      syncThemeAndSeason(false, false);
    });
    themeObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-season', 'data-holiday']
    });

    function onSeasonChanged() {
      resetParticlePools();
      syncThemeAndSeason(loadPersonalization().entranceEffect);
      resize();
    }
    function onHolidayChanged() {
      resetParticlePools();
      syncThemeAndSeason(loadPersonalization().entranceEffect);
      resize();
    }
    function onReplayEntrance() {
      syncThemeAndSeason(true);
    }
    function onPersonalizationChanged() {
      syncThemeAndSeason(false);
      resize();
    }
    window.addEventListener('loft:season-changed', onSeasonChanged);
    window.addEventListener('loft:holiday-changed', onHolidayChanged);
    window.addEventListener('loft:replay-entrance', onReplayEntrance);
    window.addEventListener('loft:personalization-changed', onPersonalizationChanged);

    // Re-evaluate holiday rollover once per minute (Dec 26 00:00 Christmas end, Dec 31 23:00 New Year start)
    const clockInterval = window.setInterval(() => {
      if (getSavedHolidayPref() === 'auto') {
        const nextHol = resolveHoliday('auto');
        if (nextHol !== holiday) {
          syncThemeAndSeason(true);
          resize();
        }
      }
    }, 60000);

    function onMotionChange(e: MediaQueryListEvent) {
      reduced = e.matches;
    }
    motionQuery.addEventListener('change', onMotionChange);
    window.addEventListener('resize', resize, { passive: true });

    let lastTick = performance.now();

    function renderParticleTo(targetCtx: CanvasRenderingContext2D | null, p: Particle, a: number) {
      if (!targetCtx) return;

      if (holiday === 'valentines') {
        const heartPalette = ['244, 63, 94', '251, 113, 133', '244, 114, 182'];
        drawHeart(targetCtx, p.x, p.y, p.r, p.rot, heartPalette[p.tintIdx % 3], a * 0.9);
        return;
      }
      if (holiday === 'lunar') {
        const lunarPalette = ['239, 68, 68', '251, 191, 36', '245, 158, 11'];
        if (p.tintIdx % 2 === 0) {
          drawConfetti(targetCtx, p.x, p.y, p.r, p.rot, lunarPalette[p.tintIdx % 3], a * 0.9);
          return;
        }
        targetCtx.beginPath();
        targetCtx.arc(p.x, p.y, p.r * 1.15, 0, Math.PI * 2);
        targetCtx.fillStyle = `rgba(251, 191, 36, ${a.toFixed(3)})`;
        targetCtx.fill();
        return;
      }
      if (holiday === 'junina') {
        const emberPalette = ['251, 146, 60', '251, 191, 36', '249, 115, 22'];
        const rgb = emberPalette[p.tintIdx % 3];
        targetCtx.beginPath();
        targetCtx.arc(p.x, p.y, p.r * 2.2, 0, Math.PI * 2);
        targetCtx.fillStyle = `rgba(${rgb}, ${(a * 0.24).toFixed(3)})`;
        targetCtx.fill();
        targetCtx.beginPath();
        targetCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        targetCtx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
        targetCtx.fill();
        return;
      }
      if (holiday === 'halloween') {
        const spookyPalette = ['249, 115, 22', '168, 85, 247', '253, 224, 71'];
        const rgb = spookyPalette[p.tintIdx % 3];
        targetCtx.beginPath();
        targetCtx.arc(p.x, p.y, p.r * 2.1, 0, Math.PI * 2);
        targetCtx.fillStyle = `rgba(${rgb}, ${(a * 0.2).toFixed(3)})`;
        targetCtx.fill();
        targetCtx.beginPath();
        targetCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        targetCtx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
        targetCtx.fill();
        return;
      }
      if (holiday === 'tanabata') {
        const starPalette = ['56, 189, 248', '253, 224, 71', '192, 132, 252'];
        const rgb = starPalette[p.tintIdx % 3];
        targetCtx.beginPath();
        targetCtx.arc(p.x, p.y, p.r * 2.5, 0, Math.PI * 2);
        targetCtx.fillStyle = `rgba(${rgb}, ${(a * 0.22).toFixed(3)})`;
        targetCtx.fill();
        targetCtx.beginPath();
        targetCtx.arc(p.x, p.y, p.r * 0.9, 0, Math.PI * 2);
        targetCtx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
        targetCtx.fill();
        return;
      }
      if (holiday === 'newyear') {
        const rgb = NEW_YEAR_PALETTE[p.tintIdx % NEW_YEAR_PALETTE.length];
        if (p.tintIdx % 3 === 0) {
          drawStarSparkle(targetCtx, p.x, p.y, p.r, p.rot, rgb, a * 0.9);
          return;
        }
        if (p.tintIdx % 3 === 1) {
          drawConfetti(targetCtx, p.x, p.y, p.r * 0.9, p.rot, rgb, a * 0.72);
          return;
        }
        targetCtx.beginPath();
        targetCtx.arc(p.x, p.y, p.r * 2.2, 0, Math.PI * 2);
        targetCtx.fillStyle = `rgba(${rgb}, ${(a * 0.22).toFixed(3)})`;
        targetCtx.fill();
        targetCtx.beginPath();
        targetCtx.arc(p.x, p.y, p.r * 0.85, 0, Math.PI * 2);
        targetCtx.fillStyle = `rgba(255, 251, 235, ${a.toFixed(3)})`;
        targetCtx.fill();
        return;
      }
      if (holiday === 'carnival' || holiday === 'childrens') {
        if (p.tintIdx % 2 === 0) {
          drawConfetti(targetCtx, p.x, p.y, p.r, p.rot, FESTIVE_PALETTE[p.tintIdx % FESTIVE_PALETTE.length], a * 0.92);
          return;
        }
      }

      if (isSnowyState()) {
        const snowPalette = ['240, 249, 255', '224, 242, 254', '255, 255, 255'];
        const snowRgb = snowPalette[p.tintIdx % 3] || '240, 249, 255';
        if (p.r > 2.0) {
          drawBranchedSnowflake(targetCtx, p.x, p.y, p.r, p.rot, snowRgb, a);
        } else {
          targetCtx.beginPath();
          targetCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          targetCtx.fillStyle = `rgba(${snowRgb}, ${a.toFixed(3)})`;
          targetCtx.fill();
        }
      } else if (season === 'spring') {
        const petalPalette = ['251, 207, 232', '244, 114, 182', '253, 242, 248'];
        const petalRgb = petalPalette[p.tintIdx % 3] || '251, 207, 232';
        drawSakuraPetal(targetCtx, p.x, p.y, p.r, p.rot, petalRgb, a * 0.94);
      } else if (season === 'autumn') {
        const leafPalette = ['251, 146, 60', '234, 88, 12', '245, 158, 11'];
        const leafRgb = leafPalette[p.tintIdx % 3] || '251, 146, 60';
        drawAutumnLeaf(targetCtx, p.x, p.y, p.r, p.rot, leafRgb, a * 0.92);
      } else {
        // Summer: golden sun-motes, luminous beach bokeh & warm fireflies
        const summerPalette = ['251, 191, 36', '56, 189, 248', '253, 224, 71'];
        const rgb = isCafe
          ? p.hi
            ? '245, 182, 96'
            : '217, 119, 6'
          : summerPalette[p.tintIdx % 3] || accentHi || accent;
        if (p.r > 1.8) {
          targetCtx.beginPath();
          targetCtx.arc(p.x, p.y, p.r * 3.1, 0, Math.PI * 2);
          targetCtx.fillStyle = `rgba(${rgb}, ${(a * 0.24).toFixed(3)})`;
          targetCtx.fill();
        }
        targetCtx.beginPath();
        targetCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        targetCtx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
        targetCtx.fill();
      }
    }

    function drawFrame(now: number) {
      if (!ctx) return;
      const dt = Math.max(0.1, Math.min(48, now - lastTick)) / 16.666;
      lastTick = now;

      ctx.clearRect(0, 0, width, height);

      const opacityScale = isLight ? 0.56 : 1;
      const snowNow = isSnowyState();
      const falling =
        holiday === 'junina' || holiday === 'valentines' || holiday === 'tanabata'
          ? false
          : holiday === 'carnival' ||
              holiday === 'newyear' ||
              holiday === 'lunar' ||
              holiday === 'childrens'
            ? true
            : snowNow || season === 'spring' || season === 'autumn';

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!reduced) {
          p.phase += 0.022 * dt;
          p.rot += p.vrot * dt;

          if (falling) {
            const sway = Math.sin(p.phase) * (season === 'spring' ? 0.62 : season === 'autumn' ? 0.64 : 0.44);
            const speedY = snowNow ? p.vy * 0.92 : season === 'spring' ? p.vy * 0.92 : p.vy * 1.05;
            p.x += (p.vx + sway) * dt;
            p.y += speedY * dt;
            if (p.y > height + 22) {
              p.y = -20;
              p.x = Math.random() * width;
            }
          } else {
            p.x += (p.vx + Math.sin(p.phase) * 0.28) * dt;
            p.y -= (0.28 + (p.vy % 0.48)) * dt;
            if (p.y < -20) {
              p.y = height + 20;
              p.x = Math.random() * width;
            }
          }
          if (p.x < -22) p.x = width + 22;
          if (p.x > width + 22) p.x = -22;
        }

        const twinkle = 0.72 + 0.28 * Math.sin(p.phase);
        renderParticleTo(ctx, p, p.alpha * twinkle * opacityScale);
      }

      // New Year & Tanabata Fireworks bursts
      if (!reduced && (holiday === 'newyear' || holiday === 'tanabata') && particlesLevel !== 'off') {
        if (now >= nextFireworkAt) {
          spawnFireworkBurst();
          nextFireworkAt = now + (holiday === 'newyear' ? 1400 + Math.random() * 1400 : 3200);
        }
        for (let i = fireworkSparks.length - 1; i >= 0; i--) {
          const sp = fireworkSparks[i];
          sp.life += dt;
          if (sp.life >= sp.maxLife) {
            fireworkSparks.splice(i, 1);
            continue;
          }
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.vy += 0.032 * dt;
          sp.vx *= 0.985;
          const fade = Math.max(0, 1 - sp.life / sp.maxLife);
          if (holiday === 'newyear' && sp.size > 2.2) {
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, sp.size * 2.2, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${sp.rgb}, ${(fade * 0.22 * opacityScale).toFixed(3)})`;
            ctx.fill();
          }
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size * (0.6 + fade * 0.5), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${sp.rgb}, ${(fade * 0.88 * opacityScale).toFixed(3)})`;
          ctx.fill();
        }
      }

      // Render foreground non-blocking seasonal entrance flurry
      const introCanvas = introCanvasRef.current;
      const introCtx = introCanvas?.getContext('2d') || null;
      if (introCtx && introCanvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const expectedW = Math.floor(width * dpr);
        const expectedH = Math.floor(height * dpr);
        if (introCanvas.width !== expectedW || introCanvas.height !== expectedH) {
          introCanvas.width = expectedW;
          introCanvas.height = expectedH;
          introCanvas.style.width = `${width}px`;
          introCanvas.style.height = `${height}px`;
        }
        introCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        introCtx.clearRect(0, 0, width, height);
      }

      if (!reduced && now < gustUntil && gustParticles.length > 0) {
        const remainingRatio = Math.max(0, (gustUntil - now) / 4200);
        const fadeIn = Math.min(1, (1 - remainingRatio) / 0.1);
        const fadeOut = remainingRatio > 0.35 ? 1 : remainingRatio / 0.35;
        const fade = fadeIn * fadeOut;
        const targetCtx = introCtx || ctx;
        for (let i = 0; i < gustParticles.length; i++) {
          const gp = gustParticles[i];
          gp.phase += 0.042 * dt;
          gp.rot += gp.vrot * 2.1 * dt;
          gp.x += (gp.vx + Math.sin(gp.phase) * 1.15) * dt;
          gp.y += (season === 'summer' && !snowNow ? -gp.vy * 0.8 : gp.vy) * dt;
          if (gp.x > width + 36) gp.x = -24;
          if (gp.y > height + 36) gp.y = -24;
          if (gp.y < -48) gp.y = height + 24;
          renderParticleTo(targetCtx, gp, gp.alpha * fade * opacityScale);
        }

        // Seasonal entrance wind streaks (blizzard for winter, soft petal breeze for spring/autumn, shimmer rays for summer)
        if (targetCtx) {
          const windRgb = holiday === 'newyear'
            ? '253, 230, 138'
            : snowNow
              ? '224, 242, 254'
              : season === 'spring'
                ? '251, 207, 232'
                : season === 'autumn'
                  ? '251, 146, 60'
                  : '253, 224, 71';
          targetCtx.strokeStyle = `rgba(${windRgb}, ${((snowNow ? 0.18 : 0.12) * fade * opacityScale).toFixed(3)})`;
          targetCtx.lineWidth = snowNow ? 1.3 : 1.05;
          targetCtx.lineCap = 'round';
          for (let w = 0; w < 9; w++) {
            const wx = ((now * (0.28 + (w % 3) * 0.08) + w * 210) % (width + 260)) - 130;
            const wy = ((w * 97 + now * 0.09) % (height + 80)) - 20;
            targetCtx.beginPath();
            targetCtx.moveTo(wx, wy);
            targetCtx.lineTo(wx + 75 + (w % 4) * 18, wy + (season === 'summer' && !snowNow ? -14 : 24));
            targetCtx.stroke();
          }
        }
      } else if (gustParticles.length > 0) {
        gustParticles.length = 0;
      }

      if ((isCafe || season === 'autumn') && !reduced && particlesLevel !== 'off') {
        const rainAlpha = isCafe ? 0.08 : 0.035;
        ctx.strokeStyle = `rgba(245, 182, 96, ${(rainAlpha * opacityScale).toFixed(3)})`;
        ctx.lineWidth = 1;
        const rainShift = (now * 0.24) % 90;
        const streaks = isCafe ? 16 : 8;
        for (let r = 0; r < streaks; r++) {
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
      window.clearInterval(clockInterval);
      if (introTimer) window.clearTimeout(introTimer);
      themeObs.disconnect();
      window.removeEventListener('loft:season-changed', onSeasonChanged);
      window.removeEventListener('loft:holiday-changed', onHolidayChanged);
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

        {/* SEASONAL NON-BLOCKING CORNER ARTWORK */}
        {seasonalDecor && allowSnowOverlay && (
          <>
            <svg viewBox="0 0 240 64" className="pointer-events-none fixed bottom-0 start-0 h-14 w-52 opacity-55 sm:h-16 sm:w-64" preserveAspectRatio="none">
              <path d="M0 64 L0 24 Q38 6 84 26 T168 38 Q208 42 240 64 Z" fill="rgba(224,242,254,0.18)" />
              <path d="M0 64 L0 40 Q48 26 98 44 T192 54 Q218 56 240 64 Z" fill="rgba(248,250,255,0.24)" />
            </svg>
            <svg viewBox="0 0 240 64" className="pointer-events-none fixed bottom-0 end-0 h-14 w-52 -scale-x-100 opacity-55 sm:h-16 sm:w-64" preserveAspectRatio="none">
              <path d="M0 64 L0 24 Q38 6 84 26 T168 38 Q208 42 240 64 Z" fill="rgba(224,242,254,0.18)" />
              <path d="M0 64 L0 40 Q48 26 98 44 T192 54 Q218 56 240 64 Z" fill="rgba(248,250,255,0.24)" />
            </svg>
          </>
        )}

        {/* Spring: Cherry Blossom (Cerejeiras) branches framing corners */}
        {seasonalDecor && activeSeason === 'spring' && (
          <>
            <svg viewBox="0 0 260 150" className="pointer-events-none fixed end-0 top-14 h-36 w-56 opacity-55 sm:h-44 sm:w-64">
              <path d="M260 18 Q185 36 125 68 Q95 82 48 92" stroke="rgba(120,70,82,0.55)" strokeWidth="4" fill="none" strokeLinecap="round" />
              <path d="M185 36 Q155 18 122 14" stroke="rgba(120,70,82,0.45)" strokeWidth="2.4" fill="none" strokeLinecap="round" />
              <circle cx="220" cy="28" r="14" fill="rgba(244,114,182,0.34)" />
              <circle cx="194" cy="36" r="17" fill="rgba(251,207,232,0.42)" />
              <circle cx="164" cy="50" r="13" fill="rgba(244,114,182,0.36)" />
              <circle cx="128" cy="20" r="11" fill="rgba(251,207,232,0.4)" />
              <circle cx="105" cy="72" r="14" fill="rgba(244,114,182,0.35)" />
              <circle cx="60" cy="90" r="10" fill="rgba(251,207,232,0.42)" />
            </svg>
            <svg viewBox="0 0 240 120" className="pointer-events-none fixed bottom-0 start-0 h-28 w-48 opacity-45 sm:h-32 sm:w-56">
              <path d="M0 105 Q65 88 128 62 Q155 52 185 34" stroke="rgba(120,70,82,0.5)" strokeWidth="3.5" fill="none" strokeLinecap="round" />
              <circle cx="38" cy="96" r="15" fill="rgba(244,114,182,0.34)" />
              <circle cx="78" cy="82" r="13" fill="rgba(251,207,232,0.4)" />
              <circle cx="128" cy="60" r="14" fill="rgba(244,114,182,0.35)" />
              <circle cx="174" cy="40" r="10" fill="rgba(251,207,232,0.4)" />
            </svg>
          </>
        )}

        {/* Summer: Beach ocean horizon waves & palm silhouette (Praia & Férias) */}
        {seasonalDecor && activeSeason === 'summer' && (
          <>
            <svg viewBox="0 0 360 56" className="pointer-events-none fixed inset-x-0 bottom-0 h-12 w-full opacity-45" preserveAspectRatio="none">
              <path d="M0 56 L0 32 Q60 14 120 32 T240 32 T360 32 L360 56 Z" fill="rgba(56,189,248,0.16)" />
              <path d="M0 56 L0 42 Q80 28 160 42 T320 40 L360 44 L360 56 Z" fill="rgba(251,191,36,0.16)" />
            </svg>
            <svg viewBox="0 0 140 160" className="pointer-events-none fixed bottom-0 start-0 h-32 w-28 opacity-30 sm:h-40 sm:w-36">
              <path d="M22 160 Q32 105 46 62" stroke="rgba(16,185,129,0.55)" strokeWidth="4.5" fill="none" />
              <path d="M46 62 Q15 48 6 64 Q26 62 46 62 Z" fill="rgba(52,211,153,0.45)" />
              <path d="M46 62 Q38 26 18 22 Q40 42 46 62 Z" fill="rgba(16,185,129,0.48)" />
              <path d="M46 62 Q78 24 98 36 Q72 48 46 62 Z" fill="rgba(52,211,153,0.45)" />
              <path d="M46 62 Q88 58 106 78 Q74 70 46 62 Z" fill="rgba(16,185,129,0.45)" />
            </svg>
          </>
        )}

        {/* Autumn: Steaming Coffee Cup & Start of the Chill (Café & Início do Frio) */}
        {seasonalDecor && activeSeason === 'autumn' && (
          <svg viewBox="0 0 140 140" className="pointer-events-none fixed bottom-2 end-3 h-24 w-24 opacity-40 sm:h-28 sm:w-28">
            <path d="M44 54 Q38 40 46 28 Q52 18 46 8" stroke="rgba(251,191,36,0.55)" strokeWidth="2.5" fill="none" strokeLinecap="round" className="loft-coffee-steam" />
            <path d="M64 52 Q58 38 66 26 Q72 16 66 6" stroke="rgba(245,158,11,0.5)" strokeWidth="2.5" fill="none" strokeLinecap="round" className="loft-coffee-steam" />
            <path d="M30 66 L82 66 L76 106 Q74 116 56 116 Q38 116 36 106 Z" fill="rgba(217,119,6,0.34)" stroke="rgba(251,191,36,0.55)" strokeWidth="2" />
            <path d="M81 74 Q98 74 98 88 Q98 100 79 100" fill="none" stroke="rgba(251,191,36,0.55)" strokeWidth="3" strokeLinecap="round" />
            <ellipse cx="56" cy="120" rx="34" ry="5" fill="rgba(245,158,11,0.28)" />
          </svg>
        )}

        {/* HOLIDAY OVERLAYS */}
        {/* Christmas: Refined Sleigh Silhouette + Layered Pine Tree & Gifts */}
        {activeHoliday === 'christmas' && (
          <>
            <div className="loft-santa-flight pointer-events-none fixed top-20 start-0 h-16 w-52 opacity-40">
              <svg viewBox="0 0 240 68" className="h-full w-full">
                {/* Soft golden stardust trail */}
                <path
                  d="M4 50 Q48 56 88 46"
                  stroke="rgba(253,230,138,0.32)"
                  strokeWidth="1.5"
                  strokeDasharray="3 6"
                  fill="none"
                  strokeLinecap="round"
                />
                {/* Sleigh runner & body */}
                <path
                  d="M14 54 Q30 58 58 54 Q66 52 68 46"
                  stroke="rgba(253,230,138,0.8)"
                  strokeWidth="2"
                  fill="none"
                  strokeLinecap="round"
                />
                <path
                  d="M18 46 L56 46 L61 38 L46 39 L30 33 L20 38 Z"
                  fill="rgba(190,18,60,0.78)"
                  stroke="rgba(253,230,138,0.35)"
                  strokeWidth="0.9"
                />
                <circle cx="34" cy="29" r="5" fill="rgba(255,241,242,0.9)" />
                <path d="M29 27 L39 27 L33 19 Z" fill="rgba(225,29,72,0.9)" />
                <circle cx="33" cy="19" r="1.8" fill="rgba(255,255,255,0.92)" />
                {/* Reins */}
                <path d="M58 41 L192 31" stroke="rgba(253,230,138,0.45)" strokeWidth="1" />
                {/* Reindeer trio with tiny antlers */}
                <g fill="rgba(217,119,6,0.78)">
                  <ellipse cx="108" cy="39" rx="9" ry="4.6" />
                  <circle cx="118" cy="32" r="3.2" />
                  <path d="M117 29 L115 24 M119 29 L121 24" stroke="rgba(253,230,138,0.55)" strokeWidth="1" />
                  <ellipse cx="148" cy="35" rx="9" ry="4.6" />
                  <circle cx="158" cy="28" r="3.2" />
                  <path d="M157 25 L155 20 M159 25 L161 20" stroke="rgba(253,230,138,0.55)" strokeWidth="1" />
                  <ellipse cx="188" cy="32" rx="9.5" ry="4.8" />
                  <circle cx="198" cy="25" r="3.3" />
                  <path d="M197 22 L195 17 M199 22 L201 17" stroke="rgba(253,230,138,0.55)" strokeWidth="1" />
                  <circle cx="202" cy="25" r="2" fill="rgba(244,63,94,0.95)" />
                </g>
              </svg>
            </div>

            {/* Layered Boutique Pine Tree & Wrapped Gifts */}
            <svg viewBox="0 0 150 170" className="pointer-events-none fixed bottom-2 start-2 h-28 w-24 opacity-40 sm:h-36 sm:w-32">
              <defs>
                <radialGradient id="loftTreeStar" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="rgba(255,251,235,1)" />
                  <stop offset="45%" stopColor="rgba(253,224,71,0.9)" />
                  <stop offset="100%" stopColor="rgba(251,191,36,0)" />
                </radialGradient>
              </defs>
              <circle cx="56" cy="20" r="14" fill="url(#loftTreeStar)" />
              <polygon points="56,24 30,64 82,64" fill="rgba(6,95,70,0.72)" />
              <polygon points="56,24 44,64 82,64" fill="rgba(16,185,129,0.28)" />
              <polygon points="56,48 21,98 91,98" fill="rgba(6,78,59,0.76)" />
              <polygon points="56,48 42,98 91,98" fill="rgba(16,185,129,0.24)" />
              <polygon points="56,74 12,132 100,132" fill="rgba(4,47,46,0.8)" />
              <polygon points="56,74 38,132 100,132" fill="rgba(5,150,105,0.25)" />
              <rect x="48" y="132" width="16" height="22" rx="2" fill="rgba(120,53,15,0.78)" />
              {/* Warm garland arc */}
              <path d="M36 58 Q56 67 74 56" stroke="rgba(253,230,138,0.55)" strokeWidth="1.2" fill="none" />
              <path d="M27 90 Q56 102 85 88" stroke="rgba(253,230,138,0.5)" strokeWidth="1.3" fill="none" />
              <path d="M19 122 Q56 135 92 120" stroke="rgba(253,230,138,0.45)" strokeWidth="1.3" fill="none" />
              {/* Star topper */}
              <polygon points="56,12 58.6,18.2 65.2,18.8 60.2,23.2 61.8,29.6 56,26.1 50.2,29.6 51.8,23.2 46.8,18.8 53.4,18.2" fill="rgba(253,230,138,0.96)" />
              {/* Ornaments */}
              <circle cx="44" cy="59" r="3" fill="rgba(244,63,94,0.9)" />
              <circle cx="67" cy="84" r="3.2" fill="rgba(253,224,71,0.9)" />
              <circle cx="38" cy="112" r="3.2" fill="rgba(251,113,133,0.9)" />
              <circle cx="72" cy="117" r="2.8" fill="rgba(253,230,138,0.9)" />
              {/* Gift boxes */}
              <rect x="86" y="134" width="24" height="20" rx="2.5" fill="rgba(190,18,60,0.78)" />
              <rect x="96" y="134" width="4" height="20" fill="rgba(253,230,138,0.88)" />
              <rect x="86" y="142" width="24" height="3" fill="rgba(253,230,138,0.75)" />
              <rect x="114" y="140" width="20" height="14" rx="2.5" fill="rgba(15,118,110,0.78)" />
              <rect x="122" y="140" width="3.5" height="14" fill="rgba(253,230,138,0.88)" />
            </svg>
          </>
        )}

        {/* New Year: Elegant Champagne Starbursts & Target Year Corner Detail */}
        {activeHoliday === 'newyear' && seasonalDecor && (
          <>
            <svg viewBox="0 0 180 120" className="pointer-events-none fixed end-3 top-16 h-24 w-36 opacity-55">
              <g className="loft-ny-sparkle" style={{ transformOrigin: '132px 38px' }}>
                <path d="M132 14 L135 35 L156 38 L135 41 L132 62 L129 41 L108 38 L129 35 Z" fill="rgba(253,230,138,0.88)" />
              </g>
              <g className="loft-ny-sparkle" style={{ transformOrigin: '86px 68px', animationDelay: '1.1s' }}>
                <path d="M86 54 L88 66 L100 68 L88 70 L86 82 L84 70 L72 68 L84 66 Z" fill="rgba(255,251,235,0.75)" />
              </g>
              <circle cx="152" cy="72" r="2.2" fill="rgba(251,191,36,0.7)" />
              <circle cx="108" cy="24" r="1.8" fill="rgba(255,251,235,0.65)" />
              <circle cx="64" cy="40" r="1.5" fill="rgba(253,230,138,0.6)" />
            </svg>
            <div className="pointer-events-none fixed bottom-2 end-3 flex flex-col items-end opacity-40 sm:bottom-3 sm:end-5">
              <span className="font-display text-3xl font-semibold tracking-[0.14em] text-amber-200/85 drop-shadow-[0_0_20px_rgba(251,191,36,0.35)] sm:text-4xl">
                {getNewYearTargetYear()}
              </span>
              <span className="mt-0.5 h-px w-16 bg-gradient-to-l from-amber-200/75 to-transparent" />
            </div>
            <svg viewBox="0 0 180 140" className="pointer-events-none fixed bottom-0 start-0 h-28 w-40 opacity-40 sm:h-32 sm:w-44">
              <path d="M0 140 Q60 95 140 140" stroke="rgba(253,230,138,0.35)" strokeWidth="1" fill="none" />
              <g className="loft-ny-sparkle" style={{ transformOrigin: '42px 86px', animationDelay: '0.6s' }}>
                <path d="M42 70 L44.5 83.5 L58 86 L44.5 88.5 L42 102 L39.5 88.5 L26 86 L39.5 83.5 Z" fill="rgba(253,230,138,0.8)" />
              </g>
              <g className="loft-ny-sparkle" style={{ transformOrigin: '86px 104px', animationDelay: '1.6s' }}>
                <path d="M86 94 L87.8 102.2 L96 104 L87.8 105.8 L86 114 L84.2 105.8 L76 104 L84.2 102.2 Z" fill="rgba(255,251,235,0.68)" />
              </g>
              <circle cx="64" cy="68" r="1.8" fill="rgba(251,191,36,0.65)" />
            </svg>
          </>
        )}

        {/* Halloween: Crescent Moon + Flying Bats + Corner Pumpkin */}
        {activeHoliday === 'halloween' && (
          <>
            <svg viewBox="0 0 180 120" className="pointer-events-none fixed end-3 top-16 h-24 w-36 opacity-50">
              <circle cx="136" cy="40" r="22" fill="rgba(253,224,71,0.72)" />
              <circle cx="145" cy="34" r="19" fill="rgb(var(--c-bg))" />
              <path d="M36 44 Q46 34 54 44 Q62 34 72 44 Q60 48 54 54 Q48 48 36 44 Z" fill="rgba(168,85,247,0.65)" />
              <path d="M74 68 Q82 60 88 68 Q94 60 102 68 Q92 71 88 76 Q84 71 74 68 Z" fill="rgba(249,115,22,0.55)" />
            </svg>
            <svg viewBox="0 0 140 120" className="pointer-events-none fixed bottom-2 end-3 h-24 w-28 opacity-55">
              <ellipse cx="70" cy="84" rx="34" ry="26" fill="rgba(234,88,12,0.6)" />
              <rect x="65" y="50" width="10" height="12" rx="2" fill="rgba(22,101,52,0.85)" />
              <polygon points="52,78 60,72 62,82" fill="rgba(253,224,71,0.9)" />
              <polygon points="88,78 80,72 78,82" fill="rgba(253,224,71,0.9)" />
              <path d="M52 94 Q70 104 88 94" stroke="rgba(253,224,71,0.9)" strokeWidth="4" fill="none" strokeLinecap="round" />
            </svg>
          </>
        )}

        {/* Tanabata: Bamboo Branch with Colorful Tanzaku Wish Strips */}
        {activeHoliday === 'tanabata' && (
          <svg viewBox="0 0 180 180" className="pointer-events-none fixed bottom-2 end-2 h-36 w-36 opacity-55">
            <path d="M168 178 Q128 118 52 38" stroke="rgba(52,211,153,0.72)" strokeWidth="4.5" fill="none" strokeLinecap="round" />
            <path d="M120 112 Q88 94 64 98" stroke="rgba(52,211,153,0.6)" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            <rect x="62" y="98" width="14" height="34" rx="2" fill="rgba(56,189,248,0.72)" />
            <rect x="92" y="80" width="14" height="32" rx="2" fill="rgba(244,114,182,0.72)" />
            <rect x="122" y="114" width="14" height="30" rx="2" fill="rgba(251,191,36,0.75)" />
            <polygon points="44,24 47,32 56,32 49,37 51,45 44,40 37,45 39,37 32,32 41,32" fill="rgba(253,224,71,0.88)" />
          </svg>
        )}

        {/* Festa Junina: Glowing Paper Balloon Silhouette */}
        {activeHoliday === 'junina' && (
          <svg viewBox="0 0 120 140" className="pointer-events-none fixed bottom-2 end-3 h-28 w-24 opacity-50">
            <polygon points="60,10 92,48 76,96 44,96 28,48" fill="rgba(249,115,22,0.55)" stroke="rgba(251,191,36,0.85)" strokeWidth="2" />
            <polygon points="60,10 76,48 60,96 44,48" fill="rgba(251,191,36,0.45)" />
            <rect x="50" y="96" width="20" height="8" rx="2" fill="rgba(239,68,68,0.75)" />
            <path d="M48 106 L44 128 M60 106 L60 132 M72 106 L76 128" stroke="rgba(251,191,36,0.65)" strokeWidth="2" strokeLinecap="round" />
          </svg>
        )}

        {/* Children's Day: Paper Airplane & Sparkling Stars */}
        {activeHoliday === 'childrens' && (
          <svg viewBox="0 0 160 120" className="pointer-events-none fixed bottom-4 end-4 h-24 w-32 opacity-50">
            <path d="M12 96 Q48 82 78 68" stroke="rgba(56,189,248,0.55)" strokeWidth="2.5" strokeDasharray="5 5" fill="none" />
            <polygon points="78,56 144,34 106,82 96,64" fill="rgba(56,189,248,0.75)" />
            <polygon points="78,56 144,34 96,64" fill="rgba(251,191,36,0.7)" />
            <circle cx="38" cy="40" r="4" fill="rgba(253,224,71,0.85)" />
            <circle cx="122" cy="86" r="3.5" fill="rgba(244,114,182,0.85)" />
          </svg>
        )}
      </div>

      {/* Top Twinkling Christmas Lights (Pisca-pisca) OR Festa Junina Flags OR Lunar Lanterns */}
      {activeHoliday === 'christmas' && (
        <div aria-hidden="true" className="loft-holiday-lights pointer-events-none fixed inset-x-0 top-0 z-50 h-5 overflow-hidden">
          <svg
            viewBox="0 0 1200 18"
            preserveAspectRatio="none"
            className="absolute inset-x-0 top-0 h-[14px] w-full opacity-55"
          >
            <path
              d="M0 2 Q75 15 150 3 T300 3 T450 3 T600 3 T750 3 T900 3 T1050 3 T1200 2"
              stroke="rgba(20,83,45,0.85)"
              strokeWidth="1.6"
              fill="none"
            />
          </svg>
          <div className="relative flex justify-around px-2 pt-[2px]">
            {Array.from({ length: 18 }).map((_, idx) => {
              const sag = [0, 3, 6, 7, 5, 2][idx % 6];
              return (
                <span
                  key={idx}
                  className="loft-light-bulb"
                  style={{
                    marginTop: `${sag}px`,
                    animationDelay: `${(idx % 5) * 0.45}s`
                  }}
                />
              );
            })}
          </div>
        </div>
      )}

      {activeHoliday === 'newyear' && (
        <div aria-hidden="true" className="loft-holiday-lights pointer-events-none fixed inset-x-0 top-0 z-50 h-5 overflow-hidden">
          <svg
            viewBox="0 0 1200 18"
            preserveAspectRatio="none"
            className="absolute inset-x-0 top-0 h-[14px] w-full opacity-45"
          >
            <path
              d="M0 2 Q75 14 150 3 T300 3 T450 3 T600 3 T750 3 T900 3 T1050 3 T1200 2"
              stroke="rgba(253,230,138,0.65)"
              strokeWidth="1.2"
              fill="none"
            />
          </svg>
          <div className="relative flex justify-around px-2 pt-[2px]">
            {Array.from({ length: 18 }).map((_, idx) => {
              const sag = [0, 3, 5, 6, 4, 2][idx % 6];
              return (
                <span
                  key={idx}
                  className="loft-ny-bulb"
                  style={{
                    marginTop: `${sag}px`,
                    animationDelay: `${(idx % 6) * 0.4}s`
                  }}
                />
              );
            })}
          </div>
        </div>
      )}

      {activeHoliday === 'junina' && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-between overflow-hidden px-1">
          {Array.from({ length: 20 }).map((_, idx) => (
            <span
              key={idx}
              className="h-4 w-3.5 opacity-85"
              style={{
                backgroundColor: ['#f59e0b', '#ef4444', '#10b981', '#3b82f6', '#ec4899'][idx % 5],
                clipPath: 'polygon(0 0, 100% 0, 100% 70%, 50% 100%, 0 70%)'
              }}
            />
          ))}
        </div>
      )}

      {activeHoliday === 'lunar' && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-x-4 top-0 z-50 flex justify-between overflow-hidden">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="loft-lantern-sway flex flex-col items-center" style={{ animationDelay: `${idx * 0.45}s` }}>
              <span className="h-3 w-0.5 bg-amber-400/75" />
              <span className="h-7 w-6 rounded-full border border-amber-300/70 bg-gradient-to-b from-red-500 to-rose-700 shadow-[0_4px_14px_rgba(239,68,68,0.55)]" />
              <span className="h-2.5 w-0.5 bg-amber-300/80" />
            </div>
          ))}
        </div>
      )}

      {/* Foreground non-blocking seasonal entrance blizzard / petal gust */}
      {introActive && (
        <>
          <canvas
            ref={introCanvasRef}
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[95] block h-full w-full"
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none fixed inset-0 z-[94] transition-opacity duration-1000 ${
              activeHoliday === 'christmas'
                ? 'shadow-[inset_0_0_115px_rgba(239,68,68,0.28)]'
                : activeHoliday === 'newyear'
                  ? 'shadow-[inset_0_0_115px_rgba(251,191,36,0.34)]'
                  : activeHoliday === 'halloween'
                    ? 'shadow-[inset_0_0_115px_rgba(249,115,22,0.3)]'
                    : activeHoliday === 'valentines'
                      ? 'shadow-[inset_0_0_115px_rgba(244,63,94,0.3)]'
                      : activeHoliday === 'lunar'
                        ? 'shadow-[inset_0_0_115px_rgba(239,68,68,0.32)]'
                        : activeSeason === 'winter'
                          ? 'shadow-[inset_0_0_115px_rgba(186,230,253,0.42)]'
                          : activeSeason === 'spring'
                            ? 'shadow-[inset_0_0_115px_rgba(244,114,182,0.26)]'
                            : activeSeason === 'autumn'
                              ? 'shadow-[inset_0_0_115px_rgba(249,115,22,0.26)]'
                              : 'shadow-[inset_0_0_115px_rgba(56,189,248,0.26)]'
            }`}
          />
        </>
      )}
    </>
  );
}
