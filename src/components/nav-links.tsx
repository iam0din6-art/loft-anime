'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';

export function NavLinks() {
  const t = useTranslations('nav');
  const pathname = usePathname();

  const items = [
    { href: '/', label: t('home'), match: (p: string) => p === '/' },
    { href: '/browse', label: t('browse'), match: (p: string) => p.startsWith('/browse') },
    { href: '/schedule', label: t('schedule'), match: (p: string) => p.startsWith('/schedule') },
    { href: '/list', label: t('myList'), match: (p: string) => p.startsWith('/list') }
  ];

  return (
    <div className="mx-1 hidden shrink-0 items-center gap-1 md:flex">
      {items.map((it) => {
        const active = it.match(pathname);
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? 'page' : undefined}
            className={`whitespace-nowrap shrink-0 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
              active ? 'bg-accent text-white shadow-sm' : 'text-muted hover:bg-raised hover:text-text'
            }`}
          >
            {it.label}
          </Link>
        );
      })}
    </div>
  );
}