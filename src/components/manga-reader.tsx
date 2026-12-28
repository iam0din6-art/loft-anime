'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Columns2,
  Download,
  ExternalLink,
  Globe,
  Heart,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  Rows3,
  Search,
  Sparkles,
  Sun,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { logActivity } from '@/lib/activity-log';
import {
  createOfflineMangaPageUrls,
  deleteOfflineMangaChapter,
  downloadMangaChapterOffline,
  getOfflineMangaChapter,
  listOfflineMangaChaptersForSeries
} from '@/lib/offline-manga';
import { ANILIST_STATUSES, type AniListStatus, useAuth } from './auth-provider';
import { LeaderboardClaimButton } from './leaderboard-panel';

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
  chapterTitle?: string | null;
  totalChapters?: number | null;
  page?: number;
  totalPages?: number;
  readPct?: number;
  countryOfOrigin?: string | null;
  format?: string | null;
  year?: number | null;
  score?: number | null;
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
  format = null,
  year = null,
  score = null,
  preferredLang = '',
  initialChapterId = ''
}: {
  mangaId: number;
  mangaTitle: string;
  mangaCover?: string;
  totalChapters?: number | null;
  countryOfOrigin: string | null;
  format?: string | null;
  year?: number | null;
  score?: number | null;
  preferredLang?: string;
  initialChapterId?: string;
}) {
  const locale = useLocale();
  const t = useTranslations('manga');
  const tAl = useTranslations('anilistSync');
  const tList = useTranslations('list');
  const tDc = useTranslations('discord.presence');
  const requestedLang = preferredLang.trim().toLowerCase() || 'en';

  const {
    token,
    viewer,
    anilistMangaLists,
    getMangaStatus,
    setMangaStatus,
    syncAniListMangaProgress,
    isMangaFav,
    toggleMangaFav,
    rpcEnabled,
    rpcShowBrowsing,
    updatePresence
  } = useAuth();

  const readerTopRef = useRef<HTMLDivElement>(null);
  const readerViewportRef = useRef<HTMLDivElement>(null);
  const isWebtoonDefault = countryOfOrigin === 'KR' || countryOfOrigin === 'CN';
  const defaultReadDir: 'rtl' | 'ltr' = isWebtoonDefault ? 'ltr' : 'rtl';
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
  const [readerMode, setReaderMode] = useState<'webtoon' | 'single' | 'double'>(isWebtoonDefault ? 'webtoon' : 'single');
  const [readDir, setReadDir] = useState<'rtl' | 'ltr'>(defaultReadDir);
  const [pageIdx, setPageIdx] = useState(0);
  const [zoomPct, setZoomPct] = useState<number>(100);
  const [brightnessPct, setBrightnessPct] = useState<number>(100);
  const [sepiaFilter, setSepiaFilter] = useState<boolean>(false);
  const [autoScrollSpeed, setAutoScrollSpeed] = useState<0 | 1 | 2 | 3>(0);
  const [readerBg, setReaderBg] = useState<'obsidian' | 'oled' | 'warm'>('obsidian');
  const [scrollReadPct, setScrollReadPct] = useState<number>(0);
  const [failedPageIndexes, setFailedPageIndexes] = useState<Record<number, boolean>>({});
  const [retryPageTokens, setRetryPageTokens] = useState<Record<number, number>>({});
  const prefetchedChaptersRef = useRef<Set<string>>(new Set());

  const [savedProgress, setSavedProgress] = useState<MangaProgressRecord | null>(null);
  const [readChapterIds, setReadChapterIds] = useState<Set<string>>(new Set());
  const [offlineChapterIds, setOfflineChapterIds] = useState<Set<string>>(new Set());
  const [downloadingChapterId, setDownloadingChapterId] = useState<string | null>(null);
  const [downloadPct, setDownloadPct] = useState(0);
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchDone, setBatchDone] = useState(0);
  const [batchTotal, setBatchTotal] = useState(0);
  const [batchCurrentCh, setBatchCurrentCh] = useState('');
  const [batchFromIdx, setBatchFromIdx] = useState(0);
  const [batchToIdx, setBatchToIdx] = useState(0);
  const batchAbortRef = useRef<AbortController | null>(null);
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
  const effectiveMangaStatus = currentAniListEntry?.status ?? getMangaStatus(mangaId);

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
      const prefsRaw = localStorage.getItem('loft_manga_reader_prefs_v1');
      if (prefsRaw) {
        const p = JSON.parse(prefsRaw) as {
          zoomPct?: number;
          highQuality?: boolean;
          brightnessPct?: number;
          sepiaFilter?: boolean;
          readerMode?: 'webtoon' | 'single' | 'double';
          readDir?: 'rtl' | 'ltr';
          readerBg?: 'obsidian' | 'oled' | 'warm';
        };
        if (typeof p.zoomPct === 'number' && p.zoomPct >= 70 && p.zoomPct <= 145) setZoomPct(p.zoomPct);
        if (typeof p.highQuality === 'boolean') setHighQuality(p.highQuality);
        if (typeof p.sepiaFilter === 'boolean') setSepiaFilter(p.sepiaFilter);
        if (p.readerMode === 'webtoon' || p.readerMode === 'single' || p.readerMode === 'double') {
          setReaderMode(p.readerMode);
        }
        if (p.readDir === 'rtl' || p.readDir === 'ltr') setReadDir(p.readDir);
        if (p.readerBg === 'obsidian' || p.readerBg === 'oled' || p.readerBg === 'warm') setReaderBg(p.readerBg);
        if (typeof p.brightnessPct === 'number' && p.brightnessPct >= 60 && p.brightnessPct <= 110) {
          setBrightnessPct(p.brightnessPct);
        }
      } else {
        const savedBrightness = Number(localStorage.getItem('loft_manga_brightness'));
        if (Number.isFinite(savedBrightness) && savedBrightness >= 60 && savedBrightness <= 110) {
          setBrightnessPct(savedBrightness);
        }
      }
      const perMangaRaw = localStorage.getItem(`loft_manga_pref_v1_${mangaId}`);
      if (perMangaRaw) {
        const mp = JSON.parse(perMangaRaw) as {
          zoomPct?: number;
          readerMode?: 'webtoon' | 'single' | 'double';
          readDir?: 'rtl' | 'ltr';
        };
        if (typeof mp.zoomPct === 'number' && mp.zoomPct >= 70 && mp.zoomPct <= 145) setZoomPct(mp.zoomPct);
        if (mp.readerMode === 'webtoon' || mp.readerMode === 'single' || mp.readerMode === 'double') {
          setReaderMode(mp.readerMode);
        }
        if (mp.readDir === 'rtl' || mp.readDir === 'ltr') setReadDir(mp.readDir);
      }
    } catch {
      /* ignore storage errors */
    }
  }, [mangaId]);

  const saveReaderPref = useCallback(
    (
      patch: Partial<{
        zoomPct: number;
        highQuality: boolean;
        brightnessPct: number;
        sepiaFilter: boolean;
        readerMode: 'webtoon' | 'single' | 'double';
        readDir: 'rtl' | 'ltr';
        readerBg: 'obsidian' | 'oled' | 'warm';
      }>
    ) => {
      try {
        const raw = localStorage.getItem('loft_manga_reader_prefs_v1');
        const current = raw ? JSON.parse(raw) : {};
        localStorage.setItem('loft_manga_reader_prefs_v1', JSON.stringify({ ...current, ...patch }));
        if ('zoomPct' in patch || 'readerMode' in patch || 'readDir' in patch) {
          const perKey = `loft_manga_pref_v1_${mangaId}`;
          const perRaw = localStorage.getItem(perKey);
          const perCur = perRaw ? JSON.parse(perRaw) : {};
          const perPatch: Record<string, unknown> = {};
          if (patch.zoomPct !== undefined) perPatch.zoomPct = patch.zoomPct;
          if (patch.readerMode !== undefined) perPatch.readerMode = patch.readerMode;
          if (patch.readDir !== undefined) perPatch.readDir = patch.readDir;
          localStorage.setItem(perKey, JSON.stringify({ ...perCur, ...perPatch }));
        }
      } catch {
        /* ignore storage errors */
      }
    },
    [mangaId]
  );

  useEffect(() => {
    let alive = true;
    async function syncOfflineList() {
      const saved = await listOfflineMangaChaptersForSeries(mangaId);
      if (alive) {
        setOfflineChapterIds(new Set(saved.map((x) => x.chapterId)));
      }
    }
    syncOfflineList();
    window.addEventListener('loft:offline-manga-updated', syncOfflineList);
    return () => {
      alive = false;
      window.removeEventListener('loft:offline-manga-updated', syncOfflineList);
    };
  }, [mangaId]);

  const handleToggleOfflineChapter = useCallback(
    async (ch: MangaChapterItem) => {
      if (downloadingChapterId) return;
      if (offlineChapterIds.has(ch.id)) {
        await deleteOfflineMangaChapter(mangaId, ch.id);
        return;
      }
      setDownloadingChapterId(ch.id);
      setDownloadPct(0);
      try {
        await downloadMangaChapterOffline({
          mangaId,
          chapterId: ch.id,
          mangaTitle,
          chapterNum: ch.chapter,
          chapterTitle: ch.title,
          cover: mangaCover,
          lang: ch.lang,
          onProgress: (pct) => setDownloadPct(pct)
        });
      } catch {
        /* ignore failed offline fetch */
      } finally {
        setDownloadingChapterId(null);
        setDownloadPct(0);
      }
    },
    [downloadingChapterId, offlineChapterIds, mangaId, mangaTitle, mangaCover]
  );

  const mangaTitleRef = useRef(mangaTitle);
  mangaTitleRef.current = mangaTitle;

  // Fetch chapter index (does NOT load chapter images until reader opens)
  useEffect(() => {
    let alive = true;
    setLoadingChapters(true);
    fetch(`/api/v1/manga/${mangaId}?lang=${encodeURIComponent(requestedLang)}&title=${encodeURIComponent(mangaTitleRef.current)}`)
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

          const countByLang = new Map<string, number>();
          for (const c of list) {
            countByLang.set(c.lang, (countByLang.get(c.lang) || 0) + 1);
          }
          const maxLangCount = Math.max(0, ...countByLang.values());
          const prefLangMatch = preferredLang
            ? langs.find((l) => l.toLowerCase() === preferredLang.toLowerCase()) ||
              langs.find((l) => l.toLowerCase().startsWith(preferredLang.toLowerCase().slice(0, 2)))
            : null;
          const prefCount = prefLangMatch ? countByLang.get(prefLangMatch) || 0 : 0;
          const prefIsComplete =
            Boolean(prefLangMatch) &&
            (prefCount >= maxLangCount * 0.85 || (maxLangCount <= 15 && prefCount >= maxLangCount));

          const initialCh = initialChapterId ? list.find((c) => c.id === initialChapterId) : null;
          const exactMatch =
            initialCh?.lang ||
            (prefIsComplete ? prefLangMatch : null) ||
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

  const { langCounts, fullestLang, fullestCount } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of chapters) {
      counts.set(c.lang, (counts.get(c.lang) || 0) + 1);
    }
    let topLang = '';
    let topCount = 0;
    for (const [l, cnt] of counts.entries()) {
      if (cnt > topCount) {
        topCount = cnt;
        topLang = l;
      }
    }
    return { langCounts: counts, fullestLang: topLang, fullestCount: topCount };
  }, [chapters]);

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

  const langChaptersAsc = useMemo(() => [...langChaptersDesc].reverse(), [langChaptersDesc]);
  const missingOfflineAsc = useMemo(
    () => langChaptersAsc.filter((c) => !offlineChapterIds.has(c.id)),
    [langChaptersAsc, offlineChapterIds]
  );

  useEffect(() => {
    if (!langChaptersAsc.length) return;
    setBatchFromIdx(0);
    setBatchToIdx(Math.min(langChaptersAsc.length - 1, 9));
  }, [langChaptersAsc.length, selectedLang]);

  useEffect(() => {
    return () => {
      batchAbortRef.current?.abort();
    };
  }, []);

  const startBatchDownload = useCallback(
    async (queueItems: MangaChapterItem[]) => {
      if (batchRunning) return;
      const pending = queueItems.filter((c) => !offlineChapterIds.has(c.id));
      if (!pending.length) return;

      const ctrl = new AbortController();
      batchAbortRef.current = ctrl;
      setBatchRunning(true);
      setBatchDone(0);
      setBatchTotal(pending.length);

      let completed = 0;
      for (const ch of pending) {
        if (ctrl.signal.aborted) break;
        setDownloadingChapterId(ch.id);
        setDownloadPct(0);
        setBatchCurrentCh(ch.chapter);
        try {
          await downloadMangaChapterOffline({
            mangaId,
            chapterId: ch.id,
            mangaTitle,
            chapterNum: ch.chapter,
            chapterTitle: ch.title,
            cover: mangaCover,
            lang: ch.lang,
            signal: ctrl.signal,
            onProgress: (pct) => setDownloadPct(pct)
          });
          setOfflineChapterIds((prev) => {
            const next = new Set(prev);
            next.add(ch.id);
            return next;
          });
        } catch (err) {
          if ((err as DOMException)?.name === 'AbortError' || ctrl.signal.aborted) break;
        } finally {
          completed += 1;
          setBatchDone(completed);
        }
      }

      batchAbortRef.current = null;
      setDownloadingChapterId(null);
      setDownloadPct(0);
      setBatchRunning(false);
      setBatchCurrentCh('');
    },
    [batchRunning, offlineChapterIds, mangaId, mangaTitle, mangaCover]
  );

  const stopBatchDownload = useCallback(() => {
    batchAbortRef.current?.abort();
  }, []);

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

  const chapterMetaRef = useRef({
    totalChapters,
    countryOfOrigin,
    format,
    year,
    score,
    activeChapterPages: activeChapter?.pages ?? 0,
    logActivity
  });
  chapterMetaRef.current = {
    totalChapters,
    countryOfOrigin,
    format,
    year,
    score,
    activeChapterPages: activeChapter?.pages ?? 0,
    logActivity
  };

  // Load chapter images ONLY when viewMode === 'reader' and an active chapter is chosen
  useEffect(() => {
    if (viewMode !== 'reader' || !activeChapter?.id) {
      return;
    }

    const meta = chapterMetaRef.current;
    let alive = true;
    setLoadingPages(true);
    setPageIdx(0);

    try {
      const raw = localStorage.getItem('loft_manga_progress');
      const map = raw ? (JSON.parse(raw) as Record<string, MangaProgressRecord>) : {};
      const prev = map[String(mangaId)];
      const sameChapter = prev && prev.chapterId === activeChapter.id;
      const nextProgress: MangaProgressRecord = {
        chapterId: activeChapter.id,
        chapterNum: activeChapter.chapter,
        chapterTitle: activeChapter.title || null,
        totalChapters: meta.totalChapters ?? prev?.totalChapters ?? null,
        page: sameChapter ? prev.page : undefined,
        totalPages: meta.activeChapterPages > 0 ? meta.activeChapterPages : sameChapter ? prev.totalPages : undefined,
        readPct: sameChapter ? prev.readPct : undefined,
        countryOfOrigin: meta.countryOfOrigin ?? prev?.countryOfOrigin ?? null,
        format: meta.format ?? prev?.format ?? null,
        year: typeof meta.year === 'number' ? meta.year : prev?.year ?? null,
        score: typeof meta.score === 'number' ? meta.score : prev?.score ?? null,
        title: mangaTitle,
        cover: mangaCover,
        updatedAt: Date.now()
      };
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
      meta.logActivity({
        mediaType: 'manga',
        mediaId: mangaId,
        title: mangaTitle,
        cover: mangaCover,
        unitNumber: activeChapter.chapter,
        unitLabel: activeChapter.title || undefined
      });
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

    let revokeOfflineUrls: (() => void) | null = null;

    (async () => {
      try {
        const offlineRec = await getOfflineMangaChapter(mangaId, activeChapter.id);
        if (!alive) return;
        if (offlineRec && offlineRec.pages.length > 0) {
          const { urls, revoke } = createOfflineMangaPageUrls(offlineRec);
          revokeOfflineUrls = revoke;
          setHighPages(urls);
          setSaverPages(urls);
          setLoadingPages(false);
          return;
        }

        const r = await fetch(`/api/v1/manga/chapter/${encodeURIComponent(activeChapter.id)}`);
        const d = (r.ok ? await r.json() : null) as { pages?: string[]; dataSaverPages?: string[] } | null;
        if (!alive) return;
        if (d) {
          setHighPages(Array.isArray(d.pages) ? d.pages : []);
          setSaverPages(Array.isArray(d.dataSaverPages) ? d.dataSaverPages : []);
        } else {
          setHighPages([]);
          setSaverPages([]);
        }
      } catch {
        if (alive) {
          setHighPages([]);
          setSaverPages([]);
        }
      } finally {
        if (alive) setLoadingPages(false);
      }
    })();

    return () => {
      alive = false;
      if (revokeOfflineUrls) revokeOfflineUrls();
    };
  }, [
    viewMode,
    activeChapter?.id,
    activeChapter?.chapter,
    activeChapter?.title,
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

  useEffect(() => {
    setFailedPageIndexes({});
    setRetryPageTokens({});
  }, [activeChapter?.id, highQuality]);

  useEffect(() => {
    if (viewMode !== 'reader' || readerMode === 'webtoon' || pages.length === 0) return;
    const preloaded: HTMLImageElement[] = [];
    for (const offset of [1, 2, 3, 4]) {
      const nextUrl = pages[pageIdx + offset];
      if (!nextUrl) continue;
      const img = new window.Image();
      img.referrerPolicy = 'no-referrer';
      img.src = nextUrl;
      preloaded.push(img);
    }
    return () => {
      for (const img of preloaded) {
        img.src = '';
      }
    };
  }, [viewMode, readerMode, pageIdx, pages]);

  const withRetryToken = useCallback(
    (src: string, idx: number) => {
      const retryCount = retryPageTokens[idx] || 0;
      if (!retryCount || src.startsWith('blob:') || src.startsWith('data:')) return src;
      return `${src}${src.includes('?') ? '&' : '?'}retry=${retryCount}`;
    },
    [retryPageTokens]
  );

  const retryFailedPage = useCallback((idx: number) => {
    setFailedPageIndexes((prev) => {
      if (!prev[idx]) return prev;
      const next = { ...prev };
      delete next[idx];
      return next;
    });
    setRetryPageTokens((prev) => ({
      ...prev,
      [idx]: (prev[idx] || 0) + 1
    }));
  }, []);

  const activeIndex = langChaptersDesc.findIndex((c) => c.id === activeChapter?.id);
  const prevChapter = activeIndex >= 0 && activeIndex < langChaptersDesc.length - 1 ? langChaptersDesc[activeIndex + 1] : null;
  const nextChapter = activeIndex > 0 ? langChaptersDesc[activeIndex - 1] : null;

  const stepPage = useCallback(
    (delta: number) => {
      if (readerMode === 'webtoon') return;
      const isSpread =
        readerMode === 'double' && typeof window !== 'undefined' && window.innerWidth >= 640;
      const jump = isSpread ? 2 : 1;
      setPageIdx((idx) => Math.max(0, Math.min(pages.length - 1, idx + delta * jump)));
    },
    [readerMode, pages.length]
  );

  useEffect(() => {
    if (viewMode !== 'reader') return;
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        closeReaderToChapters();
        return;
      }
      if (readerMode !== 'webtoon') {
        if (e.key === 'ArrowRight') stepPage(readDir === 'rtl' ? -1 : 1);
        else if (e.key === 'ArrowLeft') stepPage(readDir === 'rtl' ? 1 : -1);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewMode, readerMode, readDir, stepPage, closeReaderToChapters]);

  useEffect(() => {
    if (viewMode !== 'reader') return;
    if (readerMode !== 'webtoon') {
      const lastVisible = readerMode === 'double' ? Math.min(pages.length, pageIdx + 2) : pageIdx + 1;
      const pct = pages.length > 0 ? Math.min(100, Math.round((lastVisible / pages.length) * 100)) : 0;
      setScrollReadPct(pct);
      return;
    }

    let rafId = 0;
    const updateScrollProgress = () => {
      rafId = 0;
      const el = readerViewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const totalScrollable = Math.max(1, el.offsetHeight - window.innerHeight * 0.75);
      const passed = Math.max(0, window.innerHeight * 0.25 - rect.top);
      const pct = Math.max(0, Math.min(100, Math.round((passed / totalScrollable) * 100)));
      setScrollReadPct(pct);
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateScrollProgress);
    };

    updateScrollProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [viewMode, readerMode, pageIdx, pages.length, activeChapter?.id]);

  // Persist page / scroll progress into loft_manga_progress (debounced)
  useEffect(() => {
    if (viewMode !== 'reader' || !activeChapter?.id) return;
    if (pages.length === 0 && scrollReadPct <= 0) return;

    const timer = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem('loft_manga_progress');
        const map = raw ? (JSON.parse(raw) as Record<string, MangaProgressRecord>) : {};
        const prev = map[String(mangaId)];
        if (!prev || prev.chapterId !== activeChapter.id) return;
        const currentPage =
          readerMode === 'webtoon'
            ? pages.length > 0
              ? Math.max(1, Math.min(pages.length, Math.round((scrollReadPct / 100) * pages.length)))
              : undefined
            : Math.min(pages.length, readerMode === 'double' ? pageIdx + 2 : pageIdx + 1);
        const pct =
          readerMode === 'webtoon'
            ? scrollReadPct
            : pages.length > 0
              ? Math.min(100, Math.round(((currentPage || 1) / pages.length) * 100))
              : 0;
        map[String(mangaId)] = {
          ...prev,
          page: currentPage,
          totalPages: pages.length > 0 ? pages.length : prev.totalPages,
          readPct: pct,
          updatedAt: prev.updatedAt
        };
        localStorage.setItem('loft_manga_progress', JSON.stringify(map));
      } catch {
        /* ignore storage errors */
      }
    }, 400);

    return () => window.clearTimeout(timer);
  }, [viewMode, readerMode, mangaId, activeChapter?.id, pageIdx, pages.length, scrollReadPct]);

  // Smooth requestAnimationFrame auto-scroll in Webtoon vertical mode
  useEffect(() => {
    if (viewMode !== 'reader' || readerMode !== 'webtoon' || autoScrollSpeed === 0) return;
    let rafId = 0;
    let lastTs = performance.now();
    const pxPerSec = autoScrollSpeed === 1 ? 55 : autoScrollSpeed === 2 ? 115 : 210;

    function tick(now: number) {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      window.scrollBy(0, pxPerSec * dt);
      const doc = document.documentElement;
      if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4) {
        setAutoScrollSpeed(0);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    }

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [viewMode, readerMode, autoScrollSpeed]);

  // Silent prefetch for next chapter once reader passes 75% progress
  useEffect(() => {
    if (viewMode !== 'reader' || !nextChapter?.id || scrollReadPct < 75) return;
    if (prefetchedChaptersRef.current.has(nextChapter.id)) return;
    prefetchedChaptersRef.current.add(nextChapter.id);

    let alive = true;
    fetch(`/api/v1/manga/chapter/${encodeURIComponent(nextChapter.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { pages?: string[]; dataSaverPages?: string[] } | null) => {
        if (!alive || !d) return;
        const list = highQuality && Array.isArray(d.pages) && d.pages.length
          ? d.pages
          : Array.isArray(d.dataSaverPages)
            ? d.dataSaverPages
            : [];
        for (const src of list.slice(0, 2)) {
          const img = new window.Image();
          img.referrerPolicy = 'no-referrer';
          img.src = src;
        }
      })
      .catch(() => {});

    return () => {
      alive = false;
    };
  }, [viewMode, nextChapter?.id, scrollReadPct, highQuality]);

  const updateBrightness = useCallback(
    (nextVal: number) => {
      const clamped = Math.max(60, Math.min(110, nextVal));
      setBrightnessPct(clamped);
      saveReaderPref({ brightnessPct: clamped });
      try {
        localStorage.setItem('loft_manga_brightness', String(clamped));
      } catch {
        /* ignore storage errors */
      }
    },
    [saveReaderPref]
  );

  const handleStatusChange = async (nextStatus: AniListStatus | '') => {
    setAniStatusSaving(true);
    const prog = Math.floor(
      parseChapterNumber(activeChapter?.chapter || savedProgress?.chapterNum || String(aniListProgress || 0))
    );
    const ok = await setMangaStatus({
      mediaId: mangaId,
      status: nextStatus ? nextStatus : null,
      title: mangaTitle,
      cover: mangaCover,
      ep: prog > 0 ? prog : undefined,
      totalEpisodes: totalChapters ?? null
    });
    setAniStatusSaving(false);
    if (isAniListConnected && ok && prog > 0 && nextStatus) {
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

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line/20 bg-raised/70 px-3 text-xs font-semibold text-text">
                <Cloud className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                <select
                  value={effectiveMangaStatus || ''}
                  disabled={aniStatusSaving}
                  onChange={(e) => {
                    const val = e.target.value as AniListStatus | '';
                    handleStatusChange(val);
                  }}
                  aria-label={tAl('syncTitle')}
                  className="bg-transparent text-xs font-semibold text-text outline-none"
                >
                  <option value="" className="bg-[#0d101c] text-white">
                    {isAniListConnected ? 'AniList' : tAl('syncTitle')}
                  </option>
                  {ANILIST_STATUSES.map((st) => (
                    <option key={st} value={st} className="bg-[#0d101c] text-white">
                      {tAl(`mangaStatuses.${st}`)}
                    </option>
                  ))}
                </select>
              </label>

              {isAniListConnected && currentAniListEntry && (
                <span className="text-xs font-medium tabular-nums text-muted">
                  {tAl('readChProgress', { ch: currentAniListEntry.progress })}
                  {totalChapters ? ` / ${totalChapters}` : ''}
                </span>
              )}
            </div>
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
        <div className="rounded-2xl border border-line/15 bg-surface/85 p-8 text-center backdrop-blur-sm">
          <BookOpen className="mx-auto mb-3 h-8 w-8 text-muted" aria-hidden="true" />
          <h3 className="font-display text-lg font-bold tracking-tight text-text">{t('noChaptersTitle')}</h3>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-muted">{t('noChaptersDesc')}</p>
          <a
            href={`https://mangadex.org/search?q=${encodeURIComponent(mangaTitle)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="loft-btn loft-btn-primary mt-5"
          >
            <span>{t('openMangaDex')}</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      ) : viewMode === 'overview' ? (
        /* ----------------------------- Editorial Chapters List View ----------------------------- */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h2 className="font-display text-xl font-bold tracking-tight text-text">{t('chaptersList')}</h2>
              <span className="text-xs font-medium tabular-nums text-muted">
                · {langChaptersDesc.length}
                {totalChapters && totalChapters > langChaptersDesc.length ? ` / ${totalChapters}` : ''}
              </span>
              {fullestLang && fullestLang !== selectedLang && fullestCount > langChaptersDesc.length && (
                <button
                  type="button"
                  onClick={() => setSelectedLang(fullestLang)}
                  className="text-xs font-semibold text-accent-hi underline-offset-4 transition-colors hover:underline"
                >
                  {labelLang(fullestLang)} ({fullestCount}) →
                </button>
              )}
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
                    {languages.map((l) => {
                      const cnt = langCounts.get(l) || 0;
                      return (
                        <option key={l} value={l} className="bg-[#0d101c] text-white">
                          {labelLang(l)} ({cnt})
                        </option>
                      );
                    })}
                  </select>
                </label>
              )}

              <button
                type="button"
                onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                className="loft-btn loft-btn-secondary loft-btn-sm min-h-[40px]"
              >
                <ArrowUpDown className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                <span>{sortOrder === 'desc' ? t('sortDesc') : t('sortAsc')}</span>
              </button>

              <label className="relative inline-flex min-h-[40px] flex-1 items-center sm:flex-none">
                <Search className="pointer-events-none absolute start-3 h-3.5 w-3.5 text-muted" aria-hidden="true" />
                <input
                  type="search"
                  value={chapterQuery}
                  onChange={(e) => setChapterQuery(e.target.value)}
                  placeholder={t('searchChapter')}
                  className="min-h-[40px] w-full min-w-[140px] rounded-xl border border-line/20 bg-surface/90 pe-3 ps-8 text-xs text-text placeholder:text-muted outline-none transition-colors focus:border-accent-hi focus:ring-2 focus:ring-accent-hi/20 sm:w-52"
                />
              </label>

              <button
                type="button"
                onClick={() => setBatchOpen((v) => !v)}
                className={`loft-btn loft-btn-sm min-h-[40px] ${
                  batchOpen || batchRunning ? 'loft-btn-primary' : 'loft-btn-secondary'
                }`}
              >
                <Layers className={`h-3.5 w-3.5 ${batchOpen || batchRunning ? 'text-white' : 'text-accent-hi'}`} aria-hidden="true" />
                <span>{t('batchDownloadBtn')}</span>
                {missingOfflineAsc.length > 0 && (
                  <span className="rounded bg-black/25 px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                    {missingOfflineAsc.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {batchOpen && langChaptersAsc.length > 0 && (
            <div className="space-y-3 rounded-2xl border border-accent-hi/30 bg-surface/90 p-3.5 shadow-lg">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-text">{t('batchDownloadTitle')}</p>
                  <p className="text-[11px] text-muted">{t('batchDownloadSub')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setBatchOpen(false)}
                  aria-label="Close"
                  className="grid h-7 w-7 place-items-center rounded-lg bg-raised text-muted hover:text-text"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              {batchRunning ? (
                <div className="space-y-2 rounded-xl border border-line/20 bg-raised/50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                    <span className="inline-flex items-center gap-2 text-text">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-hi" aria-hidden="true" />
                      {t('batchProgress', { done: batchDone, total: batchTotal, ch: batchCurrentCh })}
                    </span>
                    <button
                      type="button"
                      onClick={stopBatchDownload}
                      className="rounded-lg bg-red-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-red-500"
                    >
                      {t('batchStop')}
                    </button>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
                    <div
                      className="h-full rounded-full bg-accent-hi transition-[width] duration-300"
                      style={{ width: `${batchTotal > 0 ? Math.round((batchDone / batchTotal) * 100) : 0}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!missingOfflineAsc.length}
                    onClick={() => startBatchDownload(missingOfflineAsc.slice(0, 5))}
                    className="min-h-[40px] rounded-xl border border-line/20 bg-raised px-3 text-xs font-semibold text-text transition-colors hover:border-accent-hi/50 hover:bg-card disabled:opacity-40"
                  >
                    {t('batchNextN', { n: 5 })}
                  </button>
                  <button
                    type="button"
                    disabled={!missingOfflineAsc.length}
                    onClick={() => startBatchDownload(missingOfflineAsc.slice(0, 10))}
                    className="min-h-[40px] rounded-xl border border-line/20 bg-raised px-3 text-xs font-semibold text-text transition-colors hover:border-accent-hi/50 hover:bg-card disabled:opacity-40"
                  >
                    {t('batchNextN', { n: 10 })}
                  </button>
                  <button
                    type="button"
                    disabled={!missingOfflineAsc.length}
                    onClick={() => startBatchDownload(missingOfflineAsc)}
                    className="min-h-[40px] rounded-xl border border-line/20 bg-raised px-3 text-xs font-semibold text-text transition-colors hover:border-accent-hi/50 hover:bg-card disabled:opacity-40"
                  >
                    {t('batchAllMissing', { n: missingOfflineAsc.length })}
                  </button>

                  <div className="ms-auto flex flex-wrap items-center gap-1.5">
                    <select
                      value={batchFromIdx}
                      onChange={(e) => {
                        const nextFrom = Number(e.target.value);
                        setBatchFromIdx(nextFrom);
                        if (batchToIdx < nextFrom) setBatchToIdx(nextFrom);
                      }}
                      aria-label={t('batchFrom')}
                      className="loft-select min-h-[40px] rounded-xl border border-line/20 bg-card px-2.5 text-xs font-semibold text-text outline-none"
                    >
                      {langChaptersAsc.map((c, idx) => (
                        <option key={c.id} value={idx}>
                          {t('chapterNum', { ch: c.chapter })}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs text-muted">→</span>
                    <select
                      value={batchToIdx}
                      onChange={(e) => {
                        const nextTo = Number(e.target.value);
                        setBatchToIdx(nextTo);
                        if (nextTo < batchFromIdx) setBatchFromIdx(nextTo);
                      }}
                      aria-label={t('batchTo')}
                      className="loft-select min-h-[40px] rounded-xl border border-line/20 bg-card px-2.5 text-xs font-semibold text-text outline-none"
                    >
                      {langChaptersAsc.map((c, idx) => (
                        <option key={c.id} value={idx}>
                          {t('chapterNum', { ch: c.chapter })}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!langChaptersAsc.length}
                      onClick={() => {
                        const lo = Math.min(batchFromIdx, batchToIdx);
                        const hi = Math.max(batchFromIdx, batchToIdx);
                        startBatchDownload(langChaptersAsc.slice(lo, hi + 1));
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-bold text-white transition-colors hover:bg-accent-hi disabled:opacity-40"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('batchStartRange')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="max-h-[580px] divide-y divide-line/10 overflow-y-auto rounded-2xl border border-line/15 bg-surface/85">
            {displayedChapters.map((c, idx) => {
              const chNum = parseChapterNumber(c.chapter);
              const prevCh = idx > 0 ? displayedChapters[idx - 1] : null;
              const prevNum = prevCh ? parseChapterNumber(prevCh.chapter) : null;
              const gapFrom =
                prevNum !== null && chNum > 0 && prevNum > 0
                  ? Math.min(Math.floor(prevNum), Math.floor(chNum)) + 1
                  : null;
              const gapTo =
                prevNum !== null && chNum > 0 && prevNum > 0
                  ? Math.max(Math.floor(prevNum), Math.floor(chNum)) - 1
                  : null;
              const hasGap =
                !chapterQuery.trim() && gapFrom !== null && gapTo !== null && gapTo >= gapFrom && gapTo - gapFrom < 500;
              const gapText =
                hasGap && gapFrom !== null && gapTo !== null
                  ? locale.startsWith('pt')
                    ? gapFrom === gapTo
                      ? `Cap. ${gapFrom} ausente neste idioma`
                      : `Caps. ${gapFrom}–${gapTo} ausentes neste idioma`
                    : locale.startsWith('es')
                      ? gapFrom === gapTo
                        ? `Cap. ${gapFrom} no disponible en este idioma`
                        : `Caps. ${gapFrom}–${gapTo} no disponibles en este idioma`
                      : gapFrom === gapTo
                        ? `Ch. ${gapFrom} missing in this language`
                        : `Ch. ${gapFrom}–${gapTo} missing in this language`
                  : null;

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

              const isOfflineReady = offlineChapterIds.has(c.id);
              const isDownloadingThis = downloadingChapterId === c.id;

              return (
                <div key={c.id}>
                  {gapText && (
                    <div className="bg-amber-500/[0.06] px-4 py-1.5 text-[11px] font-medium text-amber-300/85 sm:px-5">
                      {gapText}
                    </div>
                  )}
                  <div
                    className={`group flex items-center justify-between gap-2 px-4 py-3 transition-colors sm:px-5 ${
                      isCurrent
                        ? 'bg-accent/10 hover:bg-accent/15'
                        : isRead
                          ? 'opacity-75 hover:bg-raised/60 hover:opacity-100'
                          : 'hover:bg-raised/70'
                    }`}
                  >
                  <button
                    type="button"
                    onClick={() => openChapter(c)}
                    className="flex min-w-0 flex-1 items-center gap-3.5 text-start"
                  >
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
                  </button>

                  <div className="flex shrink-0 items-center gap-2">
                    {isCurrent && (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-accent-hi">
                        <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                        <span className="hidden sm:inline">{t('continueReading', { ch: c.chapter })}</span>
                      </span>
                    )}
                    {isRead && (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-muted">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">{t('readBadge')}</span>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleOfflineChapter(c)}
                      disabled={Boolean(downloadingChapterId) && !isDownloadingThis}
                      aria-label={isOfflineReady ? t('offlineReady') : t('downloadChapter')}
                      title={isOfflineReady ? t('offlineReady') : t('downloadChapter')}
                      className={`inline-flex h-10 min-w-[40px] items-center justify-center gap-1 rounded-xl border px-2 text-xs font-bold tabular-nums transition-colors ${
                        isOfflineReady
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                          : 'border-line/15 bg-raised/70 text-muted hover:border-accent-hi/50 hover:text-accent-hi'
                      }`}
                    >
                      {isDownloadingThis ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-hi" aria-hidden="true" />
                          <span>{downloadPct}%</span>
                        </>
                      ) : isOfflineReady ? (
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Download className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openChapter(c)}
                      aria-label={t('chapterNum', { ch: c.chapter })}
                      className="grid h-10 w-8 place-items-center text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent-hi"
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* ----------------------------- Distraction-Free Reader View ----------------------------- */
        <div className="space-y-4">
          {/* Sticky Top Reading Progress Bar with Quick Chapter Jump */}
          <div className="sticky top-0 z-30 -mx-1 rounded-2xl border border-text/[0.1] bg-surface/95 px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.22)]">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold tabular-nums text-muted">
              <div className="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={!prevChapter}
                  onClick={() => prevChapter && openChapter(prevChapter)}
                  aria-label={t('prevChapter')}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-text/[0.1] bg-raised/80 text-text transition-colors hover:border-accent-hi/50 hover:text-accent-hi disabled:opacity-30"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="truncate font-display text-xs font-bold text-text">
                  {activeChapter ? t('chapterNum', { ch: activeChapter.chapter }) : mangaTitle}
                </span>
                <button
                  type="button"
                  disabled={!nextChapter}
                  onClick={() => nextChapter && openChapter(nextChapter)}
                  aria-label={t('nextChapter')}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-line/15 bg-raised/80 text-text transition-colors hover:border-accent-hi/50 hover:text-accent-hi disabled:opacity-30"
                >
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <span className="shrink-0 font-mono">
                {readerMode !== 'webtoon' && pages.length > 0
                  ? `${pageIdx + 1}${readerMode === 'double' && pageIdx + 1 < pages.length ? `–${pageIdx + 2}` : ''} / ${pages.length} · ${scrollReadPct}%`
                  : `${scrollReadPct}%`}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
              <div
                className="h-full rounded-full bg-gradient-to-r from-accent to-accent-hi transition-[width] duration-200 ease-out"
                style={{ width: `${scrollReadPct}%` }}
              />
            </div>
          </div>

          {/* Reader Control Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/20 bg-surface/95 p-3.5 shadow-xl backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={closeReaderToChapters}
                className="loft-btn loft-btn-secondary loft-btn-sm min-h-[42px]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('backToChapters')}</span>
              </button>

              <button
                type="button"
                disabled={!prevChapter}
                onClick={() => prevChapter && openChapter(prevChapter)}
                aria-label={t('prevChapter')}
                className="grid h-11 w-11 place-items-center rounded-xl border border-line/20 bg-raised text-text transition-colors hover:bg-card disabled:opacity-35"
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
                className="loft-select min-h-[40px] min-w-0 max-w-full cursor-pointer rounded-xl border border-line/20 bg-raised py-1.5 text-xs font-semibold tabular-nums text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi sm:max-w-[230px]"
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
                className="grid h-11 w-11 place-items-center rounded-xl border border-line/20 bg-raised text-text transition-colors hover:bg-card disabled:opacity-35"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>

              {languages.length > 0 && (
                <label className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line/20 bg-raised px-2.5 text-xs font-semibold text-text">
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
                    {languages.map((l) => {
                      const cnt = chapters.filter((c) => c.lang === l).length;
                      return (
                        <option key={l} value={l} className="bg-[#0d101c] text-white">
                          {labelLang(l)} ({cnt})
                        </option>
                      );
                    })}
                  </select>
                </label>
              )}
            </div>

            {/* Mode, Quality, Zoom & AniList Sync */}
            <div className="flex flex-wrap items-center gap-2">
              {activeChapter && (
                <LeaderboardClaimButton
                  mediaType="manga"
                  mediaId={mangaId}
                  unitKey={`chapter:${activeChapter.id}`}
                />
              )}
              {isAniListConnected && (
                <button
                  type="button"
                  disabled={aniStatusSaving}
                  onClick={handleManualSync}
                  className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border border-line/25 bg-raised px-3 text-xs font-semibold text-text transition-colors hover:border-accent-hi/50 hover:text-accent-hi disabled:opacity-50"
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
                  onClick={() => {
                    setReaderMode('webtoon');
                    saveReaderPref({ readerMode: 'webtoon' });
                  }}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    readerMode === 'webtoon' ? 'bg-accent text-white' : 'text-muted hover:text-text'
                  }`}
                >
                  <Rows3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('modeWebtoon')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReaderMode('single');
                    saveReaderPref({ readerMode: 'single' });
                  }}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    readerMode === 'single' ? 'bg-accent text-white' : 'text-muted hover:text-text'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('modePaged')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReaderMode('double');
                    saveReaderPref({ readerMode: 'double' });
                  }}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                    readerMode === 'double' ? 'bg-accent text-white' : 'text-muted hover:text-text'
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('modeDouble')}</span>
                </button>
              </div>

              {readerMode !== 'webtoon' && (
                <button
                  type="button"
                  onClick={() => {
                    const nextDir = readDir === 'rtl' ? 'ltr' : 'rtl';
                    setReadDir(nextDir);
                    saveReaderPref({ readDir: nextDir });
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-xl border border-line/20 bg-raised px-2.5 font-mono text-xs font-bold text-text transition-colors hover:border-accent-hi/50 hover:text-accent-hi"
                >
                  {readDir === 'rtl' ? t('dirRtl') : t('dirLtr')}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const next = !highQuality;
                  setHighQuality(next);
                  saveReaderPref({ highQuality: next });
                }}
                className={`inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-bold transition-colors ${
                  highQuality
                    ? 'border-accent-hi/50 bg-accent/15 text-accent-hi'
                    : 'border-line/20 bg-raised text-muted hover:text-text'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{highQuality ? 'HD Max' : 'Eco'}</span>
              </button>

              <div className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-line/20 bg-raised px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.max(70, zoomPct - 15);
                    setZoomPct(next);
                    saveReaderPref({ zoomPct: next });
                  }}
                  aria-label="Zoom out"
                  className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-card hover:text-text"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = zoomPct === 100 ? 120 : zoomPct === 120 ? 85 : 100;
                    setZoomPct(next);
                    saveReaderPref({ zoomPct: next });
                  }}
                  title={t('quickZoomHint')}
                  className="min-w-[40px] rounded px-1 py-0.5 text-center text-[11px] font-bold tabular-nums text-text hover:bg-card"
                >
                  {zoomPct}%
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.min(145, zoomPct + 15);
                    setZoomPct(next);
                    saveReaderPref({ zoomPct: next });
                  }}
                  aria-label="Zoom in"
                  className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-card hover:text-text"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>

              {readerMode === 'webtoon' && (
                <button
                  type="button"
                  onClick={() => setAutoScrollSpeed((s) => ((s + 1) % 4) as 0 | 1 | 2 | 3)}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-bold tabular-nums transition-colors ${
                    autoScrollSpeed > 0
                      ? 'border-accent-hi bg-accent text-white shadow-sm'
                      : 'border-line/20 bg-raised text-muted hover:text-text'
                  }`}
                >
                  <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                  <span>
                    {autoScrollSpeed === 0
                      ? t('autoScrollOff')
                      : `${t('autoScroll')}: ${autoScrollSpeed}x`}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const next = !sepiaFilter;
                  setSepiaFilter(next);
                  saveReaderPref({ sepiaFilter: next });
                }}
                aria-pressed={sepiaFilter}
                className={`inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  sepiaFilter
                    ? 'border-amber-500/45 bg-amber-500/15 text-amber-500'
                    : 'border-text/[0.1] bg-raised text-muted hover:text-text'
                }`}
              >
                <span>{t('sepiaFilter')}</span>
              </button>

              <label
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-text/[0.1] bg-raised px-2.5 text-xs font-semibold text-text"
                title={t('brightness')}
              >
                <Sun className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                <input
                  type="range"
                  min={60}
                  max={110}
                  step={5}
                  value={brightnessPct}
                  aria-label={t('brightness')}
                  onChange={(e) => updateBrightness(Number(e.target.value))}
                  className="h-1.5 w-16 cursor-pointer accent-accent sm:w-20"
                />
                <span className="min-w-[32px] text-[11px] font-bold tabular-nums text-muted">
                  {brightnessPct}%
                </span>
              </label>

              {/* Reader Viewport Backdrop Swatches */}
              <div
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line/20 bg-raised px-2"
                role="group"
                aria-label={t('readerBgLabel')}
                title={t('readerBgLabel')}
              >
                {(
                  [
                    { id: 'obsidian', hex: '#06070d', label: 'Obsidian' },
                    { id: 'oled', hex: '#000000', label: 'OLED' },
                    { id: 'warm', hex: '#16120e', label: 'Sepia' }
                  ] as const
                ).map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => {
                      setReaderBg(bg.id);
                      saveReaderPref({ readerBg: bg.id });
                    }}
                    aria-label={bg.label}
                    aria-pressed={readerBg === bg.id}
                    style={{ backgroundColor: bg.hex }}
                    className={`h-5 w-5 rounded-full border transition-transform ${
                      readerBg === bg.id
                        ? 'scale-110 border-accent-hi ring-2 ring-accent-hi/50'
                        : 'border-white/30 hover:scale-105'
                    }`}
                  />
                ))}
              </div>

              {activeChapter && (
                <button
                  type="button"
                  onClick={() => handleToggleOfflineChapter(activeChapter)}
                  disabled={Boolean(downloadingChapterId) && downloadingChapterId !== activeChapter.id}
                  aria-label={offlineChapterIds.has(activeChapter.id) ? t('offlineReady') : t('downloadChapter')}
                  title={offlineChapterIds.has(activeChapter.id) ? t('offlineReady') : t('downloadChapter')}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-bold tabular-nums transition-colors ${
                    offlineChapterIds.has(activeChapter.id)
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                      : 'border-line/20 bg-raised text-text hover:border-accent-hi/50 hover:text-accent-hi'
                  }`}
                >
                  {downloadingChapterId === activeChapter.id ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-hi" aria-hidden="true" />
                      <span>{downloadPct}%</span>
                    </>
                  ) : offlineChapterIds.has(activeChapter.id) ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">{t('offlineReady')}</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">{t('downloadChapter')}</span>
                    </>
                  )}
                </button>
              )}

              {activeChapter?.id && (
                <a
                  href={
                    activeChapter.id.startsWith('wc:')
                      ? `https://weebcentral.com/chapters/${activeChapter.id.slice(3)}`
                      : activeChapter.id.startsWith('mp:')
                        ? `https://mangapill.com/chapters/${activeChapter.id.slice(3)}`
                        : activeChapter.id.startsWith('mk:')
                          ? `https://mangakatana.com/manga/${activeChapter.id.slice(3)}`
                          : activeChapter.id.startsWith('as:')
                            ? `https://asuracomic.net/series/${activeChapter.id.slice(3).split(':')[0]}/chapter/${activeChapter.id.slice(3).split(':')[1] || '1'}`
                            : `https://mangadex.org/chapter/${activeChapter.id}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('openMangaDex')}
                  title={t('openMangaDex')}
                  className="grid h-11 w-11 place-items-center rounded-xl border border-line/20 bg-raised text-muted transition-colors hover:text-text"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          {/* Pages Viewport */}
          <div
            ref={readerViewportRef}
            style={{
              filter: `brightness(${brightnessPct}%)${sepiaFilter ? ' sepia(0.38)' : ''}`
            }}
            className={`overflow-hidden rounded-2xl border border-line/20 p-2 transition-[filter,background-color] duration-150 sm:p-4 ${
              readerBg === 'oled' ? 'bg-black' : readerBg === 'warm' ? 'bg-[#16120e]' : 'bg-[#06070d]'
            }`}
          >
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
                {pages.map((src, idx) => {
                  const retryCount = retryPageTokens[idx] || 0;
                  if (failedPageIndexes[idx]) {
                    return (
                      <div
                        key={`${activeChapter?.id}-p${idx}-err`}
                        className="my-2 flex min-h-[220px] w-full flex-col items-center justify-center gap-3 rounded-xl border border-line/20 bg-[#0a0c14] p-6 text-center text-white/80"
                      >
                        <p className="text-xs font-medium text-white/70">
                          {t('pageLoadError', { page: idx + 1 })}
                        </p>
                        <button
                          type="button"
                          onClick={() => retryFailedPage(idx)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line/30 bg-white/10 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t('retryPage')}</span>
                        </button>
                      </div>
                    );
                  }
                  return (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={`${activeChapter?.id}-p${idx}-${retryCount}`}
                      src={withRetryToken(src, idx)}
                      alt={`${mangaTitle} — ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      loading={idx < 3 ? 'eager' : 'lazy'}
                      decoding="async"
                      onError={() => setFailedPageIndexes((prev) => ({ ...prev, [idx]: true }))}
                      className="block w-full select-none bg-[#0a0c14] object-contain"
                    />
                  );
                })}
              </div>
            ) : (
              <div className="space-y-4">
                <div
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = (e.clientX - rect.left) / rect.width;
                    if (readDir === 'rtl') {
                      stepPage(ratio < 0.5 ? 1 : -1);
                    } else {
                      stepPage(ratio < 0.4 ? -1 : 1);
                    }
                  }}
                  className="mx-auto cursor-pointer select-none"
                  style={{
                    maxWidth: `${Math.round((zoomPct / 100) * (readerMode === 'double' ? 1240 : 900))}px`
                  }}
                >
                  {readerMode === 'double' ? (
                    <div
                      className={`flex items-center justify-center gap-2 ${
                        readDir === 'rtl' ? 'sm:flex-row-reverse' : 'sm:flex-row'
                      }`}
                    >
                      {[pageIdx, pageIdx + 1]
                        .filter((idx) => idx < pages.length)
                        .map((idx, pos) => (
                          <div
                            key={`${activeChapter?.id}-dbl-${idx}-${retryPageTokens[idx] || 0}`}
                            className={`flex min-w-0 flex-1 justify-center ${
                              pos === 1 ? 'hidden sm:flex' : ''
                            }`}
                          >
                            {failedPageIndexes[idx] ? (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="flex min-h-[360px] w-full flex-col items-center justify-center gap-3 rounded-xl border border-line/20 bg-[#0a0c14] p-6 text-center text-white/80"
                              >
                                <p className="text-sm font-medium text-white/75">
                                  {t('pageLoadError', { page: idx + 1 })}
                                </p>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    retryFailedPage(idx);
                                  }}
                                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-hi"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{t('retryPage')}</span>
                                </button>
                              </div>
                            ) : (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={withRetryToken(pages[idx], idx)}
                                alt={`${mangaTitle} — ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                onError={() => setFailedPageIndexes((prev) => ({ ...prev, [idx]: true }))}
                                className="max-h-[84vh] w-auto rounded-lg object-contain shadow-2xl"
                              />
                            )}
                          </div>
                        ))}
                    </div>
                  ) : failedPageIndexes[pageIdx] ? (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="mx-auto flex min-h-[380px] max-w-lg flex-col items-center justify-center gap-3 rounded-xl border border-line/20 bg-[#0a0c14] p-6 text-center text-white/80"
                    >
                      <p className="text-sm font-medium text-white/75">
                        {t('pageLoadError', { page: pageIdx + 1 })}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          retryFailedPage(pageIdx);
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-hi"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t('retryPage')}</span>
                      </button>
                    </div>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={`${activeChapter?.id}-single-${pageIdx}-${retryPageTokens[pageIdx] || 0}`}
                      src={withRetryToken(pages[pageIdx], pageIdx)}
                      alt={`${mangaTitle} — ${pageIdx + 1}`}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedPageIndexes((prev) => ({ ...prev, [pageIdx]: true }))}
                      className="mx-auto max-h-[84vh] w-auto rounded-lg object-contain shadow-2xl"
                    />
                  )}
                </div>

                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled={pageIdx <= 0}
                    onClick={() => stepPage(-1)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-35"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>{t('prevPageBtn')}</span>
                  </button>
                  <span className="text-xs font-bold tabular-nums text-white/85">
                    {pageIdx + 1}
                    {readerMode === 'double' && pageIdx + 1 < pages.length ? `–${pageIdx + 2}` : ''} / {pages.length}
                  </span>
                  <button
                    type="button"
                    disabled={
                      readerMode === 'double'
                        ? pageIdx + 2 >= pages.length
                        : pageIdx >= pages.length - 1
                    }
                    onClick={() => stepPage(1)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hi disabled:opacity-35"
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
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-4 text-xs font-semibold text-text transition-colors hover:bg-raised"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{t('backToChapters')}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!prevChapter}
                onClick={() => prevChapter && openChapter(prevChapter)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-4 text-xs font-semibold text-text transition-colors hover:bg-raised disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>{t('prevChapter')}</span>
              </button>

              <button
                type="button"
                disabled={!nextChapter}
                onClick={() => nextChapter && openChapter(nextChapter)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-hi disabled:opacity-35"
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
