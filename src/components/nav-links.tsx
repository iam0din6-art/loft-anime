'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';

export function NavLinks() {
  const t = useTranslations('nav');
  const pathname = usePathname();

  const items = [
    { href: '/', label: t('home'), match: (p: string) => p === '/' },
    { href: '/browse', label: t('browse'), match: (p: string) => p.startsWith('/browse') },
    { href: '/manga', label: t('manga'), match: (p: string) => p.startsWith('/manga') },
    { href: '/schedule', label: t('schedule'), match: (p: string) => p.startsWith('/schedule') },
    { href: '/list', label: t('myList'), match: (p: string) => p.startsWith('/list') }
  ];

  return (
    <div className="mx-1 hidden shrink-0 items-center gap-5 md:flex">
      {items.map((it) => {
        const active = it.match(pathname);
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? 'page' : undefined}
            className={`relative inline-flex min-h-[38px] shrink-0 items-center whitespace-nowrap rounded-lg px-1 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi ${
              active ? 'text-text font-semibold' : 'text-muted hover:text-text'
            }`}
          >
            {it.label}
            {active && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-accent-hi"
              />
            )}
          </Link>
        );
      })}
    </div>
  );
}