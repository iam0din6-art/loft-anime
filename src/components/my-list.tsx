'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  Clock,
  ExternalLink,
  Github,
  Play,
  RefreshCw,
  X
} from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { useAuth } from './auth-provider';
import { CoverImage } from './cover-image';

type ListTab = 'saved' | 'history';

export function MyList() {
  const t = useTranslations('list');
  const tNav = useTranslations('nav');
  const tGh = useTranslations('github');
  const tTabs = useTranslations('tabs');
  const {
    libraryReady,
    favs,
    continueMap,
    removeFav,
    removeContinue,
    githubUser,
    githubConfigured,
    githubCallbackUrl,
    githubAuthLoading,
    githubAuthError,
    loginWithGitHub,
    syncNow,
    syncStatus,
    gistUrl
  } = useAuth();

  const [tab, setTab] = useState<ListTab>('saved');

  const historyItems = useMemo(
    () => Object.values(continueMap).sort((a, b) => b.updated - a.updated),
    [continueMap]
  );

  if (!libraryReady) {
    return (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="aspect-[2/3] skeleton" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* GitHub Library Sync Banner */}
      <div className="flex flex-col gap-3 rounded-2xl border border-line/20 bg-surface/70 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-raised text-text">
            {githubUser?.avatar_url ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={githubUser.avatar_url}
                alt={githubUser.login}
                referrerPolicy="no-referrer"
                className="h-10 w-10 rounded-xl object-cover"
              />
            ) : (
              <Github className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            {githubUser ? (
              <>
                <p className="truncate text-sm font-semibold text-text">
                  {tGh('connectedAs', { user: `@${githubUser.login}` })}
                </p>
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  {syncStatus === 'syncing' && (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>{tGh('syncing')}</span>
                    </>
                  )}
                  {syncStatus === 'synced' && (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      <span>{tGh('synced')}</span>
                    </>
                  )}
                  {syncStatus === 'error' && (
                    <>
                      <AlertCircle className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                      <span>{tGh('syncError')}</span>
                    </>
                  )}
                  {syncStatus === 'idle' && <span>{tGh('librarySub')}</span>}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-text">{tGh('libraryTitle')}</p>
                <p className="text-xs text-muted">{tGh('librarySub')}</p>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {githubUser ? (
            <>
              <button
                type="button"
                onClick={syncNow}
                disabled={syncStatus === 'syncing'}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-raised px-3.5 py-2 text-xs font-semibold text-text transition-colors hover:bg-card disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} aria-hidden="true" />
                {tGh('syncNow')}
              </button>
              {gistUrl && (
                <a
                  href={gistUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-raised px-3.5 py-2 text-xs font-semibold text-text transition-colors hover:bg-card"
                >
                  {tGh('viewGist')}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={loginWithGitHub}
              disabled={githubAuthLoading}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hi disabled:opacity-50"
            >
              <Github className="h-4 w-4" aria-hidden="true" />
              {githubAuthLoading ? '…' : tGh('connect')}
            </button>
          )}
        </div>
      </div>

      {githubAuthError === 'NOT_CONFIGURED' && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-text">
          <p className="font-semibold">{tGh('notConfiguredTitle')}</p>
          <p className="mt-1 text-muted">
            {tGh('notConfiguredBody', {
              callback:
                githubCallbackUrl ||
                (typeof window !== 'undefined' ? `${window.location.origin}/api/auth/github/callback` : '/api/auth/github/callback')
            })}
          </p>
        </div>
      )}

      {githubAuthError && githubAuthError !== 'NOT_CONFIGURED' && !githubConfigured && (
        <p className="text-xs text-amber-400">{githubAuthError}</p>
      )}

      {/* Streaming Library Tabs */}
      <div role="tablist" aria-label={tNav('myList')} className="no-scrollbar flex items-center gap-1 border-b border-line/15 overflow-x-auto">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'saved'}
          onClick={() => setTab('saved')}
          className={`relative inline-flex min-h-[46px] shrink-0 items-center gap-2 whitespace-nowrap px-4 py-2.5 text-sm font-semibold transition-colors ${
            tab === 'saved' ? 'text-text' : 'text-muted hover:text-text'
          }`}
        >
          <Bookmark className={`h-4 w-4 ${tab === 'saved' ? 'text-accent-hi' : ''}`} aria-hidden="true" />
          <span>{tTabs('saved')}</span>
          <span className="rounded-md bg-raised px-1.5 py-0.5 text-[11px] tabular-nums text-muted">
            {favs.length}
          </span>
          {tab === 'saved' && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-accent-hi" />}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'history'}
          onClick={() => setTab('history')}
          className={`relative inline-flex min-h-[46px] shrink-0 items-center gap-2 whitespace-nowrap px-4 py-2.5 text-sm font-semibold transition-colors ${
            tab === 'history' ? 'text-text' : 'text-muted hover:text-text'
          }`}
        >
          <Clock className={`h-4 w-4 ${tab === 'history' ? 'text-accent-hi' : ''}`} aria-hidden="true" />
          <span>{tTabs('history')}</span>
          <span className="rounded-md bg-raised px-1.5 py-0.5 text-[11px] tabular-nums text-muted">
            {historyItems.length}
          </span>
          {tab === 'history' && <span className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-accent-hi" />}
        </button>
      </div>

      {tab === 'saved' && (
        !favs.length ? (
          <div className="py-16 text-center text-muted">
            <p className="mb-4">{t('empty')}</p>
            <Link
              href="/browse"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 py-2.5 font-semibold text-white transition-colors hover:bg-accent-hi"
            >
              {tNav('browse')}
            </Link>
          </div>
        ) : (
          <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {favs.map((f) => (
              <div key={f.id} className="group relative flex min-w-0 flex-col gap-1.5">
                <Link
                  href={`/anime/${f.id}`}
                  className="flex min-w-0 flex-col gap-1.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                >
                  <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card transition-transform duration-300 group-hover:-translate-y-1">
                    <CoverImage
                      src={f.cover}
                      fallbackTitle={f.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <span className="clamp-2 text-sm font-medium leading-snug text-text">{f.title}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => removeFav(f.id)}
                  aria-label={t('remove', { title: f.title })}
                  className="absolute bottom-8 end-1.5 z-10 grid h-10 w-10 place-items-center rounded-full bg-black/70 text-white backdrop-blur transition-colors hover:bg-red-500"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'history' && (
        !historyItems.length ? (
          <div className="py-16 text-center text-muted">
            <p className="mb-4">{t('empty')}</p>
            <Link
              href="/browse"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 py-2.5 font-semibold text-white transition-colors hover:bg-accent-hi"
            >
              {tNav('browse')}
            </Link>
          </div>
        ) : (
          <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {historyItems.map((c) => {
              const pct =
                c.time && c.duration && c.duration > 0
                  ? Math.min(100, Math.round((c.time / c.duration) * 100))
                  : 0;
              return (
                <div key={c.id} className="group relative flex min-w-0 flex-col gap-1.5">
                  <Link
                    href={`/watch/${c.id}?ep=${c.ep}`}
                    className="flex min-w-0 flex-col gap-1.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                  >
                    <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card transition-transform duration-300 group-hover:-translate-y-1">
                      <CoverImage
                        src={c.cover}
                        fallbackTitle={c.title}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <span className="absolute start-2 top-2 rounded-md bg-accent px-2 py-0.5 text-[11px] font-bold tabular-nums text-white shadow">
                        EP {c.ep}
                      </span>
                      <span className="absolute bottom-2 end-2 grid h-8 w-8 place-items-center rounded-full bg-black/75 text-white backdrop-blur transition-colors group-hover:bg-accent">
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      </span>
                      {pct > 0 && (
                        <div className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
                          <div className="h-full bg-accent-hi" style={{ width: `${pct}%` }} />
                        </div>
                      )}
                    </div>
                    <span className="clamp-2 text-sm font-medium leading-snug text-text">{c.title}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => removeContinue(c.id)}
                    aria-label={t('remove', { title: c.title })}
                    className="absolute end-1.5 top-1.5 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white backdrop-blur transition-colors hover:bg-red-500"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}