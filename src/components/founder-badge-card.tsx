'use client';

import { useEffect, useMemo, useState } from 'react';
import { Award, Check, Copy, Download, Headphones, MessageCircle, Sparkles, Star, Trophy } from 'lucide-react';
import { useLocale } from 'next-intl';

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

export function FounderBadgeCard({
  nickname,
  episodes,
  chapters,
  favorites,
  streak
}: {
  nickname: string;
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
  }, []);

  const xp = useMemo(
    () => episodes * 15 + chapters * 10 + favorites * 25 + opBest * 40 + dailyWins * 50 + streak * 30 + 100,
    [chapters, dailyWins, episodes, favorites, opBest, streak]
  );
  const level = Math.max(1, Math.floor(xp / 250) + 1);
  const levelPct = Math.min(100, Math.round(((xp % 250) / 250) * 100));

  const badges = [
    { id: 'founder', label: isPt ? 'Fundador v1.0' : 'Founder v1.0', unlocked: true, Icon: Award },
    { id: 'fav', label: isPt ? 'Curador (5+ favs)' : 'Curator (5+ favs)', unlocked: favorites >= 5, Icon: Star },
    { id: 'watch', label: isPt ? 'Maratonista (10+ EPs)' : 'Binger (10+ EPs)', unlocked: episodes >= 10, Icon: Trophy },
    { id: 'op', label: isPt ? 'Ouvido de Ouro (OP)' : 'Golden Ear (OP)', unlocked: opBest >= 3, Icon: Headphones },
    { id: 'daily', label: isPt ? 'Detetive Diário' : 'Daily Sleuth', unlocked: dailyWins >= 1, Icon: Sparkles }
  ];

  function downloadFounderPng() {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1200, 630);
    grad.addColorStop(0, '#09090b');
    grad.addColorStop(0.55, '#181326');
    grad.addColorStop(1, '#0c111d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 630);

    // Subtle accent glow
    const glow = ctx.createRadialGradient(1020, 120, 40, 1020, 120, 440);
    glow.addColorStop(0, 'rgba(139, 92, 246, 0.32)');
    glow.addColorStop(1, 'rgba(139, 92, 246, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1200, 630);

    // Hairline border
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(40, 40, 1120, 550);

    // Brand kicker
    ctx.fillStyle = '#a78bfa';
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    ctx.fillText('ANIME LOFT  ·  MEMBRO FUNDADOR v1.0', 84, 122);

    // Nickname
    ctx.fillStyle = '#fafafa';
    ctx.font = '800 64px system-ui, -apple-system, sans-serif';
    ctx.fillText((nickname || (isPt ? 'Otaku do Loft' : 'Loft Viewer')).slice(0, 22), 84, 212);

    // Level line
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 28px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `Nível ${level} · ${xp} XP · Desde ${founder.joinedAt || '2026'}`,
      84,
      268
    );

    // Stats grid
    const statsList = [
      [isPt ? 'Episódios' : 'Episodes', String(episodes)],
      [isPt ? 'Capítulos' : 'Chapters', String(chapters)],
      [isPt ? 'Favoritos' : 'Favorites', String(favorites)],
      ['OP Quiz', String(opBest)]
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

    // Footer
    ctx.fillStyle = '#71717a';
    ctx.font = '600 22px monospace';
    ctx.fillText('loft-anime.iam0din6.workers.dev', 84, 542);
    ctx.fillStyle = '#818cf8';
    ctx.fillText('discord.gg/3qeKkseWSs', 820, 542);

    const a = document.createElement('a');
    a.download = `anime-loft-fundador-${(nickname || 'perfil').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  }

  async function copyDiscordCard() {
    const text = isPt
      ? `🏅 Sou Membro Fundador v1.0 do Anime Loft!\nNível ${level} (${xp} XP) · ${episodes} EPs · ${chapters} caps · ${favorites} favs · Recorde OP Quiz: ${opBest}\nVem curtir com a gente: https://loft-anime.iam0din6.workers.dev`
      : `🏅 I'm an Anime Loft v1.0 Founder!\nLevel ${level} (${xp} XP) · ${episodes} EPs · ${chapters} ch · ${favorites} favs · OP Quiz best: ${opBest}\nJoin us: https://loft-anime.iam0din6.workers.dev`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* ignore */
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-accent-hi/30 bg-gradient-to-br from-surface via-card/90 to-surface p-5 shadow-lg sm:p-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-accent-hi">
            <Award className="h-4 w-4" aria-hidden="true" />
            <span>{isPt ? 'Selo Membro Fundador · v1.0' : 'Founder Member · v1.0'}</span>
            {founder.joinedAt && (
              <>
                <span aria-hidden="true" className="text-line/50">·</span>
                <span className="font-mono text-muted">{founder.joinedAt}</span>
              </>
            )}
          </div>

          <div>
            <h2 className="font-display text-2xl font-bold text-text">
              {nickname || (isPt ? 'Otaku do Loft' : 'Loft Viewer')}
            </h2>
            <p className="mt-0.5 text-xs text-muted sm:text-sm">
              {isPt
                ? `Nível ${level} · ${xp} XP acumulado — obrigado por estar desde o lançamento!`
                : `Level ${level} · ${xp} XP — thanks for being here at launch!`}
            </p>
          </div>

          <div className="max-w-md space-y-1">
            <div className="h-2 w-full overflow-hidden rounded-full bg-raised">
              <div className="h-full rounded-full bg-accent-hi transition-all" style={{ width: `${levelPct}%` }} />
            </div>
            <p className="font-mono text-[11px] text-muted">{levelPct}% → {isPt ? `Nível ${level + 1}` : `Level ${level + 1}`}</p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs">
            {badges.map((b) => {
              const Icon = b.Icon;
              return (
                <span
                  key={b.id}
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    b.unlocked ? 'text-text' : 'text-muted/50'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${b.unlocked ? 'text-amber-400' : 'text-muted/40'}`}
                    aria-hidden="true"
                  />
                  <span>{b.label}</span>
                </span>
              );
            })}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2.5 lg:flex-col">
          <button
            type="button"
            onClick={downloadFounderPng}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-accent px-5 text-xs font-semibold text-white transition-colors hover:bg-accent-hi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{isPt ? 'Baixar Cartão PNG' : 'Download PNG Card'}</span>
          </button>
          <button
            type="button"
            onClick={() => void copyDiscordCard()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line/20 bg-card px-5 text-xs font-semibold text-text transition-colors hover:border-accent-hi/60 hover:bg-raised"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? (isPt ? 'Copiado!' : 'Copied!') : isPt ? 'Copiar pro Discord' : 'Copy for Discord'}</span>
          </button>
          <a
            href={DISCORD_INVITE}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#5865F2] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#4752c4]"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>{isPt ? 'Postar no Discord' : 'Share on Discord'}</span>
          </a>
        </div>
      </div>
    </section>
  );
}
