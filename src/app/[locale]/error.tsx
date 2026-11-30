'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations('error');
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="grid min-h-screen place-items-center px-4">
      <div className="text-center">
        <p className="text-5xl">😵‍💫</p>
        <h1 className="mt-3 text-2xl font-semibold">{t('title')}</h1>
        <p className="mt-2 text-muted">{t('text')}</p>
        <button
          type="button"
          onClick={reset}
          className="mt-6 rounded-xl bg-accent px-5 py-2.5 font-semibold text-white hover:bg-accent-hi"
        >
          {t('retry')}
        </button>
      </div>
    </main>
  );
}