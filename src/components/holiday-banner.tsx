'use client';

import { useEffect, useState } from 'react';
import {
  Flame,
  Gift,
  Heart,
  Moon,
  PartyPopper,
  RefreshCw,
  Rocket,
  Sparkles,
  Star,
  Sun,
  X
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import {
  type HolidayId,
  NEW_YEAR_QUOTES,
  getSavedHolidayPref,
  pickNewYearMessage,
  resolveHoliday
} from '@/lib/holidays';
import { loadPersonalization } from '@/lib/personalization';

const HOLIDAY_BANNER_STYLE: Record<HolidayId, string> = {
  christmas:
    'border-rose-400/45 bg-gradient-to-r from-rose-950/90 via-emerald-950/88 to-amber-950/90 text-rose-50',
  newyear:
    'border-amber-400/50 bg-gradient-to-r from-amber-950/90 via-indigo-950/90 to-amber-950/90 text-amber-50',
  carnival:
    'border-fuchsia-400/45 bg-gradient-to-r from-fuchsia-950/90 via-purple-950/90 to-amber-950/90 text-fuchsia-50',
  junina:
    'border-orange-400/45 bg-gradient-to-r from-orange-950/90 via-amber-950/90 to-rose-950/90 text-orange-50',
  valentines:
    'border-pink-400/45 bg-gradient-to-r from-rose-950/90 via-pink-950/90 to-fuchsia-950/90 text-pink-50',
  childrens:
    'border-sky-400/45 bg-gradient-to-r from-sky-950/90 via-indigo-950/90 to-emerald-950/90 text-sky-50',
  halloween:
    'border-orange-500/50 bg-gradient-to-r from-slate-950/92 via-violet-950/92 to-orange-950/90 text-orange-50',
  tanabata:
    'border-cyan-400/45 bg-gradient-to-r from-indigo-950/92 via-slate-950/92 to-cyan-950/90 text-cyan-50',
  lunar:
    'border-red-400/50 bg-gradient-to-r from-red-950/92 via-rose-950/90 to-amber-950/90 text-amber-50'
};

const HOLIDAY_ACCENT_TEXT: Record<HolidayId, string> = {
  christmas: 'text-amber-300',
  newyear: 'text-amber-300',
  carnival: 'text-fuchsia-300',
  junina: 'text-amber-300',
  valentines: 'text-pink-300',
  childrens: 'text-sky-300',
  halloween: 'text-orange-400',
  tanabata: 'text-cyan-300',
  lunar: 'text-amber-300'
};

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

  const Icon =
    holiday === 'christmas'
      ? Gift
      : holiday === 'newyear'
        ? PartyPopper
        : holiday === 'junina'
          ? Flame
          : holiday === 'valentines'
            ? Heart
            : holiday === 'childrens'
              ? Rocket
              : holiday === 'halloween'
                ? Moon
                : holiday === 'tanabata'
                  ? Star
                  : holiday === 'lunar'
                    ? Sun
                    : Sparkles;

  const accentCls = HOLIDAY_ACCENT_TEXT[holiday];

  return (
    <div className="wrap pt-2">
      <div
        className={`relative flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm shadow-lg backdrop-blur-md ${HOLIDAY_BANNER_STYLE[holiday]}`}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/10 ${accentCls}`}>
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className={`font-display text-xs font-bold uppercase tracking-wider ${accentCls}`}>
              {t(`titles.${holiday}`)}
              {nickname ? ` · ${nickname}` : ''}
            </p>
            <p className="mt-0.5 text-pretty text-xs leading-relaxed text-white/90 sm:text-sm">
              {holiday === 'newyear' ? nyQuote : t(`messages.${holiday}`)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {holiday === 'newyear' && (
            <button
              type="button"
              onClick={() => setQuoteIdx((prev) => ((prev ?? 0) + 1) % poolLen)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-amber-300/35 bg-white/10 px-2.5 py-1 text-xs font-semibold text-amber-100 transition-colors hover:bg-white/20"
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
