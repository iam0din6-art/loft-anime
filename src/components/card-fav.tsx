'use client';

import { Heart } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuth } from './auth-provider';

export function CardFav({ id, title, cover }: { id: number; title: string; cover: string }) {
  const t = useTranslations('list');
  const { isFav, toggleFav } = useAuth();
  const on = isFav(id);

  function handleToggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    toggleFav({ id, title, cover });
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={on ? t('remove', { title }) : t('add')}
      aria-pressed={on}
      className={`absolute bottom-1.5 end-1.5 z-10 grid h-10 w-10 place-items-center rounded-full backdrop-blur transition-colors ${
        on ? 'bg-accent text-white shadow-md' : 'bg-black/65 text-white hover:bg-accent'
      }`}
    >
      <Heart className={`h-4 w-4 ${on ? 'fill-current' : ''}`} aria-hidden="true" />
    </button>
  );
}