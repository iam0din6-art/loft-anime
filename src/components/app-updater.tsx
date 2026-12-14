'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wrench,
  X
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import { APP_RELEASE_NOTE_KEYS, SITE_VERSION, compareSemver } from '@/lib/site-status';

interface DesktopProgressPayload {
  state: 'progressing' | 'completed' | 'failed';
  received?: number;
  total?: number;
  pct?: number;
  filePath?: string;
  error?: string;
}

interface LoftDesktopBridge {
  platform?: string;
  arch?: string;
  version?: string;
  downloadUpdate?: (url: string) => Promise<{ ok: boolean; filePath?: string; error?: string }>;
  openExternal?: (url: string) => Promise<{ ok: boolean }>;
  onDownloadProgress?: (cb: (payload: DesktopProgressPayload) => void) => () => void;
}

interface LoftAndroidBridge {
  getVersionName?: () => string;
  getVersionCode?: () => number;
  isTv?: () => boolean;
  openUpdateUrl?: (url: string) => void;
}

interface ApiReleaseInfo {
  version: string;
  androidVersionCode?: number;
  downloads?: {
    releasesUrl?: string;
    apk?: string;
    winSetup?: string;
    winPortable?: string;
    linuxAppImage?: string;
    linuxDeb?: string;
    macDmg?: string;
  };
}

type RuntimeKind = 'desktop' | 'android' | 'pwa' | 'web';
type UpdaterModalMode = 'update' | 'changelog' | 'upToDate' | null;

const KEY_INSTALLED_APP_VER = 'loft_installed_app_version';
const KEY_INSTALLED_PWA_VER = 'loft_installed_pwa_version';
const KEY_PENDING_TARGET = 'loft_pending_update_target';
const KEY_JUST_UPDATED = 'loft_just_updated_version';
const KEY_SEEN_CHANGELOG = 'loft_seen_changelog_version';
const KEY_DISMISSED_AT = 'loft_updater_dismissed';

function getWindowBridges(): { desktop?: LoftDesktopBridge; android?: LoftAndroidBridge } {
  if (typeof window === 'undefined') return {};
  const w = window as unknown as {
    LOFT_DESKTOP?: LoftDesktopBridge;
    LOFT_ANDROID?: LoftAndroidBridge;
  };
  return { desktop: w.LOFT_DESKTOP, android: w.LOFT_ANDROID };
}

function detectClientRuntime(): {
  kind: RuntimeKind;
  installedVersion: string;
  platform: string;
  isTv: boolean;
} {
  if (typeof window === 'undefined') {
    return { kind: 'web', installedVersion: SITE_VERSION, platform: 'web', isTv: false };
  }

  const { desktop, android } = getWindowBridges();
  const ua = navigator.userAgent || '';

  if (desktop?.version || /AnimeLoftDesktop\/(\d+\.\d+\.\d+)/i.test(ua)) {
    const uaVer = ua.match(/AnimeLoftDesktop\/(\d+\.\d+\.\d+)/i)?.[1];
    return {
      kind: 'desktop',
      installedVersion: desktop?.version || uaVer || SITE_VERSION,
      platform: desktop?.platform || (/win/i.test(ua) ? 'win32' : /mac/i.test(ua) ? 'darwin' : 'linux'),
      isTv: false
    };
  }

  const androidMatch = ua.match(/AnimeLoftAndroid\/(\d+\.\d+\.\d+)/i);
  if (android?.getVersionName || androidMatch) {
    let ver = androidMatch?.[1] || SITE_VERSION;
    let isTv = /AndroidTV/i.test(ua);
    try {
      if (android?.getVersionName) ver = android.getVersionName() || ver;
      if (android?.isTv) isTv = Boolean(android.isTv());
    } catch {
      /* ignore bridge exception */
    }
    return {
      kind: 'android',
      installedVersion: ver,
      platform: isTv ? 'android-tv' : 'android',
      isTv
    };
  }

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;

  if (isStandalone) {
    const storedPwaVer = localStorage.getItem(KEY_INSTALLED_PWA_VER) || SITE_VERSION;
    return {
      kind: 'pwa',
      installedVersion: storedPwaVer,
      platform: 'pwa',
      isTv: false
    };
  }

  return { kind: 'web', installedVersion: SITE_VERSION, platform: 'web', isTv: false };
}

