'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';

export function MobileNav() {
  const t = useTranslations('nav');
  const pathname = usePathname();

  if (pathname.startsWith('/watch')) return null;

  const items = [
    { href: '/', label: t('home'), icon: '⌂', match: (p: string) => p === '/' },
    { href: '/browse', label: t('browse'), icon: '▦', match: (p: string) => p.startsWith('/browse') },
    { href: '/list', label: t('myList'), icon: '♡', match: (p: string) => p.startsWith('/list') },
    { href: '/settings', label: '⚙', match: (p: string) => p.startsWith('/settings') }
  ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 flex items-stretch justify-around border-t border-line/20 bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      aria-label={t('mobile')}
    >
      {items.map((it) => {
        const active = it.match(pathname);
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? 'page' : undefined}
            aria-label={it.label === '⚙' ? t('settings') : undefined}
            className={`relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-semibold ${
              active ? 'text-accent-hi' : 'text-text/55'
            }`}
          >
            {active && <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-accent-hi" />}
            <span className="text-lg leading-none">{it.icon}</span>
            {it.label !== '⚙' && <span>{it.label}</span>}
          </Link>
        );
      })}
    </nav>
  );
}