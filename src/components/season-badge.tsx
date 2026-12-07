'use client';

import { useEffect, useState } from 'react';
import { CloudRain, Leaf, Snowflake, Sparkles, Sun } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  SEASON_OPTIONS,
  type SeasonId,
  type SeasonPref,
  applySeasonPref,
  getSavedSeasonPref,
  resolveSeason
} from '@/lib/season';

export function SeasonBadge() {
  const t = useTranslations('settings');
  const [pref, setPref] = useState<SeasonPref>('auto');
  const [season, setSeason] = useState<SeasonId>(() => resolveSeason('auto'));
  const [isCafe, setIsCafe] = useState(false);

  useEffect(() => {
    const sync = () => {
      const saved = getSavedSeasonPref();
      setPref(saved);
      setSeason(resolveSeason(saved));
      setIsCafe(document.documentElement.getAttribute('data-theme') === 'cafe');
    };
    sync();
    window.addEventListener('loft:season-changed', sync);
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-season']
    });
    return () => {
      window.removeEventListener('loft:season-changed', sync);
      obs.disconnect();
    };
  }, []);

  function cycleSeason() {
    const idx = SEASON_OPTIONS.indexOf(pref);
    const next = SEASON_OPTIONS[(idx + 1) % SEASON_OPTIONS.length];
    const resolved = applySeasonPref(next);
    setPref(next);
    setSeason(resolved);
  }

  const label = pref === 'auto' ? `${t(`seasons.${season}`)} (Auto)` : t(`seasons.${pref}`);

  return (
    <button
      type="button"
      onClick={cycleSeason}
      title={t('seasonLabel')}
      className="inline-flex items-center gap-1.5 transition-colors hover:text-accent-hi"
    >
      {season === 'winter' ? (
        <Snowflake className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
      ) : season === 'spring' ? (
        <Sparkles className="h-3.5 w-3.5 text-pink-300" aria-hidden="true" />
      ) : season === 'summer' ? (
        <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
      ) : (
        <Leaf className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
      )}
      {isCafe && <CloudRain className="h-3.5 w-3.5 text-amber-400/90" aria-hidden="true" />}
      <span>{label}</span>
    </button>
  );
}
