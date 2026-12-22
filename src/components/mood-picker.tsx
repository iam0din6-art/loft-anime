'use client';

import { Flame, Ghost, Heart, Laugh, MoonStar, Sparkles } from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';

const MOODS = [
  {
    id: 'epic',
    href: '/browse?genre=Action&minScore=78&sort=SCORE_DESC',
    Icon: Flame,
    ptTitle: 'Épico & Ação',
    ptDesc: 'Lutas intensas, trilha marcante e adrenalina.',
    enTitle: 'Epic & Action',
    enDesc: 'Intense battles, bold soundtracks, high stakes.',
    iconCls: 'bg-orange-500/15 text-orange-400'
  },
  {
    id: 'chill',
    href: '/browse?genre=Slice%20of%20Life&minScore=72&sort=SCORE_DESC',
    Icon: MoonStar,
    ptTitle: 'Calmo & Conforto',
    ptDesc: 'Para desacelerar, tomar um café e relaxar.',
    enTitle: 'Cozy & Chill',
    enDesc: 'Slow down, unwind, and enjoy the vibe.',
    iconCls: 'bg-sky-500/15 text-sky-400'
  },
  {
    id: 'laugh',
    href: '/browse?genre=Comedy&minScore=74&sort=POPULARITY_DESC',
    Icon: Laugh,
    ptTitle: 'Rir até cansar',
    ptDesc: 'Comédias certeiras para levantar o humor.',
    enTitle: 'Laugh out loud',
    enDesc: 'Sharp comedies to brighten your day.',
    iconCls: 'bg-amber-500/15 text-amber-400'
  },
  {
    id: 'feels',
    href: '/browse?genre=Drama&minScore=80&sort=SCORE_DESC',
    Icon: Heart,
    ptTitle: 'Quero me emocionar',
    ptDesc: 'Histórias profundas que ficam na cabeça.',
    enTitle: 'All the feels',
    enDesc: 'Deep stories that stay with you.',
    iconCls: 'bg-rose-500/15 text-rose-400'
  },
  {
    id: 'tense',
    href: '/browse?genre=Thriller&minScore=76&sort=SCORE_DESC',
    Icon: Ghost,
    ptTitle: 'Mistério & Tensão',
    ptDesc: 'Reviravoltas, suspense e zero tédio.',
    enTitle: 'Mystery & Tension',
    enDesc: 'Plot twists, suspense, and nonstop hooks.',
    iconCls: 'bg-violet-500/15 text-violet-400'
  },
  {
    id: 'short',
    href: '/browse?length=short&minScore=75&sort=SCORE_DESC',
    Icon: Sparkles,
    ptTitle: 'Curto para hoje',
    ptDesc: 'Séries enxutas (até 13 eps) para maratonar.',
    enTitle: 'Short & sweet',
    enDesc: 'Tight series (up to 13 eps) you can finish fast.',
    iconCls: 'bg-emerald-500/15 text-emerald-400'
  }
] as const;

export function MoodPicker() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');

  return (
    <section className="space-y-4">
      <div className="border-b border-line/10 pb-2.5">
        <h2 className="font-display text-xl font-bold text-text">
          {isPt ? 'Qual é o seu humor hoje?' : 'What’s your mood today?'}
        </h2>
        <p className="mt-1 text-xs text-muted sm:text-sm">
          {isPt
            ? 'Escolha o clima do momento e abrimos o catálogo já filtrado para você.'
            : 'Pick a vibe and jump straight into a curated browse filter.'}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {MOODS.map((m) => {
          const Icon = m.Icon;
          return (
            <Link
              key={m.id}
              href={m.href}
              className="group flex min-h-[84px] items-start gap-3.5 rounded-2xl border border-line/15 bg-surface/85 p-4 transition-colors hover:border-accent-hi/60 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
            >
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${m.iconCls}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-text group-hover:text-accent-hi">
                  {isPt ? m.ptTitle : m.enTitle}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  {isPt ? m.ptDesc : m.enDesc}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
