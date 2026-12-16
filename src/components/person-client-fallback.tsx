'use client';

import { useCallback, useEffect, useState } from 'react';
import { Heart, MapPin, Mic, RefreshCw, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import {
  ANILIST_API,
  STAFF_PERSON_QUERY,
  coverOf,
  filterStaffAdult,
  titleOf,
  type StaffPerson
} from '@/lib/anilist-helpers';
import { CoverImage } from './cover-image';

function cleanStaffDesc(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/~!([\s\S]*?)!~/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function readAdultCookie(): boolean {
  if (typeof document === 'undefined') return false;
  return document.cookie.split(';').some((p) => p.trim() === 'loft_nsfw=1');
}

export function PersonClientFallback({
  personId,
  locale,
  adultEnabled
}: {
  personId: number;
  locale: string;
  adultEnabled: boolean;
}) {
  const t = useTranslations('people');
  const tb = useTranslations('browse');
  const [status, setStatus] = useState<'loading' | 'ready' | 'notFound' | 'error'>('loading');
  const [person, setPerson] = useState<StaffPerson | null>(null);

  const loadPerson = useCallback(async () => {
    setStatus('loading');
    const allowAdult = adultEnabled || readAdultCookie();
    try {
      const res = await fetch(ANILIST_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: STAFF_PERSON_QUERY, variables: { id: personId } })
      });
      if (!res.ok) {
        setStatus('error');
        return;
      }
      const json = (await res.json()) as { data?: { Staff?: StaffPerson | null } };
      const raw = json.data?.Staff ?? null;
      if (!raw) {
        setStatus('notFound');
        return;
      }
      setPerson(filterStaffAdult(raw, allowAdult));
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [adultEnabled, personId]);

  useEffect(() => {
    void loadPerson();
  }, [loadPerson]);

  if (status === 'loading') {
    return (
      <div className="wrap space-y-6 pb-16 pt-8" aria-busy="true">
        <div className="flex flex-col gap-6 rounded-2xl border border-line/15 bg-surface/60 p-6 md:flex-row">
          <div className="aspect-[3/4] w-36 shrink-0 animate-pulse rounded-2xl bg-card/70 sm:w-44" />
          <div className="flex-1 space-y-3">
            <div className="h-7 w-1/2 animate-pulse rounded-xl bg-card/70" />
            <div className="h-4 w-1/3 animate-pulse rounded-xl bg-card/70" />
            <div className="h-24 w-full animate-pulse rounded-xl bg-card/70" />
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
          onClick={() => void loadPerson()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2.5 font-semibold text-white"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>{tb('retry')}</span>
        </button>
      </div>
    );
  }

  if (status === 'notFound' || !person) {
    return (
      <div className="wrap py-20 text-center text-muted">
        <p className="mb-4">{t('noCredits')}</p>
        <Link href="/browse" className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 py-2.5 font-semibold text-white">
          {tb('title')}
        </Link>
      </div>
    );
  }

  const fullName = person.name?.full || `#${person.id}`;
  const nativeName = person.name?.native || null;
  const img = person.image?.large || person.image?.medium || null;
  const desc = cleanStaffDesc(person.description);
  const occupations = (person.primaryOccupations || []).filter((x): x is string => Boolean(x));
  const voicedRoles = (person.characters?.edges || []).filter((e) => e?.node);
  const productionRoles = (person.staffMedia?.edges || []).filter((e) => e?.node);

  return (
    <div className="wrap space-y-10 pb-16 pt-8">
      <section className="flex flex-col gap-6 rounded-2xl border border-line/20 bg-surface/85 p-5 shadow-xl backdrop-blur-md md:flex-row md:items-start md:p-7">
        <div className="aspect-[3/4] w-36 shrink-0 overflow-hidden rounded-2xl border border-line/25 bg-card shadow-lg sm:w-44">
          {img ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={img} alt={fullName} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full w-full place-items-center text-muted">
              <Mic className="h-10 w-10" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-text md:text-3xl">{fullName}</h1>
            {nativeName && <p className="mt-0.5 text-sm text-muted">{nativeName}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-muted">
            {occupations.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-accent-hi/30 bg-accent/10 px-2.5 py-1 font-semibold text-accent-hi">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{occupations.slice(0, 3).join(' · ')}</span>
              </span>
            )}
            {person.homeTown && (
              <span className="inline-flex items-center gap-1 text-text/80">
                <MapPin className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                <span>{person.homeTown}</span>
              </span>
            )}
            {typeof person.favourites === 'number' && person.favourites > 0 && (
              <span className="inline-flex items-center gap-1 tabular-nums text-rose-400">
                <Heart className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>{person.favourites.toLocaleString()}</span>
              </span>
            )}
          </div>

          {desc && <p className="max-w-3xl whitespace-pre-line text-sm leading-relaxed text-text/85">{desc}</p>}
        </div>
      </section>

      {voicedRoles.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-text md:text-xl">{t('voicedCharacters')}</h2>
            <span className="font-mono text-xs tabular-nums text-muted">{voicedRoles.length}</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {voicedRoles.map((edge, idx) => {
              const char = edge?.node;
              const media = edge?.media?.[0];
              if (!char) return null;
              const charImg = char.image?.large || char.image?.medium;
              const mediaTitle = media ? titleOf(media, locale) : '';
              const mediaHref = media ? `/anime/${media.id}` : null;

              return (
                <div
                  key={`${char.id}-${media?.id ?? idx}`}
                  className="flex items-center justify-between gap-3 overflow-hidden rounded-xl border border-line/20 bg-surface/85 p-2.5 transition-colors hover:border-accent-hi/40"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <div className="h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-card">
                      {charImg && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={charImg}
                          alt={char.name?.full || ''}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-text">{char.name?.full}</p>
                      {edge?.role && <p className="mt-0.5 text-[11px] capitalize text-muted">{edge.role.toLowerCase()}</p>}
                    </div>
                  </div>
                  {media && mediaHref && (
                    <Link
                      href={mediaHref}
                      data-nav-card="true"
                      className="group flex min-w-0 max-w-[46%] items-center justify-end gap-2 text-end focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                    >
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-xs font-semibold text-text/90 group-hover:text-accent-hi">{mediaTitle}</p>
                        {media.seasonYear && (
                          <p className="mt-0.5 font-mono text-[10px] tabular-nums text-muted">{media.seasonYear}</p>
                        )}
                      </div>
                      <div className="h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-card">
                        <CoverImage
                          src={coverOf(media)}
                          animeId={media.id}
                          isAdult={media.isAdult}
                          alt={mediaTitle}
                          fallbackTitle={mediaTitle}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {productionRoles.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-text md:text-xl">{t('productionRoles')}</h2>
            <span className="font-mono text-xs tabular-nums text-muted">{productionRoles.length}</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {productionRoles.map((edge, idx) => {
              const media = edge?.node;
              if (!media) return null;
              const mediaTitle = titleOf(media, locale);
              const isManga = media.type === 'MANGA';
              const href = isManga ? `/manga/${media.id}` : `/anime/${media.id}`;
              return (
                <Link
                  key={`${media.id}-${edge?.staffRole || ''}-${idx}`}
                  href={href}
                  data-nav-card="true"
                  className="group flex items-center gap-3 overflow-hidden rounded-xl border border-line/20 bg-surface/85 p-2.5 transition-colors hover:border-accent-hi hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                >
                  <div className="aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-lg bg-card">
                    <CoverImage
                      src={coverOf(media)}
                      animeId={isManga ? undefined : media.id}
                      isAdult={media.isAdult}
                      alt={mediaTitle}
                      fallbackTitle={mediaTitle}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-1 text-xs font-bold text-text group-hover:text-accent-hi">{mediaTitle}</p>
                    {edge?.staffRole && (
                      <p className="mt-0.5 line-clamp-1 text-[11px] font-medium text-accent-hi">{edge.staffRole}</p>
                    )}
                    <p className="mt-0.5 text-[10px] tabular-nums text-muted">
                      {[media.format, media.seasonYear].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {voicedRoles.length === 0 && productionRoles.length === 0 && (
        <p className="rounded-2xl border border-line/15 bg-surface/60 p-6 text-center text-sm text-muted">
          {t('noCredits')}
        </p>
      )}
    </div>
  );
}
