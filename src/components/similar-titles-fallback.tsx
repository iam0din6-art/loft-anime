'use client';

import { useEffect, useState } from 'react';
import { Link } from '@/i18n/navigation';
import {
  ANILIST_API,
  MANGA_FIELDS,
  MEDIA_FIELDS,
  coverOf,
  franchiseDedupeKey,
  isSequelSeasonTitle,
  titleOf,
  type MangaMedia,
  type Media,
  type MediaTag
} from '@/lib/anilist-helpers';
import { AnimeCard } from './anime-card';
import { CoverImage } from './cover-image';

const GENERIC_TAGS = new Set([
  'male protagonist',
  'female protagonist',
  'primarily teen cast',
  'primarily adult cast',
  'primarily male cast',
  'primarily female cast',
  'primarily child cast',
  'ensemble cast',
  'shounen',
  'seinen',
  'shoujo',
  'josei',
  'kids',
  'foreign',
  'coming of age',
  'episodic',
  'anthology',
  'heterosexual',
  'nudity',
  'gore',
  'language barrier',
  'urban',
  'work',
  'school',
  'cgi',
  'found family',
  'tragedy',
  'revenge',
  'super power',
  'magic',
  'demons',
  'war',
  'military'
]);

function originKind(country: string | null): string {
  if (country === 'KR') return 'Manhwa';
  if (country === 'CN') return 'Manhua';
  return 'Mangá';
}

export function SimilarAnimeGridClient({
  mediaId,
  genres,
  tags,
  format,
  isAdult,
  allowAdult,
  excludeIds,
  initialItems,
  locale,
  maxItems = 12
}: {
  mediaId: number;
  genres: string[];
  tags?: MediaTag[] | null;
  format?: string | null;
  isAdult: boolean;
  allowAdult: boolean;
  excludeIds?: number[];
  initialItems: Media[];
  locale: string;
  maxItems?: number;
}) {
  const [items, setItems] = useState<Media[]>(initialItems.slice(0, maxItems));
  const [loading, setLoading] = useState(initialItems.length < Math.min(6, maxItems) && genres.length > 0);

  useEffect(() => {
    setItems(initialItems.slice(0, maxItems));
  }, [initialItems, maxItems]);

  useEffect(() => {
    if (initialItems.length >= maxItems || genres.length === 0) {
      setLoading(false);
      return;
    }
    let alive = true;
    const targetGenres = genres.filter((g) => g && (allowAdult || g !== 'Hentai')).slice(0, 3);
    const strongTags = (tags || [])
      .filter(
        (t) =>
          t?.name &&
          !t.isMediaSpoiler &&
          (allowAdult || !t.isAdult) &&
          (t.rank ?? 0) >= 50 &&
          !GENERIC_TAGS.has(t.name.toLowerCase())
      )
      .sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0))
      .slice(0, 5)
      .map((t) => t.name);

    const adultClause = allowAdult && isAdult ? 'isAdult: true' : 'isAdult: false';
    const genreSet = new Set(targetGenres.map((g) => g.toLowerCase()));
    const tagSet = new Set(strongTags.map((t) => t.toLowerCase()));
    const excludeSet = new Set([mediaId, ...(excludeIds || []), ...initialItems.map((i) => i.id)]);

    (async () => {
      try {
        const useTags = strongTags.length >= 1;
        const page = 1 + (mediaId % 3);
        const res = await fetch(ANILIST_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            query: useTags
              ? `query($tags: [String]) {
                  Page(page: 1, perPage: 48) {
                    media(type: ANIME, ${adultClause}, tag_in: $tags, averageScore_greater: 66, sort: [TRENDING_DESC, FAVOURITES_DESC]) {
                      ${MEDIA_FIELDS}
                    }
                  }
                }`
              : `query($genres: [String], $page: Int) {
                  Page(page: $page, perPage: 48) {
                    media(type: ANIME, ${adultClause}, genre_in: $genres, averageScore_greater: 68, sort: [TRENDING_DESC, SCORE_DESC]) {
                      ${MEDIA_FIELDS}
                    }
                  }
                }`,
            variables: useTags ? { tags: strongTags } : { genres: targetGenres, page }
          })
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          data?: { Page?: { media?: Array<Media & { tags?: MediaTag[] }> } };
        };
        const pool = json.data?.Page?.media || [];
        const scored = pool
          .filter((item) => item && !excludeSet.has(item.id) && (allowAdult || !item.isAdult) && !isSequelSeasonTitle(item))
          .map((item) => {
            const sharedTags = (item.tags || []).filter(
              (t) => t?.name && !t.isMediaSpoiler && (t.rank ?? 0) >= 45 && tagSet.has(t.name.toLowerCase())
            ).length;
            const sharedGenres = (item.genres || []).filter((g) => genreSet.has(g.toLowerCase())).length;
            const simScore = sharedTags * 12 + sharedGenres * 3 + (format && item.format === format ? 2 : 0);
            return { item, simScore, sharedTags, sharedGenres };
          })
          .filter((e) => e.sharedTags >= 1 || e.sharedGenres >= 2)
          .sort((a, b) => b.simScore - a.simScore || (b.item.averageScore ?? 0) - (a.item.averageScore ?? 0));

        const next = [...initialItems];
        const seenFranchises = new Set(next.map((x) => franchiseDedupeKey(x)));
        for (const e of scored) {
          if (next.length >= maxItems) break;
          if (next.some((x) => x.id === e.item.id)) continue;
          const fk = franchiseDedupeKey(e.item);
          if (seenFranchises.has(fk)) continue;
          seenFranchises.add(fk);
          next.push(e.item as Media);
        }
        if (alive) setItems(next.slice(0, maxItems));
      } catch {
        // ignore transient network failure
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [mediaId, genres, tags, format, isAdult, allowAdult, excludeIds, initialItems, maxItems]);

  if (loading && items.length === 0) {
    return (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
        {Array.from({ length: Math.min(6, maxItems) }).map((_, i) => (
          <div key={i} className="space-y-2">
            <div className="aspect-[2/3] w-full animate-pulse rounded-xl bg-surface/70" />
            <div className="h-3.5 w-3/4 animate-pulse rounded bg-surface/70" />
          </div>
        ))}
      </div>
    );
  }

  if (items.length === 0) return null;

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
      {items.slice(0, maxItems).map((rec) => (
        <AnimeCard key={rec.id} media={rec} locale={locale} />
      ))}
    </div>
  );
}

