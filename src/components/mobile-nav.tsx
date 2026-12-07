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
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line/25 bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_28px_rgba(0,0,0,0.45)] backdrop-blur-md md:hidden [[data-device=tv]_&]:hidden"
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
            className={`relative flex min-h-[54px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[10px] font-semibold transition-colors ${
              active ? 'text-accent-hi' : 'text-text/75 hover:text-text'
            }`}
          >
            {active && <span className="absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-accent-hi" />}
            <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
            <span className="max-w-full truncate leading-none">{it.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}