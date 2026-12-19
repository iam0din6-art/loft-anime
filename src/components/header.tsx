import { Suspense } from 'react';
import { Settings } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { NavLinks } from './nav-links';
import { LanguageSwitcher } from './language-switcher';
import { AccountButton } from './account-button';
import { ThemeToggle } from './theme-toggle';
import { SearchBar } from './search-bar';
import { MobileHeaderSearch } from './mobile-header-search';
import { ReleaseBell } from './release-bell';

export async function Header() {
  const t = await getTranslations('nav');
  return (
    <header className="loft-seasonal-header sticky top-0 z-40 border-b border-line/15 bg-bg/85 backdrop-blur-xl">
      <nav className="mx-auto flex max-w-wrap flex-wrap items-center justify-between gap-2 px-3 py-2 text-text md:gap-4 md:px-8 md:py-3 xl:flex-nowrap xl:gap-8">
        <div className="flex items-center gap-4 shrink-0 md:gap-4 xl:gap-8">
          <Link href="/" className="flex flex-none items-center gap-2 whitespace-nowrap shrink-0" aria-label="Anime Loft">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-accent text-white shadow-sm">
              <svg viewBox="0 0 64 64" width="19" height="19" aria-hidden="true">
                <path d="M10 46 L20 14 L25 32 L32 8 L39 32 L44 14 L54 46 Z" fill="#F3FEFF" />
                <path d="M25 46 L32 30 L39 46 Z" fill="rgb(var(--c-accent))" />
              </svg>
            </span>
            <span className="font-display text-base font-bold tracking-tight sm:text-xl">
              <span className="text-text">ANIME</span>
              <span className="text-accent-hi">LOFT</span>
            </span>
          </Link>

          <NavLinks />
        </div>

        <div className="hidden xl:block xl:flex-1 xl:max-w-sm">
          <Suspense fallback={<div className="h-10 rounded-xl bg-raised/60" />}>
            <SearchBar />
          </Suspense>
        </div>

        <MobileHeaderSearch>
          <ReleaseBell />
          <ThemeToggle />
          <div className="hidden md:block">
            <LanguageSwitcher />
          </div>
          <Link
            href="/settings"
            className="hidden h-9 w-9 place-items-center rounded-xl bg-raised text-text transition-colors hover:bg-accent/20 md:grid"
            aria-label={t('settings')}
            title={t('settings')}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </Link>
          <AccountButton />
        </MobileHeaderSearch>
      </nav>
    </header>
  );
}