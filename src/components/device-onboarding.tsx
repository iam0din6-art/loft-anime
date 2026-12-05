'use client';

import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Monitor, Play, Smartphone, Tv } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import {
  type CompanionId,
  type KuboStyle,
  NagisaChibi,
  getCompanionMeta,
  isValidCompanionId,
  isValidKuboStyle
} from './nagisa-chibi';

type Device = 'pc' | 'tv' | 'mobile';

const OPTIONS: { id: Device; Icon: typeof Monitor }[] = [
  { id: 'pc', Icon: Monitor },
  { id: 'tv', Icon: Tv },
  { id: 'mobile', Icon: Smartphone }
];

export function DeviceOnboarding() {
  const t = useTranslations('onboarding');
  const prefersReducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [companionId, setCompanionId] = useState<CompanionId>('nagisa');
  const [kuboStyle, setKuboStyle] = useState<KuboStyle>('classic');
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
    const savedCompanion = localStorage.getItem('loft_companion');
    if (isValidCompanionId(savedCompanion)) setCompanionId(savedCompanion);
    const savedStyle = localStorage.getItem('loft_kubo_style') || localStorage.getItem('loft_yuki_style');
    if (isValidKuboStyle(savedStyle)) setKuboStyle(savedStyle);

    if (localStorage.getItem('loft_onboarded') !== '1') setOpen(true);

    function onCompanionChange(e: Event) {
      const next = (e as CustomEvent<string>).detail;
      if (isValidCompanionId(next)) setCompanionId(next);
    }
    function onStyleChange(e: Event) {
      const next = (e as CustomEvent<string>).detail;
      if (isValidKuboStyle(next)) setKuboStyle(next);
    }
    window.addEventListener('loft:companion', onCompanionChange);
    window.addEventListener('loft:kubo-style', onStyleChange);
    return () => {
      window.removeEventListener('loft:companion', onCompanionChange);
      window.removeEventListener('loft:kubo-style', onStyleChange);
    };
  }, [pathname]);

  function choose(device: Device) {
    localStorage.setItem('loft_device', device);
    localStorage.setItem('loft_onboarded', '1');
    document.documentElement.setAttribute('data-device', device);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    function onEscape() {
      const saved = localStorage.getItem('loft_device');
      const fallback: Device = saved === 'pc' || saved === 'tv' || saved === 'mobile' ? saved : 'pc';
      choose(fallback);
    }
    window.addEventListener('loft:escape', onEscape);
    return () => window.removeEventListener('loft:escape', onEscape);
  }, [open]);

  if (!open) return null;
  const meta = getCompanionMeta(companionId);

  return (
    <div
      data-loft-modal="true"
      role="dialog"
      aria-modal="true"
      aria-label={t('title')}
      className="fixed inset-0 z-[90] grid place-items-center bg-black/85 p-4 backdrop-blur-md"
    >
      <motion.div
        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        className="relative w-full max-w-xl overflow-hidden rounded-3xl border border-line/35 bg-surface text-center text-text shadow-[0_32px_90px_rgba(0,0,0,0.8)]"
      >
        {/* Animated Cyber-Theater Welcome Stage */}
        <div className="relative flex flex-col items-center justify-end overflow-hidden border-b border-line/20 bg-gradient-to-b from-card via-surface to-surface px-6 pb-4 pt-8">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgb(var(--c-accent)/0.28),transparent_65%)]" />
          <motion.div
            animate={prefersReducedMotion ? undefined : { rotate: 360 }}
            transition={{ duration: 24, repeat: Infinity, ease: 'linear' }}
            className="pointer-events-none absolute -top-24 h-64 w-64 rounded-full border border-dashed border-accent-hi/20"
            aria-hidden="true"
          />
          <motion.div
            animate={prefersReducedMotion ? undefined : { scale: [1, 1.08, 1], opacity: [0.35, 0.65, 0.35] }}
            transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute top-4 h-36 w-36 rounded-full bg-accent/20 blur-2xl"
            aria-hidden="true"
          />

          {/* Mini animated player preview ribbon */}
          <div className="relative z-10 mb-3 inline-flex items-center gap-2 rounded-xl border border-line/30 bg-bg/70 px-3 py-1 text-[11px] font-semibold text-accent-hi backdrop-blur-md">
            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
            <span>Anime Loft · {meta.name}</span>
          </div>

          <motion.div
            animate={prefersReducedMotion ? undefined : { y: [0, -6, 0] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
            className="relative z-10 flex h-28 items-end justify-center"
          >
            <NagisaChibi
              companion={companionId}
              accessory={kuboStyle}
              size="xl"
              className="drop-shadow-[0_14px_24px_rgba(0,0,0,0.65)]"
            />
          </motion.div>
        </div>

        <div className="p-6">
          <h2 className="font-display text-2xl font-bold tracking-tight text-text">{t('title')}</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-muted">{t('text')}</p>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {OPTIONS.map((o, i) => {
              const Icon = o.Icon;
              return (
                <motion.button
                  key={o.id}
                  type="button"
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.08 + i * 0.06, duration: 0.28 }}
                  whileHover={prefersReducedMotion ? undefined : { y: -4, scale: 1.02 }}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                  onClick={() => choose(o.id)}
                  className="group flex min-h-[116px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-line/25 bg-card/85 p-4 transition-colors hover:border-accent-hi hover:bg-raised/80 hover:shadow-[0_12px_30px_rgb(var(--c-accent)/0.18)]"
                >
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent/15 text-accent-hi transition-colors group-hover:bg-accent group-hover:text-white">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <strong className="mt-0.5 text-sm font-semibold">
                    {t(o.id === 'pc' ? 'pc' : o.id === 'tv' ? 'tv' : 'mobile')}
                  </strong>
                  <span className="text-xs text-muted">
                    {t(o.id === 'pc' ? 'pcSub' : o.id === 'tv' ? 'tvSub' : 'mobileSub')}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>
      </motion.div>
    </div>
  );
}