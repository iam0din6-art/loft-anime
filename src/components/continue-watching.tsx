'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

interface Cont {
  id: number;
  title: string;
  cover: string;
  ep: number;
  time?: number;
  duration?: number;
  updated: number;
}

export function ContinueWatching() {
  const t = useTranslations('rows');
  const [items, setItems] = useState<Cont[]>([]);

  useEffect(() => {
    try {
      const all = JSON.parse(localStorage.getItem('loft_continue') || '{}');
      const list = (Object.values(all) as Cont[]).sort((a, b) => b.updated - a.updated).slice(0, 12);
      setItems(list);
    } catch {
      /* ignore */
    }
  }, []);

  if (!items.length) return null;

  return (
    <section className="wrap mt-10">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold md:text-2xl">{t('continueWatching')}</h2>
      </div>
      <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {items.map((c) => {
          const pct = c.duration && c.time ? Math.min(100, Math.round((c.time / c.duration) * 100)) : 0;
          return (
            <Link key={c.id} href={`/watch/${c.id}?ep=${c.ep}`} className="group flex min-w-0 flex-col gap-1.5">
              <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={c.cover}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 grid place-items-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                  <span className="grid h-12 w-12 place-items-center rounded-full bg-accent text-white">▶</span>
                </div>
                <span className="absolute bottom-1.5 end-1.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                  EP {c.ep}
                </span>
                {pct > 0 && (
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                    <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
                  </div>
                )}
              </div>
              <span className="clamp-2 text-sm font-medium leading-snug">{c.title}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}