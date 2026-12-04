'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Columns2,
  ExternalLink,
  Globe,
  Heart,
  Loader2,
  Play,
  Rows3,
  Search,
  Sparkles,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { ANILIST_STATUSES, type AniListStatus, useAuth } from './auth-provider';

interface MangaChapterItem {
  id: string;
  chapter: string;
  volume: string | null;
  title: string | null;
  lang: string;
  pages: number;
  group: string | null;
  publishedAt?: string | null;
}

export interface MangaProgressRecord {
  chapterId?: string;
  chapterNum: string;
  title?: string;
  cover?: string;
  updatedAt: number;
}

const LANG_NAMES: Record<string, string> = {
  'pt-br': 'Português (BR)',
  pt: 'Português',
  en: 'English',
  es: 'Español',
  'es-la': 'Español (LA)',
  fr: 'Français',
  de: 'Deutsch',
  ja: '日本語',
  ko: '한국어',
  ru: 'Русский',
  zh: '中文',
  'zh-hk': '中文 (繁)',
  hi: 'हिन्दी',
  bn: 'বাংলা',
  ar: 'العربية',
  id: 'Indonesia',
  it: 'Italiano',
  vi: 'Tiếng Việt'
};

function labelLang(code: string): string {
  return LANG_NAMES[code.toLowerCase()] || code.toUpperCase();
}

function parseChapterNumber(raw: string): number {
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) ? n : 0;
}

