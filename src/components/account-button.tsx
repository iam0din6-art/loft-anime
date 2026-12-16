'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Cloud, Gamepad2, LogOut, Radio, Settings, User } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useAuth } from './auth-provider';

export function AccountButton() {
  const t = useTranslations('nav');
  const tDc = useTranslations('discord');
  const tAl = useTranslations('anilistSync');
  const {
    token,
    viewer,
    clientId,
    anilistAuthError,
    login,
    logout,
    discordUser,
    discordAuthLoading,
    loginWithDiscord,
    logoutDiscord,
    rpcEnabled,
    setRpcEnabled,
    presence
  } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onEscape() {
      setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    window.addEventListener('loft:escape', onEscape);
    return () => {
      document.removeEventListener('mousedown', onClick);
      window.removeEventListener('loft:escape', onEscape);
    };
  }, []);

  const signedInName =
    discordUser?.global_name ||
    discordUser?.username ||
    viewer?.name ||
    null;
  const avatarUrl =
    discordUser?.avatar_url || viewer?.avatar?.medium || null;

  return (
    <div ref={ref} className="relative">
      {signedInName ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex h-10 items-center gap-2 rounded-xl bg-raised px-2.5 text-sm font-semibold text-text transition-colors hover:bg-accent/20"
        >
          <span className="relative grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-lg bg-accent text-xs font-bold text-white">
            {avatarUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={avatarUrl} alt={signedInName} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
            ) : (
              signedInName.charAt(0).toUpperCase()
            )}
          </span>
          <span className="hidden max-w-[110px] truncate md:inline">{signedInName}</span>
          <ChevronDown className="hidden h-3.5 w-3.5 text-muted md:block" aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex h-10 items-center gap-1.5 rounded-xl bg-accent px-3 text-sm font-semibold text-white transition-colors hover:bg-accent-hi whitespace-nowrap shrink-0"
        >
          <User className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">{t('signIn')}</span>
        </button>
      )}

      {open && (
        <div className="absolute end-0 top-[calc(100%+8px)] z-50 w-72 rounded-2xl border border-line/25 bg-surface p-2 text-text shadow-2xl">
          {(discordUser || viewer) && (
            <div className="mb-1.5 space-y-1 border-b border-line/15 px-2.5 py-2">
              {discordUser && (
                <div>
                  <p className="truncate text-sm font-semibold">{discordUser.global_name || discordUser.username}</p>
                  <p className="truncate text-xs text-muted">@{discordUser.username} · Discord</p>
                </div>
              )}
              {viewer && (
                <div>
                  <p className="truncate text-sm font-semibold">{viewer.name}</p>
                  <p className="truncate text-xs text-muted">AniList</p>
                </div>
              )}
            </div>
          )}

          {!discordUser && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                loginWithDiscord();
              }}
              disabled={discordAuthLoading}
              className="mb-1.5 flex w-full items-center gap-2.5 rounded-xl bg-[#5865F2] px-3 py-2.5 text-start text-sm font-semibold text-white transition-colors hover:bg-[#4752C4] disabled:opacity-50"
            >
              <Gamepad2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{discordAuthLoading ? '…' : tDc('connect')}</span>
            </button>
          )}

          {!token && (
            clientId ? (
              <div className="mb-1.5 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    login();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl bg-raised px-3 py-2.5 text-start text-sm font-semibold text-text transition-colors hover:bg-card"
                >
                  <Cloud className="h-4 w-4 shrink-0 text-accent-hi" aria-hidden="true" />
                  <span>{tAl('connect')}</span>
                </button>
                {anilistAuthError && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      login(undefined, { sameTab: true });
                    }}
                    className="flex w-full items-center justify-center rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-hi"
                  >
                    Entrar no AniList (mesma aba)
                  </button>
                )}
              </div>
            ) : (
              <Link
                href="/settings"
                onClick={() => setOpen(false)}
                className="mb-1.5 flex w-full items-center gap-2.5 rounded-xl bg-raised px-3 py-2.5 text-start text-sm font-semibold text-text transition-colors hover:bg-card"
              >
                <Cloud className="h-4 w-4 shrink-0 text-accent-hi" aria-hidden="true" />
                <span>{tAl('connect')}</span>
              </Link>
            )
          )}

          {/* Quick Discord Rich Presence toggle */}
          <div className="mb-1.5 rounded-xl border border-line/15 bg-raised/50 px-3 py-2">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-semibold text-text">
                <Radio className={`h-3.5 w-3.5 ${rpcEnabled ? 'text-emerald-400' : 'text-muted'}`} aria-hidden="true" />
                <span>{tDc('rpcTitle')}</span>
              </span>
              <input
                type="checkbox"
                checked={rpcEnabled}
                onChange={(e) => setRpcEnabled(e.target.checked)}
                className="relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full border border-line/25 bg-raised transition-colors checked:border-[#5865F2] checked:bg-[#5865F2] before:absolute before:left-0.5 before:top-0.5 before:h-3.5 before:w-3.5 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
              />
            </label>
            {rpcEnabled && presence.mode !== 'idle' && (
              <p className="mt-1.5 truncate text-[11px] text-muted">
                {presence.details} · {presence.state}
              </p>
            )}
          </div>

          <Link
            href="/list"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-text transition-colors hover:bg-raised"
          >
            {t('myList')}
          </Link>

          {token && viewer && (
            <a
              href={viewer.siteUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-text transition-colors hover:bg-raised"
            >
              {t('aniListProfile')}
            </a>
          )}

          <Link
            href="/settings"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-text transition-colors hover:bg-raised"
          >
            <Settings className="h-4 w-4 text-muted" aria-hidden="true" />
            {t('settings')}
          </Link>

          {discordUser && (
            <button
              type="button"
              onClick={() => {
                logoutDiscord();
                setOpen(false);
              }}
              className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-sm text-red-400 transition-colors hover:bg-raised"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {tDc('disconnect')}
            </button>
          )}

          {token && viewer && (
            <button
              type="button"
              onClick={() => {
                logout();
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-sm text-muted transition-colors hover:bg-raised hover:text-text"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {t('signOut')} (AniList)
            </button>
          )}
        </div>
      )}
    </div>
  );
}