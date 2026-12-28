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
      desc: isPt ? 'Ouça e acerte a abertura' : 'Listen and name the opening'
    },
    {
      href: '/play?tab=daily',
      Icon: CalendarDays,
      title: isPt ? 'Desafio Diário' : 'Daily Challenge',
      desc: isPt ? '1 anime secreto por dia' : '1 secret anime each day'
    },
    {
      href: '/play?tab=roulette',
      Icon: Dices,
      title: isPt ? 'Roleta' : 'Roulette',
      desc: isPt ? 'Descubra o que ver agora' : 'Pick what to watch next'
    },
    {
      href: '/profile',
      Icon: Users,
      title: isPt ? 'Perfil & Colegas' : 'Profile & Friends',
      desc: isPt ? 'Compartilhe com privacidade' : 'Share with privacy controls'
    }
  ];

  return (
    <section className="wrap py-4 md:py-6" aria-label={isPt ? 'Atalhos rápidos' : 'Quick shortcuts'}>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
        {items.map((item) => {
          const Icon = item.Icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group flex min-h-[64px] items-center gap-3 rounded-xl border border-text/[0.08] bg-surface/70 px-3.5 py-2.5 transition-colors duration-150 hover:border-text/[0.18] hover:bg-raised/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-raised text-accent-hi transition-colors duration-150 group-hover:bg-accent group-hover:text-white">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-text sm:text-sm">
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
