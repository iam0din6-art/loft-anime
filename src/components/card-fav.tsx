'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

export function CardFav({ id, title, cover }: { id: number; title: string; cover: string }) {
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

  function toggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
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
      aria-label={on ? t('remove', { title }) : t('add')}
      aria-pressed={on}
      className="absolute bottom-1.5 end-1.5 z-10 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white backdrop-blur transition-colors hover:bg-accent"
    >
      {on ? '♥' : '♡'}
    </button>
  );
}