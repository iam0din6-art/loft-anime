'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { ANILIST_API, MEDIA_FIELDS, type Media } from '@/lib/anilist-helpers';
import { PT_BR_DUB_IDS } from '@/lib/dubs';
import { sanitizeAdultTag } from '@/lib/studios';
import { AnimeCard } from './anime-card';
import type { FilterState } from './filter-bar';

const ALLOWED_FORMATS = new Set(['TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL', 'TV_SHORT', 'MUSIC']);
const ALLOWED_SEASONS = new Set(['WINTER', 'SPRING', 'SUMMER', 'FALL']);
const ALLOWED_STATUSES = new Set(['RELEASING', 'FINISHED', 'NOT_YET_RELEASED']);
const ALLOWED_LENGTHS = new Set(['short', 'medium', 'long']);
const ALLOWED_SORTS = new Set([
  'POPULARITY_DESC',
  'TRENDING_DESC',
  'SCORE_DESC',
  'START_DATE_DESC',
  'FAVOURITES_DESC'
]);

function readAdultCookie(): boolean {
  if (typeof document === 'undefined') return false;
  return document.cookie.split(';').some((p) => p.trim() === 'loft_nsfw=1');
}

function matchesLength(episodes: number | null, length: string | null): boolean {
  if (!length) return true;
  if (episodes == null) return false;
  if (length === 'short') return episodes <= 13;
  if (length === 'medium') return episodes >= 14 && episodes <= 26;
  if (length === 'long') return episodes >= 27;
  return true;
}

