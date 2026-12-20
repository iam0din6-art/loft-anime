import { Globe, ShieldCheck } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { FEATURED_LOCALES } from '@/i18n/config';
import { FooterShortcutsTrigger } from './shortcuts-modal';
import { GuardianTrigger } from './loft-guardian';
import { SeasonBadge } from './season-badge';

export async function Footer() {
  const t = await getTranslations();
  return (
    <footer className="loft-seasonal-footer relative mt-16 border-t border-line/15">
      <div className="wrap flex flex-col items-center gap-3 pb-24 pt-10 text-center text-sm text-muted md:pb-10">
        <span className="font-display text-lg tracking-wide">
          <span className="text-text">ANIME</span>
          <span className="text-accent-hi">LOFT</span>
        </span>
        <p className="max-w-xl text-pretty">{t('footer')}</p>
        <p className="max-w-xl text-xs text-muted/85">{t('footerLegal')}</p>
        <p className="inline-flex flex-wrap items-center justify-center gap-1.5 text-xs text-emerald-400/90">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t('adblock.shortTip')}</span>
          <a
            href="https://brave.com/download/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold underline underline-offset-2 hover:text-text"
          >
            Brave
          </a>
          <span>·</span>
          <a
            href="https://ublockorigin.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold underline underline-offset-2 hover:text-text"
          >
            uBlock Origin
          </a>
        </p>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs">
          <Globe className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
          {FEATURED_LOCALES.map((loc, idx) => (
            <span key={loc.code} className="inline-flex items-center gap-3">
              <Link href="/" locale={loc.code} className="font-medium transition-colors hover:text-accent-hi">
                {loc.label}
              </Link>
              {idx < FEATURED_LOCALES.length - 1 && <span aria-hidden="true">·</span>}
            </span>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-4">
          <a className="transition-colors hover:text-text" href="https://discord.gg/3qeKkseWSs" target="_blank" rel="noopener noreferrer">
            Discord
          </a>
          <Link className="transition-colors hover:text-text" href="/browse">
            AniList
          </Link>
          <Link className="transition-colors hover:text-text" href="/manga">
            {t('nav.manga')}
          </Link>
          <Link className="transition-colors hover:text-text" href="/downloads">
            Downloads
          </Link>
          <Link className="transition-colors hover:text-text" href="/stats">
            Stats
          </Link>
          <Link className="transition-colors hover:text-text" href="/about">
            {t('nav.about')}
          </Link>
          <FooterShortcutsTrigger label={t('settings.shortcutsBtn')} />
          <SeasonBadge />
          <GuardianTrigger variant="footer" />
        </div>
      </div>
    </footer>
  );
}