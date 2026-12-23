import type { Metadata } from 'next';
import { AlertTriangle, Compass, ExternalLink, GitBranch, Play, Sparkles } from 'lucide-react';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { Link } from '@/i18n/navigation';
import { getMedia, getMediaStatus, coverOf, titleOf, serverAdultEnabled, resolveHighResArtwork, Media } from '@/lib/anilist';
import { discoverAdultEpisodeCount } from '@/lib/anime-api';
import { getEpisodeMetadataMap } from '@/lib/episodes';
import { getAnimeThemes } from '@/lib/themes';
import { ADULT_EXTERNAL_SOURCES } from '@/lib/servers';
import { FavoriteButton } from '@/components/favorite-button';
import { AnimeStatusSelector } from '@/components/anime-status-selector';
import { CollectionPickerButton } from '@/components/collection-picker-button';
import { CoverImage } from '@/components/cover-image';
import { TrailerButton } from '@/components/trailer-button';
import { AnimeCard } from '@/components/anime-card';
import { RailScroller } from '@/components/rail-scroller';
import { AnimeDetailTabs } from '@/components/anime-detail-tabs';
import { AnimePeople } from '@/components/anime-people';
import { AnimeReviews } from '@/components/anime-reviews';
import { AnimeThemes } from '@/components/anime-themes';
import { AnimePresenceBridge } from '@/components/discord-presence-tracker';
import { AnimeDubBadges } from '@/components/anime-dub-badges';
import { AiringCountdown } from '@/components/airing-countdown';
import { AnimeDetailClientFallback } from '@/components/anime-detail-client-fallback';
import { ArtworkLightbox } from '@/components/artwork-lightbox';
import { ContentAdvisoryBanner, ContentRatingBadge } from '@/components/content-rating-badge';

export const dynamic = 'force-dynamic';

function strip(html: string | null): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string; id: string }>;
}): Promise<Metadata> {
  const { locale, id } = await params;
  const m = await getMedia(Number(id));
  if (!m) return { title: 'Anime not found — Anime Loft' };
  const title = titleOf(m, locale);
  const desc = strip(m.description).slice(0, 160);
  return {
    title: `${title} — Anime Loft`,
    description: desc || `Watch ${title} on Anime Loft.`,
    openGraph: {
      title: `${title} — Anime Loft`,
      description: desc || undefined,
      images: [{ url: coverOf(m) }]
    }
  };
}

type FranchiseEdge = {
  relationType: string;
  node: Media & { type?: string | null };
};

const RELATION_ORDER: Record<string, number> = {
  PREQUEL: 1,
  PARENT: 2,
  SEQUEL: 3,
  SIDE_STORY: 4,
  ALTERNATIVE: 5,
  SPIN_OFF: 6,
  SUMMARY: 7
};

export default async function AnimePage({
  params
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('hero');
  const tt = await getTranslations();
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) notFound();
  const [{ media: m, unavailable }, allowAdult] = await Promise.all([
    getMediaStatus(numId),
    serverAdultEnabled()
  ]);

  if (!m) {
    if (!unavailable) notFound();
    return (
      <>
        <Header />
        <main id="main" className="min-h-screen">
          <AnimeDetailClientFallback id={numId} locale={locale} allowAdult={allowAdult} />
        </main>
        <Footer />
      </>
    );
  }
  if (m.isAdult && !allowAdult) notFound();

  const title = titleOf(m, locale);
  const romajiSlug =
    Boolean(m.title.romaji) &&
    !m.title.romaji.includes(' ') &&
    m.title.romaji === m.title.romaji.toLowerCase() &&
    m.title.romaji.length <= 16;
  const altTitle =
    m.title.romaji && m.title.romaji !== title && !romajiSlug
      ? m.title.romaji
      : m.title.native && m.title.native !== title
        ? m.title.native
        : m.title.romaji !== title
          ? m.title.romaji
          : null;
  const desc = strip(m.description);
  const studioNode = m.studios?.nodes?.[0];
  const studio = studioNode?.name;
  const studioId = studioNode?.id;
  const score = m.averageScore ? (m.averageScore / 10).toFixed(1) : null;
  const baseCover = coverOf(m);
  const fallbackArt = { poster: baseCover, fanart: m.bannerImage || baseCover };
  const altTitles = Array.from(
    new Set([m.title.romaji, m.title.english].filter((x): x is string => Boolean(x?.trim())))
  );
  const [{ poster: hiCover, fanart: hiBanner }, episodeMetaMap, discoveredAdultCount, themesData] = await Promise.all([
    Promise.race([
      resolveHighResArtwork(m.id, baseCover, m.bannerImage, m.title.romaji || m.title.english, m.isAdult).catch(() => fallbackArt),
      new Promise<{ poster: string; fanart: string }>((resolve) => setTimeout(() => resolve(fallbackArt), 2000))
    ]),
    Promise.race([
      getEpisodeMetadataMap(m.id, locale, m.streamingEpisodes, title).catch(
        (): Awaited<ReturnType<typeof getEpisodeMetadataMap>> => ({})
      ),
      new Promise<Awaited<ReturnType<typeof getEpisodeMetadataMap>>>((resolve) =>
        setTimeout(() => resolve({}), 1000)
      )
    ]),
    m.isAdult && !m.episodes ? discoverAdultEpisodeCount(title, altTitles).catch(() => 0) : Promise.resolve(0),
    !m.isAdult
      ? Promise.race([
          getAnimeThemes(m.idMal).catch(() => ({ openings: [], endings: [] })),
          new Promise<{ openings: string[]; endings: string[] }>((resolve) =>
            setTimeout(() => resolve({ openings: [], endings: [] }), 1200)
          )
        ])
      : Promise.resolve({ openings: [], endings: [] })
  ]);
  const resolvedTotalEpisodes = m.episodes || discoveredAdultCount || (m.isAdult && m.format !== 'MOVIE' ? 1 : null);
  const banner = hiBanner || m.bannerImage || baseCover;
  const cover = hiCover || baseCover;
  const titleClass =
    title.length > 90
      ? 'text-lg leading-snug sm:text-xl md:text-2xl md:leading-snug line-clamp-2'
      : title.length > 48
        ? 'text-xl leading-snug sm:text-2xl md:text-3xl md:leading-tight line-clamp-3'
        : 'text-2xl leading-tight md:text-4xl';

  const canShowAdultRelated = allowAdult && m.isAdult;
  const recommendations = (m.recommendations?.nodes ?? [])
    .map((n) => n.mediaRecommendation)
    .filter((item): item is Media => Boolean(item && (canShowAdultRelated || !item.isAdult)));

  const franchiseRelations: FranchiseEdge[] = (m.relations?.edges ?? [])
    .filter((edge): edge is FranchiseEdge => {
      const relType = edge?.relationType;
      const relNode = edge?.node;
      return Boolean(
        relType &&
          relNode &&
          relNode.type === 'ANIME' &&
          (canShowAdultRelated || !relNode.isAdult) &&
          RELATION_ORDER[relType] !== undefined
      );
    })
    .sort((a, b) => {
      const rankDiff = (RELATION_ORDER[a.relationType] || 99) - (RELATION_ORDER[b.relationType] || 99);
      if (rankDiff !== 0) return rankDiff;
      return (a.node.seasonYear || 9999) - (b.node.seasonYear || 9999);
    });

  const nextEpLabel = m.nextAiringEpisode
    ? tt('detail.nextEpisode', {
        ep: m.nextAiringEpisode.episode,
        date: new Intl.DateTimeFormat(locale, { weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(
          new Date(m.nextAiringEpisode.airingAt * 1000)
        )
      })
    : null;

  const hasOverview = Boolean(desc || m.genres?.length || studio || m.seasonYear);
  const hasFranchise = franchiseRelations.length > 0;
  const hasMoreLikeThis = recommendations.length > 0;
  const startCandidates = franchiseRelations.filter(
    (edge) => edge.relationType === 'PREQUEL' || edge.relationType === 'PARENT'
  );
  const startEntry =
    startCandidates.length > 0
      ? [...startCandidates].sort((a, b) => (a.node.seasonYear || 9999) - (b.node.seasonYear || 9999))[0].node
      : null;

  const overviewSection = (
    <div className="space-y-4 rounded-2xl border border-line/15 bg-surface/75 p-4 backdrop-blur-md md:p-5">
      {desc && (
        <p className="max-w-4xl whitespace-pre-line text-pretty text-sm leading-relaxed text-text/85 md:text-[15px]">
          {desc}
        </p>
      )}

      {!!m.genres?.length && (
        <div className="flex flex-wrap gap-2 border-t border-line/10 pt-3">
          {m.genres.map((g) => (
            <Link
              key={g}
              href={`/browse?genre=${encodeURIComponent(g)}${m.isAdult ? '&adult=1' : ''}`}
              className="rounded-xl border border-line/20 bg-raised/70 px-3.5 py-1.5 text-xs font-semibold text-text/90 transition-colors hover:border-accent-hi hover:bg-raised hover:text-accent-hi"
            >
              {g}
            </Link>
          ))}
        </div>
      )}
    </div>
  );

  const franchiseSection = hasFranchise ? (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {franchiseRelations.map((edge) => {
        const rel = edge.node;
        const relTitle = titleOf(rel, locale);
        return (
          <Link
            key={`${edge.relationType}-${rel.id}`}
            href={`/anime/${rel.id}`}
            className="group flex items-center gap-3 overflow-hidden rounded-xl border border-line/20 bg-surface/80 p-2.5 transition-colors hover:border-accent-hi hover:bg-raised"
          >
            <div className="aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-lg bg-card">
              <CoverImage
                src={coverOf(rel)}
                animeId={rel.id}
                isAdult={rel.isAdult}
                alt={relTitle}
                fallbackTitle={relTitle}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-accent-hi">
                {tt(`detail.relations.${edge.relationType}`)}
              </span>
              <p className="mt-0.5 line-clamp-2 text-xs font-semibold text-text group-hover:text-accent-hi">
                {relTitle}
              </p>
              <span className="mt-1 flex items-center gap-1.5 text-[11px] tabular-nums text-muted">
                {rel.format && <span>{rel.format}</span>}
                {rel.seasonYear && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{rel.seasonYear}</span>
                  </>
                )}
              </span>
            </div>
          </Link>
        );
      })}
    </div>
  ) : null;

  const moreLikeThisSection = hasMoreLikeThis ? (
    <RailScroller>
      {recommendations.map((rec) => (
        <div key={rec.id} className="w-[146px] shrink-0 snap-start sm:w-[172px] md:w-[192px]">
          <AnimeCard media={rec} locale={locale} />
        </div>
      ))}
    </RailScroller>
  ) : null;

  return (
    <>
      <AnimePresenceBridge animeId={m.id} title={title} cover={cover} genres={m.genres} />
      <Header />
      <main id="main" className="min-h-screen">
        <div className="relative h-[220px] w-full overflow-hidden bg-card md:h-[380px]">
          <CoverImage src={banner} fallbackSrc={m.bannerImage || baseCover} animeId={m.id} imageRole="banner" preferHighRes isAdult={m.isAdult} fallbackTitle={title} loading="eager" className="h-full w-full object-cover" />
          {m.coverImage.color && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-35"
              style={{
                background: `radial-gradient(circle at 20% 80%, ${m.coverImage.color}, transparent 65%)`
              }}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/85 to-black/35" />
          <div className="absolute inset-0 bg-gradient-to-r from-bg/95 via-bg/55 to-transparent" />
        </div>

        <div className="wrap relative z-10 -mt-20 md:-mt-28">
          <div className="flex flex-col gap-6 md:flex-row md:items-end">
            <div className="aspect-[2/3] w-32 shrink-0 overflow-hidden rounded-2xl border border-line/30 bg-card shadow-2xl md:w-48">
              <ArtworkLightbox
                poster={cover}
                banner={banner}
                title={title}
                animeId={m.id}
                mediaType="anime"
                isAdult={m.isAdult}
                className="h-full w-full"
              >
                <CoverImage src={cover} fallbackSrc={baseCover} animeId={m.id} isAdult={m.isAdult} alt={title} fallbackTitle={title} loading="eager" className="h-full w-full object-cover" />
              </ArtworkLightbox>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2.5 pb-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
                {m.status && <span className="rounded-md bg-raised px-2 py-0.5 text-text">{m.status}</span>}
                {m.format && <span>{m.format}</span>}
                {score && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums text-amber-400">★ {score}</span>
                  </>
                )}
                <ContentRatingBadge
                  isAdult={m.isAdult}
                  genres={m.genres}
                  tags={m.tags}
                  locale={locale}
                  size="sm"
                />
              </div>
              <h1 title={title} className={`text-balance font-display font-bold tracking-tight text-text drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)] ${titleClass}`}>
                {title}
              </h1>
              {altTitle && <p title={altTitle} className="line-clamp-1 text-sm text-muted">{altTitle}</p>}
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums text-muted">
                {m.seasonYear && <span>{m.seasonYear}</span>}
                {resolvedTotalEpisodes && <span>{tt('common.episodes', { n: resolvedTotalEpisodes })}</span>}
                {m.duration && <span>{m.duration} min</span>}
                {studio &&
                  (studioId ? (
                    <Link href={`/browse?studio=${studioId}${m.isAdult ? '&adult=1' : ''}`} className="font-medium text-accent-hi hover:underline">
                      {studio}
                    </Link>
                  ) : (
                    <span>{studio}</span>
                  ))}
                {m.nextAiringEpisode && nextEpLabel && (
                  <AiringCountdown
                    airingAt={m.nextAiringEpisode.airingAt}
                    baseLabel={nextEpLabel}
                    animeId={m.id}
                    animeTitle={title}
                    episode={m.nextAiringEpisode.episode}
                    reminderLabel={tt('detail.addToCalendar')}
                  />
                )}
              </div>
              <AnimeDubBadges
                animeId={m.id}
                title={title}
                format={m.format}
                officialDubLangs={m.officialDubLangs || []}
              />
              <div className="mt-1 flex flex-wrap gap-2.5">
                <Link href={`/watch/${m.id}`} className="loft-btn loft-btn-primary">
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  {t('watchNow')}
                </Link>
                {m.trailer?.site === 'youtube' && m.trailer.id && (
                  <TrailerButton youtubeId={m.trailer.id} label={tt('detail.trailer')} />
                )}
                <FavoriteButton id={m.id} title={title} cover={cover} />
                <AnimeStatusSelector animeId={m.id} title={title} cover={cover} totalEpisodes={m.episodes} />
                <CollectionPickerButton animeId={m.id} title={title} cover={cover} mediaType="anime" />
                {hasFranchise && (
                  <a href="#watch-order" className="loft-btn loft-btn-secondary">
                    <GitBranch className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                    <span>{tt('detail.watchOrder')}</span>
                  </a>
                )}
                {hasMoreLikeThis && (
                  <a href="#more-like-this" className="loft-btn loft-btn-secondary">
                    <Sparkles className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                    <span>{tt('tabs.moreLikeThis')}</span>
                  </a>
                )}
              </div>
            </div>
          </div>

          <ContentAdvisoryBanner
            isAdult={m.isAdult}
            genres={m.genres}
            tags={m.tags}
            locale={locale}
            className="mt-6"
          />

          {m.isAdult && (
            <div className="mt-6 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-text">{tt('player.adultTitle')}</p>
                    <p className="text-xs text-muted">{tt('player.adultSub')}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {ADULT_EXTERNAL_SOURCES.map((src) => (
                    <a
                      key={src.id}
                      href={src.buildUrl(title)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-raised px-3.5 py-2 text-xs font-semibold text-text transition-colors hover:bg-red-500 hover:text-white"
                    >
                      <span>{src.label}</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}

          {startEntry && (
            <Link
              href={`/anime/${startEntry.id}`}
              className="group mt-6 flex items-center justify-between gap-4 rounded-2xl border border-accent-hi/35 bg-gradient-to-r from-accent/12 via-surface/90 to-surface/80 p-3.5 transition-colors hover:border-accent-hi"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="h-16 w-12 shrink-0 overflow-hidden rounded-xl border border-line/20 bg-card">
                  <CoverImage
                    src={coverOf(startEntry)}
                    animeId={startEntry.id}
                    isAdult={startEntry.isAdult}
                    alt={titleOf(startEntry, locale)}
                    fallbackTitle={titleOf(startEntry, locale)}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-accent-hi">
                    <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tt('detail.whereToStart')}</span>
                  </p>
                  <p className="mt-0.5 truncate text-sm font-bold text-text group-hover:text-accent-hi">
                    {titleOf(startEntry, locale)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {tt('detail.whereToStartDesc')}
                    {startEntry.seasonYear ? ` · ${startEntry.seasonYear}` : ''}
                  </p>
                </div>
              </div>
              <span className="loft-btn loft-btn-primary loft-btn-sm shrink-0">
                {tt('detail.startHereBtn')}
              </span>
            </Link>
          )}

          <AnimeDetailTabs
            animeId={m.id}
            animeTitle={title}
            totalEpisodes={resolvedTotalEpisodes}
            durationMin={m.duration}
            animeCover={cover}
            animeBanner={banner}
            nextEpLabel={nextEpLabel}
            episodeMetaMap={episodeMetaMap}
            hasOverview={hasOverview}
            hasFranchise={false}
            hasMoreLikeThis={false}
            overviewSection={overviewSection}
            franchiseSection={null}
            moreLikeThisSection={null}
          />

          {hasMoreLikeThis && (
            <section id="more-like-this" className="mt-10 scroll-mt-24 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-tight text-text md:text-2xl">
                  <Sparkles className="h-5 w-5 text-accent-hi" aria-hidden="true" />
                  <span>{tt('tabs.moreLikeThis')}</span>
                </h2>
              </div>
              {moreLikeThisSection}
            </section>
          )}

          {hasFranchise && (
            <section id="watch-order" className="mt-10 scroll-mt-24 space-y-3">
              <h2 className="font-display text-lg font-bold tracking-tight text-text md:text-2xl">{tt('detail.watchOrder')}</h2>
              {franchiseSection}
            </section>
          )}

          <AnimePeople
            studio={studio}
            studioId={studioId}
            isAdult={m.isAdult}
            staff={m.staff?.edges || []}
            characters={m.characters?.edges || []}
          />

          <AnimeThemes
            idMal={m.idMal}
            animeId={m.id}
            animeTitle={title}
            openings={themesData.openings}
            endings={themesData.endings}
          />

          <AnimeReviews animeId={m.id} />
        </div>
      </main>
      <Footer />
    </>
  );
}
