'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { ANILIST_API, MEDIA_FIELDS, type Media } from '@/lib/anilist-helpers';
import { fallbackBrowseAnimeClient, resolveEffectiveAdultBrowser } from '@/lib/catalog-fallback';
import { PT_BR_DUB_IDS, getDubLanguage, normalizeDubFilter } from '@/lib/dubs';
import { buildAdultGenreArgs, matchesAdultModeAnime, resolveAdultMode } from '@/lib/hentai-filter';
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
    const allowAdult = resolveEffectiveAdultBrowser(adultEnabled);
    const clause = allowAdult ? '' : 'isAdult: false';
    const cleanFormat = filter.format && ALLOWED_FORMATS.has(filter.format) ? filter.format : null;
    const cleanSeason = filter.season && ALLOWED_SEASONS.has(filter.season) ? filter.season : null;
    const cleanStatus = filter.status && ALLOWED_STATUSES.has(filter.status) ? filter.status : null;
    const cleanLength = filter.length && ALLOWED_LENGTHS.has(filter.length) ? filter.length : null;
    const minScoreNum = filter.minScore ? Number(filter.minScore) : 0;
    const cleanMinScore =
      Number.isFinite(minScoreNum) && minScoreNum >= 50 && minScoreNum <= 95 ? Math.round(minScoreNum) : null;
    const cleanSort = filter.sort && ALLOWED_SORTS.has(filter.sort) ? filter.sort : 'POPULARITY_DESC';
    const adultOnly = allowAdult && (filter.adult === '1' || filter.genre === 'Hentai');
    const adultMode = resolveAdultMode(adultOnly, filter.adultMode, filter.genre);
    const extraAdultGenre =
      adultOnly && filter.genre && filter.genre !== 'Hentai' && filter.genre !== 'Ecchi'
        ? filter.genre
        : null;
    const cleanTag = adultOnly ? sanitizeAdultTag(filter.tag) : null;
    const effectiveGenre = adultOnly
      ? adultMode === 'ecchi'
        ? extraAdultGenre || 'Ecchi'
        : extraAdultGenre || 'Hentai'
      : filter.genre;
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
          if (adultOnly && !matchesAdultModeAnime(m, adultMode)) return false;
          if (seen.has(m.id)) return false;
          seen.add(m.id);
          if (cleanFormat && m.format !== cleanFormat) return false;
          if (cleanStatus && m.status !== cleanStatus) return false;
          if (cleanMinScore && (m.averageScore ?? 0) < cleanMinScore) return false;
          if (cleanLength && !matchesLength(m.episodes, cleanLength)) return false;
          if (validYear && m.seasonYear !== validYear) return false;
          if (cleanSeason && m.season !== cleanSeason) return false;
          if (adultOnly) {
            if (extraAdultGenre && !m.genres?.includes(extraAdultGenre)) return false;
          } else if (effectiveGenre && !m.genres?.includes(effectiveGenre)) return false;
          if (cleanTag && !(m.tags ?? []).some((tg) => tg.name === cleanTag)) return false;
          return true;
        });
        setMedia(filtered);
        setHasNext(Boolean(d.Studio?.media?.pageInfo?.hasNextPage));
        setStatus('ready');
        return;
      }

      const { audio: normAudio, dubLang: normDubLang } = normalizeDubFilter(filter.audio, filter.dubLang);
      const dubInfo = normAudio === 'dub' ? getDubLanguage(normDubLang) : null;

      if (normAudio === 'dub' && dubInfo) {
        const langArgs: string[] = ['type: ANIME'];
        if (cleanSeason) langArgs.push(`season: ${cleanSeason}`);
        if (validYear) langArgs.push(`seasonYear: ${validYear}`);
        if (cleanFormat) langArgs.push(`format: ${cleanFormat}`);
        if (cleanStatus) langArgs.push(`status: ${cleanStatus}`);
        if (cleanMinScore) langArgs.push(`averageScore_greater: ${cleanMinScore - 1}`);
        if (cleanLength === 'short') langArgs.push('episodes_lesser: 14');
        else if (cleanLength === 'medium') {
          langArgs.push('episodes_greater: 13');
          langArgs.push('episodes_lesser: 27');
        } else if (cleanLength === 'long') langArgs.push('episodes_greater: 26');
        if (adultOnly) langArgs.push(...buildAdultGenreArgs({ adultMode, extraGenre: extraAdultGenre }));
        else if (effectiveGenre) langArgs.push(`genre: ${JSON.stringify(effectiveGenre)}`);
        if (cleanTag) langArgs.push(`tag: ${JSON.stringify(cleanTag)}`);
        langArgs.push(`sort: [${cleanSort}]`);
        if (clause) langArgs.push(clause);

        type DubScanItem = Media & {
          characters?: { edges?: Array<{ va?: Array<{ id: number }> | null } | null> | null } | null;
        };
        const scanStart = (page - 1) * 2 + 1;
        const scanQuery = `query($p: Int) {
          Page(page: $p, perPage: 36) {
            pageInfo { hasNextPage }
            media(${langArgs.join(', ')}) {
              ${MEDIA_FIELDS}
              characters(sort: [ROLE, RELEVANCE, ID], perPage: 8) {
                edges {
                  va: voiceActors(language: ${dubInfo.aniListLang}, sort: RELEVANCE) { id }
                }
              }
            }
          }
        }`;

        const ptPromise: Promise<Media[]> =
          dubInfo.code === 'pt' && page === 1 && !adultOnly && !cleanTag
            ? (async () => {
                const ptArgs: string[] = ['type: ANIME', 'id_in: $ids', `sort: [${cleanSort}]`];
                if (cleanSeason) ptArgs.push(`season: ${cleanSeason}`);
                if (validYear) ptArgs.push(`seasonYear: ${validYear}`);
                if (cleanFormat) ptArgs.push(`format: ${cleanFormat}`);
                if (cleanStatus) ptArgs.push(`status: ${cleanStatus}`);
                if (cleanMinScore) ptArgs.push(`averageScore_greater: ${cleanMinScore - 1}`);
                if (filter.genre) ptArgs.push(`genre: ${JSON.stringify(filter.genre)}`);
                if (clause) ptArgs.push(clause);
                const chunks: number[][] = [];
                for (let i = 0; i < PT_BR_DUB_IDS.length; i += 50) {
                  chunks.push(PT_BR_DUB_IDS.slice(i, i + 50));
                }
                const pages = await Promise.all(
                  chunks.map((ids) =>
                    runAniList<{ Page: { media: Media[] } }>(
                      `query($ids: [Int]) { Page(page: 1, perPage: 50) { media(${ptArgs.join(', ')}) { ${MEDIA_FIELDS} } } }`,
                      { ids }
                    ).catch(() => ({ Page: { media: [] as Media[] } }))
                  )
                );
                const seen = new Set<number>();
                const combined: Media[] = [];
                for (const p of pages) {
                  for (const m of p.Page?.media ?? []) {
                    if (!seen.has(m.id) && matchesLength(m.episodes, cleanLength)) {
                      seen.add(m.id);
                      combined.push(m);
                    }
                  }
                }
                return combined;
              })().catch(() => [])
            : Promise.resolve([]);

        const [ptItems, scan1] = await Promise.all([
          ptPromise,
          runAniList<{ Page: { pageInfo: { hasNextPage: boolean }; media: DubScanItem[] } }>(
            scanQuery,
            { p: scanStart }
          )
        ]);

        const merged = new Map<number, Media>();
        for (const m of ptItems) merged.set(m.id, m);
        for (const m of scan1.Page?.media ?? []) {
          const hasDub = (m.characters?.edges ?? []).some((e) => (e?.va?.length ?? 0) > 0);
          if (!hasDub || merged.has(m.id)) continue;
          const { characters: _chars, ...cleanMedia } = m;
          void _chars;
          merged.set(cleanMedia.id, cleanMedia);
        }
        const list = Array.from(merged.values()).slice(0, 36);
        setMedia(list);
        setHasNext(Boolean(scan1.Page?.pageInfo?.hasNextPage) && list.length >= 12);
        setStatus('ready');
        return;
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
      if (adultOnly) args.push(...buildAdultGenreArgs({ adultMode, extraGenre: extraAdultGenre }));
      else if (effectiveGenre) args.push(`genre: ${JSON.stringify(effectiveGenre)}`);
      if (cleanTag) args.push(`tag: ${JSON.stringify(cleanTag)}`);
      args.push(`sort: [${cleanSort}]`);
      if (clause) args.push(clause);

      const d = await runAniList<{ Page: { pageInfo: { hasNextPage: boolean }; media: Media[] } }>(
        `query($page: Int) {
          Page(page: $page, perPage: 30) {
            pageInfo { hasNextPage }
            media(${args.join(', ')}) { ${MEDIA_FIELDS} }
          }
        }`,
        { page }
      );
      const raw = d.Page.media ?? [];
      setMedia(adultOnly ? raw.filter((m) => matchesAdultModeAnime(m, adultMode)) : raw);
      setHasNext(Boolean(d.Page.pageInfo?.hasNextPage));
      setStatus('ready');
    } catch {
      try {
        const { audio: fbAudio, dubLang: fbDubLang } = normalizeDubFilter(filter.audio, filter.dubLang);
        const fb = await fallbackBrowseAnimeClient(
          {
            page,
            season: cleanSeason,
            year: validYear,
            format: cleanFormat,
            genre: effectiveGenre || null,
            audio: fbAudio,
            dubLang: fbDubLang,
            status: cleanStatus,
            minScore: cleanMinScore,
            sort: cleanSort,
            adultOnly
          },
          allowAdult
        );
        if (fb.media.length > 0) {
          setMedia(fb.media);
          setHasNext(fb.hasNext);
          setStatus('ready');
          return;
        }
      } catch {
        // ignore fallback failure
      }
      setStatus('error');
    }
  }, [adultEnabled, filter, page, runAniList]);

  useEffect(() => {
    void loadBrowse();
    const onChange = () => void loadBrowse();
    window.addEventListener('loft:nsfw-changed', onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener('loft:nsfw-changed', onChange);
      window.removeEventListener('storage', onChange);
    };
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

  const activeNormAudio = normalizeDubFilter(filter.audio, filter.dubLang);

  return (
    <>
      <div className="card-grid mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {media.map((m) => (
          <AnimeCard
            key={m.id}
            media={m}
            locale={locale}
            activeDubLang={activeNormAudio.audio === 'dub' ? activeNormAudio.dubLang || undefined : undefined}
          />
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
