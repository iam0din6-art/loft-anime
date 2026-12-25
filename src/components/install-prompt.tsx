'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Smartphone, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import { usePWAInstall } from '@/hooks/use-pwa-install';

export function InstallPrompt() {
  const t = useTranslations('install');
  const ts = useTranslations('settings');
  const pathname = usePathname();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    function onEscape() {
      setShowIOSGuide(false);
    }
    window.addEventListener('loft:escape', onEscape);
    return () => window.removeEventListener('loft:escape', onEscape);
  }, [showIOSGuide]);

  if (isInstalled || pathname.startsWith('/watch')) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="fixed bottom-16 start-4 z-40 hidden min-h-[42px] items-center gap-2 rounded-xl border border-line/25 bg-surface/90 px-4 py-2 text-sm font-semibold text-text shadow-xl backdrop-blur-xl transition-colors hover:border-accent-hi hover:bg-accent hover:text-white md:inline-flex"
      >
        <Download className="h-4 w-4 text-accent-hi" aria-hidden="true" />
        {t('prompt')}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="fixed bottom-16 start-4 z-40 hidden min-h-[42px] items-center gap-2 rounded-xl border border-line/25 bg-surface/90 px-3.5 py-2 text-xs font-semibold text-text shadow-xl backdrop-blur-xl md:inline-flex"
        >
          <Smartphone className="h-4 w-4 text-accent-hi" aria-hidden="true" />
          {t('prompt')}
        </button>
        {showIOSGuide &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              data-loft-modal="true"
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-[120] grid place-items-center bg-black/75 p-4 backdrop-blur-sm"
              onClick={() => setShowIOSGuide(false)}
            >
              <div
                className="w-full max-w-sm rounded-3xl border border-line/25 bg-surface p-6 text-text shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold">{ts('installBtn')}</h3>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-raised"
                    aria-label="Close"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-muted">{ts('iosGuide')}</p>
              </div>
            </div>,
            document.body
          )}
      </>
    );
  }

  return null;
}