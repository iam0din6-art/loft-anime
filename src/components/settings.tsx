'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FastForward,
  Gamepad2,
  Github,
  Globe,
  Heart,
  Keyboard,
  Leaf,
  Link2,
  Lock,
  Monitor,
  Palette,
  PlaySquare,
  Radio,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Snowflake,
  Sparkles,
  Sun,
  Trash2,
  Tv,
  Upload,
  X
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { FEATURED_LOCALES, localeNames, locales } from '@/i18n/config';
import { DEFAULT_SERVERS } from '@/lib/servers';
import { persistNsfwPreference, readNsfwPreferenceBrowser } from '@/lib/nsfw-cookie';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import { useAuth } from './auth-provider';
import {
  COMPANIONS,
  type CompanionId,
  KUBO_STYLES,
  type KuboStyle,
  NagisaChibi,
  getCompanionMeta,
  isValidCompanionId,
  isValidKuboStyle,
  resolveDefaultKuboStyle
} from './nagisa-chibi';
import { ShortcutsModal } from './shortcuts-modal';
import { SubtitleDemoStage } from './subtitle-demo-stage';
import { GuardianTrigger } from './loft-guardian';
import { PersonalStudioCard } from './personal-studio-card';
import { QrCodeBox } from './qr-code-box';
import { LeaderboardPanel } from './leaderboard-panel';
import type { Theme } from './theme-toggle';
import { SEASON_OPTIONS, type SeasonPref, applySeasonPref, getSavedSeasonPref, resolveSeason } from '@/lib/season';
import { HOLIDAY_OPTIONS, type HolidayPref, applyHolidayPref, getSavedHolidayPref } from '@/lib/holidays';
import { getReleasesConfig } from '@/lib/releases';
import { SITE_VERSION } from '@/lib/site-status';
import { triggerCheckForUpdates, triggerShowWhatsNew } from './app-updater';
import {
  SUB_COLOR_HEX,
  type AudioBoostLevel,
  type SubBgOpacity,
  type SubColor,
  type SubFont,
  type VideoFilterPreset
} from './hls-player';

type SettingsTab = 'appearance' | 'player' | 'accounts' | 'apps';

function Card({ title, Icon, children }: { title: string; Icon: typeof Palette; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-text/[0.08] bg-surface/65 p-5">
      <h2 className="mb-4 flex items-center gap-2 font-display text-sm font-semibold text-text">
        <Icon className="h-4 w-4 text-accent-hi" aria-hidden="true" />
        {title}
      </h2>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}

const THEME_OPTIONS: { id: Theme; bg: string; accent: string }[] = [
  { id: 'dark', bg: '#050b14', accent: '#0193e9' },
  { id: 'cafe', bg: '#120c0a', accent: '#f5b660' },
  { id: 'anilili', bg: '#07080f', accent: '#6366f1' },
  { id: 'animeflix', bg: '#09090c', accent: '#e50914' },
  { id: 'oled', bg: '#000000', accent: '#38cbf8' },
  { id: 'sakura', bg: '#0d0914', accent: '#e11d74' },
  { id: 'emerald', bg: '#050d0b', accent: '#10b981' },
  { id: 'sunset', bg: '#0f090d', accent: '#ea580c' },
  { id: 'midnight', bg: '#060914', accent: '#2563eb' },
  { id: 'crimson', bg: '#0e0609', accent: '#e11d48' },
  { id: 'light', bg: '#f5f7fb', accent: '#4f46e5' }
];

const QUALITY_OPTIONS = ['highest', 'auto', '1080p', '720p'];
const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

export function Settings() {
  const locale = useLocale();
  const t = useTranslations('settings');
  const tg = useTranslations('guardian');
  const tp = useTranslations('player');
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
    discordUser,
    discordCallbackUrl,
    discordAuthLoading,
    discordAuthError,
    loginWithDiscord,
    logoutDiscord,
    rpcEnabled,
    rpcShowBrowsing,
    rpcSyncKey,
    presence,
    setRpcEnabled,
    setRpcShowBrowsing,
    regenerateRpcSyncKey,
    favs,
    continueMap,
    importLibrary,
    clearLibrary
  } = useAuth();

  const [tab, setTab] = useState<SettingsTab>('appearance');
  const [theme, setTheme] = useState<Theme>('dark');
  const [seasonPref, setSeasonPref] = useState<SeasonPref>('auto');
  const [holidayPref, setHolidayPref] = useState<HolidayPref>('auto');
  const [device, setDevice] = useState<'pc' | 'tv' | 'mobile'>('pc');
  const [companionId, setCompanionId] = useState<CompanionId>('nagisa');
  const [kuboStyle, setKuboStyle] = useState<KuboStyle>(() => resolveDefaultKuboStyle(resolveSeason('auto')));
  const [nsfw, setNsfw] = useState(false);
  const [privacyHome, setPrivacyHome] = useState(false);

  // Player & HLS preferences
  const [playerEngine, setPlayerEngine] = useState<'embed' | 'hls'>('hls');
  const [defaultServer, setDefaultServer] = useState(DEFAULT_SERVERS[0].id);
  const [defaultAudio, setDefaultAudio] = useState<'sub' | 'dub'>('sub');
  const [prefDubLang, setPrefDubLang] = useState('auto');
  const [subSize, setSubSize] = useState<'sm' | 'md' | 'lg' | 'xl'>('md');
  const [subColor, setSubColor] = useState<SubColor>('white');
  const [subFont, setSubFont] = useState<SubFont>('sans');
  const [subBgOpacity, setSubBgOpacity] = useState<SubBgOpacity>('auto');
  const [videoFilter, setVideoFilter] = useState<VideoFilterPreset>('normal');
  const [audioBoost, setAudioBoost] = useState<AudioBoostLevel>(1);
  const [nightMode, setNightMode] = useState(false);
  const [hlsQuality, setHlsQuality] = useState('highest');
  const [hlsSpeed, setHlsSpeed] = useState(1);
  const [aniSkipMode, setAniSkipMode] = useState<'off' | 'button' | 'auto'>('button');
  const [hlsEndpoint, setHlsEndpoint] = useState('');
  const [hentaiEndpoint, setHentaiEndpoint] = useState('');
  const [autoSwitch, setAutoSwitch] = useState(true);
  const [autoNext, setAutoNext] = useState(true);
  const [autoSyncSubs, setAutoSyncSubs] = useState(true);
  const [showSigns, setShowSigns] = useState(false);
  const [autoSyncDub, setAutoSyncDub] = useState(true);
  const [spoilerShield, setSpoilerShield] = useState(false);
  const [watchPartyEnabled, setWatchPartyEnabled] = useState(true);
  const [notifyStatus, setNotifyStatus] = useState<'default' | 'granted' | 'denied' | 'unsupported'>('default');

  const [clientInput, setClientInput] = useState('');
  const [anilistError, setAnilistError] = useState(false);
  const [cleared, setCleared] = useState(false);
  const [cacheCleared, setCacheCleared] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showTrackers, setShowTrackers] = useState(false);
  const [showParentalModal, setShowParentalModal] = useState(false);
  const parentalTapRef = useRef<{ count: number; lastAt: number }>({ count: 0, lastAt: 0 });
  const [copiedRpc, setCopiedRpc] = useState(false);
  const [copiedRpcKey, setCopiedRpcKey] = useState(false);
  const [syncCodeInput, setSyncCodeInput] = useState('');
  const [copiedSync, setCopiedSync] = useState(false);
  const [copiedApi, setCopiedApi] = useState(false);
  const [copiedHentaiApi, setCopiedHentaiApi] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [version, setVersion] = useState('');
  const [originUrl, setOriginUrl] = useState('');
  const [extTrackers, setExtTrackers] = useState<
    Partial<Record<'mal' | 'kitsu' | 'simkl', { username: string; count: number; syncedAt: number }>>
  >({});
  const [trackerInputs, setTrackerInputs] = useState({ mal: '', kitsu: '', simkl: '', simklToken: '' });
  const [trackerBusy, setTrackerBusy] = useState<'mal' | 'kitsu' | 'simkl' | null>(null);
  const [trackerFeedback, setTrackerFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const savedTheme = localStorage.getItem('loft_theme') as Theme | null;
    setTheme(
      savedTheme && THEME_OPTIONS.some((x) => x.id === savedTheme) ? savedTheme : 'dark'
    );
    setSeasonPref(getSavedSeasonPref());
    setHolidayPref(getSavedHolidayPref());
    const dev = localStorage.getItem('loft_device');
    setDevice(dev === 'tv' || dev === 'mobile' ? dev : 'pc');
    const comp = localStorage.getItem('loft_companion');
    if (isValidCompanionId(comp)) setCompanionId(comp);
    const ys = localStorage.getItem('loft_kubo_style') || localStorage.getItem('loft_yuki_style');
    if (isValidKuboStyle(ys)) {
      setKuboStyle(ys);
    } else {
      setKuboStyle(resolveDefaultKuboStyle(resolveSeason(getSavedSeasonPref())));
    }
    setNsfw(readNsfwPreferenceBrowser());
    setPrivacyHome(localStorage.getItem('loft_privacy_home') === '1');

    const eng = localStorage.getItem('loft_player_engine');
    setPlayerEngine(eng === 'embed' ? 'embed' : 'hls');
    const srv = localStorage.getItem('loft_default_server');
    setDefaultServer(srv && DEFAULT_SERVERS.some((s) => s.id === srv) ? srv : DEFAULT_SERVERS[0].id);
    setDefaultAudio(localStorage.getItem('loft_audio') === 'dub' ? 'dub' : 'sub');
    setPrefDubLang(localStorage.getItem('loft_pref_dub_lang') || 'auto');
    const savedSubSz = localStorage.getItem('loft_sub_size');
    setSubSize(savedSubSz === 'sm' || savedSubSz === 'lg' || savedSubSz === 'xl' ? savedSubSz : 'md');
    const savedSubClr = localStorage.getItem('loft_sub_color');
    if (savedSubClr === 'white' || savedSubClr === 'yellow' || savedSubClr === 'cyan') setSubColor(savedSubClr);
    const savedSubFnt = localStorage.getItem('loft_sub_font');
    if (savedSubFnt === 'sans' || savedSubFnt === 'rounded' || savedSubFnt === 'serif' || savedSubFnt === 'mono') {
      setSubFont(savedSubFnt);
    }
    const savedSubBg = localStorage.getItem('loft_sub_bg');
    if (savedSubBg === 'auto' || savedSubBg === '0' || savedSubBg === '45' || savedSubBg === '75' || savedSubBg === '95') {
      setSubBgOpacity(savedSubBg);
    }
    const savedFlt = localStorage.getItem('loft_video_filter');
    if (savedFlt === 'normal' || savedFlt === 'vivid' || savedFlt === 'warm' || savedFlt === 'bright' || savedFlt === 'sharp') {
      setVideoFilter(savedFlt);
    }
    const savedBst = Number(localStorage.getItem('loft_audio_boost'));
    if (savedBst === 1 || savedBst === 1.25 || savedBst === 1.5) setAudioBoost(savedBst);
    setNightMode(localStorage.getItem('loft_audio_night') === '1');
    const savedQ = localStorage.getItem('loft_hls_quality') || 'highest';
    const normalizedQ = savedQ === '480p' || savedQ === '360p' ? '720p' : savedQ;
    setHlsQuality(normalizedQ);
    if (normalizedQ !== savedQ) localStorage.setItem('loft_hls_quality', normalizedQ);
    const spd = Number(localStorage.getItem('loft_hls_speed'));
    setHlsSpeed(spd >= 0.5 && spd <= 2 ? spd : 1);
    const skip = localStorage.getItem('loft_aniskip');
    setAniSkipMode(skip === 'off' || skip === 'auto' ? skip : 'button');
    setHlsEndpoint(localStorage.getItem('loft_hls_api') || '');
    setHentaiEndpoint(localStorage.getItem('loft_hentai_api') || '');
    setAutoSwitch(localStorage.getItem('loft_auto_switch') !== '0');
    setAutoNext(localStorage.getItem('loft_autonext') !== '0');
    setAutoSyncSubs(localStorage.getItem('loft_auto_sync_subs') !== '0');
    setShowSigns(localStorage.getItem('loft_sub_signs') === '1');
    setAutoSyncDub(localStorage.getItem('loft_auto_sync_dub') !== '0');
    setSpoilerShield(localStorage.getItem('loft_spoiler_shield') === '1');
    setWatchPartyEnabled(localStorage.getItem('loft_watch_party_enabled') !== '0');
    try {
      const rawExt = localStorage.getItem('loft_external_trackers');
      if (rawExt) {
        const parsed = JSON.parse(rawExt) as Partial<
          Record<'mal' | 'kitsu' | 'simkl', { username: string; count: number; syncedAt: number }>
        >;
        if (parsed && typeof parsed === 'object') {
          setExtTrackers(parsed);
          setTrackerInputs((prev) => ({
            ...prev,
            mal: parsed.mal?.username || '',
            kitsu: parsed.kitsu?.username || '',
            simkl: parsed.simkl?.username || ''
          }));
        }
      }
    } catch {
      /* ignore */
    }
    if (typeof Notification === 'undefined') {
      setNotifyStatus('unsupported');
    } else if (Notification.permission === 'granted' && localStorage.getItem('loft_notify_releases') === '1') {
      setNotifyStatus('granted');
    } else if (Notification.permission === 'denied') {
      setNotifyStatus('denied');
    } else {
      setNotifyStatus('default');
    }

    setClientInput(clientId);
    setVersion(SITE_VERSION);
    setOriginUrl(window.location.origin);
  }, [clientId]);

  async function enableEpisodeNotifications() {
    if (typeof Notification === 'undefined') {
      setNotifyStatus('unsupported');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        localStorage.setItem('loft_notify_releases', '1');
        setNotifyStatus('granted');
      } else {
        setNotifyStatus('denied');
      }
    } catch {
      setNotifyStatus('denied');
    }
  }

  function exportBackup() {
    const localData: Record<string, string> = {};
    const skipKeyRe = /(token|auth|secret|sync_key|rpc_key|api_key|cache|temp)/i;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith('loft_') || skipKeyRe.test(key)) continue;
        const val = localStorage.getItem(key);
        if (typeof val === 'string' && val.length <= 200_000) {
          localData[key] = val;
        }
      }
    } catch {
      // ignore storage access issues
    }
    const payload = {
      app: 'AnimeLoft',
      version: 2,
      exportedAt: new Date().toISOString(),
      favs,
      continueWatching: continueMap,
      localData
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
        if (
          !parsed ||
          typeof parsed !== 'object' ||
          (!Array.isArray(parsed.favs) && !parsed.continueWatching && !parsed.localData)
        ) {
          throw new Error('Invalid');
        }
        let count = 0;
        if (Array.isArray(parsed.favs) || parsed.continueWatching) {
          count += importLibrary(parsed);
        }
        if (parsed.localData && typeof parsed.localData === 'object') {
          const skipKeyRe = /(token|auth|secret|sync_key|rpc_key|api_key|cache|temp)/i;
          for (const [key, val] of Object.entries(parsed.localData as Record<string, unknown>)) {
            if (!key.startsWith('loft_') || skipKeyRe.test(key) || typeof val !== 'string') continue;
            try {
              localStorage.setItem(key, val);
              count += 1;
            } catch {
              // skip quota errors
            }
          }
        }
        setBackupNotice({ kind: 'ok', text: t('imported', { n: count }) });
      } catch {
        setBackupNotice({ kind: 'err', text: t('importError') });
      }
      setTimeout(() => setBackupNotice(null), 4000);
    };
    reader.readAsText(file);
  }

  const syncCodeValue = useMemo(() => {
    try {
      const compactContinue: Record<string, unknown> = {};
      const entries = Object.entries(continueMap || {}).slice(0, 40);
      for (const [k, v] of entries) compactContinue[k] = v;
      const payload = JSON.stringify({
        favs: favs.slice(0, 30),
        continueWatching: compactContinue
      });
      return btoa(unescape(encodeURIComponent(payload)));
    } catch {
      return '';
    }
  }, [favs, continueMap]);

  async function copySyncCode() {
    try {
      const payload = JSON.stringify({
        favs: favs.slice(0, 100),
        continueWatching: continueMap
      });
      const code = btoa(unescape(encodeURIComponent(payload)));
      await navigator.clipboard.writeText(code);
      setCopiedSync(true);
      setTimeout(() => setCopiedSync(false), 2500);
    } catch {
      /* ignore */
    }
  }

  function applySyncCode() {
    const raw = syncCodeInput.trim();
    if (!raw) return;
    try {
      const decoded = decodeURIComponent(escape(atob(raw)));
      const parsed = JSON.parse(decoded);
      if (!parsed || typeof parsed !== 'object' || (!Array.isArray(parsed.favs) && !parsed.continueWatching)) {
        throw new Error('Invalid');
      }
      const count = importLibrary(parsed);
      setSyncCodeInput('');
      setBackupNotice({ kind: 'ok', text: t('imported', { n: count }) });
    } catch {
      setBackupNotice({ kind: 'err', text: t('importError') });
    }
    setTimeout(() => setBackupNotice(null), 4000);
  }

  function applyTheme(next: Theme) {
    setTheme(next);
    localStorage.setItem('loft_theme', next);
    document.documentElement.setAttribute('data-theme', next);
  }

  async function setNsfwCookie(next: boolean) {
    setNsfw(next);
    setShowParentalModal(false);
    await persistNsfwPreference(next);
    try {
      if ('caches' in window) {
        const names = await caches.keys();
        for (const name of names) {
          const cache = await caches.open(name);
          const keys = await cache.keys();
          await Promise.all(
            keys
              .filter((req) => !req.url.includes('/_next/static/') && !req.url.includes('/assets/'))
              .map((req) => cache.delete(req))
          );
        }
      }
    } catch {
      /* ignore CacheStorage errors */
    }
    router.refresh();
  }

  function handleVersionFooterTap() {
    const now = Date.now();
    const prev = parentalTapRef.current;
    const count = now - prev.lastAt < 2500 ? prev.count + 1 : 1;
    parentalTapRef.current = { count, lastAt: now };
    if (count >= 5) {
      parentalTapRef.current = { count: 0, lastAt: 0 };
      setShowParentalModal(true);
    }
  }

  function togglePrivacyHome() {
    const next = !privacyHome;
    setPrivacyHome(next);
    localStorage.setItem('loft_privacy_home', next ? '1' : '0');
    window.dispatchEvent(new CustomEvent('loft:privacy-changed'));
  }

  async function clearAppCache() {
    try {
      if ('caches' in window) {
        const names = await caches.keys();
        await Promise.all(names.map((n) => caches.delete(n)));
      }
    } catch {
      // ignore CacheStorage errors
    }
    setCacheCleared(true);
    setTimeout(() => setCacheCleared(false), 3000);
    router.refresh();
  }

  async function copyPresenceText() {
    const text =
      presence.mode === 'watching'
        ? `Anime Loft — ${presence.details} (${presence.state})`
        : `${presence.details} — ${presence.state || tDc('presence.browsingHome')}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedRpc(true);
      setTimeout(() => setCopiedRpc(false), 2500);
    } catch {
      /* ignore */
    }
  }

  async function copyRpcSyncKey() {
    if (!rpcSyncKey) return;
    try {
      await navigator.clipboard.writeText(rpcSyncKey);
      setCopiedRpcKey(true);
      setTimeout(() => setCopiedRpcKey(false), 2500);
    } catch {
      /* ignore */
    }
  }

  function downloadDiscordRpcBridge() {
    const base = (originUrl || (typeof window !== 'undefined' ? window.location.origin : '') || 'http://localhost:3000').replace(/\/+$/, '');
    const key = rpcSyncKey || 'loft_default_key';
    const script = `#!/usr/bin/env node
// Anime Loft — Standalone Discord Rich Presence IPC Bridge (zero npm dependencies)
// Run: node animeloft-discord-rpc.mjs
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const BASE_URL = ${JSON.stringify(base)};
const SYNC_KEY = ${JSON.stringify(key)};
const CLIENT_ID = process.env.DISCORD_RPC_CLIENT_ID || '1241094127893024829';
const POLL_MS = 4000;

let sock = null;
let ready = false;
let lastSig = '';

function getIpcPaths() {
  if (process.platform === 'win32') {
    return Array.from({ length: 10 }, (_, i) => '\\\\\\\\.\\\\pipe\\\\discord-ipc-' + i);
  }
  const baseDir = process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || process.env.TMP || '/tmp';
  const out = [];
  for (let i = 0; i < 10; i++) {
    out.push(path.join(baseDir, 'discord-ipc-' + i));
    out.push('/tmp/discord-ipc-' + i);
  }
  return out;
}

function sendFrame(op, payload) {
  if (!sock || sock.destroyed) return;
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  const head = Buffer.alloc(8);
  head.writeInt32LE(op, 0);
  head.writeInt32LE(body.length, 4);
  sock.write(Buffer.concat([head, body]));
}

function connectIpc() {
  const candidates = getIpcPaths();
  let idx = 0;
  function tryNext() {
    if (idx >= candidates.length) {
      setTimeout(connectIpc, 6000);
      return;
    }
    const target = candidates[idx++];
    const client = net.createConnection(target);
    client.once('connect', () => {
      sock = client;
      sendFrame(0, { v: 1, client_id: CLIENT_ID });
    });
    client.on('data', (chunk) => {
      if (!ready && chunk.length >= 8) {
        ready = true;
        console.log('[Anime Loft RPC] Connected to Discord IPC:', target);
        lastSig = '';
      }
    });
    client.once('error', () => {
      client.destroy();
      tryNext();
    });
    client.once('close', () => {
      if (sock === client) {
        sock = null;
        ready = false;
        setTimeout(connectIpc, 4000);
      }
    });
  }
  tryNext();
}

async function pollRelay() {
  if (!ready || !sock) return;
  try {
    const res = await fetch(BASE_URL + '/api/v1/presence?key=' + encodeURIComponent(SYNC_KEY));
    if (!res.ok) return;
    const data = await res.json();
    const act = data && data.active ? data.activity : null;
    const sig = act ? [act.mode, act.details, act.state, act.startedAt].join('|') : 'idle';
    if (sig === lastSig) return;
    lastSig = sig;

    const activity = act
      ? {
          details: String(act.details || 'Anime Loft').slice(0, 128),
          state: String(act.state || '').slice(0, 128) || (act.mode === 'reading' ? 'Reading Manga' : 'Watching Anime'),
          timestamps: act.startedAt ? { start: Math.floor(Number(act.startedAt) / 1000) } : undefined,
          assets: {
            large_image: act.cover || 'animeloft',
            large_text: act.mode === 'reading' ? 'Anime Loft Reader' : 'Anime Loft Player'
          },
          buttons: act.url ? [{ label: 'Open in Anime Loft', url: String(act.url).slice(0, 256) }] : undefined
        }
      : null;

    sendFrame(1, {
      cmd: 'SET_ACTIVITY',
      args: { pid: process.pid, activity },
      nonce: randomUUID()
    });
  } catch {
    // transient network hiccup
  }
}

console.log('[Anime Loft RPC] Polling', BASE_URL, 'on', os.platform());
connectIpc();
setInterval(pollRelay, POLL_MS);
`;
    const blob = new Blob([script], { type: 'text/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'animeloft-discord-rpc.mjs';
    a.click();
    URL.revokeObjectURL(url);
  }

  function mergeSyncedTrackerEntries(
    provider: 'mal' | 'kitsu' | 'simkl',
    newEntries: Array<{
      provider: 'mal' | 'kitsu' | 'simkl';
      externalId: string;
      anilistId: number | null;
      malId: number | null;
      title: string;
      cover: string;
      status: 'CURRENT' | 'COMPLETED' | 'PLANNING' | 'PAUSED' | 'DROPPED';
      progress: number;
      totalEpisodes: number | null;
      score: number;
    }>
  ) {
    try {
      const raw = localStorage.getItem('loft_imported_tracker_entries');
      const existing = raw ? (JSON.parse(raw) as typeof newEntries) : [];
      const kept = Array.isArray(existing) ? existing.filter((e) => e.provider !== provider) : [];
      const merged = [...newEntries.slice(0, 120), ...kept].slice(0, 300);
      localStorage.setItem('loft_imported_tracker_entries', JSON.stringify(merged));
      window.dispatchEvent(new CustomEvent('loft:trackers-updated'));
    } catch {
      /* ignore */
    }
  }

  async function syncExternalTracker(provider: 'mal' | 'kitsu' | 'simkl') {
    const username = trackerInputs[provider].trim();
    const accessToken = provider === 'simkl' ? trackerInputs.simklToken.trim() : '';
    if (!username && !accessToken) {
      setTrackerFeedback({ kind: 'err', text: t('trackerSyncError') });
      return;
    }
    setTrackerBusy(provider);
    setTrackerFeedback(null);
    try {
      const res = await fetch('/api/v1/trackers/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, username, ...(accessToken ? { accessToken } : {}) })
      });
      const json = (await res.json()) as {
        ok?: boolean;
        profileName?: string;
        entries?: Array<{
          provider: 'mal' | 'kitsu' | 'simkl';
          externalId: string;
          anilistId: number | null;
          malId: number | null;
          title: string;
          cover: string;
          status: 'CURRENT' | 'COMPLETED' | 'PLANNING' | 'PAUSED' | 'DROPPED';
          progress: number;
          totalEpisodes: number | null;
          score: number;
        }>;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setTrackerFeedback({ kind: 'err', text: t('trackerSyncError') });
        return;
      }
      const list = Array.isArray(json.entries) ? json.entries : [];
      mergeSyncedTrackerEntries(provider, list);
      const nextTrackers = {
        ...extTrackers,
        [provider]: {
          username: json.profileName || username,
          count: list.length,
          syncedAt: Date.now()
        }
      };
      setExtTrackers(nextTrackers);
      localStorage.setItem('loft_external_trackers', JSON.stringify(nextTrackers));
      setTrackerFeedback({ kind: 'ok', text: t('trackerSyncedCount', { n: list.length }) });
    } catch {
      setTrackerFeedback({ kind: 'err', text: t('trackerSyncError') });
    } finally {
      setTrackerBusy(null);
    }
  }

  function disconnectExternalTracker(provider: 'mal' | 'kitsu' | 'simkl') {
    const next = { ...extTrackers };
    delete next[provider];
    setExtTrackers(next);
    try {
      localStorage.setItem('loft_external_trackers', JSON.stringify(next));
      const raw = localStorage.getItem('loft_imported_tracker_entries');
      const existing = raw ? (JSON.parse(raw) as Array<{ provider?: string }>) : [];
      if (Array.isArray(existing)) {
        localStorage.setItem(
          'loft_imported_tracker_entries',
          JSON.stringify(existing.filter((x) => x.provider !== provider))
        );
      }
      window.dispatchEvent(new CustomEvent('loft:trackers-updated'));
    } catch {
      /* ignore */
    }
  }

  function handleImportMalXml(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const doc = new DOMParser().parseFromString(text, 'application/xml');
        const nodes = Array.from(doc.getElementsByTagName('anime'));
        if (!nodes.length) throw new Error('EMPTY_XML');
        const mapSt = (s: string): 'CURRENT' | 'COMPLETED' | 'PLANNING' | 'PAUSED' | 'DROPPED' => {
          const low = s.toLowerCase();
          if (low.includes('watching') || low.includes('current')) return 'CURRENT';
          if (low.includes('completed')) return 'COMPLETED';
          if (low.includes('hold')) return 'PAUSED';
          if (low.includes('dropped')) return 'DROPPED';
          return 'PLANNING';
        };
        const entries = nodes.slice(0, 150).map((node, idx) => {
          const getVal = (tag: string) => node.getElementsByTagName(tag)[0]?.textContent?.trim() || '';
          const malId = Number(getVal('series_animedb_id')) || null;
          return {
            provider: 'mal' as const,
            externalId: String(malId || idx),
            anilistId: null,
            malId,
            title: getVal('series_title') || `MAL #${malId || idx}`,
            cover: '',
            status: mapSt(getVal('my_status')),
            progress: Number(getVal('my_watched_episodes')) || 0,
            totalEpisodes: Number(getVal('series_episodes')) || null,
            score: Number(getVal('my_score')) || 0
          };
        });
        mergeSyncedTrackerEntries('mal', entries);
        const nextTrackers = {
          ...extTrackers,
          mal: { username: extTrackers.mal?.username || 'XML Import', count: entries.length, syncedAt: Date.now() }
        };
        setExtTrackers(nextTrackers);
        localStorage.setItem('loft_external_trackers', JSON.stringify(nextTrackers));
        setTrackerFeedback({ kind: 'ok', text: t('trackerSyncedCount', { n: entries.length }) });
      } catch {
        setTrackerFeedback({ kind: 'err', text: t('trackerSyncError') });
      }
    };
    reader.readAsText(file);
  }

  const field =
    'min-h-[42px] w-full rounded-xl border border-line/20 bg-surface px-3 py-2 text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi';
  const selectField =
    'loft-select min-h-[42px] w-full cursor-pointer rounded-xl border border-line/20 bg-surface py-2 text-sm font-medium text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi';

  const switchCls =
    'relative h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full border border-line/25 bg-raised transition-colors checked:border-accent checked:bg-accent before:absolute before:left-0.5 before:top-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:shadow before:transition-transform checked:before:translate-x-4';

  const activeCompanionMeta = getCompanionMeta(companionId);

  const TABS: { id: SettingsTab; label: string; Icon: typeof Palette }[] = [
    { id: 'appearance', label: t('tabs.appearance'), Icon: Palette },
    { id: 'player', label: t('tabs.player'), Icon: PlaySquare },
    { id: 'accounts', label: t('tabs.accounts'), Icon: Cloud },
    { id: 'apps', label: t('tabs.apps'), Icon: Download }
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Anilili-style Settings Category Tabs + 24/7 Helper */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/15 pb-1.5">
        <div
          role="tablist"
          aria-label={t('appearance')}
          className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto"
        >
          {TABS.map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(id)}
                className={`relative inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                  active ? 'text-text' : 'text-muted hover:text-text'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-accent-hi' : ''}`} aria-hidden="true" />
                <span>{label}</span>
                {active && <span className="absolute inset-x-2 -bottom-1 h-0.5 rounded-full bg-accent-hi" />}
              </button>
            );
          })}
        </div>

        <GuardianTrigger variant="button" />
      </div>

      {tab === 'appearance' && (
        <div className="grid gap-4">
          <Card title={t('appearance')} Icon={Palette}>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {THEME_OPTIONS.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => applyTheme(th.id)}
                  className={`flex flex-col gap-2 rounded-xl border p-2.5 text-sm font-medium transition-colors ${
                    theme === th.id
                      ? 'border-accent-hi bg-raised/50 ring-1 ring-accent-hi'
                      : 'border-line/20 hover:bg-raised/30'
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

          <PersonalStudioCard />

          <Card title={t('seasonLabel')} Icon={Snowflake}>
            <p className="text-xs text-muted">{t('seasonDesc')}</p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {SEASON_OPTIONS.map((sp) => {
                const active = seasonPref === sp;
                const Icon =
                  sp === 'winter'
                    ? Snowflake
                    : sp === 'spring'
                      ? Sparkles
                      : sp === 'summer'
                        ? Sun
                        : sp === 'autumn'
                          ? Leaf
                          : Calendar;
                return (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => {
                      setSeasonPref(sp);
                      applySeasonPref(sp);
                    }}
                    className={`flex min-h-[54px] flex-col items-center justify-center gap-1.5 rounded-xl border p-2.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-accent-hi bg-raised/60 text-text ring-1 ring-accent-hi'
                        : 'border-line/20 bg-card/60 text-muted hover:bg-raised/35 hover:text-text'
                    }`}
                  >
                    <Icon className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                    <span>{t(`seasons.${sp}`)}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-2 flex flex-col gap-2 border-t border-text/[0.08] pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted">
                  {t('holidayLabel')}
                </span>
                <span className="text-[11px] text-muted">{t('holidayDesc')}</span>
              </div>
              <select
                value={holidayPref}
                aria-label={t('holidayLabel')}
                onChange={(e) => {
                  const next = e.target.value as HolidayPref;
                  setHolidayPref(next);
                  applyHolidayPref(next);
                }}
                className={selectField}
              >
                {HOLIDAY_OPTIONS.map((hp) => (
                  <option key={hp} value={hp} className="bg-surface text-text">
                    {t(`holidayOptions.${hp}`)}
                  </option>
                ))}
              </select>
            </div>
          </Card>

          <Card title={t('language')} Icon={Globe}>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {FEATURED_LOCALES.map((loc) => {
                const active = locale === loc.code;
                return (
                  <button
                    key={loc.code}
                    type="button"
                    onClick={() => router.push(pathname, { locale: loc.code })}
                    className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border px-3.5 py-2.5 text-start transition-colors ${
                      active
                        ? 'border-accent-hi bg-raised/70 text-text ring-1 ring-accent-hi'
                        : 'border-line/20 bg-card/70 text-text hover:border-accent-hi/40 hover:bg-raised/45'
                    }`}
                  >
                    <span className="font-display text-[13px] font-bold tracking-tight text-text">{loc.label}</span>
                    <span className="mt-0.5 text-[11px] font-medium text-muted">{loc.region}</span>
                  </button>
                );
              })}
            </div>
            <select
              value={locale}
              aria-label={t('language')}
              onChange={(e) => router.push(pathname, { locale: e.target.value })}
              className="loft-select min-h-[44px] w-full cursor-pointer rounded-xl border border-line/20 bg-card px-3.5 py-2 font-sans text-sm font-semibold text-text outline-none transition-colors hover:border-accent-hi/50 focus-visible:ring-2 focus-visible:ring-accent-hi"
            >
              {locales.map((l) => (
                <option key={l} value={l} className="bg-surface text-text">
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
                    device === id
                      ? 'border-accent-hi bg-raised/50 ring-1 ring-accent-hi'
                      : 'border-line/20 hover:bg-raised/30'
                  }`}
                >
                  <Icon className="h-5 w-5 text-accent-hi" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </Card>

          <Card title={t('yukiStyleLabel', { name: activeCompanionMeta.name })} Icon={Sparkles}>
            {/* Multi-Companion Character Selector */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {COMPANIONS.map((c) => {
                const selected = companionId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCompanionId(c.id);
                      localStorage.setItem('loft_companion', c.id);
                      window.dispatchEvent(new CustomEvent('loft:companion', { detail: c.id }));
                    }}
                    className={`flex flex-col items-center gap-2 overflow-visible rounded-xl border px-2.5 pb-2.5 pt-5 transition-colors ${
                      selected
                        ? 'border-accent-hi bg-raised/70 ring-1 ring-accent-hi'
                        : 'border-line/20 bg-raised/25 hover:bg-raised/50'
                    }`}
                  >
                    <NagisaChibi companion={c.id} accessory={selected ? kuboStyle : 'classic'} size="sm" />
                    <span className="text-xs font-bold text-text">{c.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-2 flex flex-col items-center gap-4 border-t border-line/15 pt-4 sm:flex-row sm:items-start">
              <div className="flex min-w-[140px] shrink-0 flex-col items-center overflow-visible rounded-2xl border border-accent-hi/20 bg-gradient-to-b from-accent/10 via-surface/90 to-raised/60 px-6 pb-3.5 pt-7 shadow-inner">
                <NagisaChibi companion={companionId} accessory={kuboStyle} size="xl" className="drop-shadow" />
                <span className="mt-2.5 text-xs font-bold tracking-tight text-accent-hi">{activeCompanionMeta.name}</span>
              </div>
              <div className="grid w-full flex-1 grid-cols-2 gap-2 sm:grid-cols-3">
                {KUBO_STYLES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setKuboStyle(st);
                      localStorage.setItem('loft_kubo_style', st);
                      localStorage.setItem('loft_yuki_style', st);
                      window.dispatchEvent(new CustomEvent('loft:kubo-style', { detail: st }));
                    }}
                    className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      kuboStyle === st
                        ? 'border-accent-hi bg-raised/60 text-text ring-1 ring-accent-hi'
                        : 'border-line/20 text-muted hover:bg-raised/30 hover:text-text'
                    }`}
                  >
                    {t(`yukiStyles.${st}`)}
                  </button>
                ))}
              </div>
            </div>
          </Card>

          <Card title={t('content')} Icon={Lock}>
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="text-sm">
                {t('privacyMode')}
                <span className="block text-xs text-muted">{t('privacyModeSub')}</span>
              </span>
              <input type="checkbox" checked={privacyHome} onChange={togglePrivacyHome} className={switchCls} />
            </label>
          </Card>
        </div>
      )}

      {tab === 'player' && (
        <div className="grid gap-4">
          <SubtitleDemoStage compact />

          <Card title={t('playerEngine')} Icon={PlaySquare}>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'embed', label: t('engineEmbed'), sub: t('engineEmbedSub') },
                  { id: 'hls', label: t('engineHls'), sub: t('engineHlsSub') }
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setPlayerEngine(opt.id);
                    localStorage.setItem('loft_player_engine', opt.id);
                  }}
                  className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-start transition-colors ${
                    playerEngine === opt.id
                      ? 'border-accent-hi bg-raised/50 ring-1 ring-accent-hi'
                      : 'border-line/20 hover:bg-raised/30'
                  }`}
                >
                  <span className="text-sm font-semibold">{opt.label}</span>
                  <span className="text-xs text-muted">{opt.sub}</span>
                </button>
              ))}
            </div>

            <div className="grid gap-3 pt-1 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-sm">
                <span>{t('defaultQuality')}</span>
                <select
                  value={hlsQuality}
                  onChange={(e) => {
                    setHlsQuality(e.target.value);
                    localStorage.setItem('loft_hls_quality', e.target.value);
                  }}
                  className={selectField}
                >
                  {QUALITY_OPTIONS.map((q) => (
                    <option key={q} value={q}>
                      {q === 'highest' ? t('highestQuality') : q === 'auto' ? tp('auto') : q}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5 text-sm">
                <span>{t('defaultSpeed')}</span>
                <select
                  value={hlsSpeed}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setHlsSpeed(next);
                    localStorage.setItem('loft_hls_speed', String(next));
                  }}
                  className={selectField}
                >
                  {SPEED_OPTIONS.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}x
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-col gap-1.5 pt-1 text-sm">
              <span className="inline-flex items-center gap-1.5">
                <FastForward className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                {t('aniSkipLabel')}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['off', 'button', 'auto'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setAniSkipMode(mode);
                      localStorage.setItem('loft_aniskip', mode);
                    }}
                    className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      aniSkipMode === mode
                        ? 'border-accent-hi bg-accent text-white'
                        : 'border-line/20 bg-raised/60 text-muted hover:text-text'
                    }`}
                  >
                    {t(`aniSkipModes.${mode}`)}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex flex-col gap-1.5 pt-1 text-sm">
              <span>{t('hlsEndpoint')}</span>
              <input
                value={hlsEndpoint}
                onChange={(e) => {
                  const val = e.target.value;
                  setHlsEndpoint(val);
                  localStorage.setItem('loft_hls_api', val.trim());
                }}
                placeholder="https://aniwatch-api.example"
                className={field}
              />
              <span className="text-xs text-muted">{t('hlsEndpointSub')}</span>
            </label>

            {nsfw && (
              <label className="flex flex-col gap-1.5 rounded-xl border border-red-500/30 bg-red-950/20 p-3 text-sm">
                <span className="inline-flex items-center gap-1.5 font-semibold text-red-300">
                  <ShieldAlert className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                  {t('hentaiEndpoint')}
                </span>
                <input
                  value={hentaiEndpoint}
                  onChange={(e) => {
                    const val = e.target.value;
                    setHentaiEndpoint(val);
                    localStorage.setItem('loft_hentai_api', val.trim());
                  }}
                  placeholder="https://your-hentai-api.workers.dev"
                  className={field}
                />
                <span className="text-xs text-muted">{t('hentaiEndpointSub')}</span>
              </label>
            )}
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
                className={selectField}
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

            <div className="grid gap-3 pt-1 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                <span>{t('defaultDubLang')}</span>
                <span className="text-xs text-muted">{t('defaultDubLangSub')}</span>
                <select
                  value={prefDubLang}
                  onChange={(e) => {
                    const next = e.target.value;
                    setPrefDubLang(next);
                    localStorage.setItem('loft_pref_dub_lang', next);
                  }}
                  className={selectField}
                >
                  <option value="auto">{t('defaultDubAuto')}</option>
                  <option value="pt">PT · Português (BR)</option>
                  <option value="en">EN · English</option>
                  <option value="it">IT · Italiano</option>
                  <option value="es">ES · Español</option>
                  <option value="fr">FR · Français</option>
                  <option value="de">DE · Deutsch</option>
                  <option value="bn">BN · বাংলা</option>
                  <option value="hi">HI · हिन्दी</option>
                  <option value="ja">JA · 日本語</option>
                </select>
              </label>

              <div className="flex flex-col justify-between gap-1.5 text-sm">
                <span>{t('subSizeLabel')}</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['sm', 'md', 'lg', 'xl'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => {
                        setSubSize(sz);
                        localStorage.setItem('loft_sub_size', sz);
                        window.dispatchEvent(new CustomEvent('loft:sub-size', { detail: sz }));
                      }}
                      className={`min-h-[42px] rounded-xl border text-xs font-bold uppercase transition-colors ${
                        subSize === sz
                          ? 'border-accent-hi bg-accent text-white'
                          : 'border-line/20 bg-raised/60 text-muted hover:text-text'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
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

            <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
              <span className="text-sm">
                {t('autoSyncSubs')}
                <span className="block text-xs text-muted">{t('autoSyncSubsSub')}</span>
              </span>
              <input
                type="checkbox"
                checked={autoSyncSubs}
                onChange={(e) => {
                  const next = e.target.checked;
                  setAutoSyncSubs(next);
                  localStorage.setItem('loft_auto_sync_subs', next ? '1' : '0');
                }}
                className={switchCls}
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
              <span className="text-sm">
                {tp('subSignsToggle')}
                <span className="block text-xs text-muted">{t('subSignsSub')}</span>
              </span>
              <input
                type="checkbox"
                checked={showSigns}
                onChange={(e) => {
                  const next = e.target.checked;
                  setShowSigns(next);
                  localStorage.setItem('loft_sub_signs', next ? '1' : '0');
                  window.dispatchEvent(new CustomEvent('loft:sub-signs', { detail: next }));
                }}
                className={switchCls}
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
              <span className="text-sm">
                {tp('autoSyncDub')}
                <span className="block text-xs text-muted">{tp('autoSyncDubSub')}</span>
              </span>
              <input
                type="checkbox"
                checked={autoSyncDub}
                onChange={(e) => {
                  const next = e.target.checked;
                  setAutoSyncDub(next);
                  localStorage.setItem('loft_auto_sync_dub', next ? '1' : '0');
                }}
                className={switchCls}
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
              <span className="text-sm">
                {t('spoilerShield')}
                <span className="block text-xs text-muted">{t('spoilerShieldSub')}</span>
              </span>
              <input
                type="checkbox"
                checked={spoilerShield}
                onChange={(e) => {
                  const next = e.target.checked;
                  setSpoilerShield(next);
                  localStorage.setItem('loft_spoiler_shield', next ? '1' : '0');
                  window.dispatchEvent(new CustomEvent('loft:spoiler-shield', { detail: next }));
                }}
                className={switchCls}
              />
            </label>

            <div className="grid gap-3 pt-1 sm:grid-cols-3">
              <div className="flex flex-col justify-between gap-1.5 text-sm">
                <span>{tp('subColor')}</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['white', 'yellow', 'cyan'] as const).map((clr) => (
                    <button
                      key={clr}
                      type="button"
                      onClick={() => {
                        setSubColor(clr);
                        localStorage.setItem('loft_sub_color', clr);
                        window.dispatchEvent(new CustomEvent('loft:sub-style-ext', { detail: { color: clr } }));
                      }}
                      className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold capitalize transition-colors ${
                        subColor === clr
                          ? 'border-accent-hi bg-accent/20 text-text'
                          : 'border-line/20 bg-raised/60 text-muted hover:text-text'
                      }`}
                    >
                      <span className="h-3 w-3 rounded-full border border-white/30" style={{ backgroundColor: SUB_COLOR_HEX[clr] }} />
                      <span>{clr}</span>
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1 text-sm">
                <span>{tp('subFont')}</span>
                <select
                  value={subFont}
                  onChange={(e) => {
                    const next = e.target.value as SubFont;
                    setSubFont(next);
                    localStorage.setItem('loft_sub_font', next);
                    window.dispatchEvent(new CustomEvent('loft:sub-style-ext', { detail: { font: next } }));
                  }}
                  className={selectField}
                >
                  <option value="sans">Sans</option>
                  <option value="rounded">Rounded</option>
                  <option value="serif">Serif</option>
                  <option value="mono">Mono</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-sm">
                <span>{tp('subBg')}</span>
                <select
                  value={subBgOpacity}
                  onChange={(e) => {
                    const next = e.target.value as SubBgOpacity;
                    setSubBgOpacity(next);
                    localStorage.setItem('loft_sub_bg', next);
                    window.dispatchEvent(new CustomEvent('loft:sub-style-ext', { detail: { bgOpacity: next } }));
                  }}
                  className={selectField}
                >
                  <option value="auto">Auto</option>
                  <option value="0">0%</option>
                  <option value="45">45%</option>
                  <option value="75">75%</option>
                  <option value="95">95%</option>
                </select>
              </label>
            </div>

            <div className="grid gap-3 pt-1 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                <span>{tp('picturePreset')}</span>
                <select
                  value={videoFilter}
                  onChange={(e) => {
                    const next = e.target.value as VideoFilterPreset;
                    setVideoFilter(next);
                    localStorage.setItem('loft_video_filter', next);
                    window.dispatchEvent(new CustomEvent('loft:hls-video-filter', { detail: next }));
                  }}
                  className={selectField}
                >
                  <option value="normal">{tp('pictureNormal')}</option>
                  <option value="vivid">{tp('pictureVivid')}</option>
                  <option value="warm">{tp('pictureWarm')}</option>
                  <option value="bright">{tp('pictureBright')}</option>
                  <option value="sharp">{tp('pictureSharp')}</option>
                </select>
              </label>

              <div className="flex flex-col justify-between gap-1.5 text-sm">
                <span>{tp('audioBoost')}</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {([1, 1.25, 1.5] as const).map((bst) => (
                    <button
                      key={bst}
                      type="button"
                      onClick={() => {
                        setAudioBoost(bst);
                        localStorage.setItem('loft_audio_boost', String(bst));
                        window.dispatchEvent(new CustomEvent('loft:hls-audio-enhance', { detail: { boost: bst } }));
                      }}
                      className={`min-h-[42px] rounded-xl border font-mono text-xs font-bold transition-colors ${
                        audioBoost === bst
                          ? 'border-accent-hi bg-accent text-white'
                          : 'border-line/20 bg-raised/60 text-muted hover:text-text'
                      }`}
                    >
                      {Math.round(bst * 100)}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
              <span className="text-sm">
                {tp('nightMode')}
                <span className="block text-xs text-muted">{t('nightModeSub')}</span>
              </span>
              <input
                type="checkbox"
                checked={nightMode}
                onChange={(e) => {
                  const next = e.target.checked;
                  setNightMode(next);
                  localStorage.setItem('loft_audio_night', next ? '1' : '0');
                  window.dispatchEvent(new CustomEvent('loft:hls-audio-enhance', { detail: { nightMode: next } }));
                }}
                className={switchCls}
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 pt-1">
              <span className="text-sm">
                {tp('watchPartyToggle')}
                <span className="block text-xs text-muted">{tp('watchPartyToggleSub')}</span>
              </span>
              <input
                type="checkbox"
                checked={watchPartyEnabled}
                onChange={(e) => {
                  const next = e.target.checked;
                  setWatchPartyEnabled(next);
                  localStorage.setItem('loft_watch_party_enabled', next ? '1' : '0');
                }}
                className={switchCls}
              />
            </label>
          </Card>

          <Card title={t('newEpisodesTitle')} Icon={Bell}>
            <p className="text-xs leading-relaxed text-muted">{t('newEpisodesSub')}</p>
            <div className="flex flex-wrap items-center gap-2.5">
              {notifyStatus === 'granted' ? (
                <button
                  type="button"
                  onClick={() => {
                    localStorage.setItem('loft_notify_releases', '0');
                    setNotifyStatus('default');
                  }}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-400"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>{t('notificationsEnabled')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={enableEpisodeNotifications}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  <span>{t('enableNotifications')}</span>
                </button>
              )}
              {notifyStatus === 'denied' && (
                <span className="text-xs text-amber-400">{t('notificationsDenied')}</span>
              )}
            </div>
          </Card>
        </div>
      )}

      {tab === 'accounts' && (
        <div className="grid gap-4">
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
                  <p className="text-xs text-amber-400">Popup bloqueado — permita pop-ups ou entre na mesma aba.</p>
                )}
                {anilistAuthError && anilistAuthError !== 'POPUP_BLOCKED' && (
                  <p className="text-xs text-amber-400">
                    {anilistAuthError === 'REDIRECT_MISMATCH'
                      ? `O login pelo popup fechou sem retornar o token. Confira se a Redirect URL no AniList é exatamente: ${originUrl || ''}`
                      : anilistAuthError}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (clientInput) setClientId(clientInput);
                      const ok = login(clientInput);
                      if (!ok) setAnilistError(true);
                    }}
                    className="min-h-[44px] flex-1 rounded-xl bg-raised px-3 py-2 text-sm font-semibold text-text transition-colors hover:bg-card"
                  >
                    {t('signIn')}
                  </button>
                  {anilistAuthError && (
                    <button
                      type="button"
                      onClick={() => {
                        if (clientInput) setClientId(clientInput);
                        const ok = login(clientInput, { sameTab: true });
                        if (!ok) setAnilistError(true);
                      }}
                      className="min-h-[44px] rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-hi"
                    >
                      Entrar na mesma aba
                    </button>
                  )}
                </div>
                {originUrl && (
                  <p className="break-all text-xs text-muted">{tAl('redirectHint', { url: originUrl })}</p>
                )}
              </>
            )}
          </Card>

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

            <div className="mt-1 space-y-3 border-t border-line/15 pt-3">
              <label className="flex cursor-pointer items-center justify-between gap-3">
                <span className="text-sm">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Radio className={`h-3.5 w-3.5 ${rpcEnabled ? 'text-emerald-400' : 'text-muted'}`} aria-hidden="true" />
                    {tDc('rpcTitle')}
                  </span>
                  <span className="block text-xs text-muted">{tDc('rpcSub')}</span>
                </span>
                <input
                  type="checkbox"
                  checked={rpcEnabled}
                  onChange={(e) => setRpcEnabled(e.target.checked)}
                  className={switchCls}
                />
              </label>

              {rpcEnabled && (
                <>
                  <label className="flex cursor-pointer items-center justify-between gap-3">
                    <span className="text-sm">
                      {tDc('rpcBrowsing')}
                      <span className="block text-xs text-muted">{tDc('rpcBrowsingSub')}</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={rpcShowBrowsing}
                      onChange={(e) => setRpcShowBrowsing(e.target.checked)}
                      className={switchCls}
                    />
                  </label>

                  <div className="rounded-xl border border-[#5865F2]/35 bg-[#111214]/95 p-3 text-white">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#949ba4]">
                        <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
                        {tDc('rpcPreview')}
                      </span>
                      <button
                        type="button"
                        onClick={copyPresenceText}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-white/20"
                      >
                        {copiedRpc ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                            <span>{tDc('rpcCopied')}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            <span>{tDc('rpcCopy')}</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={presence.cover || '/assets/icon-192.png'}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-12 w-12 shrink-0 rounded-lg bg-black/40 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-white">{presence.details || 'Anime Loft'}</p>
                        <p className="truncate text-xs text-[#b5bac1]">
                          {presence.state || tDc('presence.browsingHome')}
                        </p>
                      </div>
                    </div>

                    <p className="mt-2.5 text-[11px] leading-relaxed text-[#949ba4]">{tDc('rpcNote')}</p>
                  </div>

                  {/* Standalone Desktop IPC Bridge (.mjs) */}
                  <div className="space-y-2.5 rounded-xl border border-line/20 bg-raised/45 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-text">{tDc('rpcBridgeTitle')}</p>
                        <p className="text-[11px] text-muted">{tDc('rpcBridgeSub')}</p>
                      </div>
                      <button
                        type="button"
                        onClick={downloadDiscordRpcBridge}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#5865F2] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#4752C4]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{tDc('rpcBridgeDownload')}</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="min-w-0 flex-1 truncate rounded-lg border border-line/15 bg-surface px-2.5 py-2 font-mono text-[11px] text-accent-hi">
                        {tDc('rpcKeyLabel')}: {rpcSyncKey || '…'}
                      </code>
                      <button
                        type="button"
                        onClick={copyRpcSyncKey}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-surface px-3 text-[11px] font-semibold text-text hover:bg-card"
                      >
                        {copiedRpcKey ? (
                          <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>{copiedRpcKey ? tDc('rpcKeyCopied') : tDc('rpcKeyCopy')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={regenerateRpcSyncKey}
                        aria-label={tDc('rpcKeyRegen')}
                        title={tDc('rpcKeyRegen')}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-lg bg-surface px-2.5 text-[11px] font-semibold text-muted hover:text-text"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="font-mono text-[10px] text-muted">{tDc('rpcBridgeCmd')}</p>
                  </div>
                </>
              )}
            </div>
          </Card>

          <LeaderboardPanel />

          <Card title={t('trackersTitle')} Icon={Link2}>
            <p className="text-xs text-muted">{t('trackersSub')}</p>
            <button
              type="button"
              onClick={() => setShowTrackers(true)}
              className="inline-flex min-h-[42px] w-fit items-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
            >
              <Link2 className="h-4 w-4" aria-hidden="true" />
              <span>{t('manageTrackers')}</span>
            </button>
          </Card>

          <Card title={t('yourData')} Icon={Link2}>
            <p className="text-xs text-muted">{t('syncCodeSub')}</p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={copySyncCode}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-hi"
              >
                {copiedSync ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{copiedSync ? t('syncCodeCopied') : t('copySyncCode')}</span>
              </button>
            </div>
            <div className="flex gap-2">
              <input
                value={syncCodeInput}
                onChange={(e) => setSyncCodeInput(e.target.value)}
                placeholder={t('pasteSyncCode')}
                className={field}
              />
              <button
                type="button"
                onClick={applySyncCode}
                className="min-h-[42px] shrink-0 rounded-xl bg-raised px-4 text-xs font-semibold text-text hover:bg-card"
              >
                {t('applySyncCode')}
              </button>
            </div>
            {syncCodeValue && syncCodeValue.length <= 2200 && (
              <div className="flex justify-start pt-1">
                <QrCodeBox value={syncCodeValue} size={132} label={t('syncQrHint')} />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 border-t border-line/15 pt-3">
              <button
                type="button"
                onClick={exportBackup}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-raised px-3.5 py-2 text-xs font-semibold text-text transition-colors hover:bg-card"
              >
                <Download className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                <span>{t('exportData')}</span>
              </button>

              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl bg-raised px-3.5 py-2 text-xs font-semibold text-text transition-colors hover:bg-card">
                <Upload className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                <span>{t('importData')}</span>
                <input type="file" accept="application/json,.json" onChange={handleImportFile} className="sr-only" />
              </label>

              <button
                type="button"
                onClick={clearAppCache}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-raised px-3.5 py-2 text-xs font-semibold text-text transition-colors hover:bg-card"
              >
                <RefreshCw className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                <span>{t('clearCache')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  clearLibrary();
                  setCleared(true);
                  setTimeout(() => setCleared(false), 3500);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-raised px-3.5 py-2 text-xs font-semibold transition-colors hover:bg-red-500/20 hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('clearData')}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowShortcuts(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-raised px-3.5 py-2 text-xs font-semibold text-text transition-colors hover:bg-card"
              >
                <Keyboard className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                <span>{t('shortcutsBtn')}</span>
              </button>
            </div>

            {cleared && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <Check className="h-4 w-4" aria-hidden="true" />
                {t('cleared')}
              </span>
            )}
            {cacheCleared && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <Check className="h-4 w-4" aria-hidden="true" />
                {t('cacheCleared')}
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
        </div>
      )}

      {tab === 'apps' && (
        <div className="grid gap-4">
          <Card title={t('installApp')} Icon={Download}>
            <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-line/20 bg-raised/40 p-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/icon-192.png"
                  alt="Anime Loft"
                  className="h-12 w-12 shrink-0 rounded-xl border border-line/30 bg-bg p-1 shadow-md"
                />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-text">{t('installApp')}</p>
                  <p className="text-xs leading-relaxed text-muted">{t('installAppSub')}</p>
                </div>
              </div>
              {isInstalled ? (
                <div className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-emerald-400">
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>{t('installedBadge')}</span>
                </div>
              ) : isInstallable ? (
                <button
                  type="button"
                  onClick={install}
                  className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hi"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {t('installBtn')}
                </button>
              ) : null}
            </div>
            <p className="text-xs leading-relaxed text-text/90">{t('appParityNote')}</p>
            {!isInstalled && !isInstallable && (
              <p className="text-xs text-muted">{isIOS ? t('iosGuide') : t('desktopGuide')}</p>
            )}

            {(() => {
              const { githubBase, downloadBase: releaseBase, releasesUrl } = getReleasesConfig();
              const desktopInstallers = [
                { label: 'Windows Setup (.exe)', file: 'AnimeLoft-Windows-Setup.exe', primary: true },
                { label: 'Windows Portable (.exe)', file: 'AnimeLoft-Windows-Portable.exe', primary: false },
                { label: 'Linux (.AppImage)', file: 'AnimeLoft-Linux.AppImage', primary: false },
                { label: 'Linux (.deb)', file: 'AnimeLoft-Linux.deb', primary: false },
                { label: 'macOS (.dmg)', file: 'AnimeLoft-macOS.dmg', primary: false }
              ];
              return (
                <>
                  <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-line/20 bg-raised/35 p-3.5 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-hi">
                        <Smartphone className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-text">{t('apkTitle')}</p>
                          <span className="font-mono text-[11px] font-bold text-accent-hi">v{version}</span>
                        </div>
                        <p className="text-xs leading-relaxed text-muted">{t('apkSub')}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`${releaseBase}/AnimeLoft-Universal-Mobile-TV.apk`}
                        download="AnimeLoft-Universal-Mobile-TV.apk"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl bg-accent px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('apkBtn')}</span>
                      </a>
                      <a
                        href={releasesUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-line/25 bg-surface px-3 py-2 text-xs font-semibold text-muted transition-colors hover:border-accent-hi/50 hover:text-text"
                      >
                        <span>{t('allReleases')}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-xl border border-line/20 bg-raised/35 p-3.5">
                    <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="flex items-center gap-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-hi">
                          <Monitor className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-text">{t('desktopTitle')}</p>
                            <span className="font-mono text-[11px] font-bold text-accent-hi">v{version}</span>
                          </div>
                          <p className="text-xs leading-relaxed text-muted">{t('desktopSub')}</p>
                        </div>
                      </div>
                      <a
                        href={releasesUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-line/25 bg-surface px-3.5 py-1.5 text-xs font-bold text-text transition-colors hover:border-accent-hi/50 hover:bg-card"
                      >
                        <span>{t('desktopBtn')}</span>
                        <ExternalLink className="h-3 w-3 text-muted" aria-hidden="true" />
                      </a>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {desktopInstallers.map((item) => (
                        <a
                          key={item.file}
                          href={`${releaseBase}/${item.file}`}
                          download={item.file}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={
                            item.primary
                              ? 'inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-accent px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-accent-hi'
                              : 'inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-line/25 bg-surface px-3.5 py-1.5 text-xs font-semibold text-text transition-colors hover:border-accent-hi/50 hover:bg-card'
                          }
                        >
                          <Download className={`h-3.5 w-3.5 ${item.primary ? 'text-white' : 'text-accent-hi'}`} aria-hidden="true" />
                          <span>{item.label}</span>
                        </a>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-line/15 bg-raised/35 p-3">
                    <span className="text-xs text-muted">{t('version', { v: version })}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={triggerCheckForUpdates}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-accent px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('checkUpdatesBtn')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={triggerShowWhatsNew}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line/25 bg-surface px-3.5 py-1.5 text-xs font-semibold text-text transition-colors hover:border-accent-hi/50 hover:bg-card"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                        <span>{t('whatsNewBtn', { v: version || SITE_VERSION })}</span>
                      </button>
                      <a
                        href={`${githubBase}/actions/workflows/build-shells.yml`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] items-center gap-1 px-2 text-xs font-semibold text-accent-hi hover:underline"
                      >
                        <span>GitHub Actions</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                </>
              );
            })()}
          </Card>

          <Card title={t('apiTitle')} Icon={Server}>
            <p className="text-xs leading-relaxed text-muted">{t('apiSub')}</p>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line/15 bg-raised/50 p-3">
              <code className="min-w-0 flex-1 truncate font-mono text-xs text-accent-hi">
                {originUrl ? `${originUrl}/api/v1` : '/api/v1'}
              </code>
              <button
                type="button"
                onClick={async () => {
                  const target = originUrl ? `${originUrl}/api/v1` : '/api/v1';
                  try {
                    await navigator.clipboard.writeText(target);
                    setCopiedApi(true);
                    setTimeout(() => setCopiedApi(false), 2500);
                  } catch {
                    /* ignore */
                  }
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-surface px-3 py-1.5 text-xs font-semibold text-text transition-colors hover:bg-card"
              >
                {copiedApi ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{copiedApi ? t('apiCopied') : t('apiCopy')}</span>
              </button>
              <a
                href="/api/v1"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent-hi"
              >
                <span>{t('apiOpen')}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
            <div className="grid gap-1.5 text-[11px] font-mono text-muted sm:grid-cols-2">
              <span className="truncate">/api/v1/search?q=Frieren</span>
              <span className="truncate">/api/v1/anime/154587/episodes</span>
              <span className="truncate">/api/v1/stream/154587/1?audio=sub</span>
              <span className="truncate">/api/v1/manga/30013</span>
            </div>

            {nsfw && (
              <div className="mt-2 space-y-2 rounded-xl border border-red-500/35 bg-red-950/25 p-3">
                <div className="flex items-center gap-2 text-xs font-bold text-red-300">
                  <ShieldAlert className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
                  <span>{t('hentaiApiTitle')}</span>
                </div>
                <p className="text-xs leading-relaxed text-muted">{t('hentaiApiSub')}</p>
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-500/20 bg-surface/70 p-2.5">
                  <code className="min-w-0 flex-1 truncate font-mono text-xs text-red-300">
                    {originUrl ? `${originUrl}/api/v1/hentai` : '/api/v1/hentai'}
                  </code>
                  <button
                    type="button"
                    onClick={async () => {
                      const target = originUrl ? `${originUrl}/api/v1/hentai` : '/api/v1/hentai';
                      try {
                        await navigator.clipboard.writeText(target);
                        setCopiedHentaiApi(true);
                        setTimeout(() => setCopiedHentaiApi(false), 2500);
                      } catch {
                        /* ignore */
                      }
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-raised px-3 py-1.5 text-xs font-semibold text-text transition-colors hover:bg-card"
                  >
                    {copiedHentaiApi ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{copiedHentaiApi ? t('apiCopied') : t('apiCopy')}</span>
                  </button>
                  <a
                    href="/api/v1/hentai?genre=Hentai"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-500"
                  >
                    <span>{t('apiOpen')}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
                <div className="grid gap-1 text-[11px] font-mono text-muted sm:grid-cols-2">
                  <span className="truncate">/api/v1/hentai?genre=Hentai</span>
                  <span className="truncate">/api/v1/hentai?id=113417&ep=1</span>
                </div>
              </div>
            )}
          </Card>

          <Card title={tg('title')} Icon={ShieldCheck}>
            <p className="text-xs leading-relaxed text-muted">{tg('subtitle')}</p>
            <div className="flex flex-wrap items-center gap-2.5">
              <GuardianTrigger variant="button" label={tg('retest')} />
            </div>
          </Card>

          <Card title={t('community')} Icon={Heart}>
            <div className="flex flex-wrap gap-2.5">
              <a
                href="https://discord.gg/3qeKkseWSs"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#5865F2] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#4752C4]"
              >
                <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                </svg>
                <span>Discord</span>
              </a>

              <a
                href={process.env.NEXT_PUBLIC_GITHUB_URL || 'https://github.com/iam0din6-art/AnimeLoft-Release'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-line/25 bg-raised px-4 py-2 text-sm font-semibold text-text transition-colors hover:border-accent-hi/50 hover:bg-card"
              >
                <Github className="h-4 w-4" aria-hidden="true" />
                <span>{t('github')}</span>
              </a>
            </div>

            <button
              type="button"
              onClick={handleVersionFooterTap}
              className="w-fit select-none text-start text-xs text-muted/85 transition-colors hover:text-text"
            >
              {t('version', { v: version })}
            </button>
          </Card>
        </div>
      )}

      {/* Trackers Modal */}
      {showTrackers && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t('trackersTitle')}
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-line/25 bg-surface p-5 text-text shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold">{t('trackersTitle')}</h2>
              <button
                type="button"
                onClick={() => setShowTrackers(false)}
                className="grid h-8 w-8 place-items-center rounded-lg bg-raised text-muted hover:text-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-muted">{t('trackersSub')}</p>

            <div className="space-y-2.5">
              {/* AniList Real Tracker */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-line/20 bg-raised/45 p-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-500 font-mono text-xs font-extrabold text-white">
                    AL
                  </span>
                  <div>
                    <p className="text-sm font-bold">AniList</p>
                    <p className="text-xs text-muted">
                      {token && viewer ? `@${viewer.name}` : t('trackerDisconnected')}
                    </p>
                  </div>
                </div>
                {token ? (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-400">
                    <Check className="h-3.5 w-3.5" />
                    <span>OK</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowTrackers(false);
                      setTab('accounts');
                    }}
                    className="rounded-xl bg-accent px-3 py-1.5 text-xs font-bold text-white hover:bg-accent-hi"
                  >
                    {t('trackerConnect')}
                  </button>
                )}
              </div>

              {(
                [
                  { id: 'mal', badge: 'MAL', bg: 'bg-indigo-600', name: 'MyAnimeList' },
                  { id: 'kitsu', badge: 'K', bg: 'bg-orange-500', name: 'Kitsu' },
                  { id: 'simkl', badge: 'S', bg: 'bg-zinc-800', name: 'Simkl' }
                ] as const
              ).map((tr) => {
                const synced = extTrackers[tr.id];
                const isBusy = trackerBusy === tr.id;
                return (
                  <div key={tr.id} className="space-y-2.5 rounded-xl border border-line/20 bg-raised/35 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl font-mono text-xs font-extrabold text-white ${tr.bg}`}>
                          {tr.badge}
                        </span>
                        <div>
                          <p className="text-sm font-bold">{tr.name}</p>
                          <p className="text-xs text-muted">
                            {synced
                              ? `@${synced.username} · ${t('trackerSyncedCount', { n: synced.count })}`
                              : t('trackerDisconnected')}
                          </p>
                        </div>
                      </div>
                      {synced && (
                        <button
                          type="button"
                          onClick={() => disconnectExternalTracker(tr.id)}
                          className="rounded-lg bg-surface px-2.5 py-1 text-[11px] font-semibold text-red-400 hover:bg-card"
                        >
                          {t('trackerDisconnect')}
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={trackerInputs[tr.id]}
                        onChange={(e) => setTrackerInputs((prev) => ({ ...prev, [tr.id]: e.target.value }))}
                        placeholder={t('trackerUsernamePlaceholder')}
                        className="min-h-[38px] min-w-[140px] flex-1 rounded-xl border border-line/20 bg-surface px-3 py-1.5 text-xs text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                      />
                      {tr.id === 'simkl' && (
                        <input
                          value={trackerInputs.simklToken}
                          onChange={(e) => setTrackerInputs((prev) => ({ ...prev, simklToken: e.target.value }))}
                          placeholder={t('trackerSimklTokenPlaceholder')}
                          className="min-h-[38px] min-w-[120px] flex-1 rounded-xl border border-line/20 bg-surface px-3 py-1.5 text-xs text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                        />
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => syncExternalTracker(tr.id)}
                        className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-bold text-white transition-colors hover:bg-accent-hi disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
                        <span>{isBusy ? t('trackerSyncing') : t('trackerSyncBtn')}</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* MAL XML List Import */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/15 pt-2.5">
                <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-line/20 bg-raised px-3.5 text-xs font-semibold text-text transition-colors hover:bg-card">
                  <Upload className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                  <span>{t('trackerImportMalXml')}</span>
                  <input type="file" accept=".xml,text/xml,application/xml" onChange={handleImportMalXml} className="sr-only" />
                </label>
                {trackerFeedback && (
                  <span
                    className={`text-xs font-semibold ${
                      trackerFeedback.kind === 'ok' ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {trackerFeedback.text}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Discrete Parental Gate (18+ Verification Modal) */}
      {showParentalModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={t('parentalTitle')}
        >
          <div className="w-full max-w-sm space-y-4 rounded-2xl border border-line/25 bg-surface p-5 text-text shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-text">
                <ShieldAlert className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <span>{t('parentalTitle')}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowParentalModal(false)}
                className="grid h-8 w-8 place-items-center rounded-lg bg-raised text-muted hover:text-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-muted">{t('parentalDesc')}</p>
            <p className="rounded-xl border border-line/15 bg-raised/50 px-3 py-2 text-[11px] text-muted">
              {t('parentalHint')}
            </p>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowParentalModal(false)}
                className="min-h-[40px] rounded-xl border border-line/20 bg-raised px-4 text-xs font-semibold text-text hover:bg-card"
              >
                {t('parentalCancel')}
              </button>
              <button
                type="button"
                onClick={() => setNsfwCookie(!nsfw)}
                className={`min-h-[40px] rounded-xl px-4 text-xs font-bold text-white transition-colors ${
                  nsfw ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-red-600 hover:bg-red-500'
                }`}
              >
                {nsfw ? t('parentalLock') : t('parentalUnlock')}
              </button>
            </div>
          </div>
        </div>
      )}

      <ShortcutsModal open={showShortcuts} onClose={() => setShowShortcuts(false)} />
    </div>
  );
}