'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { localeNames, locales } from '@/i18n/config';
import { DEFAULT_SERVERS } from '@/lib/servers';
import { useAuth } from './auth-provider';

type Theme = 'dark' | 'oled' | 'light';

function Card({ title, icon, children }: { title: string; icon: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line/20 bg-surface/60 p-5">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted">
        <span>{icon}</span>
        {title}
      </h2>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}

export function Settings() {
  const locale = useLocale();
  const t = useTranslations('settings');
  const tp = useTranslations('player');
  const router = useRouter();
  const pathname = usePathname();
  const { token, viewer, clientId, login, logout, setClientId } = useAuth();

  const [theme, setTheme] = useState<Theme>('dark');
  const [device, setDevice] = useState<'pc' | 'tv' | 'mobile'>('pc');
  const [nsfw, setNsfw] = useState(false);
  const [defaultServer, setDefaultServer] = useState(DEFAULT_SERVERS[0].id);
  const [clientInput, setClientInput] = useState('');
  const [version, setVersion] = useState('');

  useEffect(() => {
    setTheme((localStorage.getItem('loft_theme') as Theme) || 'dark');
    const dev = localStorage.getItem('loft_device');
    setDevice(dev === 'tv' || dev === 'mobile' ? dev : 'pc');
    setNsfw(document.cookie.includes('loft_nsfw=1'));
    setDefaultServer(localStorage.getItem('loft_default_server') || DEFAULT_SERVERS[0].id);
    setClientInput(clientId);
    setVersion('0.2.0');
  }, [clientId]);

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
    'w-full rounded-lg border border-line/30 bg-surface px-3 py-2 text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi';

  return (
    <div className="mx-auto grid max-w-2xl gap-4">
      <Card title={t('appearance')} icon="🎨">
        <div className="grid grid-cols-3 gap-2">
          {(['dark', 'oled', 'light'] as Theme[]).map((th) => (
            <button
              key={th}
              type="button"
              onClick={() => applyTheme(th)}
              className={`flex flex-col gap-2 rounded-xl border p-2 text-sm font-medium ${
                theme === th ? 'border-accent-hi ring-1 ring-accent-hi' : 'border-line/25'
              }`}
            >
              <span
                className="h-12 rounded-md border border-line/20"
                style={{
                  background: th === 'dark' ? '#03080f' : th === 'oled' ? '#000' : '#EAF5FC'
                }}
              />
              <span className="capitalize">{th === 'oled' ? t('oled') : t(th === 'dark' ? 'dark' : 'light')}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card title={t('language')} icon="🌐">
        <select
          value={locale}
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

      <Card title={t('device')} icon="📺">
        <div className="grid grid-cols-3 gap-2">
          {(['pc', 'tv', 'mobile'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => {
                setDevice(d);
                localStorage.setItem('loft_device', d);
                localStorage.setItem('loft_onboarded', '1');
                document.documentElement.setAttribute('data-device', d);
              }}
              className={`rounded-xl border p-3 text-sm font-medium capitalize ${
                device === d ? 'border-accent-hi ring-1 ring-accent-hi' : 'border-line/25'
              }`}
            >
              {d === 'pc' ? `🖥️ ${t('devicePc')}` : d === 'tv' ? `📺 ${t('deviceTv')}` : `📱 ${t('deviceMobile')}`}
            </button>
          ))}
        </div>
      </Card>

      <Card title={t('content')} icon="🔞">
        <label className="flex items-center justify-between gap-3">
          <span className="text-sm">
            {t('show18')}
            <span className="block text-xs text-muted">{t('show18Sub')}</span>
          </span>
          <input
            type="checkbox"
            checked={nsfw}
            onChange={toggleNsfw}
            className="h-5 w-9 appearance-none rounded-full bg-white/20 transition-colors checked:bg-[rgb(var(--c-accent))] relative before:absolute before:top-0.5 before:left-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
          />
        </label>
      </Card>

      <Card title={tp('servers')} icon="🖥️">
        <label className="flex flex-col gap-1 text-sm">
          {t('defaultServer')}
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
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </Card>

      <Card title={t('anilist')} icon="☁️">
        {token && viewer ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm">{t('signedInAs', { name: viewer.name })}</span>
            <button type="button" onClick={logout} className="rounded-lg bg-raised px-3 py-2 text-sm font-semibold hover:bg-card">
              {t('signOut')}
            </button>
          </div>
        ) : (
          <>
            <input
              value={clientInput}
              onChange={(e) => setClientInput(e.target.value.replace(/\D/g, ''))}
              placeholder={t('clientId')}
              className={field}
            />
            <button
              type="button"
              onClick={() => {
                if (clientInput) setClientId(clientInput);
                login(clientInput);
              }}
              className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white hover:bg-accent-hi"
            >
              {t('signIn')}
            </button>
          </>
        )}
      </Card>

      <Card title={t('yourData')} icon="🗑️">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem('loft_continue');
              localStorage.removeItem('loft_favs');
              alert(t('cleared'));
            }}
            className="rounded-lg bg-raised px-3 py-2 text-sm font-semibold hover:bg-card"
          >
            {t('clearData')}
          </button>
        </div>
      </Card>

      <Card title={t('community')} icon="💚">
        <div className="flex flex-wrap gap-2">
          <a href="https://discord.gg/3qeKkseWSs" target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#5865F2] px-3 py-2 text-sm font-semibold text-white">
            Discord
          </a>
          <a href="https://github.com/iam0din6-art/AnimeLoft" target="_blank" rel="noopener noreferrer" className="rounded-lg bg-raised px-3 py-2 text-sm font-semibold hover:bg-card">
            GitHub
          </a>
        </div>
        <p className="text-xs text-muted">{t('version', { v: version })}</p>
      </Card>
    </div>
  );
}