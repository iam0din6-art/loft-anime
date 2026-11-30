'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useAuth } from './auth-provider';

export function AccountButton() {
  const t = useTranslations('nav');
  const { token, viewer, login, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  if (!token || !viewer) {
    return (
      <button
        type="button"
        onClick={() => login()}
        className="flex items-center gap-1.5 rounded-xl bg-accent px-3 py-2 text-sm font-semibold text-white hover:bg-accent-hi"
      >
        <span aria-hidden>👤</span>
        <span className="hidden sm:inline">{t('signIn')}</span>
      </button>
    );
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-xl bg-accent/25 px-2 py-1.5 text-sm font-semibold text-white hover:bg-accent/40"
      >
        <span
          className="grid h-7 w-7 place-items-center overflow-hidden rounded-lg bg-accent text-white"
          style={viewer.avatar?.medium ? { backgroundImage: `url(${viewer.avatar.medium})`, backgroundSize: 'cover' } : undefined}
        >
          {!viewer.avatar?.medium && viewer.name.charAt(0).toUpperCase()}
        </span>
        <span className="hidden md:inline">{viewer.name}</span>
      </button>
      {open && (
        <div className="absolute end-0 top-[calc(100%+8px)] z-50 min-w-[200px] rounded-xl border border-line/25 bg-surface p-1.5 text-text shadow-xl">
          <strong className="block px-3 py-2 text-sm">{viewer.name}</strong>
          <a
            href={viewer.siteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block rounded-lg px-3 py-2 text-sm hover:bg-accent/15"
          >
            {t('aniListProfile')}
          </a>
          <button
            type="button"
            onClick={() => {
              logout();
              setOpen(false);
            }}
            className="block w-full rounded-lg px-3 py-2 text-start text-sm hover:bg-accent/15"
          >
            {t('signOut')}
          </button>
        </div>
      )}
    </div>
  );
}