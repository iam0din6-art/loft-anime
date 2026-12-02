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
          ? 'flex flex-col gap-2 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.07] px-3.5 py-2 text-xs text-white/85 sm:flex-row sm:items-center sm:justify-between'
          : 'flex flex-col gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-sm text-text sm:flex-row sm:items-center sm:justify-between'
      }
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
        <div className={isPlayer ? 'min-w-0' : 'space-y-0.5'}>
          {isPlayer ? (
            <p className="leading-snug text-white/75">
              <strong className="font-semibold text-white">{t('title')}</strong>
              <span className="mx-1.5 text-white/35" aria-hidden="true">·</span>
              <span>{t('body')}</span>
            </p>
          ) : (
            <>
              <p className="font-semibold text-text">{t('title')}</p>
              <p className="text-xs leading-relaxed text-muted">{t('body')}</p>
            </>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        <a
          href="https://brave.com/download/"
          target="_blank"
          rel="noopener noreferrer"
          className={
            isPlayer
              ? 'inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-500 hover:text-black'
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
              ? 'inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-emerald-500 hover:text-black'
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
            className="grid h-8 w-8 place-items-center rounded-lg text-white/55 transition-colors hover:bg-white/15 hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
