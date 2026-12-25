'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Keyboard, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

const SHORTCUTS_LIST = [
  { keys: 'S / /', descKey: 'shortcutSearch' },
  { keys: '← →', descKey: 'shortcutNav' },
  { keys: 'N / P', descKey: 'shortcutEp' },
  { keys: 'F', descKey: 'shortcutFs' },
  { keys: 'L', descKey: 'shortcutLights' },
  { keys: 'R', descKey: 'shortcutReload' },
  { keys: 'K', descKey: 'shortcutCompanion' },
  { keys: 'Esc', descKey: 'shortcutEsc' }
] as const;

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('settings');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      data-loft-modal="true"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t('shortcutsTitle')}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-5 text-text shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-5 w-5 text-accent-hi" aria-hidden="true" />
            <h2 className="text-base font-bold">{t('shortcutsTitle')}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-lg bg-raised text-muted hover:text-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="divide-y divide-line/60">
          {SHORTCUTS_LIST.map((row) => (
            <div key={row.keys} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span className="text-muted">{t(row.descKey)}</span>
              <kbd className="rounded-lg border border-line bg-raised px-2.5 py-1 font-mono text-xs font-bold text-accent-hi">
                {row.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}

export function FooterShortcutsTrigger({ label }: { label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 transition-colors hover:text-text"
      >
        <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{label}</span>
      </button>
      <ShortcutsModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
