'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { ANILIST_API, MANGA_FIELDS, type MangaMedia } from '@/lib/anilist-helpers';
import { fallbackMangaBrowseClient, resolveEffectiveAdultBrowser } from '@/lib/catalog-fallback';
import { buildAdultGenreArgs, matchesAdultModeManga, resolveAdultMode } from '@/lib/hentai-filter';
import { sanitizeAdultTag } from '@/lib/studios';
import { MangaCard } from './manga-card';
import type { MangaFilterState } from './manga-filters';

const ALLOWED_MANGA_FORMATS = new Set(['MANGA', 'ONE_SHOT', 'NOVEL']);
const ALLOWED_SORTS = new Set([
  'POPULARITY_DESC',
  'TRENDING_DESC',
  'SCORE_DESC',
  'START_DATE_DESC',
  'FAVOURITES_DESC'
]);
const ALLOWED_STATUSES = new Set(['RELEASING', 'FINISHED', 'HIATUS', 'NOT_YET_RELEASED']);


export function MangaClientFallback({
  page,
  filter,
  adultEnabled
}: {
  page: number;
  filter: MangaFilterState;
  adultEnabled: boolean;
}) {
  const tb = useTranslations('browse');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [media, setMedia] = useState<MangaMedia[]>([]);
  const [hasNext, setHasNext] = useState(false);

  const pageHref = (p: number) => {
    const params = new URLSearchParams();
    (Object.keys(filter) as (keyof MangaFilterState)[]).forEach((k) => {
      if (filter[k]) params.set(k, filter[k] as string);
    });
    if (p > 1) params.set('page', String(p));
    const qs = params.toString();
    return qs ? `/manga?${qs}` : '/manga';
  };

  const [allowAdult, setAllowAdult] = useState(adultEnabled);

  const loadManga = useCallback(async () => {
    setStatus('loading');
    const adultOn = resolveEffectiveAdultBrowser(adultEnabled);
    setAllowAdult(adultOn);
    const allowAdult = adultOn;
    const adultOnly = allowAdult && (filter.adult === '1' || filter.genre === 'Hentai');
    const adultMode = resolveAdultMode(adultOnly, filter.adultMode, filter.genre);
    const extraAdultGenre =
      adultOnly && filter.genre && filter.genre !== 'Hentai' && filter.genre !== 'Ecchi'
        ? filter.genre
        : null;
    if (!allowAdult && (filter.adult === '1' || filter.genre === 'Hentai' || filter.tag)) {
      setMedia([]);
      setHasNext(false);
      setStatus('ready');
      return;
    }

    const cleanFormat = filter.format && ALLOWED_MANGA_FORMATS.has(filter.format) ? filter.format : null;
    const cleanSort = filter.sort && ALLOWED_SORTS.has(filter.sort) ? filter.sort : 'POPULARITY_DESC';
    const cleanTag = adultOnly ? sanitizeAdultTag(filter.tag) : null;
    const yearNum = filter.year ? Number(filter.year) : 0;
    const validYear = Number.isInteger(yearNum) && yearNum >= 1950 && yearNum <= 2100 ? yearNum : 0;
    const cleanStatus = filter.status && ALLOWED_STATUSES.has(filter.status) ? filter.status : null;
    const searchQ = filter.q.trim();

    const args: string[] = ['type: MANGA'];
    if (filter.country) args.push(`countryOfOrigin: ${JSON.stringify(filter.country)}`);
    if (cleanFormat) args.push(`format: ${cleanFormat}`);
    if (adultOnly) args.push(...buildAdultGenreArgs({ adultMode, extraGenre: extraAdultGenre }));
    else if (filter.genre) args.push(`genre: ${JSON.stringify(filter.genre)}`);
    if (cleanTag) args.push(`tag: ${JSON.stringify(cleanTag)}`);
    if (validYear) {
      args.push(`startDate_greater: ${validYear}0000`);
      args.push(`startDate_lesser: ${validYear}9999`);
    }
    if (cleanStatus) args.push(`status: ${cleanStatus}`);
    if (searchQ) {
      args.push('search: $q');
      args.push('sort: [SEARCH_MATCH]');
    } else {
      args.push(`sort: [${cleanSort}]`);
    }
    if (!allowAdult) args.push('isAdult: false');

    const query = `query($page: Int${searchQ ? ', $q: String' : ''}) {
      Page(page: $page, perPage: 30) {
        pageInfo { hasNextPage }
        media(${args.join(', ')}) { ${MANGA_FIELDS} }
      }
    }`;

    const tryFallback = async () => {
      try {
        const fb = await fallbackMangaBrowseClient(
          {
            page,
            country: filter.country || null,
            format: cleanFormat,
            genre: filter.genre || null,
            tag: cleanTag,
            lang: filter.lang || null,
            year: filter.year || null,
            status: cleanStatus,
            sort: cleanSort,
            search: searchQ || null,
            adultOnly
          },
          allowAdult
        );
        if (fb.media.length > 0) {
          setMedia(fb.media);
          setHasNext(fb.hasNext);
          setStatus('ready');
          return true;
        }
      } catch {
        // ignore fallback failure
      }
      return false;
    };

    try {
      const res = await fetch(ANILIST_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query,
          variables: { page, ...(searchQ ? { q: searchQ } : {}) }
        })
      });
      if (!res.ok) {
        if (await tryFallback()) return;
        setStatus('error');
        return;
      }
      const json = (await res.json()) as {
        data?: { Page?: { pageInfo?: { hasNextPage?: boolean }; media?: MangaMedia[] } };
      };
      if (!json.data?.Page) {
        if (await tryFallback()) return;
        setStatus('error');
        return;
      }
      const raw = json.data.Page.media ?? [];
      setMedia(adultOnly ? raw.filter((m) => matchesAdultModeManga(m, adultMode)) : raw);
      setHasNext(Boolean(json.data.Page.pageInfo?.hasNextPage));
      setStatus('ready');
    } catch {
      if (await tryFallback()) return;
      setStatus('error');
    }
  }, [adultEnabled, filter, page]);

  useEffect(() => {
    void loadManga();
    const onChange = () => void loadManga();
    window.addEventListener('loft:nsfw-changed', onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener('loft:nsfw-changed', onChange);
      window.removeEventListener('storage', onChange);
    };
  }, [loadManga]);

  const detailQuery = filter.lang ? `?lang=${encodeURIComponent(filter.lang)}` : '';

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
        <p className="mb-4">{tb('failed')}</p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => void loadManga()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2.5 font-semibold text-white transition-colors hover:bg-accent-hi"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{tb('retry')}</span>
          </button>
          <Link href="/manga" className="inline-flex min-h-[44px] items-center rounded-xl border border-line/20 bg-raised px-5 py-2.5 font-semibold text-text transition-colors hover:bg-card">
            {tb('reset')}
          </Link>
        </div>
      </div>
    );
  }

  if (!media.length) {
    return (
      <div className="py-20 text-center text-muted">
        <p className="mb-4">{tb('noMatch')}</p>
        <Link href="/manga" className="inline-flex min-h-[44px] items-center rounded-xl border border-line/20 bg-raised px-5 py-2.5 font-semibold text-text transition-colors hover:bg-card">
          {tb('reset')}
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="card-grid mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {media.map((m) => (
          <MangaCard key={m.id} media={m} adultEnabled={allowAdult} hrefSuffix={detailQuery} />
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
              {tb('prevPage')}
            </Link>
          )}
          <span className="px-3 font-mono text-sm font-semibold tabular-nums text-muted">
            {tb('pageNum', { page })}
          </span>
          {hasNext && (
            <Link
              href={pageHref(page + 1)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-raised px-5 py-2.5 font-semibold text-text transition-colors hover:bg-card"
            >
              {tb('nextPage')}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
    </>
  );
}
