'use client';

import { useState } from 'react';
import { Check, Copy, Music2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

export function AnimeThemes({
  openings,
  endings
}: {
  openings: string[];
  endings: string[];
}) {
  const t = useTranslations('detail');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!openings.length && !endings.length) return null;

  function copyTrack(key: string, text: string) {
    const clean = text.replace(/\s*\(eps?[^)]*\)\s*$/i, '').trim();
    navigator.clipboard?.writeText(clean || text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1500);
  }

  return (
    <section className="mt-10 space-y-3">
      <div className="flex items-center gap-2">
        <Music2 className="h-5 w-5 text-accent-hi" aria-hidden="true" />
        <h2 className="text-lg font-bold text-text md:text-xl">{t('themesTitle')}</h2>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {openings.length > 0 && (
          <div className="rounded-2xl border border-line/20 bg-surface/75 p-4">
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-accent-hi">
              {t('openingsLabel')}
            </h3>
            <ul className="divide-y divide-line/10">
              {openings.map((track, idx) => {
                const key = `op-${idx}`;
                const copied = copiedKey === key;
                return (
                  <li key={key} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                    <div className="flex min-w-0 items-baseline gap-2.5">
                      <span className="w-6 shrink-0 font-mono text-xs font-bold tabular-nums text-muted">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate text-xs font-medium text-text/90 sm:text-sm" title={track}>
                        {track}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyTrack(key, track)}
                      aria-label={copied ? t('themeCopied') : t('copyTheme')}
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-text"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {endings.length > 0 && (
          <div className="rounded-2xl border border-line/20 bg-surface/75 p-4">
            <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-accent-hi">
              {t('endingsLabel')}
            </h3>
            <ul className="divide-y divide-line/10">
              {endings.map((track, idx) => {
                const key = `ed-${idx}`;
                const copied = copiedKey === key;
                return (
                  <li key={key} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                    <div className="flex min-w-0 items-baseline gap-2.5">
                      <span className="w-6 shrink-0 font-mono text-xs font-bold tabular-nums text-muted">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate text-xs font-medium text-text/90 sm:text-sm" title={track}>
                        {track}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyTrack(key, track)}
                      aria-label={copied ? t('themeCopied') : t('copyTheme')}
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-text"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
