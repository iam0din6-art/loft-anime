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
  getHolidayQuotePoolLength,
  getNewYearCountdown,
  getNewYearTargetYear,
  getSavedHolidayPref,
  pickHolidayMessage,
  resolveHoliday
} from '@/lib/holidays';
import { loadPersonalization } from '@/lib/personalization';

const HOLIDAY_BANNER_STYLE: Record<HolidayId, string> = {
  christmas:
    'border-amber-300/30 bg-gradient-to-r from-[#2b1019]/82 via-[#0f241f]/84 to-[#231b0e]/82 text-amber-50',
  newyear:
    'border-amber-200/35 bg-gradient-to-r from-[#1c160c]/88 via-[#11152c]/88 to-[#1c160c]/88 text-amber-50 shadow-[0_14px_38px_rgba(0,0,0,0.34),inset_0_1px_0_rgba(253,230,138,0.28)]',
  carnival:
    'border-fuchsia-400/35 bg-gradient-to-r from-fuchsia-950/84 via-purple-950/84 to-amber-950/84 text-fuchsia-50',
  junina:
    'border-orange-400/35 bg-gradient-to-r from-orange-950/84 via-amber-950/84 to-rose-950/84 text-orange-50',
  valentines:
    'border-pink-400/35 bg-gradient-to-r from-rose-950/84 via-pink-950/84 to-fuchsia-950/84 text-pink-50',
  childrens:
    'border-sky-400/35 bg-gradient-to-r from-sky-950/84 via-indigo-950/84 to-emerald-950/84 text-sky-50',
  halloween:
    'border-orange-500/35 bg-gradient-to-r from-slate-950/86 via-violet-950/86 to-orange-950/84 text-orange-50',
  tanabata:
    'border-cyan-400/35 bg-gradient-to-r from-indigo-950/86 via-slate-950/86 to-cyan-950/84 text-cyan-50',
  lunar:
    'border-red-400/35 bg-gradient-to-r from-red-950/86 via-rose-950/84 to-amber-950/84 text-amber-50'
};

const HOLIDAY_ACCENT_TEXT: Record<HolidayId, string> = {
  christmas: 'text-amber-300',
  newyear: 'text-amber-200',
  carnival: 'text-fuchsia-300',
  junina: 'text-amber-300',
  valentines: 'text-pink-300',
  childrens: 'text-sky-300',
  halloween: 'text-orange-400',
  tanabata: 'text-cyan-300',
  lunar: 'text-amber-300'
};

function formatCountdownLabel(locale: string, targetYear: number, minutes: number, seconds: number): string {
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  const short = locale.slice(0, 2).toLowerCase();
  if (short === 'pt') return `Faltam ${mm}:${ss} para ${targetYear}`;
  if (short === 'es') return `Faltan ${mm}:${ss} para ${targetYear}`;
  return `${mm}:${ss} to ${targetYear}`;
}

export function HolidayBanner() {
  const locale = useLocale();
  const pathname = usePathname();
  const t = useTranslations('holidays');
  const [holiday, setHoliday] = useState<HolidayId | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [quoteIdx, setQuoteIdx] = useState<number | undefined>(undefined);
  const [nickname, setNickname] = useState('');
  const [targetYear, setTargetYear] = useState<number>(() => getNewYearTargetYear());
  const [countdown, setCountdown] = useState<{ minutes: number; seconds: number } | null>(null);

  useEffect(() => {
    let lastHoliday: HolidayId | null = null;
    function sync(resetDismiss = true) {
      const h = resolveHoliday(getSavedHolidayPref());
      setHoliday(h);
      setTargetYear(getNewYearTargetYear());
      setCountdown(h === 'newyear' ? getNewYearCountdown() : null);
      if (resetDismiss || h !== lastHoliday) {
        setDismissed(false);
        setQuoteIdx(undefined);
      }
      lastHoliday = h;
      setNickname(loadPersonalization().nickname);
    }
    sync(true);
    const onEvent = () => sync(true);
    window.addEventListener('loft:holiday-changed', onEvent);
    window.addEventListener('loft:personalization-changed', onEvent);
    // Keep auto holiday transitions accurate (Dec 26 00:00 & Dec 31 23:00) without page reload.
    const clock = window.setInterval(() => {
      if (getSavedHolidayPref() === 'auto') {
        const nextHol = resolveHoliday('auto');
        if (nextHol !== lastHoliday) {
          sync(true);
        }
      }
    }, 60000);
    return () => {
      window.removeEventListener('loft:holiday-changed', onEvent);
      window.removeEventListener('loft:personalization-changed', onEvent);
      window.clearInterval(clock);
    };
  }, []);

  useEffect(() => {
    if (holiday !== 'newyear') {
      setCountdown(null);
      return;
    }
    const tick = () => {
      setTargetYear(getNewYearTargetYear());
      setCountdown(getNewYearCountdown());
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [holiday]);

  if (!holiday || dismissed || pathname?.startsWith('/watch')) return null;

  const poolLen = getHolidayQuotePoolLength(holiday, locale);
  const dynamicQuote = pickHolidayMessage(holiday, locale, quoteIdx);

  const Icon =
    holiday === 'christmas'
      ? Gift
      : holiday === 'newyear'
        ? Sparkles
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
                    : PartyPopper;

  const accentCls = HOLIDAY_ACCENT_TEXT[holiday];

  return (
    <div className="wrap pt-2.5">
      <div
        className={`relative flex flex-col gap-3 overflow-hidden rounded-2xl border px-4 py-3 text-sm shadow-[0_12px_32px_rgba(0,0,0,0.28)] backdrop-blur-xl sm:flex-row sm:flex-wrap sm:items-center sm:justify-between ${HOLIDAY_BANNER_STYLE[holiday]}`}
      >
        {holiday === 'newyear' && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-200/75 to-transparent"
          />
        )}
        <div className="flex min-w-0 items-start gap-3 sm:flex-1 sm:items-center">
          <span
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${
              holiday === 'newyear'
                ? 'border-amber-200/30 bg-amber-200/[0.08]'
                : 'border-white/10 bg-white/[0.06]'
            } ${accentCls}`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <p className={`text-balance font-display text-sm font-semibold tracking-tight ${accentCls}`}>
                {holiday === 'newyear' ? `${t('titles.newyear')} · ${targetYear}` : t(`titles.${holiday}`)}
                {nickname ? <span className="font-normal text-white/75"> · {nickname}</span> : null}
              </p>
              {holiday === 'newyear' && countdown && (
                <span className="font-mono text-xs font-medium tabular-nums text-amber-100/85">
                  {formatCountdownLabel(locale, targetYear, countdown.minutes, countdown.seconds)}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-pretty text-xs leading-relaxed text-white/90 sm:text-[13px]">
              {dynamicQuote || t(`messages.${holiday}`)}
            </p>
          </div>
        </div>

        <div className="flex w-full shrink-0 items-center justify-end gap-1.5 sm:w-auto">
          {poolLen > 1 && (
            <button
              type="button"
              onClick={() => setQuoteIdx((prev) => ((prev ?? 0) + 1) % poolLen)}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/15 bg-white/[0.08] px-3 text-xs font-semibold text-white/95 transition-colors hover:bg-white/[0.16]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('shuffleQuote')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label={t('dismiss')}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-transparent text-white/75 transition-colors hover:border-white/15 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
