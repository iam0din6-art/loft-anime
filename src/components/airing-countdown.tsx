'use client';

import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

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
  baseLabel
}: {
  airingAt: number;
  baseLabel: string;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const remaining = formatRemaining(airingAt, nowMs);

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-accent/15 px-2 py-0.5 text-xs font-semibold tabular-nums text-accent-hi">
      <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{baseLabel}</span>
      {remaining && <span className="text-text/80">({remaining})</span>}
    </span>
  );
}
