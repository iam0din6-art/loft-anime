'use client';

import { useEffect, useState } from 'react';
import { Contrast, Flame, Flower2, Moon, Sparkles, Sun } from 'lucide-react';
import { useTranslations } from 'next-intl';

export type Theme = 'anilili' | 'animeflix' | 'dark' | 'oled' | 'sakura' | 'light';
const ORDER: Theme[] = ['anilili', 'animeflix', 'dark', 'oled', 'sakura', 'light'];

export function ThemeToggle() {
  const t = useTranslations('nav');
  const [theme, setTheme] = useState<Theme>('anilili');

  useEffect(() => {
    const saved = localStorage.getItem('loft_theme') as Theme | null;
    const valid = saved && ORDER.includes(saved) ? saved : 'anilili';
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
      className="hidden h-9 w-9 place-items-center rounded-xl bg-raised text-text transition-colors hover:bg-accent/20 md:grid"
      aria-label={t('theme')}
      title={`${t('theme')}: ${theme}`}
    >
      {theme === 'light' ? (
        <Moon className="h-4 w-4" aria-hidden="true" />
      ) : theme === 'oled' ? (
        <Contrast className="h-4 w-4" aria-hidden="true" />
      ) : theme === 'sakura' ? (
        <Flower2 className="h-4 w-4 text-accent-hi" aria-hidden="true" />
      ) : theme === 'animeflix' ? (
        <Flame className="h-4 w-4 text-accent-hi" aria-hidden="true" />
      ) : theme === 'anilili' ? (
        <Sparkles className="h-4 w-4 text-accent-hi" aria-hidden="true" />
      ) : (
        <Sun className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}