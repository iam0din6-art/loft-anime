'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

export function FavoriteButton({ id, title, cover }: { id: number; title: string; cover: string }) {
  const t = useTranslations('list');
  const [on, setOn] = useState(false);

  useEffect(() => {
    try {
      const favs = JSON.parse(localStorage.getItem('loft_favs') || '[]');
      setOn(favs.some((f: { id: number }) => f.id === id));
    } catch {
      /* ignore */
    }
  }, [id]);

  function toggle() {
    try {
      let favs = JSON.parse(localStorage.getItem('loft_favs') || '[]');
      if (on) favs = favs.filter((f: { id: number }) => f.id !== id);
      else favs.unshift({ id, title, cover, at: Date.now() });
      localStorage.setItem('loft_favs', JSON.stringify(favs));
      setOn(!on);
    } catch {
      /* ignore */
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      className={`rounded-xl px-5 py-2.5 font-semibold ${on ? 'bg-raised text-text' : 'bg-raised text-text hover:bg-card'}`}
    >
      {on ? `♥ ${t('favorited')}` : `♡ ${t('favorite')}`}
    </button>
  );
}