function resolveDownloadUrl(runtime: { kind: RuntimeKind; platform: string }, downloads?: ApiReleaseInfo['downloads']): string {
  const githubBase = (process.env.NEXT_PUBLIC_GITHUB_URL || 'https://github.com/iam0din6-art/loft-anime').replace(/\/+$/, '');
  const fallbackBase = `${githubBase}/releases/latest/download`;

  if (runtime.kind === 'android') {
    return downloads?.apk || `${fallbackBase}/AnimeLoft-Universal-Mobile-TV.apk`;
  }
  if (runtime.kind === 'desktop') {
    if (runtime.platform === 'win32') return downloads?.winSetup || `${fallbackBase}/AnimeLoft-Windows-Setup.exe`;
    if (runtime.platform === 'darwin') return downloads?.macDmg || `${fallbackBase}/AnimeLoft-macOS.dmg`;
    return downloads?.linuxAppImage || `${fallbackBase}/AnimeLoft-Linux.AppImage`;
  }
  return downloads?.releasesUrl || `${githubBase}/releases`;
}

export function triggerCheckForUpdates() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('loft:open-updater', { detail: { mode: 'check' } }));
  }
}

export function triggerShowWhatsNew() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('loft:open-updater', { detail: { mode: 'whatsnew' } }));
  }
}

