'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

type Device = 'pc' | 'tv' | 'mobile';

const OPTIONS: { id: Device; icon: string }[] = [
  { id: 'pc', icon: '🖥️' },
  { id: 'tv', icon: '📺' },
  { id: 'mobile', icon: '📱' }
];

export function DeviceOnboarding() {
  const t = useTranslations('onboarding');
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (pathname.startsWith('/watch')) return;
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

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-line/25 bg-surface/95 p-6 text-center text-text shadow-2xl">
        <div className="mx-auto mb-3 h-16 w-16 overflow-hidden rounded-full border-2 border-accent-hi bg-accent">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/yuki.png" alt="Yuki" className="h-full w-full object-cover" />
        </div>
        <h2 className="text-xl font-semibold">{t('title')}</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{t('text')}</p>
        <div className="mt-5 grid gap-2 sm:grid-cols-3">
          {OPTIONS.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => choose(o.id)}
              className="flex flex-col items-center gap-1 rounded-2xl border border-line/25 bg-card/70 p-4 transition-transform hover:-translate-y-1 hover:border-accent-hi"
            >
              <span className="text-3xl">{o.icon}</span>
              <strong className="text-sm">{t(o.id === 'pc' ? 'pc' : o.id === 'tv' ? 'tv' : 'mobile')}</strong>
              <span className="text-xs text-muted">{t(o.id === 'pc' ? 'pcSub' : o.id === 'tv' ? 'tvSub' : 'mobileSub')}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}