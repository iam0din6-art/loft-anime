import type { Metadata } from 'next';
import { AlertTriangle, BookOpen, CalendarClock, Compass, ExternalLink, Play, Sparkles } from 'lucide-react';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { Link } from '@/i18n/navigation';
import { getMedia, getMediaStatus, getSimilarAnime, coverOf, titleOf, serverAdultEnabled, resolveHighResArtwork, Media } from '@/lib/anilist';
import { franchiseDedupeKey, getOfficialStreamingLinks } from '@/lib/anilist-helpers';
import { discoverAdultEpisodeCount } from '@/lib/anime-api';
import { getEpisodeMetadataMap } from '@/lib/episodes';
import { getAnimeThemes } from '@/lib/themes';
import { ADULT_EXTERNAL_SOURCES } from '@/lib/servers';
import { FavoriteButton } from '@/components/favorite-button';
import { AnimeStatusSelector } from '@/components/anime-status-selector';
import { CollectionPickerButton } from '@/components/collection-picker-button';
import { CoverImage } from '@/components/cover-image';
import { TrailerButton } from '@/components/trailer-button';
import { WatchOrderButton } from '@/components/watch-order-button';
import { AnimeCard } from '@/components/anime-card';
import { AnimeDetailTabs } from '@/components/anime-detail-tabs';
import { SimilarAnimeGridClient } from '@/components/similar-titles-fallback';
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
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) return { title: 'Anime not found — Anime Loft' };
  const m = await getMedia(numId);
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

function formatSeasonLabel(season: string | null, year: number | null, locale: string): string | null {
  if (!season && !year) return null;
  const sMapPt: Record<string, string> = {
    WINTER: 'Inverno',
    SPRING: 'Primavera',
    SUMMER: 'Verão',
    FALL: 'Outono'
  };
  const sMapEs: Record<string, string> = {
    WINTER: 'Invierno',
    SPRING: 'Primavera',
    SUMMER: 'Verano',
    FALL: 'Otoño'
  };
  const sMapEn: Record<string, string> = {
    WINTER: 'Winter',
    SPRING: 'Spring',
    SUMMER: 'Summer',
    FALL: 'Fall'
  };
  const map = locale.startsWith('pt') ? sMapPt : locale.startsWith('es') ? sMapEs : sMapEn;
  const label = season ? map[season.toUpperCase()] || season : '';
  return [label, year].filter(Boolean).join(' ');
}

export default async function AnimePage({
  params
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('hero');
  const tt = await getTranslations();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');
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
      new Promise<{ poster: string; fanart: string }>((resolve) => setTimeout(() => resolve(fallbackArt), 450))
    ]),
    Promise.race([
      getEpisodeMetadataMap(m.id, locale, m.streamingEpisodes, title).catch(
        (): Awaited<ReturnType<typeof getEpisodeMetadataMap>> => ({})
      ),
      new Promise<Awaited<ReturnType<typeof getEpisodeMetadataMap>>>((resolve) =>
        setTimeout(() => resolve({}), 500)
      )
    ]),
    m.isAdult && !m.episodes ? discoverAdultEpisodeCount(title, altTitles).catch(() => 0) : Promise.resolve(0),
    !m.isAdult
      ? Promise.race([
          getAnimeThemes(m.idMal).catch(() => ({ openings: [], endings: [] })),
          new Promise<{ openings: string[]; endings: string[] }>((resolve) =>
            setTimeout(() => resolve({ openings: [], endings: [] }), 850)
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

  const franchiseIds = franchiseRelations.map((edge) => edge.node.id);
  const franchiseIdSet = new Set<number>(franchiseIds);

  // Detect real source/adaptation Manga or Light Novel from relations
  const mangaSourceEdge = (m.relations?.edges ?? []).find(
    (edge) =>
      edge?.node &&
      edge.node.type === 'MANGA' &&
      (canShowAdultRelated || !edge.node.isAdult) &&
      (edge.relationType === 'SOURCE' || edge.relationType === 'ADAPTATION')
  );
  const mangaSource = mangaSourceEdge?.node ?? null;

  // Detect announced sequel (NOT_YET_RELEASED) from relations
  const announcedSequelEdge = franchiseRelations.find(
    (edge) => edge.relationType === 'SEQUEL' && edge.node.status === 'NOT_YET_RELEASED'
  );
  const announcedSequel = announcedSequelEdge?.node ?? null;

  // Filter AniList user recommendations by shared genre & unique franchise so picks stay genuinely similar and varied
  const myGenreSet = new Set((m.genres || []).map((g) => g.toLowerCase()));
  const selfFranchiseKey = franchiseDedupeKey(m);
  const seenFranchiseKeys = new Set<string>([selfFranchiseKey]);
  const directRecs: Media[] = [];
  for (const node of m.recommendations?.nodes ?? []) {
    const item = node?.mediaRecommendation;
    if (!item || item.id === m.id || franchiseIdSet.has(item.id)) continue;
    if (!canShowAdultRelated && item.isAdult) continue;
    if (myGenreSet.size > 0 && item.genres?.length && !item.genres.some((g) => myGenreSet.has(g.toLowerCase()))) {
      continue;
    }
    const fk = franchiseDedupeKey(item);
    if (seenFranchiseKeys.has(fk)) continue;
    seenFranchiseKeys.add(fk);
    directRecs.push(item);
    if (directRecs.length >= 12) break;
  }
  const recSeen = new Set<number>([m.id, ...franchiseIds, ...directRecs.map((r) => r.id)]);
  const recommendations: Media[] = [...directRecs].slice(0, 12);
  if (recommendations.length < 12) {
    const similarHits = await Promise.race([
      getSimilarAnime(m, canShowAdultRelated, Array.from(recSeen), locale).catch(() => []),
      new Promise<Media[]>((resolve) => setTimeout(() => resolve([]), 2800))
    ]);
    for (const item of similarHits) {
      if (recommendations.length >= 12) break;
      const fk = franchiseDedupeKey(item);
      if (!recSeen.has(item.id) && !seenFranchiseKeys.has(fk) && (canShowAdultRelated || !item.isAdult)) {
        recSeen.add(item.id);
        seenFranchiseKeys.add(fk);
        recommendations.push(item);
      }
    }
  }

  const nextEpLabel = m.nextAiringEpisode
    ? tt('detail.nextEpisode', {
        ep: m.nextAiringEpisode.episode,
        date: new Intl.DateTimeFormat(locale, { weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(
          new Date(m.nextAiringEpisode.airingAt * 1000)
        )
      })
    : null;

  const staffEdges = m.staff?.edges || [];
  const charEdges = m.characters?.edges || [];
  const hasPeople = Boolean(studio || staffEdges.length > 0 || charEdges.length > 0);
  const themesCount = themesData.openings.length + themesData.endings.length;
  const hasThemes = !m.isAdult && (themesCount > 0 || Boolean(m.idMal));

  const hasOverview = Boolean(desc || m.genres?.length || studio || m.seasonYear);
  const hasFranchise = franchiseRelations.length > 0;
  const hasMoreLikeThis = recommendations.length > 0 || (m.genres?.length ?? 0) > 0;
  const startCandidates = franchiseRelations.filter(
    (edge) => edge.relationType === 'PREQUEL' || edge.relationType === 'PARENT'
  );
  const startEntry =
    startCandidates.length > 0
      ? [...startCandidates].sort((a, b) => (a.node.seasonYear || 9999) - (b.node.seasonYear || 9999))[0].node
      : null;

  const renderFranchiseCards = (edges: FranchiseEdge[]) => (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {edges.map((edge) => {
        const rel = edge.node;
        const relTitle = titleOf(rel, locale);
        return (
          <Link
            key={`${edge.relationType}-${rel.id}`}
            href={`/anime/${rel.id}`}
            className="group flex items-center gap-3 overflow-hidden rounded-xl border border-line/15 bg-surface/70 p-2.5 transition-colors hover:border-accent-hi hover:bg-raised"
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
  );

  const overviewSection = (
    <div className="space-y-4 rounded-2xl border border-line/15 bg-surface/65 p-4 backdrop-blur-md md:p-5">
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
              className="rounded-lg border border-line/20 bg-raised/65 px-3 py-1.5 text-xs font-semibold text-text/90 transition-colors hover:border-accent-hi hover:bg-raised hover:text-accent-hi"
            >
              {g}
            </Link>
          ))}
        </div>
      )}
    </div>
  );

  const fullFranchiseSection = hasFranchise ? (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted">
          {isPt
            ? 'Relações diretas desta obra. Abra a linha completa para ver todas as partes na ordem de assistir.'
            : isEs
              ? 'Relaciones directas de esta obra. Abre la línea completa para ver todas las partes en orden.'
              : 'Direct relations for this entry. Open the full timeline to see every part in watch order.'}
        </p>
        <WatchOrderButton animeId={m.id} label={tt('detail.watchOrder')} compact />
      </div>
      {renderFranchiseCards(franchiseRelations)}
    </div>
  ) : null;
  const previewFranchiseSection = hasFranchise ? renderFranchiseCards(franchiseRelations.slice(0, 3)) : null;

  const fullRecsSection = hasMoreLikeThis ? (
    <SimilarAnimeGridClient
      mediaId={m.id}
      genres={m.genres || []}
      tags={m.tags}
      format={m.format}
      isAdult={m.isAdult}
      allowAdult={canShowAdultRelated}
      excludeIds={franchiseIds}
      initialItems={recommendations}
      locale={locale}
      maxItems={12}
    />
  ) : null;

  const previewRecsSection =
    recommendations.length > 0 ? (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
        {recommendations.slice(0, 6).map((rec) => (
          <AnimeCard key={rec.id} media={rec} locale={locale} />
        ))}
      </div>
    ) : undefined;

  const seasonLabel = formatSeasonLabel(m.season, m.seasonYear, locale);
  const metadataRows = [
    { label: isPt ? 'Formato' : isEs ? 'Formato' : 'Format', value: m.format ? m.format.replace(/_/g, ' ') : null },
    { label: isPt ? 'Episódios' : isEs ? 'Episodios' : 'Episodes', value: resolvedTotalEpisodes ? String(resolvedTotalEpisodes) : null },
    { label: isPt ? 'Duração' : isEs ? 'Duración' : 'Duration', value: m.duration ? `${m.duration} min` : null },
    { label: 'Status', value: m.status ? m.status.replace(/_/g, ' ') : null },
    { label: isPt ? 'Temporada' : isEs ? 'Temporada' : 'Season', value: seasonLabel },
    { label: isPt ? 'Nota média' : isEs ? 'Puntuación' : 'Mean score', value: score ? `★ ${score}` : null }
  ].filter((row): row is { label: string; value: string } => Boolean(row.value));

  return (
    <>
      <AnimePresenceBridge animeId={m.id} title={title} cover={cover} genres={m.genres} />
      <Header />
      <main id="main" className="min-h-screen">
        <div className="relative h-[220px] w-full overflow-hidden bg-card md:h-[360px]">
          <CoverImage
            src={banner}
            fallbackSrc={m.bannerImage || baseCover}
            animeId={m.id}
            imageRole="banner"
            preferHighRes
            isAdult={m.isAdult}
            fallbackTitle={title}
            loading="eager"
            className="h-full w-full object-cover object-[center_22%]"
          />
          {m.coverImage.color && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-35"
              style={{
                background: `radial-gradient(circle at 20% 80%, ${m.coverImage.color}, transparent 65%)`
              }}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/80 to-black/30" />
          <div className="absolute inset-0 bg-gradient-to-r from-bg/92 via-bg/45 to-transparent" />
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
                <CoverImage
                  src={cover}
                  fallbackSrc={baseCover}
                  animeId={m.id}
                  isAdult={m.isAdult}
                  alt={title}
                  fallbackTitle={title}
                  loading="eager"
                  className="h-full w-full object-cover"
                />
              </ArtworkLightbox>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2.5 pb-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
                {m.status && <span className="rounded-md bg-raised px-2 py-0.5 text-text">{m.status.replace(/_/g, ' ')}</span>}
                {m.format && <span>{m.format.replace(/_/g, ' ')}</span>}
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
                  <WatchOrderButton animeId={m.id} label={tt('detail.watchOrder')} />
                )}
                {hasMoreLikeThis && (
                  <a href="#recommendations" className="loft-btn loft-btn-secondary">
                    <Sparkles className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                    <span>{isPt ? 'Títulos semelhantes' : isEs ? 'Títulos similares' : 'Similar titles'}</span>
                  </a>
                )}
              </div>
              {(() => {
                const officialLinks = getOfficialStreamingLinks(m.externalLinks);
                if (!officialLinks.length) return null;
                return (
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-semibold text-muted">
                      {isPt
                        ? 'Onde assistir oficialmente:'
                        : isEs
                          ? 'Dónde ver oficialmente:'
                          : 'Watch officially:'}
                    </span>
                    {officialLinks.slice(0, 6).map((link) => (
                      <a
                        key={link.site}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-line/20 bg-surface/80 px-2.5 py-0.5 text-[11px] font-semibold text-text/90 transition-colors hover:border-accent-hi hover:text-accent-hi"
                      >
                        <span>{link.site}</span>
                        <ExternalLink className="h-3 w-3 opacity-70" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                );
              })()}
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

          {(announcedSequel || mangaSource) && (
            <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
              {announcedSequel && (
                <Link
                  href={`/anime/${announcedSequel.id}`}
                  className="group flex items-center gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/8 p-3.5 transition-colors hover:border-amber-400/60"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-300">
                    <CalendarClock className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-amber-300">
                      {isPt ? 'Continuação anunciada' : isEs ? 'Secuela anunciada' : 'Sequel announced'}
                    </p>
                    <p className="truncate text-sm font-semibold text-text group-hover:text-amber-200">
                      {titleOf(announcedSequel, locale)}
                    </p>
                  </div>
                </Link>
              )}
              {mangaSource && (
                <Link
                  href={`/manga/${mangaSource.id}`}
                  className="group flex items-center gap-3 rounded-2xl border border-line/15 bg-surface/70 p-3.5 transition-colors hover:border-accent-hi/55"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-hi">
                    <BookOpen className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-accent-hi">
                      {mangaSourceEdge?.relationType === 'SOURCE'
                        ? isPt
                          ? 'Obra original · Ler mangá / novel'
                          : isEs
                            ? 'Obra original · Leer manga / novela'
                            : 'Original source · Read manga / novel'
                        : isPt
                          ? 'Adaptação em mangá · Ler agora'
                          : isEs
                            ? 'Adaptación en manga · Leer ahora'
                            : 'Manga adaptation · Read now'}
                    </p>
                    <p className="truncate text-sm font-semibold text-text group-hover:text-accent-hi">
                      {titleOf(mangaSource, locale)}
                    </p>
                  </div>
                </Link>
              )}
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

          {/* AniList-style 2-column layout: Metadata Sidebar + Organized Tabs */}
          <div className="mt-8 grid grid-cols-1 gap-8 pb-10 lg:grid-cols-[232px_minmax(0,1fr)]">
            <aside className="order-2 lg:order-1">
              <div className="rounded-2xl border border-line/15 bg-surface/60 p-4 backdrop-blur-md lg:sticky lg:top-24">
                <h2 className="mb-3 font-mono text-[11px] font-bold uppercase tracking-widest text-muted">
                  {isPt ? 'Ficha técnica' : isEs ? 'Información' : 'Details'}
                </h2>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-1 lg:gap-y-0 lg:divide-y lg:divide-line/10">
                  {metadataRows.map((row) => (
                    <div key={row.label} className="lg:py-2.5 lg:first:pt-0">
                      <dt className="text-[11px] font-medium text-muted">{row.label}</dt>
                      <dd className="mt-0.5 text-xs font-semibold tabular-nums text-text">{row.value}</dd>
                    </div>
                  ))}
                  {studio && (
                    <div className="lg:py-2.5">
                      <dt className="text-[11px] font-medium text-muted">{tt('detail.studioLabel')}</dt>
                      <dd className="mt-0.5 text-xs font-semibold">
                        {studioId ? (
                          <Link
                            href={`/browse?studio=${studioId}${m.isAdult ? '&adult=1' : ''}`}
                            className="text-accent-hi hover:underline"
                          >
                            {studio}
                          </Link>
                        ) : (
                          <span className="text-text">{studio}</span>
                        )}
                      </dd>
                    </div>
                  )}
                  {m.title.native && (
                    <div className="col-span-2 sm:col-span-1 lg:col-span-1 lg:py-2.5">
                      <dt className="text-[11px] font-medium text-muted">
                        {isPt ? 'Título nativo' : isEs ? 'Título nativo' : 'Native title'}
                      </dt>
                      <dd className="mt-0.5 break-words text-xs font-medium text-text/85">{m.title.native}</dd>
                    </div>
                  )}
                </dl>
              </div>
            </aside>

            <div className="order-1 min-w-0 lg:order-2">
              <AnimeDetailTabs
                tabbedMode
                animeId={m.id}
                animeTitle={title}
                totalEpisodes={resolvedTotalEpisodes}
                durationMin={m.duration}
                animeCover={cover}
                animeBanner={banner}
                nextEpLabel={nextEpLabel}
                episodeMetaMap={episodeMetaMap}
                hasOverview={hasOverview}
                hasFranchise={hasFranchise}
                hasMoreLikeThis={hasMoreLikeThis}
                franchiseCount={franchiseRelations.length}
                recommendationsCount={recommendations.length}
                peopleCount={charEdges.length + staffEdges.length}
                themesCount={themesCount}
                overviewSection={overviewSection}
                overviewPreviewFranchise={previewFranchiseSection}
                overviewPreviewRecs={previewRecsSection}
                franchiseSection={fullFranchiseSection}
                moreLikeThisSection={fullRecsSection}
                peopleSection={
                  hasPeople ? (
                    <AnimePeople
                      embedded
                      studio={studio}
                      studioId={studioId}
                      isAdult={m.isAdult}
                      staff={staffEdges}
                      characters={charEdges}
                    />
                  ) : undefined
                }
                themesSection={
                  hasThemes ? (
                    <AnimeThemes
                      embedded
                      idMal={m.idMal}
                      animeId={m.id}
                      animeTitle={title}
                      openings={themesData.openings}
                      endings={themesData.endings}
                    />
                  ) : undefined
                }
                reviewsSection={<AnimeReviews embedded animeId={m.id} />}
              />
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
