'use client';

import { useEffect, useState } from 'react';
import { Play, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useAuth } from './auth-provider';
import { CoverImage } from './cover-image';
import { RailScroller } from './rail-scroller';

function fmtTimestamp(sec?: number): string | null {
  if (!sec || !Number.isFinite(sec) || sec < 10) return null;
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function ContinueWatching() {
  const t = useTranslations('rows');
  const tList = useTranslations('list');
  const { continueMap, removeContinue } = useAuth();
  const [privacyHidden, setPrivacyHidden] = useState(false);

  useEffect(() => {
    const sync = () => setPrivacyHidden(localStorage.getItem('loft_privacy_home') === '1');
    sync();
    window.addEventListener('loft:privacy-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('loft:privacy-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const items = Object.values(continueMap)
    .sort((a, b) => b.updated - a.updated)
    .slice(0, 14);

  if (privacyHidden || !items.length) return null;

  return (
    <section className="wrap mt-8 md:mt-10">
      <div className="mb-3.5 flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-semibold tracking-tight text-text md:text-2xl">{t('continueWatching')}</h2>
        <Link href="/list" className="text-xs font-semibold text-accent-hi transition-colors hover:text-accent md:text-sm">
          {t('seeAll')}
        </Link>
      </div>
      <RailScroller>
        {items.map((c) => {
          const pct = c.duration && c.time ? Math.min(100, Math.round((c.time / c.duration) * 100)) : 20;
          const timeStamp = fmtTimestamp(c.time);
          return (
            <div key={c.id} className="group relative flex w-[148px] shrink-0 snap-start flex-col gap-1.5 sm:w-[172px] md:w-[188px]">
              <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card transition-transform duration-300 group-hover:-translate-y-1">
                <Link
                  href={`/watch/${c.id}?ep=${c.ep}`}
                  aria-label={`${c.title} EP ${c.ep}`}
                  data-nav-card="true"
                  className="block h-full w-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                >
                  <CoverImage
                    src={c.cover}
                    animeId={c.id}
                    fallbackTitle={c.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 grid place-items-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                    <span className="grid h-12 w-12 place-items-center rounded-full bg-accent text-white shadow-lg">
                      <Play className="h-5 w-5 fill-current ps-0.5" aria-hidden="true" />
                    </span>
                  </div>
                  <span className="absolute bottom-2 start-2 rounded-md bg-black/80 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                    EP {c.ep}{timeStamp ? ` · ${timeStamp}` : ''}
                  </span>
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                    <div className="h-full bg-accent-hi" style={{ width: `${pct}%` }} />
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => removeContinue(c.id)}
                  aria-label={tList('remove', { title: c.title })}
                  className="absolute end-1.5 top-1.5 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white opacity-90 backdrop-blur transition-all hover:bg-red-500 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <Link href={`/watch/${c.id}?ep=${c.ep}`} tabIndex={-1} className="clamp-2 text-sm font-medium leading-snug text-text">
                {c.title}
              </Link>
            </div>
          );
        })}
      </RailScroller>
    </section>
  );
}