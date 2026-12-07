'use client';

import { useEffect, useState } from 'react';
import { Gift, PartyPopper, RefreshCw, Sparkles, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import { type HolidayId, NEW_YEAR_QUOTES, getSavedHolidayPref, pickNewYearMessage, resolveHoliday } from '@/lib/holidays';
import { loadPersonalization } from '@/lib/personalization';

export function HolidayBanner() {
  const locale = useLocale();
  const pathname = usePathname();
  const t = useTranslations('holidays');
  const [holiday, setHoliday] = useState<HolidayId | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [quoteIdx, setQuoteIdx] = useState<number | undefined>(undefined);
  const [nickname, setNickname] = useState('');

  useEffect(() => {
    function sync() {
      const h = resolveHoliday(getSavedHolidayPref());
      setHoliday(h);
      setDismissed(false);
      setNickname(loadPersonalization().nickname);
    }
    sync();
    window.addEventListener('loft:holiday-changed', sync);
    window.addEventListener('loft:personalization-changed', sync);
    return () => {
      window.removeEventListener('loft:holiday-changed', sync);
      window.removeEventListener('loft:personalization-changed', sync);
    };
  }, []);

  if (!holiday || dismissed || pathname?.startsWith('/watch')) return null;

  const shortLoc = locale.slice(0, 2).toLowerCase();
  const poolLen = (NEW_YEAR_QUOTES[shortLoc] || NEW_YEAR_QUOTES.en).length;
  const nyQuote = holiday === 'newyear' ? pickNewYearMessage(locale, quoteIdx) : '';

  const Icon = holiday === 'christmas' ? Gift : holiday === 'newyear' ? PartyPopper : Sparkles;

  return (
    <div className="wrap pt-2">
      <div
        className={`relative flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm backdrop-blur-md ${
          holiday === 'christmas'
            ? 'border-rose-400/35 bg-gradient-to-r from-rose-950/60 via-emerald-950/45 to-amber-950/50 text-rose-50'
            : holiday === 'newyear'
              ? 'border-amber-400/40 bg-gradient-to-r from-amber-950/55 via-indigo-950/50 to-amber-950/55 text-amber-50'
              : 'border-accent-hi/30 bg-surface/85 text-text'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/10 text-amber-300">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
              {t(`titles.${holiday}`)}
              {nickname ? ` · ${nickname}` : ''}
            </p>
            <p className="mt-0.5 text-pretty text-xs leading-relaxed sm:text-sm">
              {holiday === 'newyear' ? nyQuote : t(`messages.${holiday}`)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {holiday === 'newyear' && (
            <button
              type="button"
              onClick={() => setQuoteIdx((prev) => ((prev ?? 0) + 1) % poolLen)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-amber-300/30 bg-white/10 px-2.5 py-1 text-xs font-semibold text-amber-100 transition-colors hover:bg-white/20"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('shuffleQuote')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label={t('dismiss')}
            className="grid h-8 w-8 place-items-center rounded-lg text-white/75 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
