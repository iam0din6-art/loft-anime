'use client';

import { useEffect, useState } from 'react';
import { Coffee, Contrast, Flame, Flower2, Gem, Leaf, Moon, Palette, Sparkles, Sun, Sunset } from 'lucide-react';
import { useTranslations } from 'next-intl';

export type Theme =
  | 'dark'
  | 'anilili'
  | 'animeflix'
  | 'oled'
  | 'sakura'
  | 'cafe'
  | 'emerald'
  | 'sunset'
  | 'midnight'
  | 'crimson'
  | 'light';

const ORDER: Theme[] = [
  'dark',
  'anilili',
  'animeflix',
  'oled',
  'sakura',
  'cafe',
  'emerald',
  'sunset',
  'midnight',
  'crimson',
  'light'
];

export function ThemeToggle() {
  const t = useTranslations('nav');
  const [theme, setTheme] = useState<Theme>('dark');

  useEffect(() => {
    const saved = localStorage.getItem('loft_theme') as Theme | null;
    const valid = saved && ORDER.includes(saved) ? saved : 'dark';
    setTheme(valid);
    document.documentElement.setAttribute('data-theme', valid);
  }, []);

  function toggle() {
    const next = ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length];
    setTheme(next);
    localStorage.setItem('loft_theme', next);
    document.documentElement.setAttribute('data-theme', next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="hidden h-10 w-10 place-items-center rounded-xl border border-line/15 bg-raised/90 text-text transition-colors hover:border-accent-hi/50 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi md:grid"
      aria-label={t('theme')}
      title={`${t('theme')}: ${theme === 'cafe' ? 'Coffee & Cozy' : theme}`}
    >
      {theme === 'light' ? (
        <Moon className="h-4 w-4" aria-hidden="true" />
      ) : theme === 'oled' ? (
        <Contrast className="h-4 w-4" aria-hidden="true" />
      ) : theme === 'sakura' ? (
        <Flower2 className="h-4 w-4 text-accent-hi" aria-hidden="true" />
      ) : theme === 'cafe' ? (
        <Coffee className="h-4 w-4 text-accent-hi" aria-hidden="true" />
      ) : theme === 'animeflix' ? (
        <Flame className="h-4 w-4 text-accent-hi" aria-hidden="true" />
      ) : theme === 'anilili' ? (
        <Sparkles className="h-4 w-4 text-accent-hi" aria-hidden="true" />
      ) : theme === 'emerald' ? (
        <Leaf className="h-4 w-4 text-accent-hi" aria-hidden="true" />
      ) : theme === 'sunset' ? (
        <Sunset className="h-4 w-4 text-accent-hi" aria-hidden="true" />
      ) : theme === 'midnight' ? (
        <Gem className="h-4 w-4 text-accent-hi" aria-hidden="true" />
      ) : theme === 'crimson' ? (
        <Palette className="h-4 w-4 text-accent-hi" aria-hidden="true" />
      ) : (
        <Sun className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}