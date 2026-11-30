'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

interface Fav {
  id: number;
  title: string;
  cover: string;
  at: number;
}

export function MyList() {
  const t = useTranslations('list');
  const tNav = useTranslations('nav');
  const [favs, setFavs] = useState<Fav[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const list = JSON.parse(localStorage.getItem('loft_favs') || '[]');
      setFavs(list.sort((a: Fav, b: Fav) => b.at - a.at));
    } catch {
      /* ignore */
    }
    setReady(true);
  }, []);

  if (!ready) return <div className="py-20 text-center text-muted">Loading…</div>;

  if (!favs.length) {
    return (
      <div className="py-20 text-center text-muted">
        <p className="mb-4">{t('empty')}</p>
        <Link href="/browse" className="rounded-xl bg-accent px-4 py-2 font-semibold text-white">
          {tNav('browse')}
        </Link>
      </div>
    );
  }

  function remove(id: number) {
    try {
      const list = JSON.parse(localStorage.getItem('loft_favs') || '[]').filter((f: Fav) => f.id !== id);
      localStorage.setItem('loft_favs', JSON.stringify(list));
      setFavs(list);
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {favs.map((f) => (
        <div key={f.id} className="group relative flex min-w-0 flex-col gap-1.5">
          <Link href={`/anime/${f.id}`} className="flex min-w-0 flex-col gap-1.5">
            <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={f.cover}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
            </div>
            <span className="clamp-2 text-sm font-medium leading-snug">{f.title}</span>
          </Link>
          <button
            type="button"
            onClick={() => remove(f.id)}
            aria-label={t('remove', { title: f.title })}
            className="absolute bottom-1.5 end-1.5 z-10 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white backdrop-blur transition-colors hover:bg-red-500"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}