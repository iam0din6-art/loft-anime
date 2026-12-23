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
    <div className="mx-1 hidden shrink-0 items-center gap-1.5 md:flex lg:gap-2">
      {items.map((it) => {
        const active = it.match(pathname);
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? 'page' : undefined}
            className={`relative inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-xl px-3 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi ${
              active
                ? 'font-semibold text-text'
                : 'font-medium text-muted hover:bg-raised/45 hover:text-text'
            }`}
          >
            {it.label}
            {active && (
              <span
                aria-hidden="true"
                className="absolute inset-x-3 bottom-0.5 h-[2px] rounded-full bg-accent-hi shadow-[0_0_10px_rgb(var(--c-accent-hi)/0.65)]"
              />
            )}
          </Link>
        );
      })}
    </div>
  );
}