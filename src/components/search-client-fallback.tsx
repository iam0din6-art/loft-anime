'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  ANILIST_API,
  MANGA_FIELDS,
  SEARCH_ANIME_QUERY,
  type MangaMedia,
  type Media
} from '@/lib/anilist-helpers';
import {
  fallbackMangaBrowseClient,
  fallbackSearchAnimeClient,
  resolveEffectiveAdultBrowser
} from '@/lib/catalog-fallback';
import { AnimeCard } from './anime-card';
import { SearchResults } from './search-results';

export function SearchClientFallback({
  query,
  locale,
  adultEnabled
}: {
  query: string;
  locale: string;
  adultEnabled: boolean;
}) {
  const t = useTranslations('search');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [animeList, setAnimeList] = useState<Media[]>([]);
  const [mangaList, setMangaList] = useState<MangaMedia[]>([]);

  const [effectiveAdult, setEffectiveAdult] = useState(adultEnabled);

  const loadSearch = useCallback(async () => {
    setStatus('loading');
    const allowAdult = resolveEffectiveAdultBrowser(adultEnabled);
    setEffectiveAdult(allowAdult);
    const clause = allowAdult ? '' : 'isAdult: false';

    const tryFallback = async () => {
      try {
        const [aFb, mFb] = await Promise.all([
          fallbackSearchAnimeClient(query, allowAdult),
          fallbackMangaBrowseClient({ search: query, page: 1 }, allowAdult)
        ]);
        setAnimeList(aFb);
        setMangaList(mFb.media);
        setStatus('ready');
        return true;
      } catch {
        return false;
      }
    };

    try {
      const [animeRes, mangaRes] = await Promise.all([
        fetch(ANILIST_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            query: SEARCH_ANIME_QUERY.replace(/__ADULT__/g, clause),
            variables: { q: query }
          })
        }),
        fetch(ANILIST_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            query: `query($q: String) {
              Page(page: 1, perPage: 30) {
                media(type: MANGA, search: $q, sort: [SEARCH_MATCH]${clause ? `, ${clause}` : ''}) { ${MANGA_FIELDS} }
              }
            }`,
            variables: { q: query }
          })
        })
      ]);

      if (!animeRes.ok && !mangaRes.ok) {
        if (await tryFallback()) return;
        setStatus('error');
        return;
      }

      const animeJson = animeRes.ok
        ? ((await animeRes.json()) as { data?: { Page?: { media?: Media[] } } })
        : null;
      const mangaJson = mangaRes.ok
        ? ((await mangaRes.json()) as { data?: { Page?: { media?: MangaMedia[] } } })
        : null;

      setAnimeList(animeJson?.data?.Page?.media ?? []);
      setMangaList(mangaJson?.data?.Page?.media ?? []);
      setStatus('ready');
    } catch {
      if (await tryFallback()) return;
      setStatus('error');
    }
  }, [adultEnabled, query]);

  useEffect(() => {
    void loadSearch();
  }, [loadSearch]);

  if (status === 'loading') {
    return (
      <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6" aria-busy="true">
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
        <button
          type="button"
          onClick={() => void loadSearch()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2.5 font-semibold text-white"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>{t('retry')}</span>
        </button>
      </div>
    );
  }

  if (animeList.length + mangaList.length === 0) {
    return <div className="py-20 text-center text-muted">{t('noResults')}</div>;
  }

  return (
    <SearchResults
      animeCount={animeList.length}
      animeGrid={
        <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {animeList.map((m) => (
            <AnimeCard key={m.id} media={m} locale={locale} />
          ))}
        </div>
      }
      mangaList={mangaList}
      adultEnabled={effectiveAdult}
    />
  );
}