export function SimilarMangaGridClient({
  mangaId,
  genres,
  tags,
  countryOfOrigin,
  isAdult,
  allowAdult,
  preferredLang,
  excludeIds,
  initialItems,
  locale,
  maxItems = 12
}: {
  mangaId: number;
  genres: string[];
  tags?: MediaTag[] | null;
  countryOfOrigin?: string | null;
  isAdult: boolean;
  allowAdult: boolean;
  preferredLang?: string;
  excludeIds?: number[];
  initialItems: MangaMedia[];
  locale: string;
  maxItems?: number;
}) {
  const [items, setItems] = useState<MangaMedia[]>(initialItems.slice(0, maxItems));
  const [loading, setLoading] = useState(initialItems.length < Math.min(6, maxItems) && genres.length > 0);

  useEffect(() => {
    setItems(initialItems.slice(0, maxItems));
  }, [initialItems, maxItems]);

  useEffect(() => {
    if (initialItems.length >= maxItems || genres.length === 0) {
      setLoading(false);
      return;
    }
    let alive = true;
    const targetGenres = genres.filter((g) => g && (allowAdult || g !== 'Hentai')).slice(0, 3);
    const strongTags = (tags || [])
      .filter(
        (t) =>
          t?.name &&
          !t.isMediaSpoiler &&
          (allowAdult || !t.isAdult) &&
          (t.rank ?? 0) >= 50 &&
          !GENERIC_TAGS.has(t.name.toLowerCase())
      )
      .sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0))
      .slice(0, 5)
      .map((t) => t.name);

    const adultClause = allowAdult && isAdult ? 'isAdult: true' : 'isAdult: false';
    const genreSet = new Set(targetGenres.map((g) => g.toLowerCase()));
    const tagSet = new Set(strongTags.map((t) => t.toLowerCase()));
    const excludeSet = new Set([mangaId, ...(excludeIds || []), ...initialItems.map((i) => i.id)]);

    (async () => {
      try {
        const useTags = strongTags.length >= 1;
        const page = 1 + (mangaId % 3);
        const res = await fetch(ANILIST_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            query: useTags
              ? `query($tags: [String]) {
                  Page(page: 1, perPage: 48) {
                    media(type: MANGA, ${adultClause}, tag_in: $tags, averageScore_greater: 66, sort: [TRENDING_DESC, FAVOURITES_DESC]) {
                      ${MANGA_FIELDS}
                    }
                  }
                }`
              : `query($genres: [String], $page: Int) {
                  Page(page: $page, perPage: 48) {
                    media(type: MANGA, ${adultClause}, genre_in: $genres, averageScore_greater: 68, sort: [TRENDING_DESC, SCORE_DESC]) {
                      ${MANGA_FIELDS}
                    }
                  }
                }`,
            variables: useTags ? { tags: strongTags } : { genres: targetGenres, page }
          })
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          data?: { Page?: { media?: Array<MangaMedia & { tags?: MediaTag[] }> } };
        };
        const pool = json.data?.Page?.media || [];
        const scored = pool
          .filter((item) => item && !excludeSet.has(item.id) && (allowAdult || !item.isAdult) && !isSequelSeasonTitle(item))
          .map((item) => {
            const sharedTags = (item.tags || []).filter(
              (t) => t?.name && !t.isMediaSpoiler && (t.rank ?? 0) >= 45 && tagSet.has(t.name.toLowerCase())
            ).length;
            const sharedGenres = (item.genres || []).filter((g) => genreSet.has(g.toLowerCase())).length;
            const simScore =
              sharedTags * 12 + sharedGenres * 3 + (countryOfOrigin && item.countryOfOrigin === countryOfOrigin ? 2 : 0);
            return { item, simScore, sharedTags, sharedGenres };
          })
          .filter((e) => e.sharedTags >= 1 || e.sharedGenres >= 2)
          .sort((a, b) => b.simScore - a.simScore || (b.item.averageScore ?? 0) - (a.item.averageScore ?? 0));

        const next = [...initialItems];
        const seenFranchises = new Set(next.map((x) => franchiseDedupeKey(x)));
        for (const e of scored) {
          if (next.length >= maxItems) break;
          if (next.some((x) => x.id === e.item.id)) continue;
          const fk = franchiseDedupeKey(e.item);
          if (seenFranchises.has(fk)) continue;
          seenFranchises.add(fk);
          next.push(e.item as MangaMedia);
        }
        if (alive) setItems(next.slice(0, maxItems));
      } catch {
        // ignore transient network failure
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [mangaId, genres, tags, countryOfOrigin, isAdult, allowAdult, excludeIds, initialItems, maxItems]);

  if (loading && items.length === 0) {
    return (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
        {Array.from({ length: Math.min(6, maxItems) }).map((_, i) => (
          <div key={i} className="space-y-2">
            <div className="aspect-[2/3] w-full animate-pulse rounded-xl bg-surface/70" />
            <div className="h-3.5 w-3/4 animate-pulse rounded bg-surface/70" />
          </div>
        ))}
      </div>
    );
  }

  if (items.length === 0) return null;

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
      {items.slice(0, maxItems).map((r) => {
        const rTitle = titleOf(r, locale);
        const rScore = r.averageScore ? (r.averageScore / 10).toFixed(1) : null;
        return (
          <Link
            key={r.id}
            href={`/manga/${r.id}${preferredLang ? `?lang=${encodeURIComponent(preferredLang)}` : ''}`}
            data-nav-card="true"
            className="group flex flex-col gap-1.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
          >
            <div
              className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-line/15 bg-card transition-transform duration-300 group-hover:-translate-y-1 group-hover:border-accent-hi/60"
              style={r.coverImage?.color ? { backgroundColor: r.coverImage.color } : undefined}
            >
              <CoverImage
                src={coverOf(r)}
                fallbackSrc={r.coverImage?.large}
                animeId={r.id}
                mediaType="manga"
                isAdult={r.isAdult}
                alt={rTitle}
                fallbackTitle={rTitle}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              {allowAdult && r.isAdult && (
                <span className="pointer-events-none absolute start-2 top-2 z-10 rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
                  18+
                </span>
              )}
            </div>
            <p className="clamp-2 text-[13px] font-semibold leading-snug text-text transition-colors group-hover:text-accent-hi">
              {rTitle}
            </p>
            {(rScore || r.startDate?.year) && (
              <p className="font-mono text-[11px] tabular-nums text-muted">
                {originKind(r.countryOfOrigin)}
                {r.startDate?.year ? ` · ${r.startDate.year}` : ''}
                {rScore ? ` · ★ ${rScore}` : ''}
              </p>
            )}
          </Link>
        );
      })}
    </div>
  );
}
