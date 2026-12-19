'use client';

import { useEffect, useState } from 'react';
import { CalendarPlus, Clock } from 'lucide-react';
import { downloadIcsReminder } from '@/lib/ics';

function formatRemaining(targetSec: number, nowMs: number): string {
  const diff = Math.floor(targetSec - nowMs / 1000);
  if (diff <= 0) return '';
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const mins = Math.max(1, Math.floor((diff % 3600) / 60));
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function AiringCountdown({
  airingAt,
  baseLabel,
  animeId,
  animeTitle,
  episode,
  reminderLabel
}: {
  airingAt: number;
  baseLabel: string;
  animeId?: number;
  animeTitle?: string;
  episode?: number;
  reminderLabel?: string;
}) {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const remaining = nowMs === null ? '' : formatRemaining(airingAt, nowMs);

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center gap-1.5 rounded-md bg-accent/15 px-2 py-0.5 text-xs font-semibold tabular-nums text-accent-hi">
        <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>{baseLabel}</span>
        {remaining && <span className="text-text/80">({remaining})</span>}
      </span>
      {animeTitle && typeof episode === 'number' && (
        <button
          type="button"
          onClick={() =>
            downloadIcsReminder(
              {
                uid: `animeloft-ep-${animeId || 'show'}-${episode}-${airingAt}`,
                title: `${animeTitle} — EP ${episode}`,
                description: `${animeTitle} · Episode ${episode} (Anime Loft)`,
                startMs: airingAt * 1000,
                durationMinutes: 25,
                url: typeof window !== 'undefined' ? window.location.href : undefined
              },
              `animeloft-ep-${animeId || 'airing'}-${episode}`
            )
          }
          title={reminderLabel || 'Add to calendar (.ics)'}
          aria-label={reminderLabel || 'Add to calendar (.ics)'}
          className="inline-flex items-center gap-1 rounded-md border border-line/25 bg-surface px-2 py-0.5 text-[11px] font-semibold text-text/85 transition-colors hover:border-accent-hi hover:text-accent-hi"
        >
          <CalendarPlus className="h-3 w-3 text-accent-hi" aria-hidden="true" />
          {reminderLabel && <span>{reminderLabel}</span>}
        </button>
      )}
    </span>
  );
}
