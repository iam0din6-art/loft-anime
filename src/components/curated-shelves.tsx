'use client';

import { ArrowRight, Clock, Film, Flame, Radio, Sparkles, Star } from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';

interface ShelfItem {
  href: string;
  title: string;
  subtitle: string;
  Icon: typeof Clock;
}

export function CuratedShelves() {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');

  const shelves: ShelfItem[] = isPt
    ? [
        {
          href: '/browse?sort=TRENDING_DESC',
          title: 'Em alta agora',
          subtitle: 'Os títulos mais assistidos hoje',
          Icon: Flame
        },
        {
          href: '/browse?status=RELEASING&sort=TRENDING_DESC',
          title: 'Lançamentos da temporada',
          subtitle: 'Episódios novos toda semana',
          Icon: Radio
        },
        {
          href: '/browse?genre=Action&minScore=75&sort=POPULARITY_DESC',
          title: 'Ação e aventura',
          subtitle: 'Shonen e batalhas épicas',
          Icon: Sparkles
        },
        {
          href: '/browse?length=short&minScore=75&sort=SCORE_DESC',
          title: 'Curtos para maratonar',
          subtitle: 'Até 13 episódios · nota 7.5+',
          Icon: Clock
        },
        {
          href: '/browse?minScore=80&sort=SCORE_DESC',
          title: 'Aclamados pela crítica',
          subtitle: 'Nota média acima de 8.0',
          Icon: Star
        },
        {
          href: '/browse?format=MOVIE&minScore=75&sort=SCORE_DESC',
          title: 'Filmes imperdíveis',
          subtitle: 'Longas bem avaliados',
          Icon: Film
        }
      ]
    : isEs
      ? [
          {
            href: '/browse?sort=TRENDING_DESC',
            title: 'En tendencia ahora',
            subtitle: 'Lo más visto esta semana',
            Icon: Flame
          },
          {
            href: '/browse?status=RELEASING&sort=TRENDING_DESC',
            title: 'En emisión',
            subtitle: 'Nuevos episodios cada semana',
            Icon: Radio
          },
          {
            href: '/browse?genre=Action&minScore=75&sort=POPULARITY_DESC',
            title: 'Acción y aventura',
            subtitle: 'Batallas épicas y shonen',
            Icon: Sparkles
          },
          {
            href: '/browse?length=short&minScore=75&sort=SCORE_DESC',
            title: 'Cortos para maratonear',
            subtitle: 'Hasta 13 episodios · nota 7.5+',
            Icon: Clock
          },
          {
            href: '/browse?minScore=80&sort=SCORE_DESC',
            title: 'Aclamados',
            subtitle: 'Nota media mayor a 8.0',
            Icon: Star
          },
          {
            href: '/browse?format=MOVIE&minScore=75&sort=SCORE_DESC',
            title: 'Películas imperdibles',
            subtitle: 'Largometrajes destacados',
            Icon: Film
          }
        ]
      : [
          {
            href: '/browse?sort=TRENDING_DESC',
            title: 'Trending now',
            subtitle: 'Most watched this week',
            Icon: Flame
          },
          {
            href: '/browse?status=RELEASING&sort=TRENDING_DESC',
            title: 'Currently airing',
            subtitle: 'Fresh episodes every week',
            Icon: Radio
          },
          {
            href: '/browse?genre=Action&minScore=75&sort=POPULARITY_DESC',
            title: 'Action & adventure',
            subtitle: 'Top shonen and epic battles',
            Icon: Sparkles
          },
          {
            href: '/browse?length=short&minScore=75&sort=SCORE_DESC',
            title: 'Weekend binges',
            subtitle: 'Up to 13 episodes · 7.5+',
            Icon: Clock
          },
          {
            href: '/browse?minScore=80&sort=SCORE_DESC',
            title: 'Critically acclaimed',
            subtitle: 'Mean score 8.0 or higher',
            Icon: Star
          },
          {
            href: '/browse?format=MOVIE&minScore=75&sort=SCORE_DESC',
            title: 'Essential movies',
            subtitle: 'Top-rated feature films',
            Icon: Film
          }
        ];

  const heading = isPt
    ? 'Prateleiras temáticas'
    : isEs
      ? 'Colecciones temáticas'
      : 'Curated collections';

  return (
    <section className="wrap mt-10 md:mt-12" aria-label={heading}>
      <div className="loft-section-head mb-5">
        <h2 className="font-display text-lg font-semibold tracking-tight text-text md:text-2xl">
          {heading}
        </h2>
        <Link
          href="/browse"
          className="whitespace-nowrap text-xs font-medium text-muted transition-colors duration-150 hover:text-text md:text-sm"
        >
          {isPt ? 'Explorar tudo' : isEs ? 'Explorar todo' : 'Explore all'}
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-3">
        {shelves.map(({ href, title, subtitle, Icon }) => (
          <Link
            key={href}
            href={href}
            data-nav-card="true"
            className="group flex min-h-[66px] items-center justify-between gap-3 rounded-xl border border-text/[0.08] bg-surface/65 px-4 py-3 transition-colors duration-150 hover:border-text/[0.2] hover:bg-raised/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-raised text-accent-hi transition-colors duration-150 group-hover:bg-accent group-hover:text-white">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-text">
                  {title}
                </p>
                <p className="truncate text-xs text-muted">{subtitle}</p>
              </div>
            </div>
            <ArrowRight
              className="h-4 w-4 shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-text"
              aria-hidden="true"
            />
          </Link>
        ))}
      </div>
    </section>
  );
}
