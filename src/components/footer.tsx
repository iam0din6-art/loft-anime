import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

export async function Footer() {
  const t = await getTranslations();
  return (
    <footer className="mt-16 border-t border-line/15">
      <div className="wrap flex flex-col items-center gap-3 pb-24 pt-10 text-center text-sm text-muted md:pb-10">
        <span className="font-display text-lg tracking-wide">
          <span className="text-text">ANIME</span>
          <span className="text-accent-hi">LOFT</span>
        </span>
        <p className="max-w-xl text-pretty">{t('footer')}</p>
        <div className="flex flex-wrap justify-center gap-4">
          <a className="transition-colors hover:text-text" href="https://github.com/iam0din6-art/AnimeLoft" target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          <a className="transition-colors hover:text-text" href="https://discord.gg/3qeKkseWSs" target="_blank" rel="noopener noreferrer">
            Discord
          </a>
          <Link className="transition-colors hover:text-text" href="/browse">
            AniList
          </Link>
          <Link className="transition-colors hover:text-text" href="/about">
            {t('nav.about')}
          </Link>
        </div>
      </div>
    </footer>
  );
}