'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';

export function SearchBar() {
  const t = useTranslations('nav');
  const router = useRouter();
  const [q, setQ] = useState('');
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        ref.current?.focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const term = q.trim();
        if (term) router.push(`/search?q=${encodeURIComponent(term)}`);
      }}
      className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-line/25 bg-raised/60 px-3 py-2 focus-within:border-accent-hi md:max-w-sm"
    >
      <span className="text-text/50">⌕</span>
      <input
        ref={ref}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t('search')}
        className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-text/40"
      />
      <kbd className="hidden rounded border border-line/25 px-1.5 text-[10px] text-text/50 sm:block">/</kbd>
    </form>
  );
}