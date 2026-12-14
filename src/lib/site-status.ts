export const MAINTENANCE_SECTIONS = [
  'home',
  'browse',
  'watch',
  'manga',
  'schedule',
  'list',
  'accounts'
] as const;

export type MaintenanceSection = (typeof MAINTENANCE_SECTIONS)[number];

export const SITE_VERSION = '2.9.0';
export const SITE_VERSION_CODE = 20900;

export interface ChangelogItem {
  id: string;
  key: 'playbackPolish' | 'fullscreen' | 'tracks' | 'mangaApi' | 'responsive' | 'guardian';
}

export const CHANGELOG_ITEMS: ChangelogItem[] = [
  { id: 'v290-polish', key: 'playbackPolish' },
  { id: 'v262-fs', key: 'fullscreen' },
  { id: 'v262-tracks', key: 'tracks' },
  { id: 'v262-manga', key: 'mangaApi' },
  { id: 'v262-ui', key: 'responsive' },
  { id: 'v262-guard', key: 'guardian' }
];

// Strictly SFW release note keys shown in the in-app update & "What's Fixed" modal
export const APP_RELEASE_NOTE_KEYS = [
  'streamStability',
  'rpgSubtitles',
  'appUpdater',
  'castAndQuality',
  'companions'
] as const;

export type AppReleaseNoteKey = (typeof APP_RELEASE_NOTE_KEYS)[number];

export function compareSemver(a: string, b: string): number {
  const pa = a
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = b
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

const SECTION_SET = new Set<string>(MAINTENANCE_SECTIONS);

export function parseMaintenanceSections(raw: string | undefined | null): MaintenanceSection[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is MaintenanceSection => SECTION_SET.has(s));
}

export function getEnvMaintenanceSections(): MaintenanceSection[] {
  return parseMaintenanceSections(process.env.NEXT_PUBLIC_MAINTENANCE_SECTIONS);
}

export function getPreviewMaintenanceSections(): MaintenanceSection[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem('loft_maintenance_preview');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((s): s is MaintenanceSection => typeof s === 'string' && SECTION_SET.has(s));
  } catch {
    return [];
  }
}

export function getActiveMaintenanceSections(): MaintenanceSection[] {
  const merged = new Set<MaintenanceSection>([
    ...getEnvMaintenanceSections(),
    ...getPreviewMaintenanceSections()
  ]);
  return Array.from(merged);
}

export function routeMatchesSection(pathname: string, section: MaintenanceSection): boolean {
  const clean = pathname || '/';
  switch (section) {
    case 'home':
      return clean === '/' || clean === '';
    case 'browse':
      return clean.startsWith('/browse') || clean.startsWith('/search') || clean.startsWith('/anime');
    case 'watch':
      return clean.startsWith('/watch');
    case 'manga':
      return clean.startsWith('/manga');
    case 'schedule':
      return clean.startsWith('/schedule');
    case 'list':
      return clean.startsWith('/list');
    case 'accounts':
      return clean.startsWith('/settings');
    default:
      return false;
  }
}
