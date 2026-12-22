'use client';

import { CalendarDays, Dices, Headphones, Users } from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';

export function LaunchStrip() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');

  const items = [
    {
      href: '/play?tab=opquiz',
      Icon: Headphones,
      title: isPt ? 'Adivinhe a OP' : 'Guess the OP',
      desc: isPt ? 'Ouça e acerte a abertura' : 'Listen and name the opening',
      accent: 'text-accent-hi bg-accent/15'
    },
    {
      href: '/play?tab=daily',
      Icon: CalendarDays,
      title: isPt ? 'Desafio Diário' : 'Daily Challenge',
      desc: isPt ? '1 anime secreto por dia' : '1 secret anime each day',
      accent: 'text-amber-400 bg-amber-500/15'
    },
    {
      href: '/play?tab=roulette',
      Icon: Dices,
      title: isPt ? 'Roleta' : 'Roulette',
      desc: isPt ? 'Descubra o que ver agora' : 'Pick what to watch next',
      accent: 'text-sky-400 bg-sky-500/15'
    },
    {
      href: '/profile',
      Icon: Users,
      title: isPt ? 'Perfil & Colegas' : 'Profile & Friends',
      desc: isPt ? 'Compartilhe com privacidade' : 'Share with privacy controls',
      accent: 'text-emerald-400 bg-emerald-500/15'
    }
  ];

  return (
    <section className="wrap py-3 md:py-5" aria-label={isPt ? 'Atalhos rápidos' : 'Quick shortcuts'}>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
        {items.map((item) => {
          const Icon = item.Icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group flex min-h-[68px] items-center gap-3 rounded-2xl border border-line/15 bg-surface/75 px-3.5 py-2.5 transition-colors hover:border-accent-hi/55 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
            >
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${item.accent}`}>
                <Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-text group-hover:text-accent-hi sm:text-sm">
                  {item.title}
                </p>
                <p className="hidden truncate text-xs text-muted sm:block">{item.desc}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
