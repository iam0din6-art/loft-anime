'use client';

import { useState } from 'react';
import { Check, Copy, Music2, Play } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { openJukeboxWithQuery } from './jukebox-player';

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

  function cleanTrack(text: string): string {
    return (
      text
        .replace(/\s*\(eps?[^)]*\)\s*/gi, ' ')
        .replace(/^\d+:\s*/, '')
        .replace(/\s+by\s+/gi, ' ')
        .replace(/"/g, '')
        .replace(/\s+/g, ' ')
        .trim() || text
    );
  }

  function copyTrack(key: string, text: string) {
    const clean = cleanTrack(text);
    navigator.clipboard?.writeText(clean).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1500);
  }

  function renderList(label: string, items: string[], prefix: string) {
    return (
      <div className="rounded-2xl border border-line/20 bg-surface/75 p-4">
        <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-accent-hi">
          {label}
        </h3>
        <ul className="divide-y divide-line/10">
          {items.map((track, idx) => {
            const key = `${prefix}-${idx}`;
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
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openJukeboxWithQuery(cleanTrack(track))}
                    aria-label="Play in Jukebox"
                    title="Play in Jukebox"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-accent-hi transition-colors hover:bg-accent hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => copyTrack(key, track)}
                    aria-label={copied ? t('themeCopied') : t('copyTheme')}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <section className="mt-10 space-y-3">
      <div className="flex items-center gap-2 border-b border-line/10 pb-2.5">
        <Music2 className="h-5 w-5 text-accent-hi" aria-hidden="true" />
        <h2 className="font-display text-lg font-bold text-text md:text-xl">{t('themesTitle')}</h2>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {openings.length > 0 && renderList(t('openingsLabel'), openings, 'op')}
        {endings.length > 0 && renderList(t('endingsLabel'), endings, 'ed')}
      </div>
    </section>
  );
}
