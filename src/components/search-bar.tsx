'use client';

import { useState } from 'react';
import { useRouter } from '@/i18n/navigation';

export function SearchBar() {
  const router = useRouter();
  const [q, setQ] = useState('');

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const term = q.trim();
        if (term) router.push(`/search?q=${encodeURIComponent(term)}`);
      }}
      className="hidden min-w-0 flex-1 items-center gap-2 rounded-xl border border-line/25 bg-white/5 px-3 py-2 focus-within:border-accent-hi md:flex md:max-w-sm"
    >
      <span className="text-text/50">⌕</span>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search anime"
        className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-text/40"
      />
      <kbd className="rounded border border-line/25 px-1.5 text-[10px] text-text/50">/</kbd>
    </form>
  );
}