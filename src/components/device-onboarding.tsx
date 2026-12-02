'use client';

import { useEffect, useState } from 'react';
import { Monitor, Smartphone, Tv } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';

type Device = 'pc' | 'tv' | 'mobile';

const OPTIONS: { id: Device; Icon: typeof Monitor }[] = [
  { id: 'pc', Icon: Monitor },
  { id: 'tv', Icon: Tv },
  { id: 'mobile', Icon: Smartphone }
];

export function DeviceOnboarding() {
  const t = useTranslations('onboarding');
  const [open, setOpen] = useState(false);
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
    if (localStorage.getItem('loft_onboarded') !== '1') setOpen(true);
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

  return (
    <div
      data-loft-modal="true"
      role="dialog"
      aria-modal="true"
      aria-label={t('title')}
      className="fixed inset-0 z-[90] grid place-items-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-3xl border border-line/25 bg-surface/95 p-6 text-center text-text shadow-2xl">
        <div className="mx-auto mb-3 flex h-24 w-20 items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/yuki-chibi.png"
            alt="Yuki"
            className="h-full w-auto object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.45)]"
          />
        </div>
        <h2 className="text-xl font-semibold">{t('title')}</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{t('text')}</p>
        <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
          {OPTIONS.map((o) => {
            const Icon = o.Icon;
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => choose(o.id)}
                className="flex min-h-[104px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-line/25 bg-card/80 p-4 transition-transform hover:-translate-y-1 hover:border-accent-hi"
              >
                <Icon className="h-7 w-7 text-accent-hi" aria-hidden="true" />
                <strong className="text-sm">{t(o.id === 'pc' ? 'pc' : o.id === 'tv' ? 'tv' : 'mobile')}</strong>
                <span className="text-xs text-muted">{t(o.id === 'pc' ? 'pcSub' : o.id === 'tv' ? 'tvSub' : 'mobileSub')}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}