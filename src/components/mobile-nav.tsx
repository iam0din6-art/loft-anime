'use client';

import { CalendarDays, Compass, Heart, Home, Settings } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';

export function MobileNav() {
  const t = useTranslations('nav');
  const pathname = usePathname();

  if (pathname.startsWith('/watch')) return null;

  const items = [
    { href: '/', label: t('home'), Icon: Home, match: (p: string) => p === '/' },
    { href: '/browse', label: t('browse'), Icon: Compass, match: (p: string) => p.startsWith('/browse') },
    { href: '/schedule', label: t('schedule'), Icon: CalendarDays, match: (p: string) => p.startsWith('/schedule') },
    { href: '/list', label: t('myList'), Icon: Heart, match: (p: string) => p.startsWith('/list') },
    { href: '/settings', label: t('settings'), Icon: Settings, match: (p: string) => p.startsWith('/settings') }
  ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line/15 bg-bg/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      aria-label={t('mobile')}
    >
      {items.map((it) => {
        const active = it.match(pathname);
        const Icon = it.Icon;
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? 'page' : undefined}
            className={`relative flex min-h-[50px] flex-col items-center justify-center gap-0.5 px-1 py-1 text-[10px] font-semibold transition-colors ${
              active ? 'text-accent-hi' : 'text-muted hover:text-text'
            }`}
          >
            {active && <span className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-accent-hi" />}
            <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
            <span className="max-w-full truncate leading-none">{it.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}