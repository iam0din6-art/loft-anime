'use client';

import { Suspense, useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import { SearchBar } from './search-bar';

export function MobileSearchButton({ onToggle, open }: { onToggle: () => void; open: boolean }) {
  const t = useTranslations('nav');
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={t('search')}
      aria-expanded={open}
      className="grid h-9 w-9 place-items-center rounded-xl bg-raised/80 text-text transition-colors hover:bg-accent/20 lg:hidden"
    >
      {open ? <X className="h-4 w-4" aria-hidden="true" /> : <Search className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}

export function MobileHeaderSearch({ children }: { children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    function onEscape() {
      setOpen(false);
    }
    window.addEventListener('loft:escape', onEscape);
    return () => window.removeEventListener('loft:escape', onEscape);
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      document.querySelector<HTMLInputElement>('[data-loft-search="true"]')?.focus();
    }, 40);
    return () => clearTimeout(timer);
  }, [open]);

  return (
    <>
      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        <MobileSearchButton open={open} onToggle={() => setOpen((v) => !v)} />
        {children}
      </div>
      {open && (
        <div className="basis-full pt-2 lg:hidden">
          <Suspense fallback={<div className="h-10 rounded-xl bg-raised/60" />}>
            <SearchBar />
          </Suspense>
        </div>
      )}
    </>
  );
}
