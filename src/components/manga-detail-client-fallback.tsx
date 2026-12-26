'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, RefreshCw, Star, User } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import {
  ANILIST_API,
  MANGA_DETAIL_QUERY,
  coverOf,
  filterMangaDetailAdult,
  titleOf,
  type MangaDetail,
  type MangaMedia
} from '@/lib/anilist-helpers';
import { fallbackMangaDetail, resolveEffectiveAdultBrowser } from '@/lib/catalog-fallback';
import { ContentAdvisoryBanner, ContentRatingBadge } from './content-rating-badge';
import { CoverImage } from './cover-image';
import { MangaDetailTabs } from './manga-detail-tabs';
import { MangaReader } from './manga-reader';
import { SimilarMangaGridClient } from './similar-titles-fallback';

function cleanDescription(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.replace(/<[^>]+>/g, '').replace(/\n{3,}/g, '\n\n').trim();
}

function originKind(country: string | null): string {
  if (country === 'KR') return 'Manhwa';
  if (country === 'CN') return 'Manhua';
  return 'Mangá';
}


export function MangaDetailClientFallback({
  mangaId,
  locale,
  adultEnabled,
  preferredLang,
  initialChapterId
}: {
  mangaId: number;
  locale: string;
  adultEnabled: boolean;
  preferredLang: string;
  initialChapterId: string;
}) {
  const t = useTranslations('manga');
  const tb = useTranslations('browse');
  const [status, setStatus] = useState<'loading' | 'ready' | 'notFound' | 'error'>('loading');
  const [manga, setManga] = useState<MangaDetail | null>(null);
  const [allowAdult, setAllowAdult] = useState(adultEnabled);

  const loadDetail = useCallback(async () => {
    setStatus('loading');
    const adultOn = resolveEffectiveAdultBrowser(adultEnabled);
    setAllowAdult(adultOn);
    const tryFallback = async () => {
      const fb = await fallbackMangaDetail(mangaId, true).catch(() => null);
      if (!fb) return false;
      if (fb.isAdult && !adultOn) {
        setStatus('notFound');
        return true;
      }
      setManga(filterMangaDetailAdult(fb, adultOn));
      setStatus('ready');
      return true;
    };

    try {
      const res = await fetch(ANILIST_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: MANGA_DETAIL_QUERY, variables: { id: mangaId } })
      });
      if (!res.ok) {
        if (await tryFallback()) return;
        setStatus('error');
        return;
      }
      const json = (await res.json()) as { data?: { Media?: MangaDetail | null } };
      const raw = json.data?.Media ?? null;
      if (!raw || (raw.isAdult && !adultOn)) {
        setStatus('notFound');
        return;
      }
      setManga(filterMangaDetailAdult(raw, adultOn));
      setStatus('ready');
    } catch {
      if (await tryFallback()) return;
      setStatus('error');
    }
  }, [adultEnabled, mangaId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (status === 'loading') {
    return (
      <div className="wrap space-y-6 py-8" aria-busy="true">
        <div className="flex flex-col gap-6 sm:flex-row">
          <div className="aspect-[2/3] w-36 shrink-0 animate-pulse rounded-2xl border border-line/15 bg-surface/60 sm:w-44" />
          <div className="flex-1 space-y-3">
            <div className="h-8 w-2/3 animate-pulse rounded-xl bg-surface/60" />
            <div className="h-4 w-1/3 animate-pulse rounded-xl bg-surface/60" />
            <div className="h-24 w-full animate-pulse rounded-xl bg-surface/60" />
          </div>
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="wrap py-20 text-center text-muted">
        <p className="mb-4">{tb('failed')}</p>
        <button
          type="button"
          onClick={() => void loadDetail()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2.5 font-semibold text-white"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>{tb('retry')}</span>
        </button>
      </div>
    );
  }

  if (status === 'notFound' || !manga) {
    return (
      <div className="wrap py-20 text-center">
        <BookOpen className="mx-auto mb-3 h-10 w-10 text-muted" aria-hidden="true" />
        <h1 className="text-xl font-bold text-text">{t('notFoundTitle')}</h1>
        <p className="mt-2 text-sm text-muted">{t('notFoundDesc')}</p>
        <Link
          href="/manga"
          className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t('backToManga')}</span>
        </Link>
      </div>
    );
  }

  const title = titleOf(manga, locale);
  const cover = coverOf(manga);
  const hasBanner = Boolean(manga.bannerImage);
  const backdropArt = manga.bannerImage || cover;
  const score = manga.averageScore ? (manga.averageScore / 10).toFixed(1) : null;

  const rawStaffEdges = (manga.staff?.edges || []).filter(
    (e): e is NonNullable<typeof e> => Boolean(e?.node?.id && e.node.name?.full)
  );
  const sortedStaff = [...rawStaffEdges].sort((a, b) => {
    const scoreRole = (role?: string | null) => {
      const r = (role || '').toLowerCase();
      if (r.includes('story & art') || r.includes('story and art')) return 0;
      if (r.includes('story') || r.includes('original creator')) return 1;
      if (r.includes('art')) return 2;
      return 3;
    };
    return scoreRole(a.role) - scoreRole(b.role);
  });

  const authorsMap = new Map<number, { id: number; name: string; role: string | null; image: string | null }>();
  for (const edge of sortedStaff) {
    const node = edge.node!;
    if (!authorsMap.has(node.id)) {
      authorsMap.set(node.id, {
        id: node.id,
        name: node.name?.full || '',
        role: edge.role || null,
        image: node.image?.large || node.image?.medium || null
      });
    }
  }
  const authors = Array.from(authorsMap.values()).slice(0, 6);

  const sameAuthorMap = new Map<number, MangaMedia>();
  for (const edge of sortedStaff) {
    const works = edge.node?.staffMedia?.nodes || [];
    for (const w of works) {
      if (!w || w.id === manga.id || sameAuthorMap.has(w.id)) continue;
      sameAuthorMap.set(w.id, w);
    }
    if (sameAuthorMap.size >= 10) break;
  }
  const sameAuthorWorks = Array.from(sameAuthorMap.values()).slice(0, 10);

  const relationsMap = new Map<string, { id: number; type: 'ANIME' | 'MANGA'; relationType: string | null; media: MangaMedia }>();
  for (const edge of manga.relations?.edges || []) {
    const node = edge?.node;
    if (!node || !node.id || (node.type !== 'ANIME' && node.type !== 'MANGA')) continue;
    if (node.type === 'MANGA' && node.id === manga.id) continue;
    const key = `${node.type}-${node.id}`;
    if (!relationsMap.has(key)) {
      relationsMap.set(key, { id: node.id, type: node.type, relationType: edge.relationType || null, media: node });
    }
  }
  const relations = Array.from(relationsMap.values()).slice(0, 12);
  const relationMangaIds = relations.filter((r) => r.type === 'MANGA').map((r) => r.id);
  const relationMangaIdSet = new Set(relationMangaIds);
  const myGenreSet = new Set((manga.genres || []).map((g) => g.toLowerCase()));
  const recs = (manga.recommendations?.nodes || [])
    .map((n) => n.mediaRecommendation)
    .filter((x): x is NonNullable<typeof x> => {
      if (!x || x.id === manga.id || relationMangaIdSet.has(x.id)) return false;
      if (myGenreSet.size === 0 || !x.genres?.length) return true;
      return x.genres.some((g) => myGenreSet.has(g.toLowerCase()));
    })
    .slice(0, 12);
  const canShowAdultRelated = allowAdult && manga.isAdult;
  const hasSimilar = recs.length > 0 || (manga.genres?.length ?? 0) > 0;

  return (
    <>
      <div className="relative overflow-hidden border-b border-line/15 bg-surface">
        {backdropArt && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <CoverImage
              src={backdropArt}
              fallbackSrc={cover}
              animeId={manga.id}
              mediaType="manga"
              isAdult={manga.isAdult}
              alt=""
              fallbackTitle={title}
              loading="eager"
              imageRole={hasBanner ? 'banner' : 'poster'}
              preferHighRes={hasBanner}
              className={`h-full w-full object-cover ${
                hasBanner ? 'opacity-30' : 'scale-105 opacity-25 blur-sm'
              }`}
            />
          </div>
        )}
        {manga.coverImage?.color && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{ background: `radial-gradient(circle at 18% 78%, ${manga.coverImage.color}, transparent 62%)` }}
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg via-bg/80 to-bg/45" />

        <div className="wrap relative py-8">
          <Link
            href={preferredLang ? `/manga?lang=${encodeURIComponent(preferredLang)}` : '/manga'}
            className="mb-5 inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-text"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('backToManga')}</span>
          </Link>

          <div className="flex flex-col gap-6 sm:flex-row">
            <div
              className="w-36 shrink-0 overflow-hidden rounded-2xl border border-line/25 bg-card shadow-2xl sm:w-44"
              style={manga.coverImage?.color ? { backgroundColor: manga.coverImage.color } : undefined}
            >
              <CoverImage
                src={cover}
                fallbackSrc={manga.coverImage?.large}
                animeId={manga.id}
                mediaType="manga"
                isAdult={manga.isAdult}
                alt={title}
                fallbackTitle={title}
                loading="eager"
                className="aspect-[2/3] w-full object-cover"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-muted">
                <span className="font-semibold text-accent-hi">{originKind(manga.countryOfOrigin)}</span>
                {manga.startDate?.year && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{manga.startDate.year}</span>
                  </>
                )}
                {manga.chapters && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{t('chapterCountShort', { n: manga.chapters })}</span>
                  </>
                )}
                {score && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-bold tabular-nums text-amber-300">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                      {score}
                    </span>
                  </>
                )}
                <ContentRatingBadge
                  isAdult={manga.isAdult}
                  genres={manga.genres}
                  tags={manga.tags}
                  locale={locale}
                  size="sm"
                />
              </div>

              <h1 className="text-balance text-2xl font-extrabold leading-tight text-text md:text-3xl">{title}</h1>

              {authors.length > 0 && (
                <p className="text-xs font-medium text-muted">
                  {authors.slice(0, 2).map((a) => `${a.name}${a.role ? ` (${a.role})` : ''}`).join(' · ')}
                </p>
              )}

              {manga.description && (
                <p className="max-w-3xl text-sm leading-relaxed text-text/80">
                  {cleanDescription(manga.description).slice(0, 520)}
                </p>
              )}

              {manga.genres.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-muted">
                  {manga.genres.slice(0, 6).map((g, idx) => (
                    <span key={g} className="inline-flex items-center gap-3">
                      {idx > 0 && <span aria-hidden="true">·</span>}
                      <Link
                        href={`/manga?genre=${encodeURIComponent(g)}${manga.isAdult ? '&adult=1' : ''}`}
                        className="font-medium transition-colors hover:text-accent-hi"
                      >
                        {g}
                      </Link>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <ContentAdvisoryBanner
            isAdult={manga.isAdult}
            genres={manga.genres}
            tags={manga.tags}
            locale={locale}
            className="mt-6"
          />
        </div>
      </div>

      <div className="wrap py-8">
        <MangaDetailTabs
          mangaTitle={title}
          hasSimilar={hasSimilar}
          similarCount={recs.length}
          hasRelations={relations.length > 0}
          relationsCount={relations.length}
          hasAuthors={authors.length > 0 || sameAuthorWorks.length > 0}
          authorsCount={authors.length + sameAuthorWorks.length}
          chaptersSection={
            <MangaReader
              mangaId={manga.id}
              mangaTitle={manga.title.english || manga.title.romaji || title}
              mangaCover={cover}
              totalChapters={manga.chapters}
              countryOfOrigin={manga.countryOfOrigin}
              format={manga.format}
              year={manga.startDate?.year ?? null}
              score={manga.averageScore ?? null}
              preferredLang={preferredLang}
              initialChapterId={initialChapterId}
            />
          }
          similarSection={
            <SimilarMangaGridClient
              mangaId={manga.id}
              genres={manga.genres || []}
              tags={manga.tags}
              countryOfOrigin={manga.countryOfOrigin}
              isAdult={manga.isAdult}
              allowAdult={canShowAdultRelated}
              preferredLang={preferredLang}
              excludeIds={relationMangaIds}
              initialItems={recs}
              locale={locale}
              maxItems={12}
            />
          }
          relationsSection={
            <section>
              <h2 className="mb-4 font-display text-lg font-bold text-text">{t('relatedWorks')}</h2>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                {relations.map((rel) => {
                  const rTitle = titleOf(rel.media, locale);
                  const rScore = rel.media.averageScore ? (rel.media.averageScore / 10).toFixed(1) : null;
                  const href =
                    rel.type === 'ANIME'
                      ? `/anime/${rel.id}`
                      : `/manga/${rel.id}${preferredLang ? `?lang=${encodeURIComponent(preferredLang)}` : ''}`;
                  return (
                    <Link
                      key={`${rel.type}-${rel.id}`}
                      href={href}
                      className="group flex flex-col gap-1.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                    >
                      <div
                        className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-line/15 bg-card transition-transform duration-300 group-hover:-translate-y-1 group-hover:border-accent-hi/60"
                        style={rel.media.coverImage?.color ? { backgroundColor: rel.media.coverImage.color } : undefined}
                      >
                        <CoverImage
                          src={coverOf(rel.media)}
                          fallbackSrc={rel.media.coverImage?.large}
                          animeId={rel.id}
                          mediaType={rel.type === 'ANIME' ? 'anime' : 'manga'}
                          isAdult={rel.media.isAdult}
                          alt={rTitle}
                          fallbackTitle={rTitle}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      </div>
                      <p className="clamp-2 text-[13px] font-semibold leading-snug text-text group-hover:text-accent-hi">{rTitle}</p>
                      <p className="font-mono text-[11px] tabular-nums text-muted">
                        {rel.type === 'ANIME' ? 'Anime' : originKind(rel.media.countryOfOrigin)}
                        {rel.relationType ? ` · ${rel.relationType.replace(/_/g, ' ')}` : ''}
                        {rScore ? ` · ★ ${rScore}` : ''}
                      </p>
                    </Link>
                  );
                })}
              </div>
            </section>
          }
          authorsSection={
            <>
              {authors.length > 0 && (
                <section>
                  <h2 className="mb-4 font-display text-lg font-bold text-text">{t('authorLabel')}</h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {authors.map((a) => (
                      <div key={a.id} className="flex items-center gap-3 rounded-xl border border-line/15 bg-surface/80 p-3">
                        <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-raised text-muted">
                          {a.image ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={a.image} alt={a.name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                          ) : (
                            <User className="h-4 w-4" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-text">{a.name}</p>
                          {a.role && <p className="truncate text-xs text-muted">{a.role}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {sameAuthorWorks.length > 0 && (
                <section>
                  <h2 className="mb-4 font-display text-lg font-bold text-text">{t('sameAuthorWorks')}</h2>
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
                    {sameAuthorWorks.map((w) => {
                      const wTitle = titleOf(w, locale);
                      const wScore = w.averageScore ? (w.averageScore / 10).toFixed(1) : null;
                      return (
                        <Link
                          key={w.id}
                          href={`/manga/${w.id}${preferredLang ? `?lang=${encodeURIComponent(preferredLang)}` : ''}`}
                          className="group flex flex-col gap-1.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                        >
                          <div
                            className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-line/15 bg-card transition-transform duration-300 group-hover:-translate-y-1 group-hover:border-accent-hi/60"
                            style={w.coverImage?.color ? { backgroundColor: w.coverImage.color } : undefined}
                          >
                            <CoverImage
                              src={coverOf(w)}
                              fallbackSrc={w.coverImage?.large}
                              animeId={w.id}
                              mediaType="manga"
                              isAdult={w.isAdult}
                              alt={wTitle}
                              fallbackTitle={wTitle}
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                            {allowAdult && w.isAdult && (
                              <span className="pointer-events-none absolute start-2 top-2 z-10 rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
                                18+
                              </span>
                            )}
                          </div>
                          <p className="clamp-2 text-[13px] font-semibold leading-snug text-text group-hover:text-accent-hi">{wTitle}</p>
                          <p className="font-mono text-[11px] tabular-nums text-muted">
                            {originKind(w.countryOfOrigin)}
                            {w.startDate?.year ? ` · ${w.startDate.year}` : ''}
                            {wScore ? ` · ★ ${wScore}` : ''}
                          </p>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          }
        />
      </div>
    </>
  );
}
