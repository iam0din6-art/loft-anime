'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dices, Loader2, Play, RefreshCw, Star, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { DUB_LANGUAGES, PT_BR_DUB_IDS, getDubLanguage, hasConfirmedPtBrDub } from '@/lib/dubs';
import { CoverImage } from './cover-image';
import { readNsfwPreferenceBrowser } from '@/lib/nsfw-cookie';

interface PickedAnime {
  id: number;
  title: { romaji: string; english: string | null; native: string | null };
  coverImage: { extraLarge: string; large: string };
  episodes: number | null;
  format: string | null;
  seasonYear: number | null;
  averageScore: number | null;
  genres: string[];
}

const PICKER_GENRES = [
  '',
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Thriller'
];

export function SurpriseButton({ variant = 'icon' }: { variant?: 'icon' | 'button' }) {
  const locale = useLocale();
  const t = useTranslations('actions');
  const tb = useTranslations('browse');
  const th = useTranslations('hero');

  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [genre, setGenre] = useState('');
  const [lengthMode, setLengthMode] = useState<'' | 'short' | 'long' | 'movie'>('');
  const [audioMode, setAudioMode] = useState<string>('');
  const [minScore, setMinScore] = useState<number>(70);
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState<PickedAnime | null>(null);
  const [emptyError, setEmptyError] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onEscape = () => setOpen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('loft:escape', onEscape);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('loft:escape', onEscape);
    };
  }, [open]);

  async function rollAnime() {
    setLoading(true);
    setEmptyError(false);
    try {
      const nsfw = readNsfwPreferenceBrowser();
      const selectedDub = getDubLanguage(audioMode);
      const args: string[] = ['type: ANIME', 'sort: POPULARITY_DESC'];
      if (!nsfw) args.push('isAdult: false');
      if (minScore > 0) args.push(`averageScore_greater: ${minScore - 1}`);
      if (genre) args.push(`genre: ${JSON.stringify(genre)}`);
      if (lengthMode === 'short') {
        args.push('episodes_lesser: 14', 'format_in: [TV, ONA, OVA, TV_SHORT]');
      } else if (lengthMode === 'long') {
        args.push('episodes_greater: 13', 'format_in: [TV, ONA]');
      } else if (lengthMode === 'movie') {
        args.push('format: MOVIE');
      }
      if (audioMode === 'pt') {
        args.push(`id_in: [${PT_BR_DUB_IDS.join(',')}]`);
      }

      const page =
        audioMode === 'pt'
          ? 1
          : selectedDub || audioMode === 'dub'
            ? 1 + Math.floor(Math.random() * 3)
            : 1 + Math.floor(Math.random() * (genre || lengthMode ? 4 : 10));

      const dubField = selectedDub
        ? `characters(sort: [ROLE, RELEVANCE, ID], perPage: 8) { edges { va: voiceActors(language: ${selectedDub.aniListLang}, sort: RELEVANCE) { id } } }`
        : '';

      const res = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query: `query($p:Int){
            Page(page:$p,perPage:50){
              media(${args.join(', ')}){
                id
                title{romaji english native}
                coverImage{extraLarge large}
                episodes format seasonYear averageScore genres
                ${dubField}
              }
            }
          }`,
          variables: { p: page }
        })
      });
      const json = await res.json();
      type RawPicked = PickedAnime & {
        characters?: { edges?: Array<{ va?: Array<{ id: number }> | null } | null> | null } | null;
      };
      let rawList: RawPicked[] = json.data?.Page?.media || [];
      let list: PickedAnime[] =
        selectedDub && audioMode !== 'pt'
          ? rawList.filter((item) => (item.characters?.edges ?? []).some((e) => (e?.va?.length ?? 0) > 0))
          : rawList;

      if (!list.length && page > 1) {
        const retryRes = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            query: `query{
              Page(page:1,perPage:50){
                media(${args.join(', ')}){
                  id
                  title{romaji english native}
                  coverImage{extraLarge large}
                  episodes format seasonYear averageScore genres
                  ${dubField}
                }
              }
            }`
          })
        });
        const retryJson = await retryRes.json();
        rawList = retryJson.data?.Page?.media || [];
        list =
          selectedDub && audioMode !== 'pt'
            ? rawList.filter((item) => (item.characters?.edges ?? []).some((e) => (e?.va?.length ?? 0) > 0))
            : rawList;
      }

      if (!list.length) {
        setPicked(null);
        setEmptyError(true);
        return;
      }

      const pool = list.length > 1 && picked ? list.filter((item) => item.id !== picked.id) : list;
      const chosen = pool[Math.floor(Math.random() * pool.length)] || list[0];
      setPicked(chosen);
    } catch {
      setEmptyError(true);
    } finally {
      setLoading(false);
    }
  }

  function displayTitle(item: PickedAnime): string {
    if (locale === 'ja' && item.title.native) return item.title.native;
    return item.title.english || item.title.romaji || item.title.native || `Anime #${item.id}`;
  }

  return (
    <>
      {variant === 'button' ? (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            if (!picked) void rollAnime();
          }}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-3.5 py-1 text-xs font-semibold text-text transition-colors hover:border-accent-hi/50 hover:bg-raised"
        >
          <Dices className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
          <span>{t('surprise')}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            if (!picked) void rollAnime();
          }}
          aria-label={t('surprise')}
          title={t('surprise')}
          className="grid h-10 w-10 place-items-center rounded-xl bg-raised text-text transition-colors hover:bg-accent/20"
        >
          <Dices className="h-4 w-4" aria-hidden="true" />
        </button>
      )}

      {open &&
        mounted &&
        createPortal(
          <div
            data-loft-modal="true"
            role="dialog"
            aria-modal="true"
            aria-label={t('pickerTitle')}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4"
            onClick={() => setOpen(false)}
          >
            <div
              className="max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line/25 bg-surface p-4 shadow-2xl sm:p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Dices className="h-5 w-5 text-accent-hi" aria-hidden="true" />
                  <h2 className="text-base font-bold text-text">{t('pickerTitle')}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="grid h-9 w-9 place-items-center rounded-xl text-muted transition-colors hover:bg-raised hover:text-text"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Quick Filters */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <select
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  aria-label={tb('genre')}
                  className="loft-select min-h-[40px] w-full min-w-0 rounded-xl border border-line/20 bg-raised px-3 text-xs font-semibold text-text outline-none"
                >
                  <option value="">{tb('anyGenre')}</option>
                  {PICKER_GENRES.filter(Boolean).map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>

                <select
                  value={lengthMode}
                  onChange={(e) => setLengthMode(e.target.value as '' | 'short' | 'long' | 'movie')}
                  aria-label={tb('lengthLabel')}
                  className="loft-select min-h-[40px] w-full min-w-0 rounded-xl border border-line/20 bg-raised px-3 text-xs font-semibold text-text outline-none"
                >
                  <option value="">{tb('anyLength')}</option>
                  <option value="short">{tb('lengthShort')}</option>
                  <option value="long">{tb('lengthLong')}</option>
                  <option value="movie">{t('pickerMovie')}</option>
                </select>

                <select
                  value={audioMode}
                  onChange={(e) => setAudioMode(e.target.value)}
                  aria-label={tb('audio')}
                  className="loft-select min-h-[40px] w-full min-w-0 rounded-xl border border-line/20 bg-raised px-3 text-xs font-semibold text-text outline-none"
                >
                  <option value="">{tb('audioAll')}</option>
                  <option value="dub">{tb('dubLangAll')}</option>
                  {DUB_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {tb('audioDub')} · {lang.label}
                    </option>
                  ))}
                </select>

                <select
                  value={minScore}
                  onChange={(e) => setMinScore(Number(e.target.value))}
                  aria-label={tb('minScoreLabel')}
                  className="loft-select min-h-[40px] w-full min-w-0 rounded-xl border border-line/20 bg-raised px-3 text-xs font-semibold text-text outline-none"
                >
                  <option value={0}>{tb('anyScore')}</option>
                  <option value={70}>70+</option>
                  <option value={75}>75+</option>
                  <option value={80}>80+</option>
                </select>
              </div>

            {/* Result Card */}
            <div className="mt-4 min-h-[168px] rounded-2xl border border-line/15 bg-card/70 p-3.5">
              {loading ? (
                <div className="flex h-36 items-center justify-center gap-2 text-xs font-semibold text-muted">
                  <Loader2 className="h-5 w-5 animate-spin text-accent-hi" aria-hidden="true" />
                  <span>{t('pickerRolling')}</span>
                </div>
              ) : emptyError || !picked ? (
                <div className="flex h-36 flex-col items-center justify-center gap-2 text-center text-xs text-muted">
                  <p>{tb('noMatch')}</p>
                </div>
              ) : (
                <div className="flex gap-3.5">
                  <Link
                    href={`/anime/${picked.id}`}
                    onClick={() => setOpen(false)}
                    className="aspect-[2/3] w-24 shrink-0 overflow-hidden rounded-xl border border-line/20 bg-surface"
                  >
                    <CoverImage
                      src={picked.coverImage.extraLarge || picked.coverImage.large}
                      animeId={picked.id}
                      mediaType="anime"
                      alt={displayTitle(picked)}
                      fallbackTitle={displayTitle(picked)}
                      className="h-full w-full object-cover"
                    />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                    <div>
                      <Link
                        href={`/anime/${picked.id}`}
                        onClick={() => setOpen(false)}
                        className="line-clamp-2 text-sm font-bold text-text hover:text-accent-hi"
                      >
                        {displayTitle(picked)}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-medium tabular-nums text-muted">
                        {picked.seasonYear && <span>{picked.seasonYear}</span>}
                        {picked.episodes && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{picked.episodes} eps</span>
                          </>
                        )}
                        {picked.averageScore && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5 text-amber-400">
                              <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                              {(picked.averageScore / 10).toFixed(1)}
                            </span>
                          </>
                        )}
                        {hasConfirmedPtBrDub(picked.id) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-accent-hi">{tb('audioPtDub')}</span>
                          </>
                        )}
                      </div>
                      {picked.genres?.length > 0 && (
                        <p className="mt-1.5 line-clamp-1 text-[11px] text-muted">
                          {picked.genres.slice(0, 3).join(' · ')}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Link
                        href={`/watch/${picked.id}`}
                        onClick={() => setOpen(false)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>{th('watchNow')}</span>
                      </Link>
                      <Link
                        href={`/anime/${picked.id}`}
                        onClick={() => setOpen(false)}
                        className="inline-flex min-h-[38px] items-center rounded-xl border border-line/20 bg-surface px-3 text-xs font-semibold text-text transition-colors hover:bg-raised"
                      >
                        {th('details')}
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={rollAnime}
                disabled={loading}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-accent-hi disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{t('pickerRoll')}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}