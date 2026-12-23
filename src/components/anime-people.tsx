'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import type { CharacterEdge, StaffEdge } from '@/lib/anilist';

export function AnimePeople({
  studio,
  studioId,
  isAdult = false,
  staff,
  characters,
  embedded = false
}: {
  studio?: string | null;
  studioId?: number | null;
  isAdult?: boolean;
  staff: StaffEdge[];
  characters: CharacterEdge[];
  embedded?: boolean;
}) {
  const t = useTranslations('detail');
  const [vaLang, setVaLang] = useState<'JP' | 'EN'>('JP');

  const validStaff = staff.filter((s) => s.node);
  const validChars = characters.filter((c) => c.node);

  if (!studio && !validStaff.length && !validChars.length) return null;

  return (
    <div
      className={`${embedded ? 'mt-0' : 'mt-10'} space-y-8 rounded-2xl border border-line/15 bg-surface/55 p-4 backdrop-blur-md md:p-6`}
    >
      {/* Studio Link Row */}
      {studio && (
        <div>
          <p className="mb-2 font-mono text-[11px] font-bold uppercase tracking-widest text-muted">
            {t('studioLabel')}
          </p>
          {studioId ? (
            <Link
              href={`/browse?studio=${studioId}${isAdult ? '&adult=1' : ''}`}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-accent-hi/35 bg-accent/10 px-4 py-2 text-sm font-bold text-accent-hi transition-colors hover:border-accent-hi hover:bg-accent/20"
            >
              <span>{studio}</span>
            </Link>
          ) : (
            <span className="inline-flex min-h-[42px] items-center rounded-xl border border-line/25 bg-surface px-4 py-2 text-sm font-bold text-text">
              {studio}
            </span>
          )}
        </div>
      )}

      {/* Production Staff Cards */}
      {validStaff.length > 0 && (
        <section>
          <p className="mb-3 font-mono text-[11px] font-bold uppercase tracking-widest text-muted">
            {t('staffLabel')}
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {validStaff.map((s) => {
              const person = s.node!;
              const img = person.image?.large || person.image?.medium;
              return (
                <Link
                  key={`${person.id}-${s.role || ''}`}
                  href={`/people/${person.id}`}
                  data-nav-card="true"
                  className="group flex items-center gap-3 overflow-hidden rounded-xl border border-line/20 bg-card/80 p-2.5 transition-colors hover:border-accent-hi/60 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                >
                  <div className="h-12 w-10 shrink-0 overflow-hidden rounded-lg bg-raised">
                    {img && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={img}
                        alt={person.name.full}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-text group-hover:text-accent-hi">{person.name.full}</p>
                    {s.role && <p className="mt-0.5 truncate text-[11px] text-muted">{s.role}</p>}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Characters & Voice Actors with JP / EN Toggle */}
      {validChars.length > 0 && (
        <section>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-text">{t('charactersTitle')}</h2>
            <div className="inline-flex overflow-hidden rounded-xl border border-line/25 bg-card p-0.5">
              {(['JP', 'EN'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setVaLang(lang)}
                  className={`min-h-[36px] rounded-lg px-3.5 font-mono text-xs font-bold transition-colors ${
                    vaLang === lang ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-text'
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {validChars.map((edge) => {
              const char = edge.node!;
              const charImg = char.image?.large || char.image?.medium;
              const va = vaLang === 'JP' ? edge.jpVAs?.[0] || edge.enVAs?.[0] : edge.enVAs?.[0] || edge.jpVAs?.[0];
              const vaImg = va?.image?.large || va?.image?.medium;
              return (
                <div
                  key={char.id}
                  className="flex items-center justify-between gap-2 overflow-hidden rounded-xl border border-line/20 bg-surface/85 p-2.5 transition-colors hover:border-line/40"
                >
                  {/* Character Side */}
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <div className="h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-card">
                      {charImg && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={charImg}
                          alt={char.name.full}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-text">{char.name.full}</p>
                      {edge.role && (
                        <p className="mt-0.5 text-[11px] font-medium capitalize text-muted">
                          {edge.role.toLowerCase()}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Voice Actor Side */}
                  {va && (
                    <Link
                      href={`/people/${va.id}`}
                      data-nav-card="true"
                      className="group flex min-w-0 flex-1 items-center justify-end gap-2.5 rounded-lg text-end focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-text/90 group-hover:text-accent-hi">{va.name.full}</p>
                        <p className="mt-0.5 font-mono text-[10px] font-bold text-accent-hi">
                          {vaLang === 'EN' && edge.enVAs?.[0] ? 'EN' : 'JP'}
                        </p>
                      </div>
                      <div className="h-14 w-11 shrink-0 overflow-hidden rounded-lg bg-card">
                        {vaImg && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={vaImg}
                            alt={va.name.full}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        )}
                      </div>
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
