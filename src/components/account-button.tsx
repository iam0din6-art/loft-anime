'use client';

import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  Cloud,
  Gamepad2,
  Heart,
  LogOut,
  Radio,
  Settings,
  User,
  Users
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useAuth } from './auth-provider';

export function AccountButton() {
  const t = useTranslations('nav');
  const tDc = useTranslations('discord');
  const tAl = useTranslations('anilistSync');
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');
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

  const profileLabel = isPt ? 'Perfil & Colegas' : isEs ? 'Perfil y Amigos' : 'Profile & Friends';
  const statsLabel = isPt ? 'Estatísticas' : isEs ? 'Estadísticas' : 'Stats';

  return (
    <div ref={ref} className="relative">
      {signedInName ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={signedInName}
          className="flex h-10 items-center gap-2 rounded-xl border border-text/[0.1] bg-raised/90 px-2.5 text-sm font-semibold text-text transition-colors hover:border-accent-hi/50 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
        >
          <span className="relative grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-lg bg-accent text-xs font-bold text-white shadow-sm">
            {avatarUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={avatarUrl} alt={signedInName} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
            ) : (
              signedInName.charAt(0).toUpperCase()
            )}
          </span>
          <span className="hidden max-w-[110px] truncate md:inline">{signedInName}</span>
          <ChevronDown className={`hidden h-3.5 w-3.5 text-muted transition-transform duration-150 md:block ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="loft-btn loft-btn-primary loft-btn-sm h-10 shrink-0 whitespace-nowrap"
        >
          <User className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">{t('signIn')}</span>
        </button>
      )}

      {open && (
        <div className="absolute end-0 top-[calc(100%+8px)] z-50 w-72 max-w-[calc(100vw-24px)] rounded-2xl border border-text/[0.12] bg-surface p-2 text-text shadow-[0_16px_40px_rgba(0,0,0,0.32)]">
          {(discordUser || viewer) && (
            <div className="mb-1.5 space-y-1 border-b border-text/[0.08] px-2.5 py-2">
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

          <div className="mb-1.5 space-y-0.5 border-b border-text/[0.08] pb-1.5">
            <Link
              href="/profile"
              onClick={() => setOpen(false)}
              className="flex min-h-[42px] items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-text transition-colors hover:bg-raised"
            >
              <Users className="h-4 w-4 shrink-0 text-accent-hi" aria-hidden="true" />
              <span>{profileLabel}</span>
            </Link>
            <Link
              href="/play"
              onClick={() => setOpen(false)}
              className="flex min-h-[42px] items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-text transition-colors hover:bg-raised"
            >
              <Gamepad2 className="h-4 w-4 shrink-0 text-accent-hi" aria-hidden="true" />
              <span>Arcade</span>
            </Link>
            <Link
              href="/stats"
              onClick={() => setOpen(false)}
              className="flex min-h-[42px] items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-text transition-colors hover:bg-raised"
            >
              <BarChart3 className="h-4 w-4 shrink-0 text-accent-hi" aria-hidden="true" />
              <span>{statsLabel}</span>
            </Link>
            <Link
              href="/list"
              onClick={() => setOpen(false)}
              className="flex min-h-[42px] items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-text transition-colors hover:bg-raised"
            >
              <Heart className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
              <span>{t('myList')}</span>
            </Link>
            <Link
              href="/settings"
              onClick={() => setOpen(false)}
              className="flex min-h-[42px] items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-text transition-colors hover:bg-raised"
            >
              <Settings className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
              <span>{t('settings')}</span>
            </Link>
          </div>

          {!discordUser && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                loginWithDiscord();
              }}
              disabled={discordAuthLoading}
              className="loft-btn loft-btn-discord mb-1.5 w-full justify-start"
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
                  className="loft-btn loft-btn-secondary w-full justify-start"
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
                    className="loft-btn loft-btn-primary loft-btn-sm w-full"
                  >
                    Entrar no AniList (mesma aba)
                  </button>
                )}
              </div>
            ) : (
              <Link
                href="/settings"
                onClick={() => setOpen(false)}
                className="loft-btn loft-btn-secondary mb-1.5 w-full justify-start"
              >
                <Cloud className="h-4 w-4 shrink-0 text-accent-hi" aria-hidden="true" />
                <span>{tAl('connect')}</span>
              </Link>
            )
          )}

          <div className="mb-1.5 rounded-xl border border-text/[0.08] bg-raised/50 px-3 py-2">
            <label className="flex cursor-pointer items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-semibold text-text">
                <Radio className={`h-3.5 w-3.5 ${rpcEnabled ? 'text-emerald-500' : 'text-muted'}`} aria-hidden="true" />
                <span>{tDc('rpcTitle')}</span>
              </span>
              <input
                type="checkbox"
                checked={rpcEnabled}
                onChange={(e) => setRpcEnabled(e.target.checked)}
                className="relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full border border-text/[0.12] bg-raised transition-colors checked:border-[#5865F2] checked:bg-[#5865F2] before:absolute before:left-0.5 before:top-0.5 before:h-3.5 before:w-3.5 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
              />
            </label>
            {rpcEnabled && presence.mode !== 'idle' && (
              <p className="mt-1.5 truncate text-[11px] text-muted">
                {presence.details} · {presence.state}
              </p>
            )}
          </div>

          {token && viewer && (
            <a
              href={viewer.siteUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="flex min-h-[40px] items-center gap-2 rounded-xl px-3 py-2 text-sm text-text transition-colors hover:bg-raised"
            >
              {t('aniListProfile')}
            </a>
          )}

          {discordUser && (
            <button
              type="button"
              onClick={() => {
                logoutDiscord();
                setOpen(false);
              }}
              className="mt-0.5 flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-sm text-red-400 transition-colors hover:bg-raised"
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
              className="flex min-h-[40px] w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-sm text-muted transition-colors hover:bg-raised hover:text-text"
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