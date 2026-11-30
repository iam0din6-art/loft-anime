'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Download,
  ExternalLink,
  Gamepad2,
  Github,
  Globe,
  Heart,
  Monitor,
  Palette,
  RefreshCw,
  Server,
  ShieldAlert,
  Smartphone,
  Trash2,
  Tv,
  Upload
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { localeNames, locales } from '@/i18n/config';
import { DEFAULT_SERVERS } from '@/lib/servers';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import { useAuth } from './auth-provider';
import type { Theme } from './theme-toggle';

function Card({ title, Icon, children }: { title: string; Icon: typeof Palette; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line/20 bg-surface/75 p-5 backdrop-blur-md">
      <h2 className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
        <Icon className="h-4 w-4 text-accent-hi" aria-hidden="true" />
        {title}
      </h2>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}

const THEME_OPTIONS: { id: Theme; bg: string; accent: string }[] = [
  { id: 'dark', bg: '#050b14', accent: '#0193e9' },
  { id: 'oled', bg: '#000000', accent: '#38cbf8' },
  { id: 'sakura', bg: '#0d0914', accent: '#e11d74' },
  { id: 'light', bg: '#f0f7fc', accent: '#0284c7' }
];

export function Settings() {
  const locale = useLocale();
  const t = useTranslations('settings');
  const tp = useTranslations('player');
  const tGh = useTranslations('github');
  const tDc = useTranslations('discord');
  const tAl = useTranslations('anilistSync');
  const router = useRouter();
  const pathname = usePathname();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const {
    token,
    viewer,
    clientId,
    login,
    logout,
    setClientId,
    anilistLoading,
    anilistAuthError,
    refreshAniListLibrary,
    githubUser,
    githubCallbackUrl,
    githubAuthLoading,
    githubAuthError,
    loginWithGitHub,
    logoutGitHub,
    discordUser,
    discordCallbackUrl,
    discordAuthLoading,
    discordAuthError,
    loginWithDiscord,
    logoutDiscord,
    syncNow,
    syncStatus,
    gistUrl,
    favs,
    continueMap,
    importLibrary,
    clearLibrary
  } = useAuth();

  const [theme, setTheme] = useState<Theme>('dark');
  const [device, setDevice] = useState<'pc' | 'tv' | 'mobile'>('pc');
  const [nsfw, setNsfw] = useState(false);
  const [defaultServer, setDefaultServer] = useState(DEFAULT_SERVERS[0].id);
  const [defaultAudio, setDefaultAudio] = useState<'sub' | 'dub'>('sub');
  const [autoSwitch, setAutoSwitch] = useState(true);
  const [autoNext, setAutoNext] = useState(true);
  const [clientInput, setClientInput] = useState('');
  const [anilistError, setAnilistError] = useState(false);
  const [cleared, setCleared] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [version, setVersion] = useState('');
  const [originUrl, setOriginUrl] = useState('');

  useEffect(() => {
    const savedTheme = localStorage.getItem('loft_theme') as Theme | null;
    setTheme(
      savedTheme === 'oled' || savedTheme === 'sakura' || savedTheme === 'light' ? savedTheme : 'dark'
    );
    const dev = localStorage.getItem('loft_device');
    setDevice(dev === 'tv' || dev === 'mobile' ? dev : 'pc');
    setNsfw(document.cookie.includes('loft_nsfw=1'));
    const srv = localStorage.getItem('loft_default_server');
    setDefaultServer(srv && DEFAULT_SERVERS.some((s) => s.id === srv) ? srv : DEFAULT_SERVERS[0].id);
    setDefaultAudio(localStorage.getItem('loft_audio') === 'dub' ? 'dub' : 'sub');
    setAutoSwitch(localStorage.getItem('loft_auto_switch') !== '0');
    setAutoNext(localStorage.getItem('loft_autonext') !== '0');
    setClientInput(clientId);
    setVersion('0.4.0');
    setOriginUrl(window.location.origin);
  }, [clientId]);

  function exportBackup() {
    const payload = {
      app: 'AnimeLoft',
      exportedAt: new Date().toISOString(),
      favs,
      continueWatching: continueMap
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `animeloft-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice({ kind: 'ok', text: t('exported') });
    setTimeout(() => setBackupNotice(null), 3500);
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (!parsed || typeof parsed !== 'object' || (!Array.isArray(parsed.favs) && !parsed.continueWatching)) {
          throw new Error('Invalid');
        }
        const count = importLibrary(parsed);
        setBackupNotice({ kind: 'ok', text: t('imported', { n: count }) });
      } catch {
        setBackupNotice({ kind: 'err', text: t('importError') });
      }
      setTimeout(() => setBackupNotice(null), 4000);
    };
    reader.readAsText(file);
  }

  function applyTheme(next: Theme) {
    setTheme(next);
    localStorage.setItem('loft_theme', next);
    document.documentElement.setAttribute('data-theme', next);
  }

  function toggleNsfw() {
    const next = !nsfw;
    setNsfw(next);
    document.cookie = `loft_nsfw=${next ? '1' : '0'}; path=/; max-age=31536000`;
    router.refresh();
  }

  const field =
    'min-h-[42px] w-full rounded-xl border border-line/25 bg-surface px-3 py-2 text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi';

  const switchCls =
    'relative h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full border border-line/25 bg-raised transition-colors checked:border-accent checked:bg-accent before:absolute before:left-0.5 before:top-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:shadow before:transition-transform checked:before:translate-x-4';

  return (
    <div className="mx-auto grid max-w-2xl gap-4">
      <Card title={t('appearance')} Icon={Palette}>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {THEME_OPTIONS.map((th) => (
            <button
              key={th.id}
              type="button"
              onClick={() => applyTheme(th.id)}
              className={`flex flex-col gap-2 rounded-xl border p-2.5 text-sm font-medium transition-colors ${
                theme === th.id ? 'border-accent-hi bg-raised/50 ring-1 ring-accent-hi' : 'border-line/20 hover:bg-raised/30'
              }`}
            >
              <span
                className="relative h-12 w-full overflow-hidden rounded-lg border border-line/20"
                style={{ background: th.bg }}
              >
                <span
                  className="absolute bottom-1.5 end-1.5 h-3 w-8 rounded-full"
                  style={{ background: th.accent }}
                />
              </span>
              <span>{t(th.id)}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card title={t('language')} Icon={Globe}>
        <select
          value={locale}
          aria-label={t('language')}
          onChange={(e) => router.push(pathname, { locale: e.target.value })}
          className={field}
        >
          {locales.map((l) => (
            <option key={l} value={l}>
              {localeNames[l]}
            </option>
          ))}
        </select>
      </Card>

      <Card title={t('device')} Icon={Tv}>
        <div className="grid grid-cols-3 gap-2.5">
          {(
            [
              { id: 'pc', label: t('devicePc'), Icon: Monitor },
              { id: 'tv', label: t('deviceTv'), Icon: Tv },
              { id: 'mobile', label: t('deviceMobile'), Icon: Smartphone }
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setDevice(id);
                localStorage.setItem('loft_device', id);
                localStorage.setItem('loft_onboarded', '1');
                document.documentElement.setAttribute('data-device', id);
              }}
              className={`flex min-h-[56px] flex-col items-center justify-center gap-1.5 rounded-xl border p-3 text-sm font-medium transition-colors ${
                device === id ? 'border-accent-hi bg-raised/50 ring-1 ring-accent-hi' : 'border-line/20 hover:bg-raised/30'
              }`}
            >
              <Icon className="h-5 w-5 text-accent-hi" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </Card>

      {/* Install App / PWA Card */}
      <Card title={t('installApp')} Icon={Download}>
        <p className="text-xs text-muted">{t('installAppSub')}</p>
        {isInstalled ? (
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-400">
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{t('installedBadge')}</span>
          </div>
        ) : isInstallable ? (
          <button
            type="button"
            onClick={install}
            className="inline-flex min-h-[44px] w-fit items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hi"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {t('installBtn')}
          </button>
        ) : (
          <p className="text-xs text-text/85">{isIOS ? t('iosGuide') : t('desktopGuide')}</p>
        )}
      </Card>

      <Card title={t('content')} Icon={ShieldAlert}>
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span className="text-sm">
            {t('show18')}
            <span className="block text-xs text-muted">{t('show18Sub')}</span>
          </span>
          <input type="checkbox" checked={nsfw} onChange={toggleNsfw} className={switchCls} />
        </label>
      </Card>

      <Card title={tp('servers')} Icon={Server}>
        <label className="flex flex-col gap-1.5 text-sm">
          <span>{t('defaultServer')}</span>
          <select
            value={defaultServer}
            onChange={(e) => {
              setDefaultServer(e.target.value);
              localStorage.setItem('loft_default_server', e.target.value);
            }}
            className={field}
          >
            {DEFAULT_SERVERS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} {s.note ? `(${s.note})` : ''}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-sm">{t('defaultAudio')}</span>
          <div className="inline-flex overflow-hidden rounded-xl border border-line/25">
            {(['sub', 'dub'] as const).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => {
                  setDefaultAudio(a);
                  localStorage.setItem('loft_audio', a);
                }}
                className={`min-h-[38px] px-4 py-1.5 text-xs font-bold uppercase transition-colors ${
                  defaultAudio === a ? 'bg-accent text-white' : 'bg-raised text-muted hover:text-text'
                }`}
              >
                {tp(a)}
              </button>
            ))}
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
          <span className="text-sm">
            {tp('autoSwitch')}
            <span className="block text-xs text-muted">{tp('autoSwitchSub')}</span>
          </span>
          <input
            type="checkbox"
            checked={autoSwitch}
            onChange={(e) => {
              const next = e.target.checked;
              setAutoSwitch(next);
              localStorage.setItem('loft_auto_switch', next ? '1' : '0');
            }}
            className={switchCls}
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
          <span className="text-sm">
            {tp('autoNext')}
            <span className="block text-xs text-muted">{tp('autoNextSub')}</span>
          </span>
          <input
            type="checkbox"
            checked={autoNext}
            onChange={(e) => {
              const next = e.target.checked;
              setAutoNext(next);
              localStorage.setItem('loft_autonext', next ? '1' : '0');
            }}
            className={switchCls}
          />
        </label>
      </Card>

      {/* Discord Account OAuth */}
      <Card title={tDc('title')} Icon={Gamepad2}>
        <p className="text-xs text-muted">{tDc('sub')}</p>
        {discordUser ? (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-raised/60 p-3">
            <div className="flex min-w-0 items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={discordUser.avatar_url}
                alt={discordUser.username}
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-lg object-cover"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{discordUser.global_name || discordUser.username}</p>
                <p className="truncate text-xs text-muted">@{discordUser.username}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={logoutDiscord}
              className="min-h-[38px] rounded-xl bg-surface px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-card"
            >
              {tDc('disconnect')}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={loginWithDiscord}
              disabled={discordAuthLoading}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#5865F2] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#4752C4] disabled:opacity-50"
            >
              <Gamepad2 className="h-4 w-4" aria-hidden="true" />
              {discordAuthLoading ? '…' : tDc('connect')}
            </button>
            {discordAuthError === 'NOT_CONFIGURED' && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-text">
                <p className="font-semibold">{tDc('notConfiguredTitle')}</p>
                <p className="mt-1 break-all text-muted">
                  {tDc('notConfiguredBody', {
                    callback:
                      discordCallbackUrl ||
                      (originUrl ? `${originUrl}/api/auth/discord/callback` : '/api/auth/discord/callback')
                  })}
                </p>
              </div>
            )}
            {discordAuthError && discordAuthError !== 'NOT_CONFIGURED' && (
              <p className="text-xs text-amber-400">{discordAuthError}</p>
            )}
          </div>
        )}
      </Card>

      {/* GitHub Account Library Sync */}
      <Card title={tGh('libraryTitle')} Icon={Github}>
        <p className="text-xs text-muted">{tGh('librarySub')}</p>
        {githubUser ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-raised/60 p-3">
              <div className="flex min-w-0 items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={githubUser.avatar_url}
                  alt={githubUser.login}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-lg object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{githubUser.name || githubUser.login}</p>
                  <p className="truncate text-xs text-muted">@{githubUser.login}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={logoutGitHub}
                className="min-h-[38px] rounded-xl bg-surface px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-card"
              >
                {tGh('disconnect')}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={syncNow}
                disabled={syncStatus === 'syncing'}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent-hi disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} aria-hidden="true" />
                {syncStatus === 'syncing' ? tGh('syncing') : tGh('syncNow')}
              </button>
              {gistUrl && (
                <a
                  href={gistUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-raised px-4 py-2 text-xs font-semibold text-text hover:bg-card"
                >
                  {tGh('viewGist')}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={loginWithGitHub}
              disabled={githubAuthLoading}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hi disabled:opacity-50"
            >
              <Github className="h-4 w-4" aria-hidden="true" />
              {githubAuthLoading ? '…' : tGh('connect')}
            </button>
            {githubAuthError === 'NOT_CONFIGURED' && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-text">
                <p className="font-semibold">{tGh('notConfiguredTitle')}</p>
                <p className="mt-1 break-all text-muted">
                  {tGh('notConfiguredBody', {
                    callback:
                      githubCallbackUrl ||
                      (originUrl ? `${originUrl}/api/auth/github/callback` : '/api/auth/github/callback')
                  })}
                </p>
              </div>
            )}
          </div>
        )}
      </Card>

      <Card title={t('anilist')} Icon={Cloud}>
        <p className="text-xs text-muted">{tAl('syncSub')}</p>
        {token && viewer ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-raised/60 p-3">
              <div className="flex min-w-0 items-center gap-3">
                {viewer.avatar?.medium && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={viewer.avatar.medium}
                    alt={viewer.name}
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-lg object-cover"
                  />
                )}
                <span className="truncate text-sm font-semibold">{t('signedInAs', { name: viewer.name })}</span>
              </div>
              <button
                type="button"
                onClick={logout}
                className="min-h-[38px] rounded-xl bg-surface px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-card"
              >
                {t('signOut')}
              </button>
            </div>
            <button
              type="button"
              onClick={refreshAniListLibrary}
              disabled={anilistLoading}
              className="inline-flex min-h-[40px] w-fit items-center gap-2 rounded-xl bg-raised px-4 py-2 text-xs font-semibold text-text hover:bg-card disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${anilistLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              {tAl('refresh')}
            </button>
          </div>
        ) : (
          <>
            <input
              value={clientInput}
              onChange={(e) => {
                setClientInput(e.target.value.replace(/\D/g, ''));
                setAnilistError(false);
              }}
              placeholder={t('clientId')}
              className={field}
            />
            {anilistError && <p className="text-xs text-amber-400">{t('clientIdRequired')}</p>}
            {anilistAuthError === 'POPUP_BLOCKED' && (
              <p className="text-xs text-amber-400">Popup bloqueado — permita pop-ups para entrar no AniList.</p>
            )}
            <button
              type="button"
              onClick={() => {
                if (clientInput) setClientId(clientInput);
                const ok = login(clientInput);
                if (!ok) setAnilistError(true);
              }}
              className="min-h-[44px] rounded-xl bg-raised px-3 py-2 text-sm font-semibold text-text transition-colors hover:bg-card"
            >
              {t('signIn')}
            </button>
            {originUrl && (
              <p className="break-all text-xs text-muted">{tAl('redirectHint', { url: originUrl })}</p>
            )}
          </>
        )}
      </Card>

      <Card title={t('yourData')} Icon={Trash2}>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={exportBackup}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-raised px-4 py-2 text-sm font-semibold text-text transition-colors hover:bg-card"
          >
            <Download className="h-4 w-4 text-accent-hi" aria-hidden="true" />
            <span>{t('exportData')}</span>
          </button>

          <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl bg-raised px-4 py-2 text-sm font-semibold text-text transition-colors hover:bg-card">
            <Upload className="h-4 w-4 text-accent-hi" aria-hidden="true" />
            <span>{t('importData')}</span>
            <input type="file" accept="application/json,.json" onChange={handleImportFile} className="sr-only" />
          </label>

          <button
            type="button"
            onClick={() => {
              clearLibrary();
              setCleared(true);
              setTimeout(() => setCleared(false), 3500);
            }}
            className="min-h-[42px] rounded-xl bg-raised px-4 py-2 text-sm font-semibold transition-colors hover:bg-red-500/20 hover:text-red-400"
          >
            {t('clearData')}
          </button>
        </div>
        {cleared && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
            <Check className="h-4 w-4" aria-hidden="true" />
            {t('cleared')}
          </span>
        )}
        {backupNotice && (
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
              backupNotice.kind === 'ok' ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            {backupNotice.text}
          </span>
        )}
      </Card>

      <Card title={t('community')} Icon={Heart}>
        <div className="flex flex-wrap gap-2">
          <a
            href="https://discord.gg/3qeKkseWSs"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] items-center rounded-xl bg-[#5865F2] px-4 py-2 text-sm font-semibold text-white"
          >
            Discord
          </a>
          <a
            href="https://github.com/iam0din6-art/AnimeLoft"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] items-center rounded-xl bg-raised px-4 py-2 text-sm font-semibold hover:bg-card"
          >
            GitHub
          </a>
        </div>
        <p className="text-xs text-muted">{t('version', { v: version })}</p>
      </Card>
    </div>
  );
}