'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  X
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import {
  CHANGELOG_ITEMS,
  MAINTENANCE_SECTIONS,
  type MaintenanceSection,
  SITE_VERSION,
  getActiveMaintenanceSections,
  getPreviewMaintenanceSections,
  routeMatchesSection
} from '@/lib/site-status';

interface HealthService {
  id: 'anilist' | 'hls' | 'subtitles' | 'manga' | 'aniskip' | 'oauth';
  status: 'ok' | 'degraded' | 'down';
  latencyMs: number;
  detail?: string;
}

interface HealthResponse {
  ok: boolean;
  degraded: boolean;
  version: string;
  checkedAt: string;
  totalLatencyMs: number;
  maintenanceSections: MaintenanceSection[];
  services: HealthService[];
}

export function openLoftGuardian() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('loft:open-guardian'));
  }
}

export function GuardianTrigger({
  variant = 'footer',
  label
}: {
  variant?: 'footer' | 'button';
  label?: string;
}) {
  const t = useTranslations('guardian');
  const text = label || t('openHelper');

  if (variant === 'button') {
    return (
      <button
        type="button"
        onClick={openLoftGuardian}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-accent-hi/35 bg-accent/15 px-3.5 py-2 text-xs font-bold text-accent-hi transition-colors hover:bg-accent hover:text-white"
      >
        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        <span>{text}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={openLoftGuardian}
      className="inline-flex items-center gap-1 transition-colors hover:text-accent-hi"
    >
      <Activity className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
      <span>{text}</span>
    </button>
  );
}

export function MaintenanceBanner() {
  const t = useTranslations('guardian');
  const pathname = usePathname();
  const [sections, setSections] = useState<MaintenanceSection[]>([]);
  const [outageDetected, setOutageDetected] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const syncSections = useCallback(() => {
    setSections(getActiveMaintenanceSections());
  }, []);

  useEffect(() => {
    syncSections();
    try {
      if (window.sessionStorage.getItem('loft_maint_dismissed') === '1') {
        setDismissed(true);
      }
      const cachedRaw = window.sessionStorage.getItem('loft_health_cache_v1');
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as { ts?: number; ok?: boolean };
        if (cached.ts && Date.now() - cached.ts < 5 * 60 * 1000) {
          setOutageDetected(cached.ok === false);
          return;
        }
      }
    } catch {
      /* ignore session errors */
    }

    fetch('/api/v1/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: HealthResponse | null) => {
        if (!d) return;
        setOutageDetected(!d.ok);
        try {
          window.sessionStorage.setItem(
            'loft_health_cache_v1',
            JSON.stringify({ ts: Date.now(), ok: d.ok })
          );
        } catch {
          /* ignore */
        }
      })
      .catch(() => {});
  }, [syncSections]);

  useEffect(() => {
    window.addEventListener('loft:maintenance-updated', syncSections);
    window.addEventListener('storage', syncSections);
    return () => {
      window.removeEventListener('loft:maintenance-updated', syncSections);
      window.removeEventListener('storage', syncSections);
    };
  }, [syncSections]);

  if (dismissed) return null;
  if (sections.length === 0 && !outageDetected) return null;
  if (pathname.startsWith('/watch')) return null;

  const isCurrentMaintenance = sections.some((s) => routeMatchesSection(pathname, s));
  const sectionLabels = sections.map((s) => t(`sections.${s}`)).join(', ');

  return (
    <div
      role="status"
      className={`border-b px-4 py-2 text-xs backdrop-blur-md ${
        isCurrentMaintenance || outageDetected
          ? 'border-amber-500/35 bg-amber-500/15 text-text'
          : 'border-sky-500/25 bg-sky-500/10 text-text'
      }`}
    >
      <div className="wrap flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <AlertTriangle
            className={`h-4 w-4 shrink-0 ${isCurrentMaintenance || outageDetected ? 'text-amber-400' : 'text-sky-400'}`}
            aria-hidden="true"
          />
          <p className="truncate font-medium">
            {isCurrentMaintenance
              ? t('maintenanceActiveTab', { sections: sectionLabels })
              : outageDetected
                ? t('outageBanner')
                : t('maintenanceBanner', { sections: sectionLabels })}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={openLoftGuardian}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-accent px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-accent-hi"
          >
            <Activity className="h-3 w-3" aria-hidden="true" />
            <span>{t('openHelper')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDismissed(true);
              try {
                window.sessionStorage.setItem('loft_maint_dismissed', '1');
              } catch {
                /* ignore */
              }
            }}
            aria-label={t('close')}
            className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-text"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function LoftGuardianModal() {
  const locale = useLocale();
  const t = useTranslations('guardian');
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [previewSections, setPreviewSections] = useState<MaintenanceSection[]>([]);
  const [repairMsg, setRepairMsg] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);

  const runHealthCheck = useCallback(async () => {
    setChecking(true);
    try {
      const r = await fetch('/api/v1/health', { cache: 'no-store' });
      if (r.ok) {
        const data = (await r.json()) as HealthResponse;
        setHealth(data);
        try {
          window.sessionStorage.setItem(
            'loft_health_cache_v1',
            JSON.stringify({ ts: Date.now(), ok: data.ok })
          );
        } catch {
          /* ignore */
        }
      }
    } catch {
      /* ignore network failure */
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    function onOpen() {
      setOpen(true);
      setPreviewSections(getPreviewMaintenanceSections());
      runHealthCheck();
    }
    function onEscape() {
      setOpen(false);
    }
    window.addEventListener('loft:open-guardian', onOpen);
    window.addEventListener('loft:escape', onEscape);
    return () => {
      window.removeEventListener('loft:open-guardian', onOpen);
      window.removeEventListener('loft:escape', onEscape);
    };
  }, [runHealthCheck]);

  function togglePreviewSection(section: MaintenanceSection) {
    const next = previewSections.includes(section)
      ? previewSections.filter((s) => s !== section)
      : [...previewSections, section];
    setPreviewSections(next);
    try {
      window.localStorage.setItem('loft_maintenance_preview', JSON.stringify(next));
      window.sessionStorage.removeItem('loft_maint_dismissed');
      window.dispatchEvent(new CustomEvent('loft:maintenance-updated'));
    } catch {
      /* ignore */
    }
  }

  async function handleClearCaches() {
    try {
      if ('caches' in window) {
        const names = await window.caches.keys();
        await Promise.all(names.map((n) => window.caches.delete(n)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.update().catch(() => {})));
      }
      setRepairMsg(t('cacheRepairDone'));
      setTimeout(() => setRepairMsg(null), 3500);
    } catch {
      setRepairMsg(t('cacheRepairDone'));
    }
  }

  function handleResetPlayer() {
    try {
      window.localStorage.removeItem('loft_hls_endpoint');
      window.localStorage.removeItem('loft_player_engine');
      window.localStorage.setItem('loft_hls_preset', '1');
      window.localStorage.setItem('loft_sub_pos', 'bottom');
      setRepairMsg(t('playerResetDone'));
      setTimeout(() => setRepairMsg(null), 3500);
    } catch {
      /* ignore */
    }
  }

  async function handleCopyReport() {
    const report = {
      version: SITE_VERSION,
      locale,
      url: typeof window !== 'undefined' ? window.location.pathname : '',
      theme: typeof document !== 'undefined' ? document.documentElement.getAttribute('data-theme') : null,
      device: typeof document !== 'undefined' ? document.documentElement.getAttribute('data-device') : null,
      viewport: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : null,
      health,
      maintenancePreview: previewSections,
      generatedAt: new Date().toISOString()
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2500);
    } catch {
      /* ignore */
    }
  }

  if (!open) return null;

  const envValue = previewSections.length ? previewSections.join(',') : 'manga';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={t('title')}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line/25 bg-surface text-text shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-line/15 bg-raised/60 px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-hi">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate font-display text-base font-bold text-text">{t('title')}</h2>
              <p className="truncate text-xs text-muted">{t('subtitle')}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={checking}
              onClick={runHealthCheck}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-accent px-3 py-1 text-xs font-bold text-white transition-colors hover:bg-accent-hi disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{checking ? t('checking') : t('retest')}</span>
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t('close')}
              className="grid h-9 w-9 place-items-center rounded-xl bg-surface text-muted transition-colors hover:bg-card hover:text-text"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {/* Overall Status */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
              !health
                ? 'border-line/20 bg-raised/40 text-muted'
                : health.ok && !health.degraded
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
                  : health.ok
                    ? 'border-sky-500/35 bg-sky-500/10 text-sky-400'
                    : 'border-amber-500/40 bg-amber-500/15 text-amber-400'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {health?.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {!health
                  ? t('checking')
                  : health.ok && !health.degraded
                    ? t('allHealthy')
                    : health.ok
                      ? t('degradedNotice')
                      : t('outageBanner')}
              </span>
            </span>
            {health && (
              <span className="tabular-nums opacity-85">
                v{health.version} · {health.totalLatencyMs}ms
              </span>
            )}
          </div>

          {/* 6 Live Service Probes */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {(health?.services ?? []).map((svc) => (
              <div
                key={svc.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-line/15 bg-raised/45 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-text">{t(`services.${svc.id}`)}</p>
                  <p className="truncate text-[11px] text-muted">
                    {svc.detail || (svc.status === 'ok' ? 'OK' : svc.status)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-bold tabular-nums">
                  {svc.latencyMs > 0 && <span className="text-muted">{svc.latencyMs}ms</span>}
                  <span
                    className={`rounded-lg px-2 py-0.5 uppercase ${
                      svc.status === 'ok'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : svc.status === 'degraded'
                          ? 'bg-amber-500/15 text-amber-400'
                          : 'bg-red-500/15 text-red-400'
                    }`}
                  >
                    {svc.status === 'ok' ? 'ON' : svc.status}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* What's New & Working */}
          <div className="space-y-2 rounded-2xl border border-line/15 bg-raised/35 p-3.5">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-accent-hi">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('changelogTitle', { v: SITE_VERSION })}</span>
            </h3>
            <ul className="space-y-2">
              {CHANGELOG_ITEMS.map((item) => (
                <li key={item.id} className="text-xs leading-relaxed text-text/90">
                  <strong className="font-semibold text-text">{t(`changelog.${item.key}Title`)}:</strong>{' '}
                  <span className="text-muted">{t(`changelog.${item.key}Desc`)}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Per-Tab Maintenance Notice Controls */}
          <div className="space-y-2.5 rounded-2xl border border-line/15 bg-raised/35 p-3.5">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-text">{t('maintenanceTitle')}</h3>
              <p className="mt-0.5 text-[11px] text-muted">{t('maintenanceDesc')}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {MAINTENANCE_SECTIONS.map((sec) => {
                const active = previewSections.includes(sec);
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => togglePreviewSection(sec)}
                    className={`min-h-[32px] rounded-xl border px-2.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                        : 'border-line/20 bg-surface text-muted hover:text-text'
                    }`}
                  >
                    {t(`sections.${sec}`)}
                  </button>
                );
              })}
            </div>
            <p className="rounded-lg border border-line/15 bg-bg/60 px-2.5 py-1.5 font-mono text-[10.5px] text-muted">
              NEXT_PUBLIC_MAINTENANCE_SECTIONS={envValue}
            </p>
          </div>

          {/* 1-Click Self-Repair Tools */}
          <div className="space-y-2.5 rounded-2xl border border-line/15 bg-raised/35 p-3.5">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text">
              <Wrench className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
              <span>{t('repairTitle')}</span>
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleClearCaches}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-3 text-xs font-semibold text-text transition-colors hover:border-accent-hi/50 hover:bg-card"
              >
                <Trash2 className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                <span>{t('clearCaches')}</span>
              </button>
              <button
                type="button"
                onClick={handleResetPlayer}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-3 text-xs font-semibold text-text transition-colors hover:border-accent-hi/50 hover:bg-card"
              >
                <RefreshCw className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                <span>{t('resetPlayer')}</span>
              </button>
              <button
                type="button"
                onClick={handleCopyReport}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-accent px-3 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
              >
                {copiedReport ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copiedReport ? t('copiedReport') : t('copyReport')}</span>
              </button>
            </div>
            {repairMsg && (
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{repairMsg}</span>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
