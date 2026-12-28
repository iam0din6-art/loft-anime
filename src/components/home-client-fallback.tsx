'use client';

import { useCallback, useEffect, useState } from 'react';
import { BookOpen, CalendarClock, ChevronRight, Clapperboard, Play, RefreshCw, Star, Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import {
  ALL_ANILIST_GENRES,
  ANILIST_API,
  HOME_MANGA_QUERY,
  HOME_QUERY,
  coverOf,
  currentSeason,
  getDailySpotlight,
  titleOf,
  type HomeData,
  type MangaMedia,
  type Media
} from '@/lib/anilist-helpers';
import { fallbackHomeDataClient, readAdultCookieBrowser } from '@/lib/catalog-fallback';
import { POPULAR_STUDIOS } from '@/lib/studios';
import { AnimeCard } from './anime-card';
import { ContinueReadingManga } from './continue-reading-manga';
import { ContinueWatching } from './continue-watching';
import { HeroCarousel, type HeroSlide } from './hero-carousel';
import { HomeTabs } from './home-tabs';
import { MangaCard } from './manga-card';
import { RailScroller } from './rail-scroller';

const STUDIO_ACCENTS: Record<number, string> = {
  569: '#ef4444',
  43: '#38bdf8',
  2: '#fb7185',
  11: '#f59e0b',
  4: '#22c55e',
  858: '#06b6d4',
  561: '#a855f7',
  21: '#10b981',
  6222: '#ec4899',
  803: '#f97316',
  10: '#6366f1',
  44: '#e11d48'
};

const GENRE_ACCENTS: Record<string, string> = {
  Action: '#ef4444',
  Adventure: '#f59e0b',
  Comedy: '#fbbf24',
  Drama: '#8b5cf6',
  Ecchi: '#f43f5e',
  Fantasy: '#a855f7',
  Hentai: '#dc2626',
  Horror: '#64748b',
  'Mahou Shoujo': '#ec4899',
  Mecha: '#06b6d4',
  Music: '#14b8a6',
  Mystery: '#6366f1',
  Psychological: '#7c3aed',
  Romance: '#fb7185',
  'Sci-Fi': '#0ea5e9',
  'Slice of Life': '#10b981',
  Sports: '#f97316',
  Supernatural: '#3b82f6',
  Thriller: '#e11d48'
};

function stripHtml(html?: string | null, maxLen = 140): string {
  if (!html) return '';
  const clean = html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 75 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}


function isEmptyData(d: HomeData | null): boolean {
  return !d || (!d.trending.length && !d.season.length && !d.airing.length && !d.top.length);
}

function pickMidSpotlight(data: HomeData, heroIds: Set<number>): Media | null {
  const pool = [...data.top, ...data.classics, ...data.movies, ...data.trending];
  const withBanner = pool.find((m) => !heroIds.has(m.id) && Boolean(m.bannerImage));
  return withBanner || pool.find((m) => !heroIds.has(m.id)) || pool[0] || null;
}

function ClientRankBadge({ rank }: { rank: number }) {
  const isTop3 = rank <= 3;
  const isDouble = rank >= 10;
  const viewWidth = isDouble ? 104 : 68;
  const strokeColor = isTop3 ? '#f5b041' : 'rgb(var(--c-accent-hi))';

  return (
    <div
      className={`flex h-[216px] shrink-0 items-end justify-end pb-0.5 sm:h-[252px] md:h-[276px] ${
        isDouble ? 'w-14 sm:w-[68px] md:w-[76px]' : 'w-10 sm:w-12 md:w-14'
      }`}
      aria-hidden="true"
    >
      <svg
        viewBox={`0 0 ${viewWidth} 110`}
        className="h-[74px] w-full overflow-visible sm:h-[88px] md:h-[96px]"
        style={{
          filter: isTop3
            ? 'drop-shadow(0 6px 14px rgba(245, 176, 65, 0.28))'
            : 'drop-shadow(0 6px 14px rgb(var(--c-accent) / 0.26))'
        }}
      >
        <text
          x={viewWidth - 3}
          y="98"
          textAnchor="end"
          fill="rgb(var(--c-card) / 0.9)"
          stroke={strokeColor}
          strokeWidth="3.2"
          strokeLinejoin="round"
          paintOrder="stroke fill"
          className="font-display font-black"
          style={{
            fontSize: isDouble ? '82px' : '96px',
            letterSpacing: isDouble ? '-0.06em' : '-0.02em'
          }}
        >
          {rank}
        </text>
      </svg>
    </div>
  );
}

function ClientRow({
  title,
  items,
  locale,
  href = '/browse',
  ranked = false,
  seeAllLabel,
  airingLabel
}: {
  title: string;
  items: Media[];
  locale: string;
  href?: string;
  ranked?: boolean;
  seeAllLabel: string;
  airingLabel: string;
}) {
  if (!items.length) return null;
  const displayItems = ranked ? items.slice(0, 10) : items;

  return (
    <section className="wrap mt-9 md:mt-11">
      <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-line/10 pb-2.5">
        <h2 className="flex items-center gap-2.5 font-display text-lg font-semibold tracking-tight text-text md:text-2xl">
          <span>{title}</span>
          {ranked && <span className="font-mono text-[11px] font-semibold text-accent-hi">Top 10</span>}
        </h2>
        <Link
          href={href}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-accent-hi transition-colors hover:text-accent md:text-sm"
        >
          <span>{seeAllLabel}</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <RailScroller>
        {displayItems.map((m, idx) =>
          ranked ? (
            <div key={m.id} className="flex shrink-0 snap-start items-start gap-1.5 sm:gap-2">
              <ClientRankBadge rank={idx + 1} />
              <div className="w-[144px] sm:w-[168px] md:w-[184px]">
                <AnimeCard media={m} locale={locale} airingLabel={airingLabel} />
              </div>
            </div>
          ) : (
            <div key={m.id} className="w-[148px] shrink-0 snap-start sm:w-[172px] md:w-[188px] lg:w-[196px]">
              <AnimeCard media={m} locale={locale} />
            </div>
          )
        )}
      </RailScroller>
    </section>
  );
}

export function HomeClientFallback({ locale }: { locale: string }) {
  const t = useTranslations('rows');
  const tTabs = useTranslations('tabs');
  const tNav = useTranslations('nav');
  const th = useTranslations('hero');
  const tc = useTranslations('common');
  const tb = useTranslations('browse');

  const [data, setData] = useState<HomeData | null>(null);
  const [manga, setManga] = useState<MangaMedia[]>([]);
  const [allowAdult, setAllowAdult] = useState(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const loadFromBrowser = useCallback(async () => {
    setStatus('loading');
    const adultOn = readAdultCookieBrowser();
    setAllowAdult(adultOn);
    const clause = adultOn ? '' : 'isAdult: false';
    const { season, year } = currentSeason();

    const tryFallback = async () => {
      try {
        const fb = await fallbackHomeDataClient(adultOn);
        if (!isEmptyData(fb.home)) {
          setData(fb.home);
          setManga(fb.manga);
          setStatus('ready');
          return true;
        }
      } catch {
        // ignore fallback error
      }
      return false;
    };

    try {
      const [homeRes, mangaRes] = await Promise.all([
        fetch(ANILIST_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            query: HOME_QUERY.replace(/__ADULT__/g, clause),
            variables: { season, year }
          })
        }),
        fetch(ANILIST_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            query: HOME_MANGA_QUERY.replace(/__ADULT__/g, clause)
          })
        }).catch(() => null)
      ]);

      if (!homeRes.ok) {
        if (await tryFallback()) return;
        setStatus('error');
        return;
      }

      const homeJson = (await homeRes.json()) as {
        data?: {
          trending?: { media?: Media[] };
          season?: { media?: Media[] };
          airing?: { media?: Media[] };
          top?: { media?: Media[] };
          movies?: { media?: Media[] };
          upcoming?: { media?: Media[] };
          classics?: { media?: Media[] };
        };
      };

      const d = homeJson.data;
      const parsed: HomeData | null = d
        ? {
            trending: d.trending?.media ?? [],
            season: d.season?.media ?? [],
            airing: d.airing?.media ?? [],
            top: d.top?.media ?? [],
            movies: d.movies?.media ?? [],
            upcoming: d.upcoming?.media ?? [],
            classics: d.classics?.media ?? []
          }
        : null;

      if (isEmptyData(parsed)) {
        if (await tryFallback()) return;
        setStatus('error');
        return;
      }

      if (mangaRes && mangaRes.ok) {
        try {
          const mj = (await mangaRes.json()) as { data?: { Page?: { media?: MangaMedia[] } } };
          setManga(mj.data?.Page?.media ?? []);
        } catch {
          setManga([]);
        }
      }

      setData(parsed);
      setStatus('ready');
    } catch {
      if (await tryFallback()) return;
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void loadFromBrowser();
  }, [loadFromBrowser]);

  if (status === 'loading') {
    return (
      <div className="wrap py-6" aria-busy="true">
        <div className="h-[clamp(320px,46vh,520px)] w-full animate-pulse rounded-3xl border border-line/15 bg-surface/60" />
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="aspect-[2/3] animate-pulse rounded-2xl border border-line/15 bg-surface/60" />
          ))}
        </div>
      </div>
    );
  }

  if (status === 'error' || !data) {
    return (
      <div className="wrap py-20 text-center text-muted">
        <p className="mb-4">{tb('failed')}</p>
        <button
          type="button"
          onClick={() => void loadFromBrowser()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2.5 font-semibold text-white transition-colors hover:bg-accent-hi"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>{tb('retry')}</span>
        </button>
      </div>
    );
  }

  const heroItems = getDailySpotlight(data);
  const heroIds = new Set(heroItems.map((m) => m.id));
  const midSpotlightItem = pickMidSpotlight(data, heroIds);
  const dayBadge = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit' }).format(new Date());

  const slides: HeroSlide[] = heroItems.map((m) => {
    const baseCover = coverOf(m);
    const wide = m.bannerImage || null;
    return {
      id: m.id,
      title: titleOf(m, locale),
      image: wide || baseCover,
      cover: baseCover,
      isLandscapeBanner: Boolean(wide),
      synopsis: stripHtml(m.description, 140),
      format: m.format,
      year: m.seasonYear,
      episodesText: m.episodes ? tc('episodes', { n: m.episodes }) : null,
      score: m.averageScore ? (m.averageScore / 10).toFixed(1) : null,
      isAdult: m.isAdult,
      genres: m.genres,
      tags: m.tags,
      locale,
      trailerYoutubeId: m.trailer?.site === 'youtube' && m.trailer.id ? m.trailer.id : null
    };
  });

  const spotlightSection = midSpotlightItem ? (() => {
    const baseCover = coverOf(midSpotlightItem);
    const backdrop = midSpotlightItem.bannerImage || baseCover;
    const title = titleOf(midSpotlightItem, locale);
    const score = midSpotlightItem.averageScore ? (midSpotlightItem.averageScore / 10).toFixed(1) : null;
    const metaParts = [midSpotlightItem.format?.replace('_', ' '), midSpotlightItem.seasonYear, score ? `★ ${score}` : null].filter(Boolean);
    const summary = stripHtml(midSpotlightItem.description, 135);
    const isPt = locale.startsWith('pt');
    const isEs = locale.startsWith('es');
    const quickCards = [
      {
        href: '/browse?minScore=80&sort=SCORE_DESC',
        title: isPt ? 'Aclamados (8.0+)' : isEs ? 'Aclamados (8.0+)' : 'Top Rated (8.0+)',
        sub: isPt ? 'Os favoritos da crítica' : isEs ? 'Los mejor puntuados' : 'Highest-scored series & films',
        Icon: Star
      },
      { href: '/browse?length=short&sort=SCORE_DESC', title: t('quickShortTitle'), sub: t('quickShortSub'), Icon: Zap },
      { href: '/schedule', title: t('quickScheduleTitle'), sub: t('quickScheduleSub'), Icon: CalendarClock },
      { href: '/manga?sort=TRENDING_DESC', title: t('quickMangaTitle'), sub: t('quickMangaSub'), Icon: BookOpen }
    ] as const;

    return (
      <section className="wrap mt-10 md:mt-12" aria-label={t('midSpotlightEyebrow')}>
        <div className="grid gap-4 lg:grid-cols-12 lg:items-stretch">
          <article className="group relative flex min-h-[240px] flex-col justify-end overflow-hidden rounded-2xl border border-line/20 bg-surface p-5 shadow-lg sm:min-h-[270px] sm:p-6 lg:col-span-7">
            {backdrop && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={backdrop}
                alt={title}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            )}
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/60 to-black/20" />
            <div className="relative z-10 max-w-xl space-y-2.5">
              <p className="text-xs font-semibold tracking-wide text-accent-hi">{t('midSpotlightEyebrow')}</p>
              <h2 className="text-balance font-display text-2xl font-bold leading-tight text-white sm:text-3xl">{title}</h2>
              {metaParts.length > 0 && <p className="text-xs font-medium tabular-nums text-white/80">{metaParts.join(' · ')}</p>}
              {summary && <p className="line-clamp-2 text-xs leading-relaxed text-white/80 sm:text-sm">{summary}</p>}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Link
                  href={`/watch/${midSpotlightItem.id}`}
                  className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-accent px-5 py-2 text-xs font-bold text-white shadow-md transition-colors hover:bg-accent-hi sm:text-sm"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>{th('watchNow')}</span>
                </Link>
                <Link
                  href={`/anime/${midSpotlightItem.id}`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/25 bg-black/45 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/15 sm:text-sm"
                >
                  <span>{th('details')}</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </article>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5">
            {quickCards.map(({ href, title: cardTitle, sub, Icon }) => (
              <Link
                key={href}
                href={href}
                className="group flex min-h-[112px] flex-col justify-between gap-2 rounded-2xl border border-text/[0.08] bg-surface/85 p-4 transition-[transform,border-color,background-color] duration-200 hover:-translate-y-0.5 hover:border-text/[0.2] hover:bg-raised"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent/15 text-accent-hi transition-colors group-hover:bg-accent group-hover:text-white">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent-hi" aria-hidden="true" />
                </div>
                <div className="space-y-0.5">
                  <h3 className="truncate text-sm font-bold text-text">{cardTitle}</h3>
                  <p className="line-clamp-2 text-xs leading-relaxed text-muted">{sub}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    );
  })() : null;

  const mangaSection = manga.length ? (
    <section className="wrap mt-9 md:mt-11">
      <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-text/[0.08] pb-2.5">
        <h2 className="flex items-center gap-2.5 font-display text-lg font-semibold tracking-tight text-text md:text-2xl">
          <BookOpen className="h-5 w-5 shrink-0 text-accent-hi" aria-hidden="true" />
          <span>{t('trendingManga')}</span>
        </h2>
        <Link href="/manga" className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-accent-hi transition-colors hover:text-accent md:text-sm">
          <span>{t('seeAll')}</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <RailScroller>
        {manga.slice(0, 18).map((m) => (
          <div key={m.id} className="w-[148px] shrink-0 snap-start sm:w-[172px] md:w-[188px] lg:w-[196px]">
            <MangaCard media={m} />
          </div>
        ))}
      </RailScroller>
    </section>
  ) : null;

  const studiosSection = (
    <section className="wrap mt-9 md:mt-11">
      <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-text/[0.08] pb-2.5">
        <h2 className="flex items-center gap-2.5 font-display text-lg font-semibold tracking-tight text-text md:text-2xl">
          <Clapperboard className="h-5 w-5 shrink-0 text-accent-hi" aria-hidden="true" />
          <span>{t('featuredStudios')}</span>
        </h2>
        <Link href="/browse" className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-accent-hi transition-colors hover:text-accent md:text-sm">
          <span>{t('seeAll')}</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {POPULAR_STUDIOS.slice(0, 12).map((studio) => {
          const hex = STUDIO_ACCENTS[studio.id] || '#0193e9';
          return (
            <Link
              key={studio.id}
              href={`/browse?studio=${studio.id}`}
              className="group relative flex min-h-[54px] items-center justify-between gap-2 overflow-hidden rounded-xl border border-text/[0.08] bg-surface/85 px-3.5 py-2.5 transition-[transform,border-color,background-color] duration-200 hover:-translate-y-0.5 hover:border-text/[0.2] hover:bg-raised"
            >
              <span aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-10 transition-opacity duration-200 group-hover:opacity-25" style={{ background: `radial-gradient(circle at 92% 50%, ${hex}, transparent 72%)` }} />
              <span className="relative truncate text-xs font-bold tracking-tight text-text/95 transition-colors group-hover:text-text sm:text-sm">{studio.name}</span>
              <ChevronRight className="relative h-3.5 w-3.5 shrink-0 text-muted opacity-50 transition-[opacity,transform,color] group-hover:translate-x-0.5 group-hover:text-text group-hover:opacity-100" aria-hidden="true" />
            </Link>
          );
        })}
      </div>
    </section>
  );

  const visibleGenres = allowAdult ? ALL_ANILIST_GENRES : ALL_ANILIST_GENRES.filter((g) => g !== 'Hentai');
  const genreSection = (
    <section className="wrap mt-10 md:mt-12">
      <div className="mb-4 border-b border-text/[0.08] pb-2.5">
        <h2 className="font-display text-lg font-semibold tracking-tight text-text md:text-2xl">{t('genres')}</h2>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {visibleGenres.map((g) => {
          const hex = GENRE_ACCENTS[g] || '#0193e9';
          return (
            <Link
              key={g}
              href={`/browse?genre=${encodeURIComponent(g)}`}
              className="group relative flex min-h-[50px] items-center justify-between gap-2 overflow-hidden rounded-xl border border-text/[0.08] bg-surface/80 px-3.5 py-2.5 transition-[transform,border-color,background-color] duration-200 hover:-translate-y-0.5 hover:border-text/[0.2] hover:bg-raised"
            >
              <span aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-10 transition-opacity duration-200 group-hover:opacity-20" style={{ background: `radial-gradient(circle at 90% 50%, ${hex}, transparent 72%)` }} />
              <span className="relative truncate text-xs font-semibold text-text/90 transition-colors group-hover:text-text sm:text-sm">{g}</span>
              <ChevronRight className="relative h-3.5 w-3.5 shrink-0 text-muted opacity-40 transition-[opacity,transform,color] group-hover:translate-x-0.5 group-hover:text-text group-hover:opacity-100" aria-hidden="true" />
            </Link>
          );
        })}
      </div>
    </section>
  );

  const seeAllLabel = t('seeAll');
  const airingLabel = t('airing');

  return (
    <>
      <HeroCarousel
        slides={slides}
        labels={{
          featured: th('featuredDaily', { date: dayBadge }),
          watchNow: th('watchNow'),
          details: th('details'),
          trailer: th('trailer')
        }}
      />
      <HomeTabs
        labels={{
          all: tTabs('all'),
          trending: tTabs('trending'),
          airing: tTabs('airing'),
          movies: tTabs('movies'),
          top10: tTabs('top10'),
          classics: tTabs('classics'),
          upcoming: tTabs('upcoming'),
          manga: tNav('manga')
        }}
        continueSection={<ContinueWatching />}
        continueReadingSection={<ContinueReadingManga className="wrap mt-8 md:mt-10" />}
        trendingSection={<ClientRow title={t('trending')} items={data.trending} locale={locale} href="/browse?sort=TRENDING_DESC" ranked seeAllLabel={seeAllLabel} airingLabel={airingLabel} />}
        seasonSection={<ClientRow title={t('season')} items={data.season} locale={locale} href="/browse?sort=POPULARITY_DESC" seeAllLabel={seeAllLabel} airingLabel={airingLabel} />}
        airingSection={<ClientRow title={t('airing')} items={data.airing} locale={locale} href="/browse?sort=TRENDING_DESC" seeAllLabel={seeAllLabel} airingLabel={airingLabel} />}
        mangaSection={mangaSection}
        studiosSection={studiosSection}
        top10Section={<ClientRow title={t('top10')} items={data.top} locale={locale} href="/browse?sort=SCORE_DESC" ranked seeAllLabel={seeAllLabel} airingLabel={airingLabel} />}
        moviesSection={<ClientRow title={t('movies')} items={data.movies} locale={locale} href="/browse?format=MOVIE" seeAllLabel={seeAllLabel} airingLabel={airingLabel} />}
        spotlightSection={spotlightSection}
        classicsSection={<ClientRow title={t('classics')} items={data.classics} locale={locale} href="/browse?sort=SCORE_DESC" seeAllLabel={seeAllLabel} airingLabel={airingLabel} />}
        upcomingSection={<ClientRow title={t('upcoming')} items={data.upcoming} locale={locale} href="/schedule" seeAllLabel={seeAllLabel} airingLabel={airingLabel} />}
        genreSection={genreSection}
      />
    </>
  );
}
