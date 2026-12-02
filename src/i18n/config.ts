export const locales = ['en', 'pt', 'bn', 'hi', 'es', 'fr', 'de', 'ja', 'ko', 'ru', 'zh', 'ar'] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'en';

export const FEATURED_LOCALES: readonly { code: Locale; label: string; region: string }[] = [
  { code: 'pt', label: 'Português (BR)', region: 'Brasil' },
  { code: 'en', label: 'English', region: 'Global' },
  { code: 'bn', label: 'বাংলা', region: 'Bengali' },
  { code: 'hi', label: 'हिन्दी', region: 'India' }
];

export const localeNames: Record<Locale, string> = {
  en: 'English',
  pt: 'Português (BR)',
  bn: 'বাংলা (Bengali)',
  hi: 'हिन्दी (Hindi)',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  ja: '日本語',
  ko: '한국어',
  ru: 'Русский',
  zh: '中文',
  ar: 'العربية'
};

export const rtlLocales: Locale[] = ['ar'];

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}