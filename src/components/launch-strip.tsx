'use client';

import { Award, CalendarDays, Headphones, MessageCircle, Sparkles } from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';

const DISCORD_INVITE = 'https://discord.gg/3qeKkseWSs';

export function LaunchStrip() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');

  const items = [
    {
      href: '/play?tab=opquiz',
      Icon: Headphones,
      title: isPt ? 'Adivinhe a OP' : 'Guess the OP',
      desc: isPt ? 'Desafio musical com aberturas oficiais' : 'Official opening audio challenge',
      accent: 'text-accent-hi bg-accent/15'
    },
    {
      href: '/play?tab=daily',
      Icon: CalendarDays,
      title: isPt ? 'Desafio Diário' : 'Daily Challenge',
      desc: isPt ? '1 anime secreto por dia pro Discord' : '1 secret anime daily for Discord',
      accent: 'text-amber-400 bg-amber-500/15'
    },
    {
      href: '/play?tab=mood',
      Icon: Sparkles,
      title: isPt ? 'Humor do Dia' : 'Mood Picker',
      desc: isPt ? 'Escolha o clima e descubra algo novo' : 'Pick your vibe and jump right in',
      accent: 'text-sky-400 bg-sky-500/15'
    },
    {
      href: '/stats',
      Icon: Award,
      title: isPt ? 'Selo Fundador' : 'Founder Badge',
      desc: isPt ? 'Gere seu cartão v1.0 em PNG' : 'Download your v1.0 PNG card',
      accent: 'text-emerald-400 bg-emerald-500/15'
    }
  ];

  return (
    <section className="wrap py-4 md:py-6" aria-label={isPt ? 'Destaques do lançamento' : 'Launch highlights'}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line/12 pb-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted">
          <span className="text-text">{isPt ? 'Especial de Lançamento' : 'Launch Specials'}</span>
          <span aria-hidden="true" className="text-line/50">·</span>
          <span>{isPt ? '100% gratuito' : '100% free'}</span>
        </div>
        <a
          href={DISCORD_INVITE}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[#8a94ff] transition-colors hover:text-[#b4bcff]"
        >
          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isPt ? 'Entrar no Discord' : 'Join Discord'}</span>
        </a>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item) => {
          const Icon = item.Icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group flex min-h-[76px] items-center gap-3.5 rounded-2xl border border-line/15 bg-surface/80 p-3.5 transition-colors hover:border-accent-hi/60 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
            >
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${item.accent}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-text group-hover:text-accent-hi">
                  {item.title}
                </p>
                <p className="truncate text-xs text-muted">{item.desc}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
