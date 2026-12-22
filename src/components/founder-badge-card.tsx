'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Crown,
  Download,
  Headphones,
  KeyRound,
  Lock,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  Users
} from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import {
  buildUserSeals,
  computeUserXp,
  getRankForXp,
  getRankLabel,
  MEMBER_RANK_TIERS,
  type SealId
} from '@/lib/ranks-and-badges';
import {
  clearStoredCreatorProof,
  loadStoredCreatorProof,
  saveStoredCreatorProof
} from '@/lib/profile-share';

const FOUNDER_KEY = 'loft_founder_v1';
const DISCORD_INVITE = 'https://discord.gg/3qeKkseWSs';

interface FounderRecord {
  joinedAt: string;
  badge: 'founder-v1';
}

function getOrCreateFounder(): FounderRecord {
  if (typeof window === 'undefined') {
    return { joinedAt: '2026-12-22', badge: 'founder-v1' };
  }
  try {
    const raw = localStorage.getItem(FOUNDER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FounderRecord;
      if (parsed?.joinedAt) return parsed;
    }
  } catch {
    /* ignore */
  }
  const now = new Date();
  const rec: FounderRecord = {
    joinedAt: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
    badge: 'founder-v1'
  };
  try {
    localStorage.setItem(FOUNDER_KEY, JSON.stringify(rec));
  } catch {
    /* ignore */
  }
  return rec;
}

function sealIcon(id: SealId) {
  switch (id) {
    case 'creator':
      return Crown;
    case 'founder':
      return Award;
    case 'curator':
    case 'collector':
      return Star;
    case 'binger':
    case 'marathon':
      return Trophy;
    case 'op3':
    case 'op10':
      return Headphones;
    case 'daily':
    case 'streak7':
    case 'reader':
    default:
      return Sparkles;
  }
}

