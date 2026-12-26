'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Compass, ExternalLink, Play, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import {
  ANILIST_API,
  DETAIL_QUERY,
  coverOf,
  extractOfficialDubLangs,
  getOfficialStreamingLinks,
  titleOf,
  type Media,
  type MediaDetail,
  type StreamingEpisodeInfo
} from '@/lib/anilist-helpers';
import { fallbackAnimeDetail, resolveEffectiveAdultBrowser } from '@/lib/catalog-fallback';
import type { EpisodeMetaItem } from '@/lib/episodes';
import { ADULT_EXTERNAL_SOURCES } from '@/lib/servers';
import { AiringCountdown } from './airing-countdown';
import { AnimeCard } from './anime-card';
import { AnimeDetailTabs } from './anime-detail-tabs';
import { SimilarAnimeGridClient } from './similar-titles-fallback';
import { AnimeDubBadges } from './anime-dub-badges';
import { AnimePeople } from './anime-people';
import { AnimeReviews } from './anime-reviews';
import { AnimeStatusSelector } from './anime-status-selector';
import { CollectionPickerButton } from './collection-picker-button';
import { CoverImage } from './cover-image';
import { AnimePresenceBridge } from './discord-presence-tracker';
import { FavoriteButton } from './favorite-button';
import { RailScroller } from './rail-scroller';
import { TrailerButton } from './trailer-button';
import { WatchOrderButton } from './watch-order-button';
import { ContentAdvisoryBanner, ContentRatingBadge } from './content-rating-badge';

function stripHtml(html: string | null | undefined): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const RELATION_ORDER: Record<string, number> = {
  PREQUEL: 1,
  PARENT: 2,
  SEQUEL: 3,
  SIDE_STORY: 4,
  ALTERNATIVE: 5,
  SPIN_OFF: 6,
  SUMMARY: 7
};

function buildStreamingEpisodeMeta(streamingEpisodes?: StreamingEpisodeInfo[] | null): Record<number, EpisodeMetaItem> {
  const out: Record<number, EpisodeMetaItem> = {};
  if (!Array.isArray(streamingEpisodes)) return out;
  streamingEpisodes.forEach((ep, index) => {
    const rawTitle = (ep.title || '').trim();
    const numMatch = rawTitle.match(/(?:Episode|Episódio|Ep\.?)\s*(\d+)/i);
    const num = numMatch ? Number(numMatch[1]) : index + 1;
    if (!Number.isInteger(num) || num <= 0) return;
    const cleanedTitle = rawTitle.replace(/^(?:Episode|Episódio|Ep\.?)\s*\d+\s*[-–—:]?\s*/i, '').trim() || rawTitle || null;
    out[num] = {
      episode: num,
      title: cleanedTitle,
      thumbnail: ep.thumbnail || null,
      length: null,
      overview: null
    };
  });
  return out;
}

