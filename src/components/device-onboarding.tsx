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
  { left: '8%', delay: 0, dur: 4.4, size: 11 },
  { left: '20%', delay: 0.9, dur: 5.2, size: 9 },
  { left: '34%', delay: 0.4, dur: 4.8, size: 13 },
  { left: '66%', delay: 0.7, dur: 4.9, size: 10 },
  { left: '79%', delay: 1.4, dur: 5.3, size: 12 },
  { left: '91%', delay: 0.2, dur: 4.6, size: 9 }
];

export function DeviceOnboarding() {
  const t = useTranslations('onboarding');
  const tHolidays = useTranslations('holidays');
  const prefersReducedMotion = useReducedMotion();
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
      aria-label={t('title')}
      className="fixed inset-0 z-[90] grid place-items-center bg-black/75 p-4 backdrop-blur-md"
    >
      <motion.div
        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="relative max-h-[92dvh] w-full max-w-[400px] overflow-y-auto rounded-3xl border border-line/25 bg-surface/95 text-center text-text shadow-[0_28px_80px_rgba(0,0,0,0.75)] sm:max-w-[580px]"
      >
        <button
          type="button"
          onClick={dismissWithSmartDefault}
          aria-label={tHolidays('dismiss')}
          className="absolute end-3 top-3 z-20 grid h-11 w-11 place-items-center rounded-xl text-muted transition-colors hover:bg-raised/70 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Clean, Warm Seasonal Companion Welcome Stage */}
        <div className="relative flex flex-col items-center justify-end overflow-hidden border-b border-line/15 bg-gradient-to-b from-card/90 via-surface to-surface px-6 pb-4 pt-6 sm:pt-7">
          <div
            className={`pointer-events-none absolute inset-0 ${
              season === 'winter'
                ? 'bg-[radial-gradient(ellipse_at_50%_18%,rgba(186,230,253,0.22),transparent_72%)]'
                : season === 'spring'
                  ? 'bg-[radial-gradient(ellipse_at_50%_18%,rgba(244,114,182,0.22),transparent_72%)]'
                  : season === 'autumn'
                    ? 'bg-[radial-gradient(ellipse_at_50%_18%,rgba(245,158,11,0.22),transparent_72%)]'
                    : 'bg-[radial-gradient(ellipse_at_50%_18%,rgb(var(--c-accent)/0.22),transparent_72%)]'
            }`}
            aria-hidden="true"
          />

          {/* Delicate drifting seasonal crystals/petals inside welcome stage */}
          {!prefersReducedMotion && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              {STAGE_FLURRY_POS.map((item, idx) => (
                <motion.span
                  key={idx}
                  initial={{ y: -14, x: 0, opacity: 0, rotate: 0 }}
                  animate={{
                    y: [0, 145],
                    x: [0, idx % 2 === 0 ? 12 : -12, idx % 2 === 0 ? -4 : 4],
                    opacity: [0, 0.85, 0.7, 0],
                    rotate: [0, idx % 2 === 0 ? 120 : -120]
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
                        stroke="rgba(224,242,254,0.88)"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                      />
                    </svg>
                  ) : season === 'spring' ? (
                    <svg width={item.size} height={item.size} viewBox="0 0 14 14" fill="none">
                      <path
                        d="M7 1C10 3.5 10 9.5 7 13C4 9.5 4 3.5 7 1Z"
                        fill="rgba(251,207,232,0.85)"
                      />
                    </svg>
                  ) : season === 'autumn' ? (
                    <svg width={item.size} height={item.size} viewBox="0 0 14 14" fill="none">
                      <path
                        d="M7 1L10 5L13 6L9 9L10 13L7 11L4 13L5 9L1 6L4 5Z"
                        fill="rgba(251,146,60,0.82)"
                      />
                    </svg>
                  ) : (
                    <span className="block h-1.5 w-1.5 rounded-full bg-amber-300/80" />
                  )}
                </motion.span>
              ))}
            </div>
          )}

          <motion.div
            animate={prefersReducedMotion ? undefined : { opacity: [0.28, 0.48, 0.28], scale: [0.98, 1.04, 0.98] }}
            transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute top-7 h-28 w-28 rounded-full bg-accent/20 blur-2xl"
            aria-hidden="true"
          />

          {/* Unboxed typographic brand metadata (zero pill) */}
          <div className="relative z-10 mb-2 flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted">
            <span className="font-semibold text-accent-hi">Anime Loft</span>
            <span aria-hidden="true">·</span>
            <span>{meta.name}</span>
          </div>

          <motion.div
            animate={prefersReducedMotion ? undefined : { y: [0, -4, 0] }}
            transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
            className="relative z-10 flex h-24 items-end justify-center sm:h-28"
          >
            <NagisaChibi
              companion={companionId}
              accessory={kuboStyle}
              size="lg"
              className="drop-shadow-[0_12px_20px_rgba(0,0,0,0.55)]"
            />
          </motion.div>
        </div>

        {/* Greeting & Responsive Device Picker */}
        <div className="px-5 pb-5 pt-4 sm:px-6 sm:pb-6 sm:pt-5">
          <h2 className="text-balance font-display text-xl font-bold tracking-tight text-text sm:text-2xl">
            {t('title')}
          </h2>
          <p className="mx-auto mt-1.5 max-w-[38ch] text-xs leading-relaxed text-muted sm:text-sm">
            {t('text')}
          </p>

          <div className="mt-4 grid gap-2.5 sm:mt-5 sm:grid-cols-3 sm:gap-3">
            {OPTIONS.map((o, i) => {
              const Icon = o.Icon;
              return (
                <motion.button
                  key={o.id}
                  type="button"
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.05 + i * 0.04, duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                  onClick={() => choose(o.id)}
                  className="group flex min-h-[64px] items-center gap-3.5 rounded-2xl border border-line/20 bg-card/80 px-4 py-3 text-start transition-colors hover:border-accent-hi/70 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi sm:min-h-[128px] sm:flex-col sm:justify-center sm:gap-2 sm:p-4 sm:text-center"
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