'use client';

import { useEffect, useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { CoverImage } from './cover-image';
import { RailScroller } from './rail-scroller';

interface MangaProgressEntry {
  mangaId: number;
  title: string;
  cover?: string;
  chapterId?: string;
  chapterLabel?: string;
  chapterNum?: string | number;
  updatedAt?: number;
  updated?: number;
}

export function ContinueReadingManga({ className = '' }: { className?: string }) {
  const locale = useLocale();
  const [items, setItems] = useState<MangaProgressEntry[]>([]);

  const load = () => {
    try {
      const raw = localStorage.getItem('loft_manga_progress');
      if (!raw) {
        setItems([]);
        return;
      }
      const parsed = JSON.parse(raw) as Record<string, MangaProgressEntry>;
      const list = Object.entries(parsed || {})
        .map(([k, v]) => ({
          ...v,
          mangaId: Number(v.mangaId || k)
        }))
        .filter((x) => Number.isFinite(x.mangaId) && x.mangaId > 0 && x.title)
        .sort((a, b) => (b.updatedAt || b.updated || 0) - (a.updatedAt || a.updated || 0))
        .slice(0, 12);
      setItems(list);
    } catch {
      setItems([]);
    }
  };

  useEffect(() => {
    load();
    window.addEventListener('storage', load);
    return () => window.removeEventListener('storage', load);
  }, []);

  function removeEntry(mangaId: number) {
    try {
      const raw = localStorage.getItem('loft_manga_progress');
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, MangaProgressEntry>;
      delete parsed[String(mangaId)];
      localStorage.setItem('loft_manga_progress', JSON.stringify(parsed));
      setItems((prev) => prev.filter((item) => item.mangaId !== mangaId));
    } catch {
      // ignore storage error
    }
  }

  if (!items.length) return null;

  const heading = locale.startsWith('pt')
    ? 'Continuar Lendo'
    : locale.startsWith('es')
      ? 'Seguir Leyendo'
      : 'Continue Reading';

  return (
    <section className={className || 'mb-8'}>
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-text md:text-2xl">
          <BookOpen className="h-5 w-5 shrink-0 text-accent-hi" aria-hidden="true" />
          <span>{heading}</span>
        </h2>
        <span className="font-mono text-xs tabular-nums text-muted">{items.length}</span>
      </div>
      <RailScroller>
        {items.map((item) => {
          const chQuery = item.chapterId ? `?ch=${encodeURIComponent(item.chapterId)}` : '';
          const chText = item.chapterLabel || (item.chapterNum ? `Cap. ${item.chapterNum}` : '');
          return (
            <div
              key={item.mangaId}
              className="group relative flex w-[144px] shrink-0 snap-start flex-col gap-1.5 sm:w-[164px]"
            >
              <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card transition-transform duration-300 group-hover:-translate-y-1">
                <Link
                  href={`/manga/${item.mangaId}${chQuery}`}
                  aria-label={`${item.title} ${chText}`}
                  className="block h-full w-full"
                >
                  <CoverImage
                    src={item.cover || ''}
                    animeId={item.mangaId}
                    mediaType="manga"
                    alt={item.title}
                    fallbackTitle={item.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  {chText && (
                    <>
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-14 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                      <span className="pointer-events-none absolute bottom-2 start-2 z-10 rounded-md bg-black/80 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white backdrop-blur-sm">
                        {chText}
                      </span>
                    </>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={() => removeEntry(item.mangaId)}
                  aria-label={`Remover ${item.title}`}
                  className="absolute end-1.5 top-1.5 z-20 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-white opacity-90 backdrop-blur transition-all hover:bg-red-500 md:opacity-0 md:group-hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <Link
                href={`/manga/${item.mangaId}${chQuery}`}
                className="clamp-2 text-xs font-semibold leading-snug text-text transition-colors group-hover:text-accent-hi sm:text-sm"
              >
                {item.title}
              </Link>
            </div>
          );
        })}
      </RailScroller>
    </section>
  );
}