export function AppUpdater() {
  const t = useTranslations('updater');
  const pathname = usePathname();
  const [modalMode, setModalMode] = useState<UpdaterModalMode>(null);
  const [runtime, setRuntime] = useState<{
    kind: RuntimeKind;
    installedVersion: string;
    platform: string;
    isTv: boolean;
  }>({ kind: 'web', installedVersion: SITE_VERSION, platform: 'web', isTv: false });
  const [remoteInfo, setRemoteInfo] = useState<ApiReleaseInfo>({ version: SITE_VERSION });
  const [waitingSwReg, setWaitingSwReg] = useState<ServiceWorkerRegistration | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadPct, setDownloadPct] = useState<number | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const checkReleaseStatus = useCallback(
    async (manualTrigger: boolean, forcedMode?: 'check' | 'whatsnew') => {
      if (typeof window === 'undefined') return;
      const rt = detectClientRuntime();
      setRuntime(rt);

      if (forcedMode === 'whatsnew') {
        setStatusNotice(null);
        setModalMode('changelog');
        return;
      }

      if (manualTrigger) setChecking(true);
      let apiData: ApiReleaseInfo = { version: SITE_VERSION };
      try {
        const res = await fetch('/api/v1', { cache: 'no-store' });
        if (res.ok) {
          const json = (await res.json()) as ApiReleaseInfo;
          if (json?.version) apiData = json;
        }
      } catch {
        /* fallback to bundled SITE_VERSION */
      } finally {
        if (manualTrigger) setChecking(false);
      }
      setRemoteInfo(apiData);

      const runningVer = rt.kind === 'desktop' || rt.kind === 'android' ? rt.installedVersion : SITE_VERSION;
      const prevInstalled = localStorage.getItem(KEY_INSTALLED_APP_VER);
      const pendingTarget = localStorage.getItem(KEY_PENDING_TARGET);
      const justUpdated = localStorage.getItem(KEY_JUST_UPDATED);
      const seenChangelog = localStorage.getItem(KEY_SEEN_CHANGELOG);

      // 1. Check if app just finished installing/updating to a newer version
      const finishedNativeUpgrade =
        (rt.kind === 'desktop' || rt.kind === 'android') &&
        ((prevInstalled && compareSemver(runningVer, prevInstalled) > 0) ||
          (pendingTarget && compareSemver(runningVer, pendingTarget) >= 0));
      const finishedPwaUpgrade = Boolean(justUpdated && compareSemver(runningVer, justUpdated) >= 0);

      if ((finishedNativeUpgrade || finishedPwaUpgrade) && seenChangelog !== runningVer) {
        localStorage.setItem(KEY_INSTALLED_APP_VER, runningVer);
        localStorage.setItem(KEY_INSTALLED_PWA_VER, runningVer);
        localStorage.setItem(KEY_SEEN_CHANGELOG, runningVer);
        localStorage.removeItem(KEY_PENDING_TARGET);
        localStorage.removeItem(KEY_JUST_UPDATED);
        setStatusNotice(null);
        setModalMode('changelog');
        return;
      }

      // First-run record without popping unsolicited changelog unless manually requested
      if (!prevInstalled && (rt.kind === 'desktop' || rt.kind === 'android')) {
        localStorage.setItem(KEY_INSTALLED_APP_VER, runningVer);
      }
      if (rt.kind === 'pwa' && !localStorage.getItem(KEY_INSTALLED_PWA_VER)) {
        localStorage.setItem(KEY_INSTALLED_PWA_VER, SITE_VERSION);
      }

      // 2. Check if a newer update is available on the site
      const hasNewerServerVersion = compareSemver(apiData.version, rt.installedVersion) > 0;
      const hasWaitingSw = Boolean(waitingSwReg?.waiting);

      if (hasNewerServerVersion || hasWaitingSw) {
        if (manualTrigger) {
          setStatusNotice(null);
          setModalMode('update');
          return;
        }
        // Only auto-prompt inside native shells (APK / Desktop) or installed standalone PWAs, never during active video playback
        if (rt.kind !== 'web' && !pathname.startsWith('/watch')) {
          try {
            const rawDismiss = localStorage.getItem(KEY_DISMISSED_AT);
            if (rawDismiss) {
              const parsed = JSON.parse(rawDismiss) as { version?: string; at?: number };
              if (parsed.version === apiData.version && parsed.at && Date.now() - parsed.at < 24 * 60 * 60 * 1000) {
                return;
              }
            }
          } catch {
            /* ignore storage parse error */
          }
          setStatusNotice(null);
          setModalMode('update');
        }
        return;
      }

      if (manualTrigger) {
        setStatusNotice(null);
        setModalMode('upToDate');
      }
    },
    [pathname, waitingSwReg]
  );

  // Initial check (delayed cleanly so it doesn't interrupt initial render)
  useEffect(() => {
    const rt = detectClientRuntime();
    setRuntime(rt);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (reg?.waiting && navigator.serviceWorker.controller) {
            setWaitingSwReg(reg);
          }
        })
        .catch(() => {});
    }

    const timer = window.setTimeout(() => {
      void checkReleaseStatus(false);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [checkReleaseStatus]);

  // Listen for SW updates, manual triggers, Escape key, and Electron download progress
  useEffect(() => {
    const onSwReady = (e: Event) => {
      const reg = (e as CustomEvent<ServiceWorkerRegistration>).detail;
      if (reg) {
        setWaitingSwReg(reg);
        if (!pathname.startsWith('/watch')) {
          setStatusNotice(null);
          setModalMode('update');
        }
      }
    };

    const onOpenUpdater = (e: Event) => {
      const detail = (e as CustomEvent<{ mode?: 'check' | 'whatsnew' }>).detail;
      void checkReleaseStatus(true, detail?.mode);
    };

    const onEscape = () => {
      if (!downloading) setModalMode(null);
    };

    window.addEventListener('loft:sw-update-ready', onSwReady);
    window.addEventListener('loft:open-updater', onOpenUpdater);
    window.addEventListener('loft:escape', onEscape);

    const { desktop } = getWindowBridges();
    const unsubProgress = desktop?.onDownloadProgress?.((payload) => {
      if (payload.state === 'progressing') {
        setDownloading(true);
        setDownloadPct(typeof payload.pct === 'number' ? payload.pct : 0);
      } else if (payload.state === 'completed') {
        setDownloading(false);
        setDownloadPct(100);
        setStatusNotice(t('desktopInstallerLaunched'));
      } else if (payload.state === 'failed') {
        setDownloading(false);
        setDownloadPct(null);
        setStatusNotice(t('downloadFallbackNotice'));
      }
    });

    return () => {
      window.removeEventListener('loft:sw-update-ready', onSwReady);
      window.removeEventListener('loft:open-updater', onOpenUpdater);
      window.removeEventListener('loft:escape', onEscape);
      unsubProgress?.();
    };
  }, [checkReleaseStatus, downloading, pathname, t]);

  function dismissModal() {
    if (modalMode === 'update') {
      try {
        localStorage.setItem(
          KEY_DISMISSED_AT,
          JSON.stringify({ version: remoteInfo.version, at: Date.now() })
        );
      } catch {
        /* ignore */
      }
    }
    setModalMode(null);
  }

  async function handleStartUpdate() {
    const targetVer = remoteInfo.version || SITE_VERSION;
    localStorage.setItem(KEY_PENDING_TARGET, targetVer);
    localStorage.setItem(KEY_INSTALLED_APP_VER, runtime.installedVersion);

    const { desktop, android } = getWindowBridges();
    const downloadUrl = resolveDownloadUrl(runtime, remoteInfo.downloads);

    // 1. PC Desktop (Electron)
    if (runtime.kind === 'desktop') {
      if (desktop?.downloadUpdate) {
        setDownloading(true);
        setDownloadPct(0);
        setStatusNotice(t('desktopDownloading'));
        const res = await desktop.downloadUpdate(downloadUrl);
        if (!res?.ok) {
          setDownloading(false);
          setDownloadPct(null);
          setStatusNotice(t('downloadFallbackNotice'));
          if (desktop.openExternal) {
            await desktop.openExternal(downloadUrl);
          } else {
            triggerAnchorDownload(downloadUrl);
          }
        }
        return;
      }
      // Older desktop shell without IPC downloadUpdate -> open direct installer download
      triggerAnchorDownload(downloadUrl);
      setStatusNotice(t('downloadFallbackNotice'));
      return;
    }

    // 2. Android Mobile / TV APK
    if (runtime.kind === 'android') {
      if (android?.openUpdateUrl) {
        android.openUpdateUrl(downloadUrl);
      } else {
        triggerAnchorDownload(downloadUrl);
      }
      setStatusNotice(t('androidDownloading'));
      return;
    }

    // 3. Installed PWA / Browser SW update
    setDownloading(true);
    setStatusNotice(t('pwaUpdating'));
    localStorage.setItem(KEY_INSTALLED_PWA_VER, targetVer);
    localStorage.setItem(KEY_JUST_UPDATED, targetVer);

    try {
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const reg = waitingSwReg || (await navigator.serviceWorker.getRegistration());
        if (reg?.waiting) {
          await new Promise<void>((resolve) => {
            let done = false;
            const onCtrl = () => {
              if (done) return;
              done = true;
              navigator.serviceWorker.removeEventListener('controllerchange', onCtrl);
              resolve();
            };
            navigator.serviceWorker.addEventListener('controllerchange', onCtrl);
            reg.waiting?.postMessage({ type: 'SKIP_WAITING' });
            setTimeout(() => {
              if (!done) {
                done = true;
                navigator.serviceWorker.removeEventListener('controllerchange', onCtrl);
                resolve();
              }
            }, 1500);
          });
        } else if (reg) {
          await reg.update().catch(() => {});
        }
      }
    } catch {
      /* proceed with clean reload */
    }
    window.location.reload();
  }

  function triggerAnchorDownload(url: string) {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  if (!modalMode) return null;

  const targetVer = remoteInfo.version || SITE_VERSION;
  const displayUrl = resolveDownloadUrl(runtime, remoteInfo.downloads);
  const platformLabel =
    runtime.kind === 'desktop'
      ? runtime.platform === 'win32'
        ? 'Windows Desktop'
        : runtime.platform === 'darwin'
          ? 'macOS Desktop'
          : 'Linux Desktop'
      : runtime.kind === 'android'
        ? runtime.isTv
          ? 'Android TV APK'
          : 'Android APK'
        : runtime.kind === 'pwa'
          ? 'App PWA'
          : 'Web';

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={
        modalMode === 'update'
          ? t('updateAvailableTitle')
          : modalMode === 'changelog'
            ? t('postUpdateTitle', { v: targetVer })
            : t('upToDateTitle')
      }
    >
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-line/25 bg-surface text-text shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-line/15 bg-raised/50 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-hi">
              {modalMode === 'update' ? (
                <Download className="h-5 w-5" aria-hidden="true" />
              ) : modalMode === 'changelog' ? (
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="truncate font-display text-base font-bold text-text">
                {modalMode === 'update'
                  ? t('updateAvailableTitle')
                  : modalMode === 'changelog'
                    ? t('postUpdateTitle', { v: targetVer })
                    : t('upToDateTitle')}
              </h2>
              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                <span>{platformLabel}</span>
                <span aria-hidden="true">·</span>
                {modalMode === 'update' ? (
                  <span className="tabular-nums">
                    v{runtime.installedVersion} → v{targetVer}
                  </span>
                ) : (
                  <span className="tabular-nums">v{runtime.installedVersion}</span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={dismissModal}
            aria-label={t('close')}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface text-muted transition-colors hover:bg-card hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <p className="text-sm leading-relaxed text-text/90">
            {modalMode === 'update'
              ? t('updateAvailableDesc')
              : modalMode === 'changelog'
                ? t('postUpdateDesc')
                : t('upToDateDesc', { v: targetVer })}
          </p>

          {/* Desktop / Download Progress Bar */}
          {downloading && (
            <div className="space-y-2 rounded-xl border border-accent-hi/25 bg-raised/50 p-3.5">
              <div className="flex items-center justify-between text-xs font-semibold text-text">
                <span>{statusNotice || t('downloading')}</span>
                {downloadPct !== null && <span className="font-mono tabular-nums text-accent-hi">{downloadPct}%</span>}
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
                <div
                  className="h-full bg-accent-hi transition-all duration-200"
                  style={{ width: `${Math.max(8, downloadPct ?? 35)}%` }}
                />
              </div>
            </div>
          )}

          {!downloading && statusNotice && (
            <div className="rounded-xl border border-accent-hi/25 bg-accent/10 px-4 py-3 text-xs leading-relaxed text-text">
              {statusNotice}
            </div>
          )}

          {/* SFW Fixed & Changed List (strictly clean — zero +18 references) */}
          <div className="space-y-2.5">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
              <Wrench className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
              <span>{t('whatsChangedHeading')}</span>
            </h3>
            <ul className="divide-y divide-line/15 rounded-xl border border-line/15 bg-raised/35">
              {APP_RELEASE_NOTE_KEYS.map((key) => (
                <li key={key} className="px-4 py-3 text-xs leading-relaxed">
                  <p className="font-semibold text-text">{t(`notes.${key}Title`)}</p>
                  <p className="mt-0.5 text-muted">{t(`notes.${key}Desc`)}</p>
                </li>
              ))}
            </ul>
          </div>

          {runtime.kind === 'android' && modalMode === 'update' && (
            <div className="flex items-start gap-2.5 rounded-xl border border-line/15 bg-raised/30 px-4 py-3 text-xs text-muted">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent-hi" aria-hidden="true" />
              <p className="leading-relaxed">{t('androidDataSafeNote')}</p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line/15 bg-raised/40 px-5 py-3.5">
          {modalMode === 'update' ? (
            <>
              <button
                type="button"
                onClick={dismissModal}
                className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-line/20 bg-surface px-4 py-2 text-xs font-semibold text-text transition-colors hover:bg-card whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
              >
                {t('laterBtn')}
              </button>
              {runtime.kind !== 'pwa' && (
                <a
                  href={displayUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-line/20 bg-surface px-4 py-2 text-xs font-semibold text-muted transition-colors hover:text-text whitespace-nowrap shrink-0"
                >
                  <span>{t('openReleasesBtn')}</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
              <button
                type="button"
                disabled={downloading}
                onClick={() => void handleStartUpdate()}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2 text-xs font-bold text-white transition-colors hover:bg-accent-hi disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
              >
                {downloading ? (
                  <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{downloading ? t('updatingBtn') : t('updateNowBtn')}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={checking}
              onClick={dismissModal}
              className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-accent px-5 py-2 text-xs font-bold text-white transition-colors hover:bg-accent-hi whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
            >
              {t('gotItBtn')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
