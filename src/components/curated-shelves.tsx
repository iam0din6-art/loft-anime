'use client';

import { ArrowRight, Clock, Film, Globe2, Languages, Sparkles, Star } from 'lucide-react';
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
          href: '/browse?audio=dub&dubLang=pt&sort=POPULARITY_DESC',
          title: 'Dublados em PT-BR',
          subtitle: 'Áudio em português brasileiro',
          Icon: Languages
        },
        {
          href: '/browse?audio=dub&dubLang=en&sort=POPULARITY_DESC',
          title: 'Dublados em Inglês',
          subtitle: 'Catálogo com dublagem EN',
          Icon: Globe2
        },
        {
          href: '/browse?audio=dub&dubLang=es&sort=POPULARITY_DESC',
          title: 'Dublados em Espanhol',
          subtitle: 'Áudio em espanhol (ES)',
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
            href: '/browse?audio=dub&dubLang=es&sort=POPULARITY_DESC',
            title: 'Doblados al Español',
            subtitle: 'Audio en español (ES)',
            Icon: Sparkles
          },
          {
            href: '/browse?audio=dub&dubLang=pt&sort=POPULARITY_DESC',
            title: 'Doblados en PT-BR',
            subtitle: 'Audio en portugués',
            Icon: Languages
          },
          {
            href: '/browse?audio=dub&dubLang=en&sort=POPULARITY_DESC',
            title: 'Doblados al Inglés',
            subtitle: 'Catálogo con doblaje EN',
            Icon: Globe2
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
            href: '/browse?audio=dub&dubLang=en&sort=POPULARITY_DESC',
            title: 'English Dubs',
            subtitle: 'Titles with EN dubbing',
            Icon: Globe2
          },
          {
            href: '/browse?audio=dub&dubLang=pt&sort=POPULARITY_DESC',
            title: 'Portuguese Dubs',
            subtitle: 'PT-BR audio catalog',
            Icon: Languages
          },
          {
            href: '/browse?audio=dub&dubLang=es&sort=POPULARITY_DESC',
            title: 'Spanish Dubs',
            subtitle: 'Spanish audio catalog',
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
    <section className="wrap mt-8 md:mt-10" aria-label={heading}>
      <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-line/10 pb-2.5">
        <h2 className="font-display text-lg font-semibold tracking-tight text-text md:text-2xl">
          {heading}
        </h2>
        <Link
          href="/browse"
          className="whitespace-nowrap text-xs font-semibold text-accent-hi transition-colors hover:text-accent md:text-sm"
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
            className="group flex min-h-[68px] items-center justify-between gap-3 rounded-2xl border border-line/15 bg-surface/65 px-4 py-3 transition-colors hover:border-accent-hi/55 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-raised text-accent-hi transition-colors group-hover:bg-accent/20">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-text transition-colors group-hover:text-accent-hi">
                  {title}
                </p>
                <p className="truncate text-xs text-muted">{subtitle}</p>
              </div>
            </div>
            <ArrowRight
              className="h-4 w-4 shrink-0 text-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-accent-hi"
              aria-hidden="true"
            />
          </Link>
        ))}
      </div>
    </section>
  );
}
