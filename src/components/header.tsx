import { Suspense } from 'react';
import { BarChart3, Gamepad2, Settings, Users } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { NavLinks } from './nav-links';
import { LanguageSwitcher } from './language-switcher';
import { AccountButton } from './account-button';
import { ThemeToggle } from './theme-toggle';
import { SearchBar } from './search-bar';
import { MobileHeaderSearch } from './mobile-header-search';
import { ReleaseBell } from './release-bell';
import { JukeboxTriggerButton } from './jukebox-player';

export async function Header() {
  const t = await getTranslations('nav');
  const locale = await getLocale();
  const statsLabel = locale.startsWith('pt')
    ? 'Estatísticas'
    : locale.startsWith('es')
      ? 'Estadísticas'
      : 'Stats';
  const profileLabel = locale.startsWith('pt')
    ? 'Perfil & Colegas'
    : locale.startsWith('es')
      ? 'Perfil y Amigos'
      : 'Profile & Friends';
  return (
    <header className="loft-seasonal-header sticky top-0 z-40 border-b border-line/15 bg-bg/88 backdrop-blur-xl supports-[backdrop-filter]:bg-bg/80">
      <nav className="mx-auto flex max-w-wrap flex-wrap items-center justify-between gap-2 px-3 py-2 text-text md:gap-4 md:px-8 md:py-3 xl:flex-nowrap xl:gap-8">
        <div className="flex shrink-0 items-center gap-4 md:gap-5 xl:gap-8">
          <Link href="/" className="flex flex-none shrink-0 items-center gap-2.5 whitespace-nowrap" aria-label="Anime Loft">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-accent text-white shadow-[0_4px_14px_rgb(var(--c-accent)/0.35)]">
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

        <div className="hidden xl:block xl:max-w-sm xl:flex-1">
          <Suspense fallback={<div className="h-10 rounded-xl bg-raised/60" />}>
            <SearchBar />
          </Suspense>
        </div>

        <MobileHeaderSearch>
          <JukeboxTriggerButton />
          <ReleaseBell />
          <ThemeToggle />
          <div className="hidden md:block">
            <LanguageSwitcher />
          </div>
          <Link
            href="/play"
            className="loft-btn-icon hidden md:inline-grid"
            aria-label="Arcade"
            title="Arcade"
          >
            <Gamepad2 className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/profile"
            className="loft-btn-icon hidden md:inline-grid"
            aria-label={profileLabel}
            title={profileLabel}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/stats"
            className="loft-btn-icon hidden md:inline-grid"
            aria-label={statsLabel}
            title={statsLabel}
          >
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/settings"
            className="loft-btn-icon hidden md:inline-grid"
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