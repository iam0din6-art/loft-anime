import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { NavLinks } from './nav-links';
import { AccountButton } from './account-button';
import { ThemeToggle } from './theme-toggle';
import { SearchBar } from './search-bar';
import { MobileHeaderSearch } from './mobile-header-search';
import { ReleaseBell } from './release-bell';
import { JukeboxTriggerButton } from './jukebox-player';

export async function Header() {
  const t = await getTranslations('nav');
  return (
    <header className="loft-seasonal-header sticky top-0 z-40 border-b border-line/15 bg-bg/92 shadow-[0_6px_24px_rgba(0,0,0,0.22)] backdrop-blur-xl supports-[backdrop-filter]:bg-bg/82">
      <nav
        aria-label={t('home')}
        className="mx-auto flex max-w-wrap flex-wrap items-center justify-between gap-2 px-3 py-2 text-text md:gap-4 md:px-8 md:py-2.5 xl:flex-nowrap xl:gap-8"
      >
        <div className="flex shrink-0 items-center gap-4 md:gap-6 xl:gap-8">
          <Link
            href="/"
            className="group flex flex-none shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
            aria-label="Anime Loft"
          >
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-accent text-white shadow-[0_4px_14px_rgb(var(--c-accent)/0.38)] transition-transform duration-200 group-hover:scale-105">
              <svg viewBox="0 0 64 64" width="19" height="19" aria-hidden="true">
                <path d="M10 46 L20 14 L25 32 L32 8 L39 32 L44 14 L54 46 Z" fill="#F3FEFF" />
                <path d="M25 46 L32 30 L39 46 Z" fill="rgb(var(--c-accent))" />
              </svg>
            </span>
            <span className="font-display text-base font-bold tracking-tight sm:text-xl">
              <span className="text-text">ANIME</span>
              <span className="text-accent-hi transition-opacity group-hover:opacity-90">LOFT</span>
            </span>
          </Link>

          <NavLinks />
        </div>

        <div className="hidden xl:block xl:max-w-md xl:flex-1">
          <Suspense fallback={<div className="h-10 rounded-xl bg-raised/60" />}>
            <SearchBar />
          </Suspense>
        </div>

        <MobileHeaderSearch>
          <JukeboxTriggerButton />
          <ReleaseBell />
          <ThemeToggle />
          <AccountButton />
        </MobileHeaderSearch>
      </nav>
    </header>
  );
}