export function BrowseClientFallback({
  locale,
  page,
  filter,
  adultEnabled,
  retryHref
}: {
  locale: string;
  page: number;
  filter: FilterState;
  adultEnabled: boolean;
  retryHref: string;
}) {
  const t = useTranslations('browse');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [media, setMedia] = useState<Media[]>([]);
  const [hasNext, setHasNext] = useState(false);

  const pageHref = (p: number) => {
    const params = new URLSearchParams();
    (Object.keys(filter) as (keyof FilterState)[]).forEach((k) => {
      if (filter[k]) params.set(k, filter[k] as string);
    });
    if (p > 1) params.set('page', String(p));
    const qs = params.toString();
    return qs ? `/browse?${qs}` : '/browse';
  };

  const runAniList = useCallback(async <T,>(query: string, variables?: Record<string, unknown>): Promise<T> => {
    const res = await fetch(ANILIST_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables })
    });
    if (!res.ok) throw new Error(`AniList ${res.status}`);
    const json = (await res.json()) as { data?: T; errors?: Array<{ message?: string }> };
    if (json.errors?.length || !json.data) throw new Error('AniList query error');
    return json.data;
  }, []);

  const loadBrowse = useCallback(async () => {
    setStatus('loading');
    const allowAdult = adultEnabled || readAdultCookie();
    const clause = allowAdult ? '' : 'isAdult: false';
    const cleanFormat = filter.format && ALLOWED_FORMATS.has(filter.format) ? filter.format : null;
    const cleanSeason = filter.season && ALLOWED_SEASONS.has(filter.season) ? filter.season : null;
    const cleanStatus = filter.status && ALLOWED_STATUSES.has(filter.status) ? filter.status : null;
    const cleanLength = filter.length && ALLOWED_LENGTHS.has(filter.length) ? filter.length : null;
    const minScoreNum = filter.minScore ? Number(filter.minScore) : 0;
    const cleanMinScore =
      Number.isFinite(minScoreNum) && minScoreNum >= 50 && minScoreNum <= 95 ? Math.round(minScoreNum) : null;
    const cleanSort = filter.sort && ALLOWED_SORTS.has(filter.sort) ? filter.sort : 'POPULARITY_DESC';
    const adultOnly = allowAdult && filter.adult === '1';
    const cleanTag = adultOnly ? sanitizeAdultTag(filter.tag) : null;
    const yearNum = filter.year ? Number(filter.year) : 0;
    const validYear = Number.isInteger(yearNum) && yearNum >= 1950 && yearNum <= 2100 ? yearNum : null;
    const studioId = filter.studio ? Number(filter.studio) : 0;

    if (!allowAdult && (filter.adult === '1' || filter.genre === 'Hentai' || filter.tag)) {
      setMedia([]);
      setHasNext(false);
      setStatus('ready');
      return;
    }

    try {
      if (Number.isInteger(studioId) && studioId > 0) {
        const tagField = cleanTag ? 'tags { name }' : '';
        const d = await runAniList<{
          Studio: {
            media: {
              pageInfo: { hasNextPage: boolean };
              nodes: (Media & { type?: string; season?: string | null; tags?: { name: string }[] })[];
            };
          } | null;
        }>(
          `query($studioId: Int, $page: Int) {
            Studio(id: $studioId) {
              media(page: $page, perPage: 50, sort: [${cleanSort}]) {
                pageInfo { hasNextPage }
                nodes { ${MEDIA_FIELDS} type season ${tagField} }
              }
            }
          }`,
          { studioId, page }
        );
        const seen = new Set<number>();
        const filtered = (d.Studio?.media?.nodes ?? []).filter((m) => {
          if (!m || m.type !== 'ANIME') return false;
          if (!allowAdult && m.isAdult) return false;
          if (adultOnly && !m.isAdult) return false;
          if (seen.has(m.id)) return false;
          seen.add(m.id);
          if (cleanFormat && m.format !== cleanFormat) return false;
          if (cleanStatus && m.status !== cleanStatus) return false;
          if (cleanMinScore && (m.averageScore ?? 0) < cleanMinScore) return false;
          if (cleanLength && !matchesLength(m.episodes, cleanLength)) return false;
          if (validYear && m.seasonYear !== validYear) return false;
          if (cleanSeason && m.season !== cleanSeason) return false;
          if (filter.genre && !m.genres?.includes(filter.genre)) return false;
          if (cleanTag && !(m.tags ?? []).some((tg) => tg.name === cleanTag)) return false;
          return true;
        });
        setMedia(filtered);
        setHasNext(Boolean(d.Studio?.media?.pageInfo?.hasNextPage));
        setStatus('ready');
        return;
      }

      if (filter.audio === 'pt-dub') {
        if (page > 1 || adultOnly) {
          setMedia([]);
          setHasNext(false);
          setStatus('ready');
          return;
        }
        const ptArgs: string[] = ['type: ANIME', 'id_in: $ids', `sort: [${cleanSort}]`];
        if (cleanSeason) ptArgs.push(`season: ${cleanSeason}`);
        if (validYear) ptArgs.push(`seasonYear: ${validYear}`);
        if (cleanFormat) ptArgs.push(`format: ${cleanFormat}`);
        if (cleanStatus) ptArgs.push(`status: ${cleanStatus}`);
        if (cleanMinScore) ptArgs.push(`averageScore_greater: ${cleanMinScore - 1}`);
        if (filter.genre) ptArgs.push(`genre: ${JSON.stringify(filter.genre)}`);
        if (clause) ptArgs.push(clause);

        const d = await runAniList<{ Page: { media: Media[] } }>(
          `query($ids: [Int]) { Page(page: 1, perPage: 50) { media(${ptArgs.join(', ')}) { ${MEDIA_FIELDS} } } }`,
          { ids: PT_BR_DUB_IDS }
        );
        const filtered = (d.Page?.media ?? []).filter((m) => matchesLength(m.episodes, cleanLength));
        setMedia(filtered);
        setHasNext(false);
        setStatus('ready');
        return;
      }

      if (filter.audio === 'dub' || filter.audio === 'sub') {
        try {
          const aaSort = cleanSort === 'SCORE_DESC' || cleanSort === 'TRENDING_DESC' ? 'Top' : 'Popular';
          const aaRes = await fetch('https://api.allanime.day/api', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              query: `query($search: SearchInput, $limit: Int, $page: Int, $translationType: VaildTranslationTypeEnumType) {
                shows(search: $search, limit: $limit, page: $page, translationType: $translationType, countryOrigin: ALL) {
                  edges { aniListId availableEpisodes }
                }
              }`,
              variables: {
                search: {
                  allowAdult: adultOnly,
                  allowUnknown: false,
                  sortBy: aaSort,
                  ...(validYear ? { year: validYear } : {}),
                  ...(filter.genre ? { genres: [filter.genre] } : {})
                },
                limit: 42,
                page,
                translationType: filter.audio
              }
            })
          });
          if (aaRes.ok) {
            const aaJson = (await aaRes.json()) as {
              data?: {
                shows?: {
                  edges?: Array<{ aniListId?: string | null; availableEpisodes?: { sub?: number; dub?: number } }>;
                };
              };
            };
            const rawIds = (aaJson.data?.shows?.edges || [])
              .filter((e) => {
                const cnt = filter.audio === 'dub' ? e.availableEpisodes?.dub : e.availableEpisodes?.sub;
                return typeof cnt === 'number' && cnt > 0;
              })
              .map((e) => Number(e.aniListId))
              .filter((id) => Number.isInteger(id) && id > 0);
            const priority =
              filter.audio === 'dub' && page === 1 && !validYear && !cleanSeason ? PT_BR_DUB_IDS.slice(0, 18) : [];
            const ids = Array.from(new Set([...priority, ...rawIds])).slice(0, 44);
            if (ids.length > 0) {
              const extraArgs: string[] = ['type: ANIME', 'id_in: $ids'];
              if (cleanSeason) extraArgs.push(`season: ${cleanSeason}`);
              if (validYear) extraArgs.push(`seasonYear: ${validYear}`);
              if (cleanFormat) extraArgs.push(`format: ${cleanFormat}`);
              if (cleanStatus) extraArgs.push(`status: ${cleanStatus}`);
              if (cleanMinScore) extraArgs.push(`averageScore_greater: ${cleanMinScore - 1}`);
              if (filter.genre) extraArgs.push(`genre: ${JSON.stringify(filter.genre)}`);
              if (clause) extraArgs.push(clause);
              else if (adultOnly) extraArgs.push('isAdult: true');

              const alData = await runAniList<{ Page: { media: Media[] } }>(
                `query($ids: [Int]) { Page(page: 1, perPage: 48) { media(${extraArgs.join(', ')}) { ${MEDIA_FIELDS} } } }`,
                { ids }
              );
              const byId = new Map((alData.Page?.media || []).map((m) => [m.id, m]));
              let list = ids.map((id) => byId.get(id)).filter((m): m is Media => Boolean(m && matchesLength(m.episodes, cleanLength)));
              if (cleanSort === 'SCORE_DESC') list = [...list].sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0));
              else if (cleanSort === 'START_DATE_DESC') list = [...list].sort((a, b) => (b.seasonYear ?? 0) - (a.seasonYear ?? 0));
              setMedia(list);
              setHasNext((aaJson.data?.shows?.edges?.length ?? 0) >= 30);
              setStatus('ready');
              return;
            }
          }
        } catch {
          // fall back to standard AniList browse
        }
      }

      const args: string[] = ['type: ANIME'];
      if (cleanSeason) args.push(`season: ${cleanSeason}`);
      if (validYear) args.push(`seasonYear: ${validYear}`);
      if (cleanFormat) args.push(`format: ${cleanFormat}`);
      if (cleanStatus) args.push(`status: ${cleanStatus}`);
      if (cleanMinScore) args.push(`averageScore_greater: ${cleanMinScore - 1}`);
      if (cleanLength === 'short') args.push('episodes_lesser: 14');
      else if (cleanLength === 'medium') {
        args.push('episodes_greater: 13');
        args.push('episodes_lesser: 27');
      } else if (cleanLength === 'long') args.push('episodes_greater: 26');
      if (filter.genre) args.push(`genre: ${JSON.stringify(filter.genre)}`);
      if (cleanTag) args.push(`tag: ${JSON.stringify(cleanTag)}`);
      args.push(`sort: [${cleanSort}]`);
      if (clause) args.push(clause);
      else if (adultOnly) args.push('isAdult: true');

      const d = await runAniList<{ Page: { pageInfo: { hasNextPage: boolean }; media: Media[] } }>(
        `query($page: Int) {
          Page(page: $page, perPage: 30) {
            pageInfo { hasNextPage }
            media(${args.join(', ')}) { ${MEDIA_FIELDS} }
          }
        }`,
        { page }
      );
      setMedia(d.Page.media ?? []);
      setHasNext(Boolean(d.Page.pageInfo?.hasNextPage));
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [adultEnabled, filter, page, runAniList]);

  useEffect(() => {
    void loadBrowse();
  }, [loadBrowse]);

  if (status === 'loading') {
    return (
      <div className="card-grid mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6" aria-busy="true">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="aspect-[2/3] animate-pulse rounded-2xl border border-line/15 bg-surface/60" />
        ))}
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="py-20 text-center text-muted">
        <p className="mb-4">{t('failed')}</p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void loadBrowse()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2.5 font-semibold text-white transition-colors hover:bg-accent-hi"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{t('retry')}</span>
          </button>
          <Link href={retryHref} className="inline-flex min-h-[44px] items-center rounded-xl border border-line/20 bg-raised px-5 py-2.5 font-semibold text-text transition-colors hover:bg-card">
            {t('reset')}
          </Link>
        </div>
      </div>
    );
  }

  if (!media.length) {
    return (
      <div className="py-20 text-center text-muted">
        <p className="mb-4">{t('noMatch')}</p>
        <Link href="/browse" className="inline-flex min-h-[44px] items-center rounded-xl border border-line/20 bg-raised px-5 py-2.5 font-semibold text-text transition-colors hover:bg-card">
          {t('reset')}
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="card-grid mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {media.map((m) => (
          <AnimeCard key={m.id} media={m} locale={locale} />
        ))}
      </div>
      {(page > 1 || hasNext) && (
        <div className="mt-10 flex items-center justify-center gap-3">
          {page > 1 && (
            <Link
              href={pageHref(page - 1)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-raised px-5 py-2.5 font-semibold text-text transition-colors hover:bg-card"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              {t('prevPage')}
            </Link>
          )}
          <span className="px-3 font-mono text-sm font-semibold tabular-nums text-muted">
            {t('pageNum', { page })}
          </span>
          {hasNext && (
            <Link
              href={pageHref(page + 1)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-raised px-5 py-2.5 font-semibold text-text transition-colors hover:bg-card"
            >
              {t('nextPage')}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
    </>
  );
}
