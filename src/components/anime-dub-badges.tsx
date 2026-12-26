'use client';

import { useEffect, useMemo, useState } from 'react';
import { AudioLines } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

export function AnimeDubBadges({
  animeId,
  title,
  format,
  isAdult = false,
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
  const [streamDubs, setStreamDubs] = useState<string[]>([]);
  const [allDubs, setAllDubs] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const qs = new URLSearchParams({
      audio: 'sub',
      lang: locale,
      title,
      mode: 'hls'
    });
    if (format) qs.set('format', format);
    if (isAdult) qs.set('adult', '1');

    fetch(`/api/v1/stream/${animeId}/1?${qs.toString()}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            audioAvailability?: {
              dub?: boolean;
              dubLangs?: string[];
              allDubInitials?: string[];
            };
          } | null
        ) => {
          if (!alive || !d?.audioAvailability) return;
          if (Array.isArray(d.audioAvailability.dubLangs)) {
            setStreamDubs(d.audioAvailability.dubLangs.map((c) => c.toUpperCase()));
          }
          if (Array.isArray(d.audioAvailability.allDubInitials)) {
            setAllDubs(d.audioAvailability.allDubInitials.map((c) => c.toUpperCase()));
          }
        }
      )
      .catch(() => {});

    return () => {
      alive = false;
      controller.abort();
    };
  }, [animeId, title, format, isAdult, locale]);

  const combined = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const src of [allDubs, officialDubLangs.map((c) => c.toUpperCase())]) {
      for (const code of src) {
        const clean = code.trim().toUpperCase();
        if (!clean || clean === 'JA' || seen.has(clean)) continue;
        seen.add(clean);
        out.push(clean);
      }
    }
    return out;
  }, [allDubs, officialDubLangs]);

  if (!combined.length) return null;

  const streamSet = new Set(streamDubs);

  const isPt = locale === 'pt';
  const isEs = locale === 'es';
  const hasPlayable = streamDubs.length > 0;
  const hasOfficialOnly = combined.some((code) => !streamSet.has(code));

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className="inline-flex items-center gap-1 font-semibold text-muted">
        <AudioLines className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
        <span>{t('dubLanguages')}:</span>
      </span>
      {combined.map((code) => {
        const playable = streamSet.has(code);
        const tooltip = playable
          ? isPt
            ? `Dublagem ${code} disponível para reproduzir no player`
            : isEs
              ? `Doblaje ${code} disponible para reproducir en el reproductor`
              : `${code} dub available to play now`
          : isPt
            ? `Dublagem oficial ${code} catalogada (confira em "Onde assistir oficialmente")`
            : isEs
              ? `Doblaje oficial ${code} catalogado (revisa "Dónde ver oficialmente")`
              : `Official ${code} dub catalogued (check official platforms below)`;
        return (
          <span
            key={code}
            title={tooltip}
            className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-extrabold tracking-wider ${
              playable
                ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                : 'border-line/25 bg-raised/80 text-text/90'
            }`}
          >
            {code}
          </span>
        );
      })}
      {hasOfficialOnly && (
        <span className="ms-1 text-[11px] text-muted/80">
          {hasPlayable
            ? isPt
              ? 'verde: no player · cinza: oficial'
              : isEs
                ? 'verde: en el reproductor · gris: oficial'
                : 'green: in player · gray: official'
            : isPt
              ? 'dublagens oficiais catalogadas'
              : isEs
                ? 'doblajes oficiales catalogados'
                : 'official dubs catalogued'}
        </span>
      )}
    </div>
  );
}
