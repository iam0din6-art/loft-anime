export const locales = ['en', 'pt', 'es', 'fr', 'zh', 'hi', 'ar', 'bn'] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'en';

export const localeNames: Record<Locale, string> = {
  en: 'English',
  pt: 'Português',
  es: 'Español',
  fr: 'Français',
  zh: '中文',
  hi: 'हिन्दी',
  ar: 'العربية',
  bn: 'বাংলা'
};

export const rtlLocales: Locale[] = ['ar'];

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}