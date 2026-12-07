export type RadiusPreset = 'sharp' | 'rounded' | 'soft';
export type GridDensity = 'cozy' | 'balanced' | 'compact';
export type CardStyle = 'glass' | 'minimal' | 'framed';
export type FontStyle = 'modern' | 'editorial' | 'tech';
export type ParticlesLevel = 'off' | 'subtle' | 'normal' | 'rich';

export interface UserPersonalization {
  accentHex: string; // '' means inherit theme default
  radius: RadiusPreset;
  density: GridDensity;
  cardStyle: CardStyle;
  fontStyle: FontStyle;
  particles: ParticlesLevel;
  seasonalDecor: boolean;
  mascotVisible: boolean;
  compactHeader: boolean;
  entranceEffect: boolean;
  nickname: string;
  wallpaperUrl: string;
  wallpaperOpacity: number; // 8..45
}

export const PERSONALIZATION_STORAGE_KEY = 'loft_personalization_v1';

export const DEFAULT_PERSONALIZATION: UserPersonalization = {
  accentHex: '',
  radius: 'rounded',
  density: 'balanced',
  cardStyle: 'glass',
  fontStyle: 'modern',
  particles: 'normal',
  seasonalDecor: true,
  mascotVisible: true,
  compactHeader: false,
  entranceEffect: true,
  nickname: '',
  wallpaperUrl: '',
  wallpaperOpacity: 20
};

export const ACCENT_PRESETS: { id: string; hex: string }[] = [
  { id: 'theme', hex: '' },
  { id: 'sky', hex: '#0193e9' },
  { id: 'violet', hex: '#8b5cf6' },
  { id: 'sakura', hex: '#ec4899' },
  { id: 'amber', hex: '#d97706' },
  { id: 'emerald', hex: '#10b981' },
  { id: 'crimson', hex: '#f43f5e' },
  { id: 'cyan', hex: '#06b6d4' }
];

export function sanitizeHexColor(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  return '';
}

export function sanitizeWallpaperUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed.slice(0, 600);
  }
  return '';
}

export function hexToRgbTriplet(hex: string): string | null {
  const clean = sanitizeHexColor(hex);
  if (!clean) return null;
  const r = parseInt(clean.slice(1, 3), 16);
  const g = parseInt(clean.slice(3, 5), 16);
  const b = parseInt(clean.slice(5, 7), 16);
  return `${r} ${g} ${b}`;
}

export function lightenHexToRgbTriplet(hex: string, mixWhite = 0.28): string | null {
  const clean = sanitizeHexColor(hex);
  if (!clean) return null;
  const r = Math.min(255, Math.round(parseInt(clean.slice(1, 3), 16) * (1 - mixWhite) + 255 * mixWhite));
  const g = Math.min(255, Math.round(parseInt(clean.slice(3, 5), 16) * (1 - mixWhite) + 255 * mixWhite));
  const b = Math.min(255, Math.round(parseInt(clean.slice(5, 7), 16) * (1 - mixWhite) + 255 * mixWhite));
  return `${r} ${g} ${b}`;
}

export function normalizePersonalization(input: unknown): UserPersonalization {
  const obj = input && typeof input === 'object' ? (input as Partial<UserPersonalization>) : {};
  const radius: RadiusPreset = obj.radius === 'sharp' || obj.radius === 'soft' ? obj.radius : 'rounded';
  const density: GridDensity = obj.density === 'cozy' || obj.density === 'compact' ? obj.density : 'balanced';
  const cardStyle: CardStyle = obj.cardStyle === 'minimal' || obj.cardStyle === 'framed' ? obj.cardStyle : 'glass';
  const fontStyle: FontStyle = obj.fontStyle === 'editorial' || obj.fontStyle === 'tech' ? obj.fontStyle : 'modern';
  const particles: ParticlesLevel =
    obj.particles === 'off' || obj.particles === 'subtle' || obj.particles === 'rich' ? obj.particles : 'normal';
  const opacityNum = typeof obj.wallpaperOpacity === 'number' ? obj.wallpaperOpacity : 20;
  const wallpaperOpacity = Math.max(8, Math.min(45, Math.round(opacityNum)));

  return {
    accentHex: sanitizeHexColor(obj.accentHex),
    radius,
    density,
    cardStyle,
    fontStyle,
    particles,
    seasonalDecor: obj.seasonalDecor !== false,
    mascotVisible: obj.mascotVisible !== false,
    compactHeader: obj.compactHeader === true,
    entranceEffect: obj.entranceEffect !== false,
    nickname: typeof obj.nickname === 'string' ? obj.nickname.trim().slice(0, 28) : '',
    wallpaperUrl: sanitizeWallpaperUrl(obj.wallpaperUrl),
    wallpaperOpacity
  };
}

export function loadPersonalization(): UserPersonalization {
  if (typeof window === 'undefined') return DEFAULT_PERSONALIZATION;
  try {
    const raw = window.localStorage.getItem(PERSONALIZATION_STORAGE_KEY);
    if (!raw) return DEFAULT_PERSONALIZATION;
    return normalizePersonalization(JSON.parse(raw));
  } catch {
    return DEFAULT_PERSONALIZATION;
  }
}

export function applyPersonalization(pref: UserPersonalization, persist = true): UserPersonalization {
  const clean = normalizePersonalization(pref);
  if (typeof window === 'undefined') return clean;

  if (persist) {
    try {
      window.localStorage.setItem(PERSONALIZATION_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      /* ignore */
    }
  }

  const root = document.documentElement;
  root.setAttribute('data-radius', clean.radius);
  root.setAttribute('data-density', clean.density);
  root.setAttribute('data-card-style', clean.cardStyle);
  root.setAttribute('data-font-style', clean.fontStyle);
  root.setAttribute('data-particles', clean.particles);
  root.setAttribute('data-seasonal-decor', clean.seasonalDecor ? 'on' : 'off');
  root.setAttribute('data-mascot-visible', clean.mascotVisible ? 'on' : 'off');
  root.setAttribute('data-compact-header', clean.compactHeader ? 'on' : 'off');
  root.setAttribute('data-entrance', clean.entranceEffect ? 'on' : 'off');

  const accentRgb = hexToRgbTriplet(clean.accentHex);
  const accentHiRgb = lightenHexToRgbTriplet(clean.accentHex, 0.28);
  if (accentRgb && accentHiRgb) {
    root.style.setProperty('--c-accent', accentRgb);
    root.style.setProperty('--c-accent-hi', accentHiRgb);
    root.style.setProperty('--c-line', accentHiRgb);
  } else {
    root.style.removeProperty('--c-accent');
    root.style.removeProperty('--c-accent-hi');
    root.style.removeProperty('--c-line');
  }

  const radiusPx = clean.radius === 'sharp' ? '6px' : clean.radius === 'soft' ? '20px' : '12px';
  root.style.setProperty('--loft-radius', radiusPx);

  window.dispatchEvent(new CustomEvent('loft:personalization-changed', { detail: clean }));
  return clean;
}

export function saveAndPatchPersonalization(patch: Partial<UserPersonalization>): UserPersonalization {
  const current = loadPersonalization();
  return applyPersonalization({ ...current, ...patch }, true);
}

export function encodeVisualPreset(pref: UserPersonalization): string {
  const clean = normalizePersonalization(pref);
  const json = JSON.stringify(clean);
  return btoa(unescape(encodeURIComponent(json)));
}

export function decodeVisualPreset(code: string): UserPersonalization | null {
  try {
    const json = decodeURIComponent(escape(atob(code.trim())));
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object') return null;
    return normalizePersonalization(parsed);
  } catch {
    return null;
  }
}
