'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  XCircle
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ANILIST_STATUSES, type AniListStatus, useAuth } from './auth-provider';

const STATUS_ICONS: Record<AniListStatus, typeof Play> = {
  CURRENT: Play,
  PLANNING: Calendar,
  PAUSED: Pause,
  REPEATING: RotateCcw,
  COMPLETED: CheckCircle2,
  DROPPED: XCircle
};

export function AnimeStatusSelector({
  animeId,
  title,
  cover,
  totalEpisodes
}: {
  animeId: number;
  title: string;
  cover: string;
  totalEpisodes?: number | null;
}) {
  const td = useTranslations('detail');
  const tAl = useTranslations('anilistSync');
  const { getAnimeStatus, setAnimeStatus, continueMap } = useAuth();

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const currentStatus = getAnimeStatus(animeId);
  const currentEp = continueMap[String(animeId)]?.ep;

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function selectStatus(next: AniListStatus | null) {
    setSaving(true);
    setOpen(false);
    await setAnimeStatus({
      mediaId: animeId,
      status: next,
      title,
      cover,
      ep: currentEp,
      totalEpisodes
    });
    setSaving(false);
  }

  const ActiveIcon = currentStatus ? STATUS_ICONS[currentStatus] : Calendar;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        disabled={saving}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
          currentStatus
            ? 'border-accent-hi/70 bg-accent/15 text-accent-hi hover:bg-accent/25'
            : 'border-line/25 bg-surface text-text hover:border-accent-hi hover:bg-raised'
        }`}
      >
        <ActiveIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{currentStatus ? tAl(`statuses.${currentStatus}`) : td('statusLabel')}</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute start-0 top-[calc(100%+8px)] z-40 min-w-[210px] rounded-2xl border border-line/25 bg-surface/95 p-1.5 shadow-2xl backdrop-blur-xl"
        >
          {ANILIST_STATUSES.map((st) => {
            const Icon = STATUS_ICONS[st];
            const active = currentStatus === st;
            return (
              <button
                key={st}
                type="button"
                role="menuitem"
                onClick={() => selectStatus(st)}
                className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                  active ? 'bg-accent text-white' : 'text-text hover:bg-raised'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tAl(`statuses.${st}`)}</span>
                </span>
                {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              </button>
            );
          })}

          {currentStatus && (
            <button
              type="button"
              role="menuitem"
              onClick={() => selectStatus(null)}
              className="mt-1 flex min-h-[38px] w-full items-center gap-2 border-t border-line/15 px-3 py-2 text-xs font-semibold text-red-400 transition-colors hover:rounded-xl hover:bg-red-500/15"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{td('statusUnset')}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
