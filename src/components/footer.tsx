import { Globe, ShieldCheck } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { FEATURED_LOCALES } from '@/i18n/config';
import { FooterShortcutsTrigger } from './shortcuts-modal';
import { GuardianTrigger } from './loft-guardian';
import { SeasonBadge } from './season-badge';

export async function Footer() {
  const [t, locale] = await Promise.all([getTranslations(), getLocale()]);
  const profileLabel = locale.startsWith('pt')
    ? 'Perfil & Colegas'
    : locale.startsWith('es')
      ? 'Perfil y Amigos'
      : 'Profile & Friends';
  return (
    <footer className="loft-seasonal-footer relative mt-20 border-t border-line/15 bg-surface/45 backdrop-blur-sm">
      <div className="wrap pb-24 pt-12 md:pb-12 md:pt-14">
        <div className="grid gap-10 md:grid-cols-12 md:gap-8">
          <div className="space-y-4 md:col-span-5">
            <Link href="/" className="group inline-flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-accent text-white shadow-[0_4px_14px_rgb(var(--c-accent)/0.34)] transition-transform duration-200 group-hover:scale-105">
                <svg viewBox="0 0 64 64" width="18" height="18" aria-hidden="true">
                  <path d="M10 46 L20 14 L25 32 L32 8 L39 32 L44 14 L54 46 Z" fill="#F3FEFF" />
                  <path d="M25 46 L32 30 L39 46 Z" fill="rgb(var(--c-accent))" />
                </svg>
              </span>
              <span className="font-display text-lg font-bold tracking-tight">
                <span className="text-text">ANIME</span>
                <span className="text-accent-hi">LOFT</span>
              </span>
            </Link>
            <p className="max-w-md text-sm leading-relaxed text-muted">{t('footer')}</p>
            <p className="inline-flex flex-wrap items-center gap-1.5 text-xs text-emerald-400/90">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t('adblock.shortTip')}</span>
              <a
                href="https://brave.com/download/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline underline-offset-2 transition-colors hover:text-text"
              >
                Brave
              </a>
              <span aria-hidden="true">·</span>
              <a
                href="https://ublockorigin.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline underline-offset-2 transition-colors hover:text-text"
              >
                uBlock Origin
              </a>
            </p>
          </div>

          <div className="space-y-3 md:col-span-2">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-text/95">{t('nav.browse')}</h3>
            <ul className="space-y-2.5 text-sm text-muted">
              <li>
                <Link href="/browse" className="transition-colors hover:text-accent-hi">
                  {t('nav.browse')}
                </Link>
              </li>
              <li>
                <Link href="/manga" className="transition-colors hover:text-accent-hi">
                  {t('nav.manga')}
                </Link>
              </li>
              <li>
                <Link href="/schedule" className="transition-colors hover:text-accent-hi">
                  {t('nav.schedule')}
                </Link>
              </li>
              <li>
                <Link href="/list" className="transition-colors hover:text-accent-hi">
                  {t('nav.myList')}
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3 md:col-span-2">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-text/95">Anime Loft</h3>
            <ul className="space-y-2.5 text-sm text-muted">
              <li>
                <Link href="/profile" className="transition-colors hover:text-accent-hi">
                  {profileLabel}
                </Link>
              </li>
              <li>
                <Link href="/play" className="transition-colors hover:text-accent-hi">
                  Arcade
                </Link>
              </li>
              <li>
                <Link href="/stats" className="transition-colors hover:text-accent-hi">
                  Stats
                </Link>
              </li>
              <li>
                <Link href="/downloads" className="transition-colors hover:text-accent-hi">
                  Downloads
                </Link>
              </li>
              <li>
                <Link href="/settings" className="transition-colors hover:text-accent-hi">
                  {t('nav.settings')}
                </Link>
              </li>
              <li>
                <Link href="/about" className="transition-colors hover:text-accent-hi">
                  {t('nav.about')}
                </Link>
              </li>
              <li>
                <a
                  href="https://discord.gg/3qeKkseWSs"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-accent-hi"
                >
                  Discord
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-3 md:col-span-3">
            <h3 className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-text/95">
              <Globe className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
              <span>{t('about.langsTitle')}</span>
            </h3>
            <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-muted">
              {FEATURED_LOCALES.map((loc) => (
                <Link
                  key={loc.code}
                  href="/"
                  locale={loc.code}
                  className="font-medium transition-colors hover:text-accent-hi"
                >
                  {loc.label}
                </Link>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2 text-xs text-muted">
              <FooterShortcutsTrigger label={t('settings.shortcutsBtn')} />
              <SeasonBadge />
              <GuardianTrigger variant="footer" />
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-2 border-t border-line/15 pt-6 text-xs text-muted/85 sm:flex-row sm:items-center">
          <p className="max-w-2xl leading-relaxed">{t('footerLegal')}</p>
          <Link href="/browse" className="shrink-0 font-semibold transition-colors hover:text-accent-hi">
            AniList
          </Link>
        </div>
      </div>
    </footer>
  );
}