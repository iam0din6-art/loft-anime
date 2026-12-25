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
import type { StaffSearchItem } from '@/lib/anilist';
import {
  fallbackMangaBrowseClient,
  fallbackSearchAnimeClient,
  resolveEffectiveAdultBrowser
} from '@/lib/catalog-fallback';
import { AnimeCard } from './anime-card';
import { SearchResults } from './search-results';

const STAFF_FALLBACK_QUERY = `query($q: String) {
  Page(page: 1, perPage: 18) {
    staff(search: $q, sort: [SEARCH_MATCH, FAVOURITES_DESC]) {
      id
      name { full native }
      image { large medium }
      primaryOccupations
      favourites
    }
  }
}`;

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
  const [peopleList, setPeopleList] = useState<StaffSearchItem[]>([]);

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
        setPeopleList([]);
        setStatus('ready');
        return true;
      } catch {
        return false;
      }
    };

    try {
      const [animeRes, mangaRes, staffRes] = await Promise.all([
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
        }),
        fetch(ANILIST_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            query: STAFF_FALLBACK_QUERY,
            variables: { q: query }
          })
        }).catch(() => null)
      ]);

      if (!animeRes.ok && !mangaRes.ok && !staffRes?.ok) {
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
      const staffJson =
        staffRes && staffRes.ok
          ? ((await staffRes.json()) as {
              data?: {
                Page?: {
                  staff?: {
                    id: number;
                    name?: { full?: string | null; native?: string | null } | null;
                    image?: { large?: string | null; medium?: string | null } | null;
                    primaryOccupations?: (string | null)[] | null;
                    favourites?: number | null;
                  }[];
                };
              };
            })
          : null;

      setAnimeList(animeJson?.data?.Page?.media ?? []);
      setMangaList(mangaJson?.data?.Page?.media ?? []);
      setPeopleList(
        (staffJson?.data?.Page?.staff ?? [])
          .filter((s) => Boolean(s && s.id && s.name?.full))
          .map((s) => ({
            id: s.id,
            name: s.name?.full || '',
            nativeName: s.name?.native || null,
            image: s.image?.large || s.image?.medium || null,
            primaryOccupations: (s.primaryOccupations ?? []).filter((o): o is string => Boolean(o)).slice(0, 2),
            favourites: s.favourites ?? 0
          }))
      );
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

  if (animeList.length + mangaList.length + peopleList.length === 0) {
    return <div className="py-20 text-center text-muted">{t('noResults')}</div>;
  }

  return (
    <SearchResults
      query={query}
      animeCount={animeList.length}
      animeGrid={
        <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {animeList.map((m) => (
            <AnimeCard key={m.id} media={m} locale={locale} />
          ))}
        </div>
      }
      mangaList={mangaList}
      peopleList={peopleList}
      adultEnabled={effectiveAdult}
    />
  );
}
