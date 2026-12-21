import { BookOpen, CalendarDays, Compass, Home, Search } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';

export default async function NotFound() {
  const t = await getTranslations('notfound');
  const tNav = await getTranslations('nav');

  return (
    <>
      <Header />
      <main id="main" className="grid min-h-[72vh] place-items-center px-4 py-16">
        <div className="w-full max-w-xl rounded-3xl border border-line/15 bg-surface/85 p-8 text-center shadow-[0_24px_60px_rgba(0,0,0,0.3)] sm:p-10">
          <p className="font-display text-7xl font-bold tracking-tight text-accent-hi sm:text-8xl">404</p>
          <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-text sm:text-3xl">{t('title')}</h1>
          <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-muted sm:text-base">{t('text')}</p>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hi"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>{t('home')}</span>
            </Link>
            <Link
              href="/browse"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line/20 bg-card px-5 py-2.5 text-sm font-semibold text-text transition-colors hover:border-accent-hi/50 hover:bg-raised"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>{t('browse')}</span>
            </Link>
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-2 border-t border-line/10 pt-5 text-xs font-medium text-muted">
            <Link
              href="/search"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line/15 bg-card/70 px-3 py-1.5 text-text/90 transition-colors hover:border-accent-hi/45 hover:text-accent-hi"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tNav('search')}</span>
            </Link>
            <Link
              href="/manga"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line/15 bg-card/70 px-3 py-1.5 text-text/90 transition-colors hover:border-accent-hi/45 hover:text-accent-hi"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tNav('manga')}</span>
            </Link>
            <Link
              href="/schedule"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line/15 bg-card/70 px-3 py-1.5 text-text/90 transition-colors hover:border-accent-hi/45 hover:text-accent-hi"
            >
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tNav('schedule')}</span>
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}