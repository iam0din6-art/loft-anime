'use client';

import { useLocale } from 'next-intl';
import { BookOpen, Clock, Compass, Flame, Heart, ShieldAlert, Sparkles } from 'lucide-react';
import { Link } from '@/i18n/navigation';

export function MoodDiscoveryStrip() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');

  const title = isPt
    ? 'O que combina com agora?'
    : isEs
      ? '¿Qué te apetece ver ahora?'
      : 'Pick your vibe tonight';

  const moods = [
    {
      href: '/browse?genre=Action&sort=SCORE_DESC',
      label: isPt ? 'Ação Épica' : isEs ? 'Acción Épica' : 'Epic Action',
      sub: isPt ? 'Lutas e adrenalina' : 'High-energy hits',
      Icon: Flame,
      accent: 'from-orange-500/20 to-red-500/10 text-orange-300'
    },
    {
      href: '/browse?genre=Slice%20of%20Life&sort=SCORE_DESC',
      label: isPt ? 'Conforto' : isEs ? 'Confort' : 'Cozy & Chill',
      sub: isPt ? 'Leve e relaxante' : 'Feel-good stories',
      Icon: Sparkles,
      accent: 'from-emerald-500/20 to-teal-500/10 text-emerald-300'
    },
    {
      href: '/browse?genre=Mystery&sort=SCORE_DESC',
      label: isPt ? 'Suspense' : isEs ? 'Suspenso' : 'Mind-Benders',
      sub: isPt ? 'Reviravoltas e mistério' : 'Plot twists & thrill',
      Icon: ShieldAlert,
      accent: 'from-violet-500/20 to-indigo-500/10 text-violet-300'
    },
    {
      href: '/browse?genre=Romance&sort=SCORE_DESC',
      label: isPt ? 'Romance' : isEs ? 'Romance' : 'Romance',
      sub: isPt ? 'Histórias marcantes' : 'Heartfelt favorites',
      Icon: Heart,
      accent: 'from-pink-500/20 to-rose-500/10 text-pink-300'
    },
    {
      href: '/browse?length=short&sort=SCORE_DESC',
      label: isPt ? 'Curtos' : isEs ? 'Cortos' : 'Quick Binge',
      sub: isPt ? 'Até 12 episódios' : '12 episodes or less',
      Icon: Clock,
      accent: 'from-sky-500/20 to-cyan-500/10 text-sky-300'
    },
    {
      href: '/manga?country=KR&sort=TRENDING_DESC',
      label: 'Manhwas',
      sub: isPt ? 'Coreanos em alta' : 'Trending Korean webtoons',
      Icon: BookOpen,
      accent: 'from-amber-500/20 to-yellow-500/10 text-amber-300'
    }
  ];

  return (
    <section className="wrap mt-8 md:mt-10" aria-label={title}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-text md:text-xl">
          <Compass className="h-[18px] w-[18px] shrink-0 text-accent-hi" aria-hidden="true" />
          <span>{title}</span>
        </h2>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {moods.map(({ href, label, sub, Icon, accent }) => (
          <Link
            key={href}
            href={href}
            className="group flex min-h-[78px] flex-col justify-between gap-2 rounded-2xl border border-line/15 bg-surface/85 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent-hi/55 hover:bg-raised"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br ${accent}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-text group-hover:text-accent-hi">{label}</p>
              <p className="truncate text-[11px] text-muted">{sub}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