function formatPublishedDate(iso: string | null | undefined, locale: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  try {
    return new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

export function MangaReader({
  mangaId,
  mangaTitle,
  mangaCover = '',
  totalChapters = null,
  countryOfOrigin,
  preferredLang = '',
  initialChapterId = ''
}: {
  mangaId: number;
  mangaTitle: string;
  mangaCover?: string;
  totalChapters?: number | null;
  countryOfOrigin: string | null;
  preferredLang?: string;
  initialChapterId?: string;
}) {
  const locale = useLocale();
  const t = useTranslations('manga');
  const tAl = useTranslations('anilistSync');
  const tList = useTranslations('list');
  const tDc = useTranslations('discord.presence');
  const requestedLang = preferredLang.trim().toLowerCase() || locale;

  const {
    token,
    viewer,
    anilistMangaLists,
    updateAniListMangaEntry,
    syncAniListMangaProgress,
    isMangaFav,
    toggleMangaFav,
    rpcEnabled,
    rpcShowBrowsing,
    updatePresence
  } = useAuth();

  const readerTopRef = useRef<HTMLDivElement>(null);
  const isWebtoonDefault = countryOfOrigin === 'KR' || countryOfOrigin === 'CN';
  const [viewMode, setViewMode] = useState<'overview' | 'reader'>(initialChapterId ? 'reader' : 'overview');

  const [loadingChapters, setLoadingChapters] = useState(true);
  const [mangadexId, setMangadexId] = useState<string | null>(null);
  const [languages, setLanguages] = useState<string[]>([]);
  const [chapters, setChapters] = useState<MangaChapterItem[]>([]);
  const [selectedLang, setSelectedLang] = useState<string>('');
  const [activeChapterId, setActiveChapterId] = useState<string>(initialChapterId);

  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [chapterQuery, setChapterQuery] = useState('');

  const [loadingPages, setLoadingPages] = useState(false);
  const [highPages, setHighPages] = useState<string[]>([]);
  const [saverPages, setSaverPages] = useState<string[]>([]);
  const [highQuality, setHighQuality] = useState(true);
  const [readerMode, setReaderMode] = useState<'webtoon' | 'single'>(isWebtoonDefault ? 'webtoon' : 'single');
  const [pageIdx, setPageIdx] = useState(0);
  const [zoomPct, setZoomPct] = useState<number>(100);

  const [savedProgress, setSavedProgress] = useState<MangaProgressRecord | null>(null);
  const [readChapterIds, setReadChapterIds] = useState<Set<string>>(new Set());
  const [aniStatusSaving, setAniStatusSaving] = useState(false);
  const [aniSyncedLabel, setAniSyncedLabel] = useState<string | null>(null);

  const isAniListConnected = Boolean(token && viewer);
  const favActive = isMangaFav(mangaId);

  // Locate current entry in AniList Manga Lists
  const currentAniListEntry = useMemo(() => {
    for (const st of ANILIST_STATUSES) {
      const hit = anilistMangaLists[st]?.find((e) => e.mediaId === mangaId);
      if (hit) return hit;
    }
    return null;
  }, [anilistMangaLists, mangaId]);

  const aniListProgress = currentAniListEntry?.progress ?? 0;

  // Restore saved reader preferences & read history
  useEffect(() => {
    try {
      const progressRaw = localStorage.getItem('loft_manga_progress');
      if (progressRaw) {
        const parsed = JSON.parse(progressRaw) as Record<string, MangaProgressRecord>;
        if (parsed[String(mangaId)]) {
          setSavedProgress(parsed[String(mangaId)]);
        }
      }
      const readRaw = localStorage.getItem('loft_manga_read_chs');
      if (readRaw) {
        const parsedRead = JSON.parse(readRaw) as Record<string, string[]>;
        if (Array.isArray(parsedRead[String(mangaId)])) {
          setReadChapterIds(new Set(parsedRead[String(mangaId)]));
        }
      }
    } catch {
      /* ignore storage errors */
    }
  }, [mangaId]);

  // Fetch chapter index (does NOT load chapter images until reader opens)
  useEffect(() => {
    let alive = true;
    setLoadingChapters(true);
    fetch(`/api/v1/manga/${mangaId}?lang=${encodeURIComponent(requestedLang)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            mangadexId?: string | null;
            languages?: string[];
            chapters?: MangaChapterItem[];
          } | null
        ) => {
          if (!alive || !d) return;
          setMangadexId(d.mangadexId || null);
          const langs = Array.isArray(d.languages) ? d.languages : [];
          const list = Array.isArray(d.chapters) ? d.chapters : [];
          setLanguages(langs);
          setChapters(list);

          const initialCh = initialChapterId ? list.find((c) => c.id === initialChapterId) : null;
          const exactMatch =
            initialCh?.lang ||
            (preferredLang
              ? langs.find((l) => l.toLowerCase() === preferredLang.toLowerCase()) ||
                langs.find((l) => l.toLowerCase().startsWith(preferredLang.toLowerCase().slice(0, 2)))
              : null) ||
            langs[0] ||
            '';
          setSelectedLang(exactMatch);

          if (initialChapterId) {
            setActiveChapterId(initialChapterId);
            setViewMode('reader');
          }
        }
      )
      .catch(() => {})
      .finally(() => {
        if (alive) setLoadingChapters(false);
      });

    return () => {
      alive = false;
    };
  }, [mangaId, requestedLang, preferredLang, initialChapterId]);

  const langChaptersDesc = useMemo(() => {
    const base = selectedLang ? chapters.filter((c) => c.lang === selectedLang) : chapters;
    return base;
  }, [chapters, selectedLang]);

  const displayedChapters = useMemo(() => {
    const q = chapterQuery.trim().toLowerCase();
    const filtered = q
      ? langChaptersDesc.filter(
          (c) =>
            c.chapter.toLowerCase().includes(q) ||
            (c.title && c.title.toLowerCase().includes(q)) ||
            (c.group && c.group.toLowerCase().includes(q))
        )
      : langChaptersDesc;
    return sortOrder === 'asc' ? [...filtered].reverse() : filtered;
  }, [langChaptersDesc, chapterQuery, sortOrder]);

  // First chapter & Resume target for primary CTA
  const firstChapter = useMemo(() => {
    if (!langChaptersDesc.length) return null;
    return langChaptersDesc[langChaptersDesc.length - 1];
  }, [langChaptersDesc]);

  const resumeChapter = useMemo(() => {
    if (!langChaptersDesc.length) return null;
    if (savedProgress?.chapterId) {
      const byId = langChaptersDesc.find((c) => c.id === savedProgress.chapterId);
      if (byId) return byId;
    }
    const targetNum = Math.max(
      aniListProgress,
      savedProgress?.chapterNum ? parseChapterNumber(savedProgress.chapterNum) : 0
    );
    if (targetNum > 0) {
      const exact = langChaptersDesc.find((c) => parseChapterNumber(c.chapter) === targetNum);
      if (exact) return exact;
      const asc = [...langChaptersDesc].reverse();
      const next = asc.find((c) => parseChapterNumber(c.chapter) >= targetNum);
      if (next) return next;
    }
    return null;
  }, [langChaptersDesc, savedProgress, aniListProgress]);

  const activeChapter = useMemo(() => {
    if (!activeChapterId) return null;
    return langChaptersDesc.find((c) => c.id === activeChapterId) || chapters.find((c) => c.id === activeChapterId) || null;
  }, [langChaptersDesc, chapters, activeChapterId]);

  useEffect(() => {
    if (!rpcEnabled) return;
    if (viewMode === 'reader' && activeChapter) {
      updatePresence({
        mode: 'reading',
        mangaId,
        details: mangaTitle,
        state: t('chapterNum', { ch: activeChapter.chapter }),
        chapter: activeChapter.chapter,
        cover: mangaCover || undefined,
        url: typeof window !== 'undefined' ? window.location.href : undefined
      });
      return;
    }
    if (rpcShowBrowsing) {
      updatePresence({
        mode: 'reading',
        mangaId,
        details: mangaTitle,
        state: t('chaptersList'),
        cover: mangaCover || undefined,
        url: typeof window !== 'undefined' ? window.location.href : undefined
      });
    } else {
      updatePresence({
        mode: 'idle',
        details: 'Anime Loft',
        state: tDc('browsingHidden')
      });
    }
  }, [viewMode, activeChapter, mangaId, mangaTitle, mangaCover, rpcEnabled, rpcShowBrowsing, updatePresence, t, tDc]);

  const openChapter = useCallback((ch: MangaChapterItem) => {
    setActiveChapterId(ch.id);
    setViewMode('reader');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('ch', ch.id);
      window.history.replaceState(null, '', url.pathname + url.search);
      window.setTimeout(() => {
        readerTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  }, []);

  const closeReaderToChapters = useCallback(() => {
    setViewMode('overview');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('ch');
      window.history.replaceState(null, '', url.pathname + url.search);
    }
  }, []);

  // Load chapter images ONLY when viewMode === 'reader' and an active chapter is chosen
  useEffect(() => {
    if (viewMode !== 'reader' || !activeChapter?.id) {
      return;
    }

    let alive = true;
    setLoadingPages(true);
    setPageIdx(0);

    try {
      const nextProgress: MangaProgressRecord = {
        chapterId: activeChapter.id,
        chapterNum: activeChapter.chapter,
        title: mangaTitle,
        cover: mangaCover,
        updatedAt: Date.now()
      };
      const raw = localStorage.getItem('loft_manga_progress');
      const map = raw ? (JSON.parse(raw) as Record<string, MangaProgressRecord>) : {};
      map[String(mangaId)] = nextProgress;
      localStorage.setItem('loft_manga_progress', JSON.stringify(map));
      setSavedProgress(nextProgress);

      const readRaw = localStorage.getItem('loft_manga_read_chs');
      const readMap = readRaw ? (JSON.parse(readRaw) as Record<string, string[]>) : {};
      const list = new Set(Array.isArray(readMap[String(mangaId)]) ? readMap[String(mangaId)] : []);
      list.add(activeChapter.id);
      readMap[String(mangaId)] = Array.from(list).slice(-400);
      localStorage.setItem('loft_manga_read_chs', JSON.stringify(readMap));
      setReadChapterIds(list);
    } catch {
      /* ignore storage errors */
    }

    // Auto-sync higher numeric chapter progress to AniList when signed in
    const chInt = Math.floor(parseChapterNumber(activeChapter.chapter));
    if (isAniListConnected && chInt > 0 && chInt > aniListProgress) {
      syncAniListMangaProgress(mangaId, chInt).then((ok) => {
        if (ok && alive) {
          setAniSyncedLabel(activeChapter.chapter);
        }
      });
    }

    fetch(`/api/v1/manga/chapter/${encodeURIComponent(activeChapter.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { pages?: string[]; dataSaverPages?: string[] } | null) => {
        if (!alive || !d) return;
        setHighPages(Array.isArray(d.pages) ? d.pages : []);
        setSaverPages(Array.isArray(d.dataSaverPages) ? d.dataSaverPages : []);
      })
      .catch(() => {
        if (alive) {
          setHighPages([]);
          setSaverPages([]);
        }
      })
      .finally(() => {
        if (alive) setLoadingPages(false);
      });

    return () => {
      alive = false;
    };
  }, [
    viewMode,
    activeChapter?.id,
    activeChapter?.chapter,
    mangaId,
    mangaTitle,
    mangaCover,
    isAniListConnected,
    aniListProgress,
    syncAniListMangaProgress
  ]);

  const pages = useMemo(() => {
    if (highQuality && highPages.length > 0) return highPages;
    if (saverPages.length > 0) return saverPages;
    return highPages;
  }, [highQuality, highPages, saverPages]);

  const activeIndex = langChaptersDesc.findIndex((c) => c.id === activeChapter?.id);
  const prevChapter = activeIndex >= 0 && activeIndex < langChaptersDesc.length - 1 ? langChaptersDesc[activeIndex + 1] : null;
  const nextChapter = activeIndex > 0 ? langChaptersDesc[activeIndex - 1] : null;

  const stepPage = useCallback(
    (delta: number) => {
      if (readerMode !== 'single') return;
      setPageIdx((idx) => Math.max(0, Math.min(pages.length - 1, idx + delta)));
    },
    [readerMode, pages.length]
  );

  useEffect(() => {
    if (viewMode !== 'reader' || readerMode !== 'single') return;
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') stepPage(1);
      else if (e.key === 'ArrowLeft') stepPage(-1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewMode, readerMode, stepPage]);

  const handleStatusChange = async (nextStatus: AniListStatus) => {
    if (!isAniListConnected) return;
    setAniStatusSaving(true);
    const prog = Math.floor(
      parseChapterNumber(activeChapter?.chapter || savedProgress?.chapterNum || String(aniListProgress || 0))
    );
    const ok = await updateAniListMangaEntry(mangaId, nextStatus, prog > 0 ? prog : undefined);
    setAniStatusSaving(false);
    if (ok && prog > 0) {
      setAniSyncedLabel(String(prog));
    }
  };

  const handleManualSync = async () => {
    if (!isAniListConnected) return;
    setAniStatusSaving(true);
    const chVal = Math.max(
      1,
      Math.floor(parseChapterNumber(activeChapter?.chapter || savedProgress?.chapterNum || String(aniListProgress || 1)))
    );
    const ok = await syncAniListMangaProgress(mangaId, chVal);
    setAniStatusSaving(false);
    if (ok) {
      setAniSyncedLabel(String(chVal));
    }
  };

  if (loadingChapters) {
    return (
      <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-2xl border border-line/15 bg-surface/80 p-8 text-muted">
        <Loader2 className="h-7 w-7 animate-spin text-accent-hi" aria-hidden="true" />
        <p className="text-sm font-medium">{t('loadingChapters')}</p>
      </div>
    );
  }

  return (
    <section ref={readerTopRef} id="manga-reader-top" className="space-y-6">
      {/* Primary Action & AniList Sync Strip (shown in Overview mode) */}
      {viewMode === 'overview' && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line/15 bg-surface/80 p-4">
          <div className="flex flex-wrap items-center gap-3">
            {langChaptersDesc.length > 0 && (resumeChapter || firstChapter) && (
              <button
                type="button"
                onClick={() => openChapter((resumeChapter || firstChapter)!)}
                className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hi"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>
                  {resumeChapter
                    ? t('continueReading', { ch: resumeChapter.chapter })
                    : t('readNow')}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => toggleMangaFav({ id: mangaId, title: mangaTitle, cover: mangaCover })}
              className={`inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl border px-4 py-2 text-sm font-semibold transition-colors ${
                favActive
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                  : 'border-line/20 bg-raised/70 text-text hover:bg-raised'
              }`}
            >
              <Heart className={`h-4 w-4 ${favActive ? 'fill-current' : ''}`} aria-hidden="true" />
              <span>{favActive ? tList('favorited') : tList('favorite')}</span>
            </button>

            {isAniListConnected && (
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line/20 bg-raised/70 px-3 text-xs font-semibold text-text">
                  <Cloud className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                  <select
                    value={currentAniListEntry?.status || ''}
                    disabled={aniStatusSaving}
                    onChange={(e) => {
                      const val = e.target.value as AniListStatus | '';
                      if (val) handleStatusChange(val);
                    }}
                    aria-label={tAl('syncTitle')}
                    className="bg-transparent text-xs font-semibold text-text outline-none"
                  >
                    <option value="" disabled className="bg-[#0d101c] text-white">
                      AniList
                    </option>
                    {ANILIST_STATUSES.map((st) => (
                      <option key={st} value={st} className="bg-[#0d101c] text-white">
                        {tAl(`mangaStatuses.${st}`)}
                      </option>
                    ))}
                  </select>
                </label>

                {currentAniListEntry && (
                  <span className="text-xs font-medium tabular-nums text-muted">
                    {tAl('readChProgress', { ch: currentAniListEntry.progress })}
                    {totalChapters ? ` / ${totalChapters}` : ''}
                  </span>
                )}
              </div>
            )}
          </div>

          {aniSyncedLabel && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('syncedAnilist', { ch: aniSyncedLabel })}</span>
            </span>
          )}
        </div>
      )}

      {/* Chapters Empty State */}
      {!chapters.length ? (
        <div className="rounded-2xl border border-line/15 bg-surface/80 p-8 text-center">
          <BookOpen className="mx-auto mb-3 h-8 w-8 text-muted" aria-hidden="true" />
          <h3 className="text-base font-bold text-text">{t('noChaptersTitle')}</h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted">{t('noChaptersDesc')}</p>
          <a
            href={`https://mangadex.org/search?q=${encodeURIComponent(mangaTitle)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-accent px-5 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
          >
            <span>{t('openMangaDex')}</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      ) : viewMode === 'overview' ? (
        /* ----------------------------- Editorial Chapters List View ----------------------------- */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5">
              <h2 className="font-display text-xl font-bold tracking-tight text-text">{t('chaptersList')}</h2>
              <span className="text-xs font-medium tabular-nums text-muted">
                · {langChaptersDesc.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {languages.length > 0 && (
                <label className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line/15 bg-surface px-3 text-xs font-semibold text-text">
                  <Globe className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                  <select
                    value={selectedLang}
                    onChange={(e) => setSelectedLang(e.target.value)}
                    aria-label={t('languageLabel')}
                    className="bg-transparent text-xs font-semibold text-text outline-none"
                  >
                    {languages.map((l) => (
                      <option key={l} value={l} className="bg-[#0d101c] text-white">
                        {labelLang(l)}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <button
                type="button"
                onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-line/15 bg-surface px-3 text-xs font-semibold text-text transition-colors hover:bg-raised"
              >
                <ArrowUpDown className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                <span>{sortOrder === 'desc' ? t('sortDesc') : t('sortAsc')}</span>
              </button>

              <label className="relative inline-flex min-h-[40px] items-center">
                <Search className="pointer-events-none absolute start-3 h-3.5 w-3.5 text-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={chapterQuery}
                  onChange={(e) => setChapterQuery(e.target.value)}
                  placeholder={t('searchChapter')}
                  className="min-h-[40px] w-44 rounded-xl border border-line/15 bg-surface pe-3 ps-8 text-xs text-text placeholder:text-muted outline-none focus-visible:ring-2 focus-visible:ring-accent-hi sm:w-52"
                />
              </label>
            </div>
          </div>

          <div className="max-h-[580px] divide-y divide-line/10 overflow-y-auto rounded-2xl border border-line/15 bg-surface/85">
            {displayedChapters.map((c) => {
              const chNum = parseChapterNumber(c.chapter);
              const isCurrent = savedProgress?.chapterId === c.id;
              const isRead =
                !isCurrent &&
                (readChapterIds.has(c.id) || (aniListProgress > 0 && chNum > 0 && chNum <= aniListProgress));
              const pubDate = formatPublishedDate(c.publishedAt, locale);
              const metaParts = [
                c.volume ? `Vol. ${c.volume}` : null,
                c.group || labelLang(c.lang),
                c.pages > 0 ? t('pagesCount', { n: c.pages }) : null,
                pubDate
              ].filter(Boolean);

              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => openChapter(c)}
                  className={`group flex w-full items-center justify-between gap-4 px-4 py-3.5 text-start transition-colors sm:px-5 ${
                    isCurrent
                      ? 'bg-accent/10 hover:bg-accent/15'
                      : isRead
                        ? 'opacity-70 hover:bg-raised/60 hover:opacity-100'
                        : 'hover:bg-raised/70'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3.5">
                    <span
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-xs font-bold tabular-nums transition-colors ${
                        isCurrent
                          ? 'bg-accent text-white'
                          : isRead
                            ? 'bg-raised/60 text-muted'
                            : 'bg-raised text-text group-hover:bg-accent/15 group-hover:text-accent-hi'
                      }`}
                    >
                      {isCurrent ? (
                        <Bookmark className="h-4 w-4 fill-current" aria-hidden="true" />
                      ) : (
                        c.chapter
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-sm font-semibold text-text group-hover:text-accent-hi">
                        <span>{t('chapterNum', { ch: c.chapter })}</span>
                        {c.title && !/^ch(?:apter)?\.?\s*\d+$/i.test(c.title.trim()) && (
                          <span className="font-sans font-normal text-text/80"> — {c.title}</span>
                        )}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted tabular-nums">
                        {metaParts.join(' · ')}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    {isCurrent && (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-accent-hi">
                        <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                        <span className="hidden sm:inline">{t('continueReading', { ch: c.chapter })}</span>
                      </span>
                    )}
                    {isRead && (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-muted">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('readBadge')}</span>
                      </span>
                    )}
                    <ChevronRight
                      className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent-hi"
                      aria-hidden="true"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* ----------------------------- Distraction-Free Reader View ----------------------------- */
        <div className="space-y-4">
          {/* Reader Control Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/20 bg-surface p-3.5 shadow-xl">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={closeReaderToChapters}
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-line/25 bg-raised px-3 text-xs font-semibold text-text transition-colors hover:bg-card"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('backToChapters')}</span>
              </button>

              <button
                type="button"
                disabled={!prevChapter}
                onClick={() => prevChapter && openChapter(prevChapter)}
                aria-label={t('prevChapter')}
                className="grid h-10 w-10 place-items-center rounded-xl border border-line/20 bg-raised text-text transition-colors hover:bg-card disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <select
                value={activeChapter?.id || ''}
                onChange={(e) => {
                  const found = langChaptersDesc.find((c) => c.id === e.target.value);
                  if (found) openChapter(found);
                }}
                aria-label={t('chapterSelect')}
                className="loft-select min-h-[40px] max-w-[230px] cursor-pointer rounded-xl border border-line/20 bg-raised py-1.5 text-xs font-semibold tabular-nums text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
              >
                {langChaptersDesc.map((c) => (
                  <option key={c.id} value={c.id}>
                    {t('chapterNum', { ch: c.chapter })}
                    {c.title && !/^ch(?:apter)?\.?\s*\d+$/i.test(c.title.trim())
                      ? ` — ${c.title.slice(0, 28)}`
                      : ''}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={!nextChapter}
                onClick={() => nextChapter && openChapter(nextChapter)}
                aria-label={t('nextChapter')}
                className="grid h-10 w-10 place-items-center rounded-xl border border-line/20 bg-raised text-text transition-colors hover:bg-card disabled:opacity-35"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>

              {languages.length > 0 && (
                <label className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line/20 bg-raised px-2.5 text-xs font-semibold text-text">
                  <Globe className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                  <select
                    value={selectedLang}
                    onChange={(e) => {
                      const nextLang = e.target.value;
                      setSelectedLang(nextLang);
                      const matches = chapters.filter((c) => c.lang === nextLang);
                      if (matches.length > 0) {
                        const oldest = matches[matches.length - 1];
                        openChapter(oldest);
                      }
                    }}
                    aria-label={t('languageLabel')}
                    className="bg-transparent text-xs font-semibold text-text outline-none"
                  >
                    {languages.map((l) => (
                      <option key={l} value={l} className="bg-[#0d101c] text-white">
                        {labelLang(l)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            {/* Mode, Quality, Zoom & AniList Sync */}
            <div className="flex flex-wrap items-center gap-2">
              {isAniListConnected && (
                <button
                  type="button"
                  disabled={aniStatusSaving}
                  onClick={handleManualSync}
                  className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-line/25 bg-raised px-3 text-xs font-semibold text-text transition-colors hover:border-accent-hi/50 hover:text-accent-hi disabled:opacity-50"
                >
                  <Cloud className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                  <span>
                    {aniSyncedLabel === activeChapter?.chapter
                      ? t('syncedAnilist', { ch: aniSyncedLabel })
                      : t('syncAnilist')}
                  </span>
                </button>
              )}

              <div className="inline-flex overflow-hidden rounded-xl border border-line/20 bg-raised p-0.5">
                <button
                  type="button"
                  onClick={() => setReaderMode('webtoon')}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    readerMode === 'webtoon' ? 'bg-accent text-white' : 'text-muted hover:text-text'
                  }`}
                >
                  <Rows3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('modeWebtoon')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReaderMode('single')}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    readerMode === 'single' ? 'bg-accent text-white' : 'text-muted hover:text-text'
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('modePaged')}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setHighQuality((v) => !v)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-bold transition-colors ${
                  highQuality
                    ? 'border-accent-hi/50 bg-accent/15 text-accent-hi'
                    : 'border-line/20 bg-raised text-muted hover:text-text'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{highQuality ? 'HD Max' : 'Eco'}</span>
              </button>

              <div className="inline-flex items-center gap-1 rounded-xl border border-line/20 bg-raised px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => setZoomPct((z) => Math.max(70, z - 15))}
                  aria-label="Zoom out"
                  className="grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-card hover:text-text"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[38px] text-center text-[11px] font-bold tabular-nums text-text">
                  {zoomPct}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoomPct((z) => Math.min(140, z + 15))}
                  aria-label="Zoom in"
                  className="grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-card hover:text-text"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>

              {mangadexId && (
                <a
                  href={`https://mangadex.org/chapter/${activeChapter?.id || ''}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('openMangaDex')}
                  title={t('openMangaDex')}
                  className="grid h-10 w-10 place-items-center rounded-xl border border-line/20 bg-raised text-muted transition-colors hover:text-text"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          {/* Pages Viewport */}
          <div className="overflow-hidden rounded-2xl border border-line/20 bg-[#06070d] p-2 sm:p-4">
            {loadingPages ? (
              <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 text-white/70">
                <Loader2 className="h-7 w-7 animate-spin text-accent-hi" aria-hidden="true" />
                <span className="text-sm">{t('loadingPages')}</span>
              </div>
            ) : !pages.length ? (
              <div className="flex min-h-[260px] flex-col items-center justify-center gap-2 text-center text-white/70">
                <p className="text-sm">{t('pagesUnavailable')}</p>
              </div>
            ) : readerMode === 'webtoon' ? (
              <div
                className="mx-auto flex flex-col items-center"
                style={{ maxWidth: `${Math.round((zoomPct / 100) * 860)}px` }}
              >
                {pages.map((src, idx) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={`${activeChapter?.id}-p${idx}`}
                    src={src}
                    alt={`${mangaTitle} — ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    loading={idx < 3 ? 'eager' : 'lazy'}
                    decoding="async"
                    className="block w-full select-none bg-[#0a0c14] object-contain"
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                <div
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = (e.clientX - rect.left) / rect.width;
                    stepPage(ratio < 0.4 ? -1 : 1);
                  }}
                  className="mx-auto cursor-pointer select-none"
                  style={{ maxWidth: `${Math.round((zoomPct / 100) * 900)}px` }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={pages[pageIdx]}
                    alt={`${mangaTitle} — ${pageIdx + 1}`}
                    referrerPolicy="no-referrer"
                    className="mx-auto max-h-[84vh] w-auto rounded-lg object-contain shadow-2xl"
                  />
                </div>

                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled={pageIdx <= 0}
                    onClick={() => stepPage(-1)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-35"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>{t('prevPageBtn')}</span>
                  </button>
                  <span className="text-xs font-bold tabular-nums text-white/85">
                    {pageIdx + 1} / {pages.length}
                  </span>
                  <button
                    type="button"
                    disabled={pageIdx >= pages.length - 1}
                    onClick={() => stepPage(1)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hi disabled:opacity-35"
                  >
                    <span>{t('nextPageBtn')}</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Chapter Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={closeReaderToChapters}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-4 text-xs font-semibold text-text transition-colors hover:bg-raised"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{t('backToChapters')}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!prevChapter}
                onClick={() => prevChapter && openChapter(prevChapter)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-4 text-xs font-semibold text-text transition-colors hover:bg-raised disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>{t('prevChapter')}</span>
              </button>

              <button
                type="button"
                disabled={!nextChapter}
                onClick={() => nextChapter && openChapter(nextChapter)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-hi disabled:opacity-35"
              >
                <span>{t('nextChapter')}</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
