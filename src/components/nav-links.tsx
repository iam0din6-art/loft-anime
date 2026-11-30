'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';

export function NavLinks() {
  const t = useTranslations('nav');
  const pathname = usePathname();

  const items = [
    { href: '/', label: t('home'), match: (p: string) => p === '/' },
    { href: '/browse', label: t('browse'), match: (p: string) => p.startsWith('/browse') },
    { href: '/list', label: t('myList'), match: (p: string) => p.startsWith('/list') }
  ];

  return (
    <div className="mx-2 hidden items-center gap-1 md:flex">
      {items.map((it) => {
        const active = it.match(pathname);
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? 'page' : undefined}
            className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
              active ? 'bg-accent/25 text-white' : 'text-text/70 hover:bg-accent/15 hover:text-white'
            }`}
          >
            {it.label}
          </Link>
        );
      })}
    </div>
  );
}