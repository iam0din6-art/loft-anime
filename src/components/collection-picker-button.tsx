'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, FolderPlus, Plus, StickyNote } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  type CustomCollection,
  createCollection,
  loadCollections,
  loadPersonalNotes,
  savePersonalNote,
  toggleCollectionItem
} from '@/lib/collections';

export function CollectionPickerButton({
  animeId,
  title,
  cover,
  mediaType = 'anime'
}: {
  animeId: number;
  title: string;
  cover: string;
  mediaType?: 'anime' | 'manga';
}) {
  const t = useTranslations('list');
  const [open, setOpen] = useState(false);
  const [collections, setCollections] = useState<CustomCollection[]>([]);
  const [newName, setNewName] = useState('');
  const [note, setNote] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => {
      setCollections(loadCollections());
      setNote(loadPersonalNotes()[`${mediaType}:${animeId}`] || '');
    };
    sync();
    window.addEventListener('loft:collections-updated', sync);
    window.addEventListener('loft:notes-updated', sync);
    return () => {
      window.removeEventListener('loft:collections-updated', sync);
      window.removeEventListener('loft:notes-updated', sync);
    };
  }, [animeId, mediaType]);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const memberCount = collections.filter((c) =>
    c.items.some((x) => x.id === animeId && x.mediaType === mediaType)
  ).length;

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const created = createCollection(newName);
    if (!created) return;
    toggleCollectionItem(created.id, { id: animeId, mediaType, title, cover });
    setNewName('');
    setCollections(loadCollections());
  }

  function handleSaveNote() {
    savePersonalNote(mediaType, animeId, note);
    setNoteSaved(true);
    window.setTimeout(() => setNoteSaved(false), 1400);
  }

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
          memberCount > 0 || note.trim().length > 0
            ? 'border-accent/50 bg-accent/15 text-accent-hi hover:bg-accent/25'
            : 'border-text/[0.1] bg-surface text-text hover:border-text/25 hover:bg-raised'
        }`}
      >
        <FolderPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{t('collectionsBtn')}</span>
        {memberCount > 0 && (
          <span className="font-mono text-xs tabular-nums">· {memberCount}</span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('collectionsBtn')}
          className="absolute start-0 top-[calc(100%+8px)] z-40 w-72 rounded-2xl border border-text/[0.12] bg-surface p-3 shadow-[0_16px_42px_rgba(0,0,0,0.45)] sm:w-80"
        >
          <p className="mb-2 text-xs font-bold text-text">{t('collectionsTab')}</p>

          {collections.length > 0 ? (
            <div className="mb-2.5 max-h-40 space-y-1 overflow-y-auto pr-1">
              {collections.map((col) => {
                const inCol = col.items.some((x) => x.id === animeId && x.mediaType === mediaType);
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => {
                      toggleCollectionItem(col.id, { id: animeId, mediaType, title, cover });
                      setCollections(loadCollections());
                    }}
                    className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                      inCol ? 'bg-accent text-white' : 'bg-raised/70 text-text hover:bg-raised'
                    }`}
                  >
                    <span className="truncate">{col.name}</span>
                    <span className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                      <span>{col.items.length}</span>
                      {inCol && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="mb-2.5 text-xs text-muted">{t('collectionsEmpty')}</p>
          )}

          <form onSubmit={handleCreate} className="mb-3 flex items-center gap-1.5">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t('newCollectionPlaceholder')}
              maxLength={48}
              className="min-h-[36px] min-w-0 flex-1 rounded-xl border border-text/[0.1] bg-raised px-2.5 text-xs text-text placeholder:text-muted outline-none focus-visible:border-accent-hi"
            />
            <button
              type="submit"
              disabled={!newName.trim()}
              aria-label={t('createCollection')}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-white transition-colors hover:bg-accent-hi disabled:opacity-40"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <div className="border-t border-text/[0.08] pt-2.5">
            <label className="mb-1.5 flex items-center justify-between text-xs font-bold text-text">
              <span className="inline-flex items-center gap-1.5">
                <StickyNote className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                {t('personalNote')}
              </span>
              {noteSaved && <span className="text-[11px] font-semibold text-emerald-400">{t('noteSaved')}</span>}
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onBlur={handleSaveNote}
              placeholder={t('notePlaceholder')}
              maxLength={280}
              className="w-full resize-none rounded-xl border border-text/[0.1] bg-raised px-2.5 py-2 text-xs text-text placeholder:text-muted outline-none focus-visible:border-accent-hi"
            />
            <button
              type="button"
              onClick={handleSaveNote}
              className="mt-1.5 min-h-[34px] w-full rounded-xl bg-raised px-3 text-xs font-semibold text-text transition-colors hover:bg-card"
            >
              {t('saveNote')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
