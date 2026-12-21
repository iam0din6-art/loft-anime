'use client';

import { useEffect } from 'react';
import { AlertTriangle, Compass, Home, RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations('error');
  const tn = useTranslations('notfound');
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="grid min-h-[82vh] place-items-center px-4 py-16">
      <div className="w-full max-w-lg rounded-3xl border border-line/15 bg-surface/85 p-8 text-center shadow-[0_24px_60px_rgba(0,0,0,0.35)] sm:p-10">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent/15 text-accent-hi">
          <AlertTriangle className="h-7 w-7" aria-hidden="true" />
        </div>
        <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-text sm:text-3xl">{t('title')}</h1>
        <p className="mt-2.5 text-sm leading-relaxed text-muted sm:text-base">{t('text')}</p>
        {error.digest && (
          <p className="mt-3 font-mono text-[11px] text-muted/80">ref: {error.digest}</p>
        )}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hi"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>{t('retry')}</span>
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line/20 bg-card px-5 py-2.5 text-sm font-semibold text-text transition-colors hover:border-accent-hi/50 hover:bg-raised"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>{tn('home')}</span>
          </Link>
          <Link
            href="/browse"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line/20 bg-card px-5 py-2.5 text-sm font-semibold text-text transition-colors hover:border-accent-hi/50 hover:bg-raised"
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            <span>{tn('browse')}</span>
          </Link>
        </div>
      </div>
    </main>
  );
}