import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { NavLinks } from './nav-links';
import { LanguageSwitcher } from './language-switcher';
import { AccountButton } from './account-button';
import { ThemeToggle } from './theme-toggle';
import { SearchBar } from './search-bar';
import { SurpriseButton } from './surprise-button';

export async function Header() {
  const t = await getTranslations('nav');
  return (
    <header className="fixed inset-x-0 top-0 z-40 px-3 pt-2 md:px-8 md:pt-3">
      <nav className="mx-auto flex max-w-wrap flex-wrap items-center gap-2 rounded-2xl border border-line/20 bg-surface/90 px-3 py-2 text-text shadow-lg backdrop-blur-xl md:gap-3 md:px-4">
        <Link href="/" className="flex flex-none items-center gap-2" aria-label="Anime Loft">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-white">
            <svg viewBox="0 0 64 64" width="22" height="22" aria-hidden="true">
              <path d="M10 46 L20 14 L25 32 L32 8 L39 32 L44 14 L54 46 Z" fill="#F3FEFF" />
              <path d="M25 46 L32 30 L39 46 Z" fill="#0193E9" />
            </svg>
          </span>
          <span className="font-display text-lg tracking-wide md:text-xl">
            <span className="text-white">ANIME</span>
            <span className="text-accent-hi">LOFT</span>
          </span>
        </Link>

        <NavLinks />

        <div className="order-2 ms-auto flex items-center gap-1 md:order-none md:gap-2">
          <SurpriseButton />
          <Link
            href="/settings"
            className="hidden h-9 w-9 place-items-center rounded-xl bg-white/10 hover:bg-accent/20 md:grid"
            aria-label={t('settings')}
            title={t('settings')}
          >
            ⚙
          </Link>
          <ThemeToggle />
          <div className="hidden sm:block">
            <LanguageSwitcher />
          </div>
          <AccountButton />
        </div>

        <div className="order-3 w-full md:order-none md:w-auto md:flex-1">
          <SearchBar />
        </div>
      </nav>
    </header>
  );
}