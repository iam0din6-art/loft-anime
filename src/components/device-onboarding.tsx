'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronRight, Monitor, Smartphone, Tv, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import { type SeasonId, getSavedSeasonPref, resolveSeason } from '@/lib/season';
import {
  type CompanionId,
  type KuboStyle,
  NagisaChibi,
  getCompanionMeta,
  isValidCompanionId,
  isValidKuboStyle,
  resolveDefaultKuboStyle
} from './nagisa-chibi';

type Device = 'pc' | 'tv' | 'mobile';

const OPTIONS: { id: Device; Icon: typeof Monitor }[] = [
  { id: 'pc', Icon: Monitor },
  { id: 'tv', Icon: Tv },
  { id: 'mobile', Icon: Smartphone }
];

const STAGE_FLURRY_POS = [
  { left: '5%', delay: 0, dur: 3.6, size: 11, drift: 26 },
  { left: '14%', delay: 0.7, dur: 4.3, size: 15, drift: 34 },
  { left: '23%', delay: 0.25, dur: 3.9, size: 10, drift: 22 },
  { left: '34%', delay: 1.1, dur: 4.5, size: 14, drift: 30 },
  { left: '46%', delay: 0.5, dur: 4.1, size: 9, drift: 24 },
  { left: '58%', delay: 0.9, dur: 3.8, size: 13, drift: 28 },
  { left: '69%', delay: 0.15, dur: 4.4, size: 12, drift: 32 },
  { left: '79%', delay: 1.35, dur: 4.0, size: 15, drift: 26 },
  { left: '89%', delay: 0.45, dur: 3.7, size: 10, drift: 28 },
  { left: '95%', delay: 1.0, dur: 4.2, size: 12, drift: 22 }
];

const WINTER_GUST_LINES = [
  { top: '24%', delay: 0.1, dur: 2.3, width: 88 },
  { top: '46%', delay: 0.9, dur: 2.6, width: 112 },
  { top: '68%', delay: 0.5, dur: 2.1, width: 76 }
];

export function DeviceOnboarding() {
  const t = useTranslations('onboarding');
  const tHolidays = useTranslations('holidays');
  const prefersReducedMotion = useReducedMotion();
  const reduceMotion =
    Boolean(prefersReducedMotion) ||
    (typeof document !== 'undefined' && document.documentElement.dataset.entrance === 'off');
  const [open, setOpen] = useState(false);
  const [season, setSeason] = useState<SeasonId>('winter');
  const [companionId, setCompanionId] = useState<CompanionId>('nagisa');
  const [kuboStyle, setKuboStyle] = useState<KuboStyle>('sweater');
  const pathname = usePathname();

  useEffect(() => {
    if (pathname.startsWith('/watch')) {
      setOpen(false);
      return;
    }
    const saved = localStorage.getItem('loft_device');
    if (saved === 'pc' || saved === 'tv' || saved === 'mobile') {
      document.documentElement.setAttribute('data-device', saved);
    }
    const curSeason = resolveSeason(getSavedSeasonPref());
    setSeason(curSeason);

    const savedCompanion = localStorage.getItem('loft_companion');
    if (isValidCompanionId(savedCompanion)) setCompanionId(savedCompanion);
    const savedStyle = localStorage.getItem('loft_kubo_style') || localStorage.getItem('loft_yuki_style');
    if (isValidKuboStyle(savedStyle)) {
      setKuboStyle(savedStyle);
    } else {
      setKuboStyle(resolveDefaultKuboStyle(curSeason));
    }

    if (localStorage.getItem('loft_onboarded') !== '1') {
      setOpen(true);
      window.dispatchEvent(new CustomEvent('loft:replay-entrance'));
    }

    function onCompanionChange(e: Event) {
      const next = (e as CustomEvent<string>).detail;
      if (isValidCompanionId(next)) setCompanionId(next);
    }
    function onStyleChange(e: Event) {
      const next = (e as CustomEvent<string>).detail;
      if (isValidKuboStyle(next)) setKuboStyle(next);
    }
    function onSeasonChange() {
      const nextSeason = resolveSeason(getSavedSeasonPref());
      setSeason(nextSeason);
      const explicit = localStorage.getItem('loft_kubo_style') || localStorage.getItem('loft_yuki_style');
      if (!isValidKuboStyle(explicit)) {
        setKuboStyle(resolveDefaultKuboStyle(nextSeason));
      }
    }
    window.addEventListener('loft:companion', onCompanionChange);
    window.addEventListener('loft:kubo-style', onStyleChange);
    window.addEventListener('loft:season-changed', onSeasonChange);
    return () => {
      window.removeEventListener('loft:companion', onCompanionChange);
      window.removeEventListener('loft:kubo-style', onStyleChange);
      window.removeEventListener('loft:season-changed', onSeasonChange);
    };
  }, [pathname]);

  const choose = useCallback((device: Device) => {
    localStorage.setItem('loft_device', device);
    localStorage.setItem('loft_onboarded', '1');
    document.documentElement.setAttribute('data-device', device);
    setOpen(false);
  }, []);

  const dismissWithSmartDefault = useCallback(() => {
    const saved = localStorage.getItem('loft_device');
    if (saved === 'pc' || saved === 'tv' || saved === 'mobile') {
      choose(saved);
      return;
    }
    const autoDevice: Device = typeof window !== 'undefined' && window.innerWidth < 640 ? 'mobile' : 'pc';
    choose(autoDevice);
  }, [choose]);

  useEffect(() => {
    if (!open) return;
    function onEscape() {
      dismissWithSmartDefault();
    }
    window.addEventListener('loft:escape', onEscape);
    return () => window.removeEventListener('loft:escape', onEscape);
  }, [open, dismissWithSmartDefault]);

  if (!open) return null;
  const meta = getCompanionMeta(companionId);

  return (
    <div
      data-loft-modal="true"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-[90] grid place-items-center bg-black/75 p-4 backdrop-blur-md"
    >
      <motion.div
        initial={reduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
        className="relative max-h-[92dvh] w-full max-w-[440px] overflow-y-auto rounded-[2rem] border border-line/30 bg-surface/95 text-center text-text shadow-[0_28px_100px_rgba(0,0,0,0.72)] sm:max-w-[640px]"
      >
        <button
          type="button"
          onClick={dismissWithSmartDefault}
          aria-label={tHolidays('dismiss')}
          className="absolute end-3.5 top-3.5 z-20 grid h-11 w-11 place-items-center rounded-xl text-muted transition-colors hover:bg-raised/70 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Frosted Seasonal Companion Welcome Stage */}
        <div className="relative flex min-h-[224px] flex-col items-center justify-end overflow-hidden border-b border-line/15 bg-gradient-to-b from-card/95 via-surface to-surface px-6 pb-5 pt-6 sm:min-h-[250px] sm:pt-7">
          <div
            className={`pointer-events-none absolute inset-0 ${
              season === 'winter'
                ? 'bg-[radial-gradient(ellipse_at_50%_18%,rgba(186,230,253,0.28),transparent_72%)]'
                : season === 'spring'
                  ? 'bg-[radial-gradient(ellipse_at_50%_18%,rgba(244,114,182,0.25),transparent_72%)]'
                  : season === 'autumn'
                    ? 'bg-[radial-gradient(ellipse_at_50%_18%,rgba(245,158,11,0.25),transparent_72%)]'
                    : 'bg-[radial-gradient(ellipse_at_50%_18%,rgb(var(--c-accent)/0.24),transparent_72%)]'
            }`}
            aria-hidden="true"
          />

          {/* Layered drifting seasonal flurry & winter blizzard streaks */}
          {!reduceMotion && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              {season === 'winter' &&
                WINTER_GUST_LINES.map((gust, idx) => (
                  <motion.span
                    key={`gust-${idx}`}
                    initial={{ x: '-25%', opacity: 0 }}
                    animate={{ x: ['0%', '135%'], opacity: [0, 0.36, 0] }}
                    transition={{
                      duration: gust.dur,
                      delay: gust.delay,
                      repeat: Infinity,
                      ease: 'easeInOut'
                    }}
                    style={{ top: gust.top, width: `${gust.width}px` }}
                    className="absolute start-0 h-[1.5px] -rotate-6 rounded-full bg-gradient-to-r from-transparent via-sky-200/80 to-transparent"
                  />
                ))}

              {STAGE_FLURRY_POS.map((item, idx) => (
                <motion.span
                  key={idx}
                  initial={{ y: -18, x: 0, opacity: 0, rotate: 0 }}
                  animate={{
                    y: [0, 175],
                    x: season === 'winter' ? [0, item.drift, item.drift * 1.4] : [0, idx % 2 === 0 ? 14 : -14, 0],
                    opacity: [0, 0.9, 0.78, 0],
                    rotate: [0, idx % 2 === 0 ? 150 : -150]
                  }}
                  transition={{
                    duration: item.dur,
                    delay: item.delay,
                    repeat: Infinity,
                    ease: 'linear'
                  }}
                  style={{ left: item.left }}
                  className="absolute top-0"
                >
                  {season === 'winter' ? (
                    <svg width={item.size} height={item.size} viewBox="0 0 16 16" fill="none">
                      <path
                        d="M8 1V15M2 4.5L14 11.5M14 4.5L2 11.5"
                        stroke="rgba(224,242,254,0.92)"
                        strokeWidth="1.45"
                        strokeLinecap="round"
                      />
                    </svg>
                  ) : season === 'spring' ? (
                    <svg width={item.size} height={item.size} viewBox="0 0 14 14" fill="none">
                      <path
                        d="M7 13C11 9.5 11.5 3.5 8.5 1L7 3.2L5.5 1C2.5 3.5 3 9.5 7 13Z"
                        fill="rgba(251,207,232,0.88)"
                      />
                    </svg>
                  ) : season === 'autumn' ? (
                    <svg width={item.size} height={item.size} viewBox="0 0 14 14" fill="none">
                      <path
                        d="M7 1L10 5L13 6L9 9L10 13L7 11L4 13L5 9L1 6L4 5Z"
                        fill="rgba(251,146,60,0.85)"
                      />
                    </svg>
                  ) : (
                    <span className="block h-2 w-2 rounded-full bg-amber-300/85 shadow-[0_0_8px_rgba(251,191,36,0.75)]" />
                  )}
                </motion.span>
              ))}
            </div>
          )}

          {/* Soft aurora halo behind companion */}
          <motion.div
            animate={reduceMotion ? undefined : { opacity: [0.3, 0.52, 0.3], scale: [0.98, 1.05, 0.98] }}
            transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute top-10 h-40 w-40 rounded-full bg-accent/25 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 mb-2 inline-flex items-center gap-2 rounded-full border border-accent-hi/20 bg-surface/65 px-3 py-1.5 text-xs font-medium tracking-wide text-muted shadow-lg shadow-black/10 backdrop-blur">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              {!reduceMotion && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent-hi/70 motion-reduce:animate-none" />
              )}
              <span className="relative inline-flex h-2 w-2 rounded-full bg-accent-hi" />
            </span>
            <span className="font-semibold text-text">Anime Loft</span>
            <span aria-hidden="true" className="text-accent-hi/70">·</span>
            <span>{meta.name}</span>
          </div>

          <div className="relative z-10 flex h-28 w-full items-end justify-center sm:h-32">
            <motion.div
              animate={reduceMotion ? undefined : { rotate: 360 }}
              transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
              className="pointer-events-none absolute bottom-0 h-28 w-28 rounded-full border border-dashed border-accent-hi/25 sm:h-32 sm:w-32"
              aria-hidden="true"
            >
              <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-accent-hi/90 shadow-[0_0_12px_rgb(var(--c-accent-hi)/0.8)]" />
            </motion.div>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-1 h-24 w-24 rounded-full bg-accent/15 blur-xl"
            />
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.86 }}
              animate={reduceMotion ? undefined : { opacity: 1, y: [0, -5, 0], scale: 1 }}
              transition={{
                opacity: { duration: 0.45, delay: 0.12 },
                scale: { duration: 0.55, delay: 0.12, ease: [0.16, 1, 0.3, 1] },
                y: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }
              }}
              className="relative z-10 flex h-28 items-end justify-center sm:h-32"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-1 h-3 w-20 rounded-full bg-black/40 blur-md"
              />
              <NagisaChibi
                companion={companionId}
                accessory={kuboStyle}
                size="xl"
                className="drop-shadow-[0_14px_24px_rgba(0,0,0,0.48)]"
              />
            </motion.div>
          </div>
        </div>

        {/* Greeting & Responsive Device Picker */}
        <div className="px-5 pb-5 pt-4 sm:px-6 sm:pb-6 sm:pt-5">
          <h2 id="onboarding-title" className="text-balance font-display text-xl font-bold tracking-tight text-text sm:text-2xl">
            {t('title', { name: meta.name })}
          </h2>
          <p className="mx-auto mt-1.5 max-w-[40ch] text-xs leading-relaxed text-muted sm:text-sm">
            {t('text')}
          </p>

          <div className="mt-4 grid gap-2.5 sm:mt-5 sm:grid-cols-3 sm:gap-3">
            {OPTIONS.map((o, i) => {
              const Icon = o.Icon;
              return (
                <motion.button
                  key={o.id}
                  type="button"
                  initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.05 + i * 0.04, duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  whileHover={reduceMotion ? undefined : { y: -2 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                  onClick={() => choose(o.id)}
                  className="group flex min-h-[64px] items-center gap-3.5 rounded-2xl border border-line/20 bg-card/85 px-4 py-3 text-start transition-colors hover:border-accent-hi/70 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi sm:min-h-[132px] sm:flex-col sm:justify-center sm:gap-2.5 sm:p-4 sm:text-center"
                >
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-hi transition-colors group-hover:bg-accent group-hover:text-white">
                    <Icon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 sm:w-full sm:flex-none">
                    <strong className="block truncate text-sm font-semibold text-text sm:whitespace-normal">
                      {t(o.id === 'pc' ? 'pc' : o.id === 'tv' ? 'tv' : 'mobile')}
                    </strong>
                    <span className="mt-0.5 block truncate text-xs leading-snug text-muted sm:whitespace-normal">
                      {t(o.id === 'pc' ? 'pcSub' : o.id === 'tv' ? 'tvSub' : 'mobileSub')}
                    </span>
                  </span>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-muted/60 transition-transform group-hover:translate-x-0.5 group-hover:text-accent-hi sm:hidden"
                    aria-hidden="true"
                  />
                </motion.button>
              );
            })}
          </div>
        </div>
      </motion.div>
    </div>
  );
}