import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { NavLinks } from './nav-links';
import { AccountButton } from './account-button';
import { ThemeToggle } from './theme-toggle';
import { SearchBar } from './search-bar';
import { MobileHeaderSearch } from './mobile-header-search';
import { ReleaseBell } from './release-bell';

export async function Header() {
  const t = await getTranslations('nav');
  return (
    <header className="loft-seasonal-header sticky top-0 z-40 border-b border-text/[0.07] bg-bg/88 backdrop-blur-xl supports-[backdrop-filter]:bg-bg/78">
      <nav
        aria-label={t('home')}
        className="mx-auto flex max-w-wrap flex-wrap items-center justify-between gap-2 px-4 py-2 text-text md:gap-6 md:px-8 md:py-2.5 xl:flex-nowrap xl:gap-8"
      >
        <div className="flex shrink-0 items-center gap-5 md:gap-7 xl:gap-8">
          <Link
            href="/"
            className="group flex flex-none shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
            aria-label="Anime Loft"
          >
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent text-white transition-transform duration-150 group-hover:scale-105">
              <svg viewBox="0 0 64 64" width="16" height="16" aria-hidden="true">
                <path d="M10 46 L20 14 L25 32 L32 8 L39 32 L44 14 L54 46 Z" fill="#F3FEFF" />
                <path d="M25 46 L32 30 L39 46 Z" fill="rgb(var(--c-accent))" />
              </svg>
            </span>
            <span className="font-display text-base font-bold tracking-[-0.03em] sm:text-lg">
              <span className="text-text">Anime</span>
              <span className="text-accent-hi">Loft</span>
            </span>
          </Link>

          <NavLinks />
        </div>

        <div className="hidden xl:block xl:max-w-md xl:flex-1">
          <Suspense fallback={<div className="h-9 rounded-xl bg-raised/50" />}>
            <SearchBar />
          </Suspense>
        </div>

        <MobileHeaderSearch>
          <ReleaseBell />
          <ThemeToggle />
          <AccountButton />
        </MobileHeaderSearch>
      </nav>
    </header>
  );
}