export type SeasonId = 'winter' | 'spring' | 'summer' | 'autumn';
export type SeasonPref = 'auto' | SeasonId;

export const SEASON_OPTIONS: SeasonPref[] = ['auto', 'winter', 'spring', 'summer', 'autumn'];

export function isValidSeasonPref(value: string | null | undefined): value is SeasonPref {
  return value === 'auto' || value === 'winter' || value === 'spring' || value === 'summer' || value === 'autumn';
}

export function resolveSeason(pref: SeasonPref = 'auto', now: Date = new Date()): SeasonId {
  if (pref !== 'auto') return pref;
  const month = now.getMonth(); // 0 = Jan ... 11 = Dec
  if (month === 11 || month === 0 || month === 1) return 'winter';
  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  return 'autumn';
}

export function getSavedSeasonPref(): SeasonPref {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem('loft_season');
    return isValidSeasonPref(raw) ? raw : 'auto';
  } catch {
    return 'auto';
  }
}

export function applySeasonPref(pref: SeasonPref): SeasonId {
  const resolved = resolveSeason(pref);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem('loft_season', pref);
    } catch {
      /* ignore */
    }
    document.documentElement.setAttribute('data-season', resolved);
    window.dispatchEvent(new CustomEvent('loft:season-changed', { detail: { pref, season: resolved } }));
  }
  return resolved;
}
