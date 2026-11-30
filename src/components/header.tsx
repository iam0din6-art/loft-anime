import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { LanguageSwitcher } from './language-switcher';
import { AccountButton } from './account-button';
import { ThemeToggle } from './theme-toggle';
import { SearchBar } from './search-bar';

export async function Header() {
  const t = await getTranslations('nav');

  return (
    <header className="fixed inset-x-0 top-0 z-40 px-4 pt-3 md:px-8">
      <nav className="mx-auto flex max-w-wrap items-center gap-3 rounded-2xl border border-line/20 bg-surface/70 px-4 py-2 text-text shadow-lg backdrop-blur-xl">
        <Link href="/" className="flex flex-none items-center gap-2" aria-label="Anime Loft">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-white">
            <svg viewBox="0 0 64 64" width="22" height="22" aria-hidden="true">
              <path d="M10 46 L20 14 L25 32 L32 8 L39 32 L44 14 L54 46 Z" fill="#F3FEFF" />
              <path d="M25 46 L32 30 L39 46 Z" fill="#0193E9" />
            </svg>
          </span>
          <span className="font-display text-xl tracking-wide">
            <span className="text-white">ANIME</span>
            <span className="text-accent-hi">LOFT</span>
          </span>
        </Link>

        <div className="mx-2 hidden items-center gap-1 md:flex">
          <Link href="/" className="rounded-lg px-3 py-2 text-sm font-semibold text-text/70 hover:bg-accent/15 hover:text-white">
            {t('home')}
          </Link>
          <Link href="/browse" className="rounded-lg px-3 py-2 text-sm font-semibold text-text/70 hover:bg-accent/15 hover:text-white">
            {t('browse')}
          </Link>
          <Link href="/list" className="rounded-lg px-3 py-2 text-sm font-semibold text-text/70 hover:bg-accent/15 hover:text-white">
            {t('myList')}
          </Link>
        </div>

        <SearchBar />

        <div className="ms-auto flex items-center gap-2">
          <Link href="/settings" className="grid h-9 w-9 place-items-center rounded-xl bg-white/8 hover:bg-accent/20" aria-label="Settings" title="Settings">
            ⚙
          </Link>
          <ThemeToggle />
          <LanguageSwitcher />
          <AccountButton />
        </div>
      </nav>
    </header>
  );
}