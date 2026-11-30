'use client';

import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallPrompt() {
  const t = useTranslations('install');
  const pathname = usePathname();
  const [event, setEvent] = useState<BIPEvent | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    function onPrompt(e: Event) {
      e.preventDefault();
      setEvent(e as BIPEvent);
    }
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  if (!event || done || pathname.startsWith('/watch')) return null;

  return (
    <button
      type="button"
      onClick={async () => {
        await event.prompt();
        const choice = await event.userChoice;
        if (choice.outcome === 'accepted') setDone(true);
        setEvent(null);
      }}
      className="fixed bottom-[calc(var(--tab-h,0px)+16px+env(safe-area-inset-bottom))] start-4 z-40 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white shadow-lg hover:bg-accent-hi"
    >
      <Download className="h-4 w-4" aria-hidden="true" />
      {t('prompt')}
    </button>
  );
}