export function AnimeDetailClientFallback({
  id,
  locale,
  allowAdult
}: {
  id: number;
  locale: string;
  allowAdult: boolean;
}) {
  const t = useTranslations('hero');
  const tt = useTranslations();

  const [media, setMedia] = useState<MediaDetail | null>(null);
  const [effectiveAdult, setEffectiveAdult] = useState<boolean>(allowAdult);
  const [status, setStatus] = useState<'loading' | 'ready' | 'notFound' | 'error'>('loading');

  const load = useCallback(async () => {
    setStatus('loading');
    const adultOn = resolveEffectiveAdultBrowser(allowAdult);
    setEffectiveAdult(adultOn);
    const tryFallback = async () => {
      const fb = await fallbackAnimeDetail(id, true).catch(() => null);
      if (!fb) return false;
      if (fb.isAdult && !adultOn) {
        setStatus('notFound');
        return true;
      }
      setMedia(fb);
      setStatus('ready');
      return true;
    };

    try {
      const res = await fetch(ANILIST_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: DETAIL_QUERY, variables: { id } })
      });
      if (!res.ok) {
        if (await tryFallback()) return;
        setStatus('error');
        return;
      }
      const json = (await res.json()) as { data?: { Media?: MediaDetail | null } };
      const m = json.data?.Media ?? null;
      if (!m || (m.isAdult && !adultOn)) {
        setStatus('notFound');
        return;
      }
      m.officialDubLangs = extractOfficialDubLangs(m.characters);
      setMedia(m);
      setStatus('ready');
    } catch {
      if (await tryFallback()) return;
      setStatus('error');
    }
  }, [id, allowAdult]);

  useEffect(() => {
    void load();
  }, [load]);

  if (status === 'loading') {
    return (
      <div className="wrap py-8" aria-busy="true">
        <div className="h-[240px] w-full animate-pulse rounded-3xl bg-surface/70 md:h-[340px]" />
        <div className="mt-6 flex gap-6">
          <div className="aspect-[2/3] w-32 shrink-0 animate-pulse rounded-2xl bg-card md:w-48" />
          <div className="flex-1 space-y-3 pt-4">
            <div className="h-8 w-2/3 animate-pulse rounded-lg bg-surface" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-surface" />
            <div className="h-11 w-40 animate-pulse rounded-xl bg-accent/40" />
          </div>
        </div>
      </div>
    );
  }

  if (status === 'notFound') {
    return (
      <div className="wrap py-20 text-center">
        <p className="font-display text-5xl font-bold text-accent-hi">404</p>
        <h1 className="mt-3 text-xl font-bold text-text">{tt('notFound.title')}</h1>
        <p className="mt-2 text-sm text-muted">{tt('notFound.sub')}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/" className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white">
            {tt('notFound.home')}
          </Link>
          <Link href="/browse" className="inline-flex min-h-[44px] items-center rounded-xl border border-line/20 bg-surface px-5 py-2.5 text-sm font-semibold text-text">
            {tt('notFound.browse')}
          </Link>
        </div>
      </div>
    );
  }

  if (status === 'error' || !media) {
    return (
      <div className="wrap py-20 text-center text-muted">
        <p className="mb-4">{tt('browse.failed')}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2.5 font-semibold text-white transition-colors hover:bg-accent-hi"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>{tt('browse.retry')}</span>
        </button>
      </div>
    );
  }

  const m = media;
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
  const desc = stripHtml(m.description);
  const studioNode = m.studios?.nodes?.[0];
  const studio = studioNode?.name;
  const studioId = studioNode?.id;
  const score = m.averageScore ? (m.averageScore / 10).toFixed(1) : null;
  const baseCover = coverOf(m);
  const banner = m.bannerImage || baseCover;
  const cover = baseCover;
  const resolvedTotalEpisodes = m.episodes || (m.isAdult && m.format !== 'MOVIE' ? 1 : null);
  const titleClass =
    title.length > 90
      ? 'text-lg leading-snug sm:text-xl md:text-2xl md:leading-snug line-clamp-2'
      : title.length > 48
        ? 'text-xl leading-snug sm:text-2xl md:text-3xl md:leading-tight line-clamp-3'
        : 'text-2xl leading-tight md:text-4xl';

  const canShowAdultRelated = effectiveAdult && m.isAdult;
  const myGenreSet = new Set((m.genres || []).map((g) => g.toLowerCase()));
  const recommendations = (m.recommendations?.nodes ?? [])
    .map((n) => n.mediaRecommendation)
    .filter((item): item is Media => {
      if (!item || item.id === m.id || (!canShowAdultRelated && item.isAdult)) return false;
      if (myGenreSet.size === 0 || !item.genres?.length) return true;
      return item.genres.some((g) => myGenreSet.has(g.toLowerCase()));
    })
    .slice(0, 12);

  type FranchiseEdge = { relationType: string; node: Media & { type?: string | null } };
  const franchiseRelations = (m.relations?.edges ?? [])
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

  const episodeMetaMap = buildStreamingEpisodeMeta(m.streamingEpisodes);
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

  return (
    <>
      <AnimePresenceBridge animeId={m.id} title={title} cover={cover} genres={m.genres} />
      <div className="relative h-[220px] w-full overflow-hidden bg-card md:h-[380px]">
        <CoverImage src={banner} fallbackSrc={m.bannerImage || baseCover} animeId={m.id} imageRole="banner" preferHighRes isAdult={m.isAdult} fallbackTitle={title} loading="eager" className="h-full w-full object-cover" />
        {m.coverImage.color && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-35"
            style={{ background: `radial-gradient(circle at 20% 80%, ${m.coverImage.color}, transparent 65%)` }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/85 to-black/35" />
        <div className="absolute inset-0 bg-gradient-to-r from-bg/95 via-bg/55 to-transparent" />
      </div>

      <div className="wrap relative z-10 -mt-20 md:-mt-28">
        <div className="flex flex-col gap-6 md:flex-row md:items-end">
          <div className="aspect-[2/3] w-32 shrink-0 overflow-hidden rounded-2xl border border-line/30 bg-card shadow-2xl md:w-48">
            <CoverImage src={cover} fallbackSrc={baseCover} animeId={m.id} isAdult={m.isAdult} alt={title} fallbackTitle={title} loading="eager" className="h-full w-full object-cover" />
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
            <h1 title={title} className={`text-balance font-semibold text-text drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)] ${titleClass}`}>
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
            <AnimeDubBadges animeId={m.id} title={title} format={m.format} officialDubLangs={m.officialDubLangs || []} />
            <div className="mt-1 flex flex-wrap gap-2.5">
              <Link
                href={`/watch/${m.id}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition-transform hover:-translate-y-0.5 hover:bg-accent-hi"
              >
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
            </div>
            {(() => {
              const officialLinks = getOfficialStreamingLinks(m.externalLinks);
              if (!officialLinks.length) return null;
              return (
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-semibold text-muted">
                    {locale === 'pt'
                      ? 'Onde assistir oficialmente:'
                      : locale === 'es'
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
            <span className="shrink-0 rounded-xl bg-accent px-3.5 py-2 text-xs font-bold text-white transition-colors group-hover:bg-accent-hi">
              {tt('detail.startHereBtn')}
            </span>
          </Link>
        )}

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
          peopleCount={(m.characters?.edges?.length || 0) + (m.staff?.edges?.length || 0)}
          overviewSection={overviewSection}
          overviewPreviewFranchise={
            hasFranchise ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {franchiseRelations.slice(0, 3).map((edge) => {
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
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : undefined
          }
          overviewPreviewRecs={
            recommendations.length > 0 ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
                {recommendations.slice(0, 6).map((rec) => (
                  <AnimeCard key={rec.id} media={rec} locale={locale} />
                ))}
              </div>
            ) : undefined
          }
          franchiseSection={
            hasFranchise ? (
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
            ) : null
          }
          moreLikeThisSection={
            hasMoreLikeThis ? (
              <SimilarAnimeGridClient
                mediaId={m.id}
                genres={m.genres || []}
                tags={m.tags}
                format={m.format}
                isAdult={m.isAdult}
                allowAdult={canShowAdultRelated}
                excludeIds={franchiseRelations.map((e) => e.node.id)}
                initialItems={recommendations}
                locale={locale}
                maxItems={12}
              />
            ) : null
          }
          peopleSection={
            <AnimePeople
              embedded
              studio={studio}
              studioId={studioId}
              isAdult={m.isAdult}
              staff={m.staff?.edges || []}
              characters={m.characters?.edges || []}
            />
          }
          reviewsSection={<AnimeReviews embedded animeId={m.id} />}
        />
      </div>
    </>
  );
}
