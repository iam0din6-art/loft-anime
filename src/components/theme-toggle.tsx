'use client';

import { useEffect, useState } from 'react';
import { Contrast, Moon, Sun } from 'lucide-react';
import { useTranslations } from 'next-intl';

type Theme = 'dark' | 'oled' | 'light';
const ORDER: Theme[] = ['dark', 'oled', 'light'];

export function ThemeToggle() {
  const t = useTranslations('nav');
  const [theme, setTheme] = useState<Theme>('dark');

  useEffect(() => {
    const saved = (localStorage.getItem('loft_theme') as Theme) || 'dark';
    setTheme(saved);
    document.documentElement.setAttribute('data-theme', saved);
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
      className="grid h-10 w-10 place-items-center rounded-xl bg-raised text-text transition-colors hover:bg-accent/20"
      aria-label={t('theme')}
      title={`${t('theme')}: ${theme}`}
    >
      {theme === 'light' ? (
        <Moon className="h-4 w-4" aria-hidden="true" />
      ) : theme === 'oled' ? (
        <Contrast className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Sun className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}