'use client';

import { useMemo } from 'react';
import { AudioLines } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

export function AnimeDubBadges({
  officialDubLangs = []
}: {
  animeId: number;
  title: string;
  format?: string | null;
  isAdult?: boolean;
  officialDubLangs?: string[];
}) {
  const locale = useLocale();
  const t = useTranslations('detail');

  const combined = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const code of officialDubLangs) {
      const clean = code.trim().toUpperCase();
      if (!clean || clean === 'JA' || seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
    }
    return out;
  }, [officialDubLangs]);

  if (!combined.length) return null;

  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      <span className="inline-flex items-center gap-1.5 font-medium text-muted">
        <AudioLines className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
        <span>{t('dubLanguages')}:</span>
      </span>
      <span
        title={
          isPt
            ? 'Dublagens catalogadas (verifique disponibilidade no player)'
            : isEs
              ? 'Doblajes catalogados (verifica disponibilidad en el reproductor)'
              : 'Catalogued official dubs (check availability inside the player)'
        }
        className="font-mono text-[11px] font-semibold tracking-wider text-text/90"
      >
        {combined.join(' · ')}
      </span>
    </div>
  );
}
