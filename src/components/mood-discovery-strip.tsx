'use client';

import { useLocale } from 'next-intl';
import { BookOpen, ChevronRight, Clock, Flame, Heart, ShieldAlert, Sparkles } from 'lucide-react';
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
  const seeAll = isPt ? 'Explorar' : isEs ? 'Explorar' : 'Explore';

  const moods = [
    {
      href: '/browse?genre=Action&sort=SCORE_DESC',
      label: isPt ? 'Ação Épica' : isEs ? 'Acción Épica' : 'Epic Action',
      sub: isPt ? 'Lutas e adrenalina' : 'High-energy hits',
      Icon: Flame,
      hex: '#f97316'
    },
    {
      href: '/browse?genre=Slice%20of%20Life&sort=SCORE_DESC',
      label: isPt ? 'Conforto' : isEs ? 'Confort' : 'Cozy & Chill',
      sub: isPt ? 'Leve e relaxante' : 'Feel-good stories',
      Icon: Sparkles,
      hex: '#10b981'
    },
    {
      href: '/browse?genre=Mystery&sort=SCORE_DESC',
      label: isPt ? 'Suspense' : isEs ? 'Suspenso' : 'Mind-Benders',
      sub: isPt ? 'Reviravoltas e mistério' : 'Plot twists & thrill',
      Icon: ShieldAlert,
      hex: '#8b5cf6'
    },
    {
      href: '/browse?genre=Romance&sort=SCORE_DESC',
      label: isPt ? 'Romance' : isEs ? 'Romance' : 'Romance',
      sub: isPt ? 'Histórias marcantes' : 'Heartfelt favorites',
      Icon: Heart,
      hex: '#fb7185'
    },
    {
      href: '/browse?length=short&sort=SCORE_DESC',
      label: isPt ? 'Curtos' : isEs ? 'Cortos' : 'Quick Binge',
      sub: isPt ? 'Até 12 episódios' : '12 episodes or less',
      Icon: Clock,
      hex: '#38bdf8'
    },
    {
      href: '/manga?country=KR&sort=TRENDING_DESC',
      label: 'Manhwas',
      sub: isPt ? 'Coreanos em alta' : 'Trending Korean webtoons',
      Icon: BookOpen,
      hex: '#f59e0b'
    }
  ];

  return (
    <section className="wrap mt-9 md:mt-11" aria-label={title}>
      <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-text/[0.08] pb-2.5">
        <h2 className="text-lg font-semibold tracking-tight text-text md:text-2xl">
          {title}
        </h2>
        <Link
          href="/browse"
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-accent-hi transition-colors hover:text-accent md:text-sm"
        >
          <span>{seeAll}</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {moods.map(({ href, label, sub, Icon, hex }) => (
          <Link
            key={href}
            href={href}
            className="group relative flex min-h-[82px] flex-col justify-between gap-2 overflow-hidden rounded-xl border border-text/[0.08] bg-surface/80 p-3.5 transition-[transform,border-color,background-color] duration-200 hover:-translate-y-0.5 hover:border-text/[0.2] hover:bg-raised"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-20"
              style={{ background: `radial-gradient(circle at 85% 15%, ${hex}, transparent 72%)` }}
            />
            <div className="relative flex items-center justify-between gap-2">
              <Icon className="h-4 w-4 text-accent-hi transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
              <ChevronRight
                className="h-3.5 w-3.5 text-muted opacity-0 transition-[opacity,transform,color] duration-200 group-hover:translate-x-0.5 group-hover:text-text group-hover:opacity-100"
                aria-hidden="true"
              />
            </div>
            <div className="relative min-w-0">
              <p className="truncate text-sm font-semibold text-text group-hover:text-accent-hi">{label}</p>
              <p className="truncate text-[11px] text-muted">{sub}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
