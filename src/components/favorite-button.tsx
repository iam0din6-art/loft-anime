'use client';

import { Heart } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuth } from './auth-provider';

export function FavoriteButton({ id, title, cover }: { id: number; title: string; cover: string }) {
  const t = useTranslations('list');
  const { isFav, toggleFav } = useAuth();
  const on = isFav(id);

  return (
    <button
      type="button"
      onClick={() => toggleFav({ id, title, cover })}
      aria-pressed={on}
      className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 font-semibold transition-colors ${
        on ? 'bg-accent/20 text-accent-hi border border-accent-hi/40' : 'bg-raised text-text hover:bg-card'
      }`}
    >
      <Heart className={`h-4 w-4 ${on ? 'fill-current' : ''}`} aria-hidden="true" />
      {on ? t('favorited') : t('favorite')}
    </button>
  );
}