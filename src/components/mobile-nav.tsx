'use client';

import { BookOpen, Compass, Heart, Home, Settings } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';

export function MobileNav() {
  const t = useTranslations('nav');
  const pathname = usePathname();

  if (pathname.startsWith('/watch')) return null;

  const items = [
    { href: '/', label: t('home'), Icon: Home, match: (p: string) => p === '/' },
    { href: '/browse', label: t('browse'), Icon: Compass, match: (p: string) => p.startsWith('/browse') },
    { href: '/manga', label: t('manga'), Icon: BookOpen, match: (p: string) => p.startsWith('/manga') },
    { href: '/list', label: t('myList'), Icon: Heart, match: (p: string) => p.startsWith('/list') },
    { href: '/settings', label: t('settings'), Icon: Settings, match: (p: string) => p.startsWith('/settings') }
  ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-text/[0.08] bg-bg/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden [[data-device=tv]_&]:hidden"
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
            className={`relative flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[10.5px] font-medium transition-colors duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-hi ${
              active ? 'font-semibold text-text' : 'text-muted hover:text-text'
            }`}
          >
            {active && (
              <span
                aria-hidden="true"
                className="absolute inset-x-5 top-0 h-[2px] rounded-b-full bg-accent-hi"
              />
            )}
            <Icon className={`h-[19px] w-[19px] ${active ? 'text-accent-hi' : ''}`} aria-hidden="true" />
            <span className="max-w-full truncate leading-none">{it.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}