export function FounderBadgeCard({
  nickname,
  completedAnimes = 0,
  episodes,
  chapters,
  favorites,
  streak
}: {
  nickname: string;
  completedAnimes?: number;
  episodes: number;
  chapters: number;
  favorites: number;
  streak: number;
}) {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const [founder, setFounder] = useState<FounderRecord>({ joinedAt: '', badge: 'founder-v1' });
  const [opBest, setOpBest] = useState(0);
  const [dailyWins, setDailyWins] = useState(0);
  const [copied, setCopied] = useState(false);

  const [creatorVerified, setCreatorVerified] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [creatorKeyInput, setCreatorKeyInput] = useState('');
  const [creatorBusy, setCreatorBusy] = useState(false);
  const [creatorFeedback, setCreatorFeedback] = useState('');

  useEffect(() => {
    setFounder(getOrCreateFounder());
    try {
      const opRaw = localStorage.getItem('loft_op_quiz_v1');
      if (opRaw) setOpBest(Number((JSON.parse(opRaw) as { best?: number }).best) || 0);
    } catch {
      /* ignore */
    }
    try {
      const dRaw = localStorage.getItem('loft_daily_anime_v1');
      if (dRaw) setDailyWins(Number((JSON.parse(dRaw) as { wins?: number }).wins) || 0);
    } catch {
      /* ignore */
    }
    const stored = loadStoredCreatorProof();
    if (stored) {
      fetch(`/api/v1/creator-seal?verify=${encodeURIComponent(stored.token)}`)
        .then((r) => r.json())
        .then((d: { valid?: boolean }) => {
          if (d.valid) setCreatorVerified(true);
        })
        .catch(() => {
          /* ignore offline */
        });
    }
  }, []);

  const xp = useMemo(
    () => computeUserXp({ completedAnimes, episodes }),
    [completedAnimes, episodes]
  );
  const rankInfo = useMemo(() => getRankForXp(xp, creatorVerified), [creatorVerified, xp]);
  const seals = useMemo(
    () =>
      buildUserSeals({
        episodes,
        chapters,
        favorites,
        opBest,
        dailyWins,
        streak,
        isCreator: creatorVerified
      }),
    [chapters, creatorVerified, dailyWins, episodes, favorites, opBest, streak]
  );
  const unlockedCount = seals.filter((s) => s.unlocked).length;

  async function verifyCreatorKey(e: React.FormEvent) {
    e.preventDefault();
    if (!creatorKeyInput.trim()) return;
    setCreatorBusy(true);
    setCreatorFeedback('');
    try {
      const res = await fetch('/api/v1/creator-seal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: creatorKeyInput.trim(), label: nickname || 'Criador' })
      });
      const data = (await res.json()) as { ok?: boolean; configured?: boolean; token?: string; label?: string };
      if (res.ok && data.ok && data.token) {
        saveStoredCreatorProof(data.token, data.label || 'Criador');
        setCreatorVerified(true);
        setCreatorKeyInput('');
        setCreatorOpen(false);
        setCreatorFeedback('');
      } else if (res.status === 503 || data.configured === false) {
        setCreatorFeedback(
          isPt
            ? 'Configure a variável secreta LOFT_CREATOR_KEY no Cloudflare/servidor para ativar o selo do criador.'
            : 'Set the server secret LOFT_CREATOR_KEY to verify the creator seal.'
        );
      } else {
        setCreatorFeedback(isPt ? 'Chave incorreta.' : 'Invalid key.');
      }
    } catch {
      setCreatorFeedback(isPt ? 'Erro ao verificar.' : 'Verification error.');
    } finally {
      setCreatorBusy(false);
    }
  }

  function downloadFounderPng() {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1200, 630);
    grad.addColorStop(0, creatorVerified ? '#141006' : '#09090b');
    grad.addColorStop(0.55, creatorVerified ? '#241a08' : '#181326');
    grad.addColorStop(1, '#0c111d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 630);

    const glow = ctx.createRadialGradient(1020, 120, 40, 1020, 120, 440);
    glow.addColorStop(0, creatorVerified ? 'rgba(251, 191, 36, 0.34)' : 'rgba(139, 92, 246, 0.32)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1200, 630);

    ctx.strokeStyle = creatorVerified ? 'rgba(251,191,36,0.45)' : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(40, 40, 1120, 550);

    ctx.fillStyle = creatorVerified ? '#fbbf24' : '#a78bfa';
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(`ANIME LOFT  ·  ${getRankLabel(rankInfo.current, locale).toUpperCase()}`, 84, 122);

    ctx.fillStyle = '#fafafa';
    ctx.font = '800 64px system-ui, -apple-system, sans-serif';
    ctx.fillText((nickname || (isPt ? 'Otaku do Loft' : 'Loft Viewer')).slice(0, 22), 84, 212);

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `Nível ${rankInfo.level} · ${xp} XP · ${unlockedCount}/${seals.length} selos · Desde ${founder.joinedAt || '2026'}`,
      84,
      268
    );

    const statsList = [
      [isPt ? 'Completos' : 'Completed', String(completedAnimes)],
      [isPt ? 'EPs concluídos' : 'Completed EPs', String(episodes)],
      [isPt ? 'Caps. concluídos' : 'Completed ch.', String(chapters)],
      [isPt ? 'Favoritos' : 'Favorites', String(favorites)]
    ];
    statsList.forEach(([label, val], i) => {
      const x = 84 + i * 265;
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(x, 326, 240, 140);
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.strokeRect(x, 326, 240, 140);
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '600 20px system-ui, -apple-system, sans-serif';
      ctx.fillText(label, x + 24, 376);
      ctx.fillStyle = '#fafafa';
      ctx.font = '800 46px system-ui, -apple-system, sans-serif';
      ctx.fillText(val, x + 24, 434);
    });

    ctx.fillStyle = '#71717a';
    ctx.font = '600 22px monospace';
    ctx.fillText('loft-anime.iam0din6.workers.dev', 84, 542);
    ctx.fillStyle = '#818cf8';
    ctx.fillText('discord.gg/3qeKkseWSs', 820, 542);

    const a = document.createElement('a');
    a.download = `anime-loft-ranking-${(nickname || 'perfil').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  }

  async function copyDiscordCard() {
    const rankName = getRankLabel(rankInfo.current, locale);
    const text = isPt
      ? `Anime Loft · ${rankName}\nNível ${rankInfo.level} (${xp} XP) · ${unlockedCount}/${seals.length} selos\n${episodes} EPs · ${chapters} caps · ${favorites} favs · Recorde OP Quiz: ${opBest}\nhttps://loft-anime.iam0din6.workers.dev`
      : `Anime Loft · ${rankName}\nLevel ${rankInfo.level} (${xp} XP) · ${unlockedCount}/${seals.length} seals\n${episodes} EPs · ${chapters} ch · ${favorites} favs · OP Quiz best: ${opBest}\nhttps://loft-anime.iam0din6.workers.dev`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* ignore */
    }
  }

  return (
    <section
      className={`overflow-hidden rounded-2xl border bg-gradient-to-br from-surface via-card/90 to-surface p-5 shadow-lg sm:p-6 ${rankInfo.current.ringClass}`}
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em]">
            {creatorVerified ? (
              <Crown className="h-4 w-4 text-amber-300" aria-hidden="true" />
            ) : (
              <Award className="h-4 w-4 text-accent-hi" aria-hidden="true" />
            )}
            <span className={rankInfo.current.badgeClass}>{getRankLabel(rankInfo.current, locale)}</span>
            <span aria-hidden="true" className="text-line/40">·</span>
            <span className="font-mono text-muted">
              {unlockedCount}/{seals.length} {isPt ? 'selos' : 'seals'}
            </span>
            {founder.joinedAt && (
              <>
                <span aria-hidden="true" className="text-line/40">·</span>
                <span className="font-mono text-muted">{founder.joinedAt}</span>
              </>
            )}
          </div>

          <div>
            <h2 className="font-display text-2xl font-bold text-text">
              {nickname || (isPt ? 'Otaku do Loft' : 'Loft Viewer')}
            </h2>
            <p className="mt-0.5 text-xs text-muted sm:text-sm">
              {creatorVerified
                ? isPt
                  ? 'Selo máximo verificado no servidor — acima de todos os ranks de membros.'
                  : 'Server-verified highest seal — sits above all member tiers.'
                : isPt
                  ? `Nível ${rankInfo.level} · ${xp} XP (${completedAnimes} animes concluídos · ${episodes} EPs — favoritos não entram no cálculo).`
                  : `Level ${rankInfo.level} · ${xp} XP (${completedAnimes} completed anime · ${episodes} EPs — favorites are excluded).`}
            </p>
          </div>

          {/* XP progress bar */}
          <div className="max-w-lg space-y-1">
            <div className="h-2 w-full overflow-hidden rounded-full bg-raised">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${rankInfo.progressPct}%`, backgroundColor: rankInfo.current.color }}
              />
            </div>
            <p className="font-mono text-[11px] text-muted">
              {rankInfo.next
                ? `${rankInfo.progressPct}% → ${getRankLabel(rankInfo.next, locale)} (${rankInfo.next.minXp} XP)`
                : creatorVerified
                  ? isPt
                    ? 'Topo máximo absoluto · Criador Supremo'
                    : 'Absolute peak · Supreme Creator'
                  : isPt
                    ? 'Rank máximo de membro atingido!'
                    : 'Peak member tier reached!'}
            </p>
          </div>

          {/* Rank Ladder Overview */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-line/12 py-2.5 text-[11px]">
            {MEMBER_RANK_TIERS.map((tier) => {
              const active = !creatorVerified && rankInfo.current.id === tier.id;
              const passed = creatorVerified || xp >= tier.minXp;
              return (
                <span
                  key={tier.id}
                  className={active ? 'font-bold underline underline-offset-4' : passed ? 'font-medium text-text/80' : 'text-muted/50'}
                  style={active ? { color: tier.color } : undefined}
                >
                  {getRankLabel(tier, locale)}
                </span>
              );
            })}
            <span aria-hidden="true" className="text-line/40">›</span>
            <span
              className={`inline-flex items-center gap-1 font-bold ${creatorVerified ? 'text-amber-300' : 'text-amber-400/60'}`}
            >
              <Crown className="h-3 w-3" aria-hidden="true" />
              <span>{isPt ? 'Criador · #0' : 'Creator · #0'}</span>
            </span>
          </div>

          {/* Achievement Seals */}
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {seals.map((s) => {
              const Icon = sealIcon(s.id);
              return (
                <div
                  key={s.id}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs ${
                    s.unlocked
                      ? 'border-line/20 bg-card/80 text-text'
                      : 'border-line/10 bg-card/30 text-muted/60'
                  }`}
                >
                  <Icon
                    className="h-4 w-4 shrink-0"
                    style={{ color: s.unlocked ? s.color : undefined }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{isPt ? s.labelPt : s.labelEn}</p>
                    <p className="truncate text-[10px] text-muted">{isPt ? s.requirementPt : s.requirementEn}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Creator Seal Verification Drawer */}
          <div className="pt-1">
            {creatorVerified ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  {isPt ? 'Selo Criador #0 ativo neste aparelho' : 'Creator #0 seal active on this device'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    clearStoredCreatorProof();
                    setCreatorVerified(false);
                  }}
                  className="loft-btn loft-btn-ghost loft-btn-sm min-h-[28px] px-2 text-[11px]"
                >
                  {isPt ? 'Remover' : 'Remove'}
                </button>
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => setCreatorOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-amber-300"
                >
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isPt ? 'Sou o criador · verificar selo #0' : 'Site creator · verify #0 seal'}</span>
                </button>
                {creatorOpen && (
                  <form onSubmit={verifyCreatorKey} className="mt-2.5 flex flex-wrap gap-2">
                    <input
                      type="password"
                      value={creatorKeyInput}
                      onChange={(e) => setCreatorKeyInput(e.target.value)}
                      placeholder="LOFT_CREATOR_KEY"
                      autoComplete="off"
                      className="min-h-[38px] min-w-[200px] flex-1 rounded-xl border border-line/20 bg-card px-3 text-xs text-text outline-none focus:border-amber-400"
                    />
                    <button type="submit" disabled={creatorBusy} className="loft-btn loft-btn-primary loft-btn-sm min-h-[38px]">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{creatorBusy ? '...' : isPt ? 'Verificar' : 'Verify'}</span>
                    </button>
                    {creatorFeedback && <p className="w-full text-[11px] text-amber-400">{creatorFeedback}</p>}
                  </form>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2.5 lg:w-[220px] lg:flex-col">
          <Link href="/profile" className="loft-btn loft-btn-primary w-full justify-center">
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>{isPt ? 'Perfil & Colegas' : 'Profile & Friends'}</span>
          </Link>
          <button type="button" onClick={downloadFounderPng} className="loft-btn loft-btn-secondary w-full">
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{isPt ? 'Baixar Cartão PNG' : 'Download PNG Card'}</span>
          </button>
          <button type="button" onClick={() => void copyDiscordCard()} className="loft-btn loft-btn-secondary w-full">
            {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? (isPt ? 'Copiado!' : 'Copied!') : isPt ? 'Copiar pro Discord' : 'Copy for Discord'}</span>
          </button>
          <a
            href={DISCORD_INVITE}
            target="_blank"
            rel="noopener noreferrer"
            className="loft-btn loft-btn-discord w-full"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>{isPt ? 'Postar no Discord' : 'Share on Discord'}</span>
          </a>
        </div>
      </div>
    </section>
  );
}
