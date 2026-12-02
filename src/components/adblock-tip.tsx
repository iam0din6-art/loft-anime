'use client';

import { useEffect, useState } from 'react';
import { ExternalLink, ShieldCheck, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

export function AdblockTip({
  variant = 'player',
  dismissible = true
}: {
  variant?: 'player' | 'card';
  dismissible?: boolean;
}) {
  const t = useTranslations('adblock');
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!dismissible) return;
    if (localStorage.getItem('loft_adblock_dismissed') === '1') {
      setDismissed(true);
    }
  }, [dismissible]);

  if (dismissible && dismissed) return null;

  function dismiss() {
    setDismissed(true);
    localStorage.setItem('loft_adblock_dismissed', '1');
  }

  const isPlayer = variant === 'player';

  return (
    <div
      className={
        isPlayer
          ? 'flex flex-col gap-2.5 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-white/90 sm:flex-row sm:items-center sm:justify-between'
          : 'flex flex-col gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-sm text-text sm:flex-row sm:items-center sm:justify-between'
      }
    >
      <div className="flex items-start gap-2.5">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className={`font-semibold ${isPlayer ? 'text-white' : 'text-text'}`}>{t('title')}</p>
          <p className={`text-xs leading-relaxed ${isPlayer ? 'text-white/75' : 'text-muted'}`}>{t('body')}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <a
          href="https://brave.com/download/"
          target="_blank"
          rel="noopener noreferrer"
          className={
            isPlayer
              ? 'inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 hover:text-black'
              : 'inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-raised px-3 py-1.5 text-xs font-semibold text-text transition-colors hover:bg-emerald-500 hover:text-white'
          }
        >
          <span>Brave</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
        <a
          href="https://ublockorigin.com/"
          target="_blank"
          rel="noopener noreferrer"
          className={
            isPlayer
              ? 'inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 hover:text-black'
              : 'inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-raised px-3 py-1.5 text-xs font-semibold text-text transition-colors hover:bg-emerald-500 hover:text-white'
          }
        >
          <span>uBlock Origin</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
        {dismissible && (
          <button
            type="button"
            onClick={dismiss}
            aria-label={t('dismiss')}
            title={t('dismiss')}
            className="grid h-8 w-8 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/15 hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
