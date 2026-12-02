export const locales = ['en', 'pt', 'es', 'fr', 'de', 'ja', 'ko', 'ru', 'zh', 'hi', 'ar', 'bn'] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'en';

export const localeNames: Record<Locale, string> = {
  en: 'English',
  pt: 'Português',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  ja: '日本語',
  ko: '한국어',
  ru: 'Русский',
  zh: '中文',
  hi: 'हिन्दी',
  ar: 'العربية',
  bn: 'বাংলা'
};

export const rtlLocales: Locale[] = ['ar'];

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}