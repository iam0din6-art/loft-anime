'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, HardDriveDownload, Heart, MoreVertical, Play, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { ANILIST_STATUSES, type AniListStatus, useAuth } from './auth-provider';

export function CardMenu({
  id,
  title,
  cover,
  episodeNumber
}: {
  id: number;
  title: string;
  cover: string;
  episodeNumber?: number;
}) {
  const t = useTranslations('cardMenu');
  const tList = useTranslations('list');
  const tAl = useTranslations('anilistSync');
  const router = useRouter();
  const { isFav, toggleFav, continueMap, saveContinue, token, anilistLists, updateAniListEntry } = useAuth();

  const [open, setOpen] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const savedFav = isFav(id);
  const savedCont = continueMap[String(id)];
  const playEp = episodeNumber ?? savedCont?.ep ?? 1;

  let currentStatus: AniListStatus | null = null;
  for (const st of ANILIST_STATUSES) {
    if (anilistLists[st]?.some((item) => item.mediaId === id)) {
      currentStatus = st;
      break;
    }
  }

  function triggerWatch(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setOpen(false);
    router.push(`/watch/${id}?ep=${playEp}`);
  }

  function triggerSaveContinue(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    saveContinue({
      id,
      title,
      cover,
      ep: playEp,
      updated: Date.now()
    });
    setToast(t('addedContinue'));
    setTimeout(() => {
      setToast(null);
      setOpen(false);
    }, 900);
  }

  function triggerDownload(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setOpen(false);
    router.push(`/watch/${id}?ep=${playEp}&download=1`);
  }

  async function pickStatus(e: React.MouseEvent, nextStatus: AniListStatus) {
    e.preventDefault();
    e.stopPropagation();
    setSavingStatus(true);
    if (token) {
      await updateAniListEntry(id, nextStatus, playEp);
    } else if (nextStatus === 'CURRENT') {
      saveContinue({ id, title, cover, ep: playEp, updated: Date.now() });
    }
    setSavingStatus(false);
    setToast(tAl(`statuses.${nextStatus}`));
    setTimeout(() => {
      setToast(null);
      setOpen(false);
    }, 850);
  }

  return (
    <div ref={boxRef} className="relative z-20">
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label={t('open')}
        aria-expanded={open}
        className="grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white backdrop-blur-md transition-all hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
      >
        <MoreVertical className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className="animate-viewIn absolute end-0 top-9 z-40 w-56 overflow-hidden rounded-xl border border-line/30 bg-surface p-1.5 text-xs text-text shadow-[0_18px_42px_rgba(0,0,0,0.7)]"
        >
          {toast ? (
            <div className="flex items-center justify-center gap-1.5 py-3 font-semibold text-emerald-400">
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{toast}</span>
            </div>
          ) : (
            <div className="flex flex-col gap-0.5">
              <button
                type="button"
                onClick={triggerWatch}
                className="flex min-h-[34px] w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-start font-semibold transition-colors hover:bg-accent hover:text-white"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>
                  {savedCont && !episodeNumber
                    ? t('continueEp', { ep: savedCont.ep })
                    : episodeNumber
                      ? t('watchEp', { ep: episodeNumber })
                      : t('watchNow')}
                </span>
              </button>

              <button
                type="button"
                onClick={triggerSaveContinue}
                className="flex min-h-[34px] w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-start font-medium text-text/90 transition-colors hover:bg-raised"
              >
                <Sparkles className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                <span>{t('markContinue')}</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  toggleFav({ id, title, cover });
                }}
                className="flex min-h-[34px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-start font-medium text-text/90 transition-colors hover:bg-raised"
              >
                <span className="inline-flex items-center gap-2">
                  <Heart
                    className={`h-3.5 w-3.5 ${savedFav ? 'fill-red-500 text-red-500' : 'text-accent-hi'}`}
                    aria-hidden="true"
                  />
                  <span>{savedFav ? tList('favorited') : tList('favorite')}</span>
                </span>
                {savedFav && <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />}
              </button>

              <button
                type="button"
                onClick={triggerDownload}
                className="flex min-h-[34px] w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-start font-medium text-text/90 transition-colors hover:bg-raised"
              >
                <HardDriveDownload className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                <span>{t('downloadOffline')}</span>
              </button>

              <div className="my-1 border-t border-line/15 pt-1">
                <p className="px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
                  {t('statusLabel')}
                </p>
                <div className="grid grid-cols-2 gap-1 p-1">
                  {(['CURRENT', 'PLANNING', 'PAUSED', 'COMPLETED'] as AniListStatus[]).map((st) => {
                    const active = currentStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={savingStatus || (!token && st !== 'CURRENT')}
                        onClick={(e) => pickStatus(e, st)}
                        title={!token && st !== 'CURRENT' ? t('signInHint') : undefined}
                        className={`min-h-[28px] truncate rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'bg-accent text-white'
                            : 'bg-raised/70 text-muted hover:bg-raised hover:text-text disabled:opacity-40'
                        }`}
                      >
                        {tAl(`statuses.${st}`)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
