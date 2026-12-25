'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Award,
  BookOpen,
  Bookmark,
  Calendar,
  Captions,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Cloud,
  Download,
  ExternalLink,
  FolderOpen,
  Grid3X3,
  HardDriveDownload,
  Heart,
  History,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  Share2,
  Star,
  StickyNote,
  Trash2,
  Trophy,
  Tv,
  X,
  XCircle
} from 'lucide-react';
import { Link } from '@/i18n/navigation';
import {
  type ActivityEntry,
  type ActivityPeriod,
  clearActivityLog,
  getTopGenresFromHistory,
  groupActivityByPeriod,
  loadActivityLog
} from '@/lib/activity-log';
import {
  type CollectionItem,
  type CustomCollection,
  createCollection,
  decodeCollectionShare,
  deleteCollection,
  encodeCollectionShare,
  importSharedCollection,
  loadCollections,
  loadPersonalNotes,
  savePersonalNote,
  toggleCollectionItem
} from '@/lib/collections';
import {
  type OfflineEpisodeSummary,
  deleteOfflineEpisode,
  exportOfflineEpisodeToDevice,
  formatBytes,
  getOfflineStorageStats,
  listOfflineEpisodes
} from '@/lib/offline-episodes';
import {
  type OfflineMangaChapterSummary,
  deleteOfflineMangaChapter,
  deleteOfflineMangaSeries,
  listOfflineMangaChapters
} from '@/lib/offline-manga';
import { AnimeComparator } from './anime-comparator';
import { ANILIST_STATUSES, type AniListStatus, useAuth } from './auth-provider';
import { type CollageCandidate, CollageMaker } from './collage-maker';
import { CoverImage } from './cover-image';

type ListTab = 'saved' | 'history' | 'diary' | 'collections' | 'offline' | 'external' | AniListStatus;
type MediaMode = 'anime' | 'manga';

interface SyncedTrackerItem {
  provider: 'mal' | 'kitsu' | 'simkl';
  externalId: string;
  anilistId: number | null;
  malId: number | null;
  title: string;
  cover: string;
  status: 'CURRENT' | 'COMPLETED' | 'PLANNING' | 'PAUSED' | 'DROPPED';
  progress: number;
  totalEpisodes: number | null;
  score: number;
}

interface LocalMangaHistoryItem {
  id: number;
  chapterId?: string;
  chapterNum: string;
  totalChapters?: number | null;
  page?: number;
  totalPages?: number;
  readPct?: number;
  countryOfOrigin?: string | null;
  format?: string | null;
  year?: number | null;
  score?: number | null;
  title: string;
  cover: string;
  updatedAt: number;
}

const STATUS_ICONS: Record<AniListStatus, typeof Play> = {
  CURRENT: Play,
  REPEATING: RotateCcw,
  PLANNING: Calendar,
  PAUSED: Pause,
  DROPPED: XCircle,
  COMPLETED: CheckCircle2
};

export function MyList() {
  const locale = useLocale();
  const t = useTranslations('list');
  const tNav = useTranslations('nav');
  const tTabs = useTranslations('tabs');
  const tAl = useTranslations('anilistSync');
  const tSet = useTranslations('settings');
  const tOff = useTranslations('offline');
  const tManga = useTranslations('manga');
  const {
    libraryReady,
    favs,
    mangaFavs,
    continueMap,
    isFav,
    toggleFav,
    removeFav,
    isMangaFav,
    toggleMangaFav,
    removeMangaFav,
    removeContinue,
    token,
    viewer,
    clientId,
    setClientId,
    login,
    anilistLoading,
    anilistAuthError,
    anilistLists,
    anilistMangaLists,
    localStatuses,
    localMangaStatuses,
    refreshAniListLibrary
  } = useAuth();

  const [mediaMode, setMediaMode] = useState<MediaMode>('anime');
  const [tab, setTab] = useState<ListTab>('saved');
  const [clientInput, setClientInput] = useState('');
  const [clientIdMissingErr, setClientIdMissingErr] = useState(false);
  const [originUrl, setOriginUrl] = useState('');
  const [offlineItems, setOfflineItems] = useState<OfflineEpisodeSummary[]>([]);
  const [offlineMangaItems, setOfflineMangaItems] = useState<OfflineMangaChapterSummary[]>([]);
  const [expandedOfflineManga, setExpandedOfflineManga] = useState<Record<number, boolean>>({});
  const [offlineTotalBytes, setOfflineTotalBytes] = useState(0);
  const [mangaHistory, setMangaHistory] = useState<LocalMangaHistoryItem[]>([]);
  const [localReadChaptersCount, setLocalReadChaptersCount] = useState(0);
  const [externalEntries, setExternalEntries] = useState<SyncedTrackerItem[]>([]);
  const [externalFilter, setExternalFilter] = useState<'all' | 'mal' | 'kitsu' | 'simkl'>('all');
  const [listQuery, setListQuery] = useState('');
  const [listSort, setListSort] = useState<'default' | 'title' | 'progress' | 'rating'>('default');
  const [personalRatings, setPersonalRatings] = useState<Record<string, number>>({});
  const [collections, setCollections] = useState<CustomCollection[]>([]);
  const [activeCollectionId, setActiveCollectionId] = useState<string>('');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [personalNotes, setPersonalNotes] = useState<Record<string, string>>({});
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');
  const [activityEntries, setActivityEntries] = useState<ActivityEntry[]>([]);
  const [topGenres, setTopGenres] = useState<{ genre: string; count: number }[]>([]);
  const [collageOpen, setCollageOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    name: string;
    items: Omit<CollectionItem, 'addedAt'>[];
  } | null>(null);

  useEffect(() => {
    setClientInput(clientId);
  }, [clientId]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('loft_personal_ratings_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, number>;
        if (parsed && typeof parsed === 'object') setPersonalRatings(parsed);
      }
    } catch {
      /* ignore */
    }
    const syncCols = () => {
      const cols = loadCollections();
      setCollections(cols);
      setActiveCollectionId((prev) => (prev && cols.some((c) => c.id === prev) ? prev : cols[0]?.id || ''));
    };
    const syncNotes = () => {
      setPersonalNotes(loadPersonalNotes());
    };
    const syncActivity = () => {
      setActivityEntries(loadActivityLog());
      setTopGenres(getTopGenresFromHistory(5));
    };
    syncCols();
    syncNotes();
    syncActivity();

    try {
      const sp = new URLSearchParams(window.location.search);
      const importToken = sp.get('importCol');
      if (importToken) {
        const decoded = decodeCollectionShare(importToken);
        if (decoded) {
          setPendingImport(decoded);
          setTab('collections');
        }
      }
    } catch {
      /* ignore */
    }

    window.addEventListener('loft:collections-updated', syncCols);
    window.addEventListener('loft:notes-updated', syncNotes);
    window.addEventListener('loft:activity-updated', syncActivity);
    return () => {
      window.removeEventListener('loft:collections-updated', syncCols);
      window.removeEventListener('loft:notes-updated', syncNotes);
      window.removeEventListener('loft:activity-updated', syncActivity);
    };
  }, []);

  function setPersonalRating(kind: 'anime' | 'manga', id: number, score: number) {
    const key = `${kind}:${id}`;
    setPersonalRatings((prev) => {
      const next = { ...prev };
      if (score <= 0) delete next[key];
      else next[key] = score;
      try {
        localStorage.setItem('loft_personal_ratings_v1', JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOriginUrl(window.location.origin);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    async function loadOffline() {
      const [items, stats, mangaChs] = await Promise.all([
        listOfflineEpisodes(),
        getOfflineStorageStats(),
        listOfflineMangaChapters()
      ]);
      if (!alive) return;
      setOfflineItems(items);
      setOfflineMangaItems(mangaChs);
      const mangaBytes = mangaChs.reduce((acc, m) => acc + (m.sizeBytes || 0), 0);
      setOfflineTotalBytes(stats.totalBytes + mangaBytes);
    }
    loadOffline();
    window.addEventListener('loft:offline-updated', loadOffline);
    window.addEventListener('loft:offline-manga-updated', loadOffline);
    return () => {
      alive = false;
      window.removeEventListener('loft:offline-updated', loadOffline);
      window.removeEventListener('loft:offline-manga-updated', loadOffline);
    };
  }, []);

  useEffect(() => {
    function loadExternalTrackers() {
      try {
        const raw = localStorage.getItem('loft_imported_tracker_entries');
        if (!raw) {
          setExternalEntries([]);
          return;
        }
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setExternalEntries(
            parsed.filter(
              (x): x is SyncedTrackerItem =>
                Boolean(x && typeof x === 'object' && typeof x.title === 'string' && typeof x.provider === 'string')
            )
          );
        } else {
          setExternalEntries([]);
        }
      } catch {
        setExternalEntries([]);
      }
    }
    loadExternalTrackers();
    window.addEventListener('loft:trackers-updated', loadExternalTrackers);
    return () => window.removeEventListener('loft:trackers-updated', loadExternalTrackers);
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('loft_manga_progress');
      if (!raw) {
        setMangaHistory([]);
        return;
      }
      const parsed = JSON.parse(raw) as Record<
        string,
        {
          chapterId?: string;
          chapterNum?: string;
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
          updatedAt?: number;
        }
      >;
      const list: LocalMangaHistoryItem[] = Object.entries(parsed)
        .filter(([, val]) => Boolean(val && val.chapterNum))
        .map(([key, val]) => ({
          id: Number(key),
          chapterId: val.chapterId,
          chapterNum: String(val.chapterNum || '1'),
          totalChapters: typeof val.totalChapters === 'number' && val.totalChapters > 0 ? val.totalChapters : null,
          page: typeof val.page === 'number' && val.page > 0 ? val.page : undefined,
          totalPages: typeof val.totalPages === 'number' && val.totalPages > 0 ? val.totalPages : undefined,
          readPct: typeof val.readPct === 'number' && val.readPct > 0 ? val.readPct : undefined,
          countryOfOrigin: val.countryOfOrigin ?? null,
          format: val.format ?? null,
          year: typeof val.year === 'number' ? val.year : null,
          score: typeof val.score === 'number' ? val.score : null,
          title: val.title || `Manga #${key}`,
          cover: val.cover || '',
          updatedAt: Number(val.updatedAt) || 0
        }))
        .filter((x) => Number.isInteger(x.id) && x.id > 0)
        .sort((a, b) => b.updatedAt - a.updatedAt);
      setMangaHistory(list);

      const readRaw = localStorage.getItem('loft_manga_read_chs');
      if (readRaw) {
        const readMap = JSON.parse(readRaw) as Record<string, string[]>;
        const totalLocal = Object.values(readMap).reduce(
          (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
          0
        );
        setLocalReadChaptersCount(totalLocal);
      } else {
        setLocalReadChaptersCount(0);
      }
    } catch {
      setMangaHistory([]);
      setLocalReadChaptersCount(0);
    }
  }, [anilistMangaLists, mediaMode]);

  const removeMangaHistoryItem = (id: number) => {
    try {
      const raw = localStorage.getItem('loft_manga_progress');
      const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      delete parsed[String(id)];
      localStorage.setItem('loft_manga_progress', JSON.stringify(parsed));
    } catch {
      /* ignore */
    }
    setMangaHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const historyItems = useMemo(
    () => Object.values(continueMap).sort((a, b) => b.updated - a.updated),
    [continueMap]
  );

  const groupedOfflineManga = useMemo(() => {
    const map = new Map<
      number,
      {
        mangaId: number;
        mangaTitle: string;
        cover: string;
        totalBytes: number;
        latestAt: number;
        chapters: OfflineMangaChapterSummary[];
      }
    >();
    for (const ch of offlineMangaItems) {
      const existing = map.get(ch.mangaId);
      if (existing) {
        existing.chapters.push(ch);
        existing.totalBytes += ch.sizeBytes || 0;
        if (ch.downloadedAt > existing.latestAt) existing.latestAt = ch.downloadedAt;
        if (!existing.cover && ch.cover) existing.cover = ch.cover;
      } else {
        map.set(ch.mangaId, {
          mangaId: ch.mangaId,
          mangaTitle: ch.mangaTitle,
          cover: ch.cover,
          totalBytes: ch.sizeBytes || 0,
          latestAt: ch.downloadedAt,
          chapters: [ch]
        });
      }
    }
    return Array.from(map.values())
      .map((group) => ({
        ...group,
        chapters: [...group.chapters].sort((a, b) => {
          const na = Number.parseFloat(a.chapterNum);
          const nb = Number.parseFloat(b.chapterNum);
          if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
          return b.downloadedAt - a.downloadedAt;
        })
      }))
      .sort((a, b) => b.latestAt - a.latestAt);
  }, [offlineMangaItems]);

  const isAniListConnected = Boolean(token && viewer);

  const mergedAnimeLists = useMemo(() => {
    const out = {
      CURRENT: [...(anilistLists.CURRENT || [])],
      REPEATING: [...(anilistLists.REPEATING || [])],
      PLANNING: [...(anilistLists.PLANNING || [])],
      PAUSED: [...(anilistLists.PAUSED || [])],
      DROPPED: [...(anilistLists.DROPPED || [])],
      COMPLETED: [...(anilistLists.COMPLETED || [])]
    };
    const seen = new Set<number>();
    for (const st of ANILIST_STATUSES) {
      for (const e of out[st]) seen.add(e.mediaId);
    }
    for (const loc of Object.values(localStatuses)) {
      if (seen.has(loc.mediaId)) continue;
      out[loc.status].push({
        id: loc.mediaId,
        mediaId: loc.mediaId,
        status: loc.status,
        progress: typeof loc.ep === 'number' ? loc.ep : continueMap[String(loc.mediaId)]?.ep ?? 0,
        score: 0,
        updatedAt: Math.floor(loc.updatedAt / 1000),
        title: loc.title,
        cover: loc.cover,
        episodes: loc.totalEpisodes ?? null,
        format: null,
        seasonYear: null,
        averageScore: null,
        isAdult: false
      });
    }
    for (const st of ANILIST_STATUSES) {
      out[st].sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return out;
  }, [anilistLists, localStatuses, continueMap]);

  const mergedMangaLists = useMemo(() => {
    const out = {
      CURRENT: [...(anilistMangaLists.CURRENT || [])],
      REPEATING: [...(anilistMangaLists.REPEATING || [])],
      PLANNING: [...(anilistMangaLists.PLANNING || [])],
      PAUSED: [...(anilistMangaLists.PAUSED || [])],
      DROPPED: [...(anilistMangaLists.DROPPED || [])],
      COMPLETED: [...(anilistMangaLists.COMPLETED || [])]
    };
    const seen = new Set<number>();
    for (const st of ANILIST_STATUSES) {
      for (const e of out[st]) seen.add(e.mediaId);
    }
    const localProgressById = new Map<number, number>();
    for (const m of mangaHistory) {
      const chNum = Math.floor(Number.parseFloat(m.chapterNum) || 0);
      if (chNum > 0) localProgressById.set(m.id, chNum);
    }
    for (const loc of Object.values(localMangaStatuses)) {
      if (seen.has(loc.mediaId)) continue;
      out[loc.status].push({
        id: loc.mediaId,
        mediaId: loc.mediaId,
        status: loc.status,
        progress: typeof loc.ep === 'number' ? loc.ep : localProgressById.get(loc.mediaId) ?? 0,
        score: 0,
        updatedAt: Math.floor(loc.updatedAt / 1000),
        title: loc.title,
        cover: loc.cover,
        episodes: null,
        chapters: loc.totalEpisodes ?? null,
        format: null,
        seasonYear: null,
        averageScore: null,
        isAdult: false
      });
    }
    for (const st of ANILIST_STATUSES) {
      out[st].sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return out;
  }, [anilistMangaLists, localMangaStatuses, mangaHistory]);

  const activeListsMap = mediaMode === 'manga' ? mergedMangaLists : mergedAnimeLists;
  const activeFavsCount = mediaMode === 'manga' ? mangaFavs.length : favs.length;
  const activeHistoryCount = mediaMode === 'manga' ? mangaHistory.length : historyItems.length;

  const activityStats = useMemo(() => {
    const epProgressByAnime = new Map<number, number>();
    const animeIds = new Set<number>();

    for (const f of favs) animeIds.add(f.id);
    for (const c of Object.values(continueMap)) {
      animeIds.add(c.id);
      epProgressByAnime.set(c.id, Math.max(epProgressByAnime.get(c.id) || 0, c.ep || 0));
    }
    for (const st of ANILIST_STATUSES) {
      for (const e of mergedAnimeLists[st]) {
        animeIds.add(e.mediaId);
        epProgressByAnime.set(e.mediaId, Math.max(epProgressByAnime.get(e.mediaId) || 0, e.progress || 0));
      }
    }

    let totalEpisodes = 0;
    for (const ep of epProgressByAnime.values()) totalEpisodes += ep;
    const totalHours = Math.round((totalEpisodes * 24) / 60);

    const chProgressByManga = new Map<number, number>();
    for (const st of ANILIST_STATUSES) {
      for (const e of mergedMangaLists[st] || []) {
        chProgressByManga.set(e.mediaId, Math.max(chProgressByManga.get(e.mediaId) || 0, e.progress || 0));
      }
    }
    let aniChapters = 0;
    for (const ch of chProgressByManga.values()) aniChapters += ch;
    const totalChapters = Math.max(aniChapters, localReadChaptersCount);

    return {
      totalAnime: animeIds.size,
      totalEpisodes,
      totalHours,
      totalChapters
    };
  }, [favs, continueMap, mergedAnimeLists, mergedMangaLists, localReadChaptersCount]);

  const normQ = listQuery.trim().toLowerCase();

  const sortByTitle = <T extends { title: string }>(arr: T[]) =>
    [...arr].sort((a, b) => a.title.localeCompare(b.title, locale));

  const filteredAnimeFavs = useMemo(() => {
    const base = normQ ? favs.filter((f) => f.title.toLowerCase().includes(normQ)) : favs;
    if (listSort === 'title') return sortByTitle(base);
    if (listSort === 'rating') {
      return [...base].sort((a, b) => (personalRatings[`anime:${b.id}`] ?? 0) - (personalRatings[`anime:${a.id}`] ?? 0));
    }
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [favs, normQ, listSort, personalRatings, locale]);

  const filteredMangaFavs = useMemo(() => {
    const base = normQ ? mangaFavs.filter((f) => f.title.toLowerCase().includes(normQ)) : mangaFavs;
    if (listSort === 'title') return sortByTitle(base);
    if (listSort === 'rating') {
      return [...base].sort((a, b) => (personalRatings[`manga:${b.id}`] ?? 0) - (personalRatings[`manga:${a.id}`] ?? 0));
    }
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mangaFavs, normQ, listSort, personalRatings, locale]);

  const filteredAnimeHistory = useMemo(() => {
    const base = normQ ? historyItems.filter((c) => c.title.toLowerCase().includes(normQ)) : historyItems;
    if (listSort === 'title') return sortByTitle(base);
    if (listSort === 'progress') return [...base].sort((a, b) => (b.ep ?? 0) - (a.ep ?? 0));
    if (listSort === 'rating') {
      return [...base].sort((a, b) => (personalRatings[`anime:${b.id}`] ?? 0) - (personalRatings[`anime:${a.id}`] ?? 0));
    }
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyItems, normQ, listSort, personalRatings, locale]);

  const filteredMangaHistory = useMemo(() => {
    const base = normQ ? mangaHistory.filter((m) => m.title.toLowerCase().includes(normQ)) : mangaHistory;
    if (listSort === 'title') return sortByTitle(base);
    if (listSort === 'progress') {
      return [...base].sort((a, b) => (parseFloat(b.chapterNum) || 0) - (parseFloat(a.chapterNum) || 0));
    }
    if (listSort === 'rating') {
      return [...base].sort((a, b) => (personalRatings[`manga:${b.id}`] ?? 0) - (personalRatings[`manga:${a.id}`] ?? 0));
    }
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mangaHistory, normQ, listSort, personalRatings, locale]);

  const filteredExternalEntries = useMemo(() => {
    const byProv =
      externalFilter === 'all'
        ? externalEntries
        : externalEntries.filter((entry) => entry.provider === externalFilter);
    const base = normQ ? byProv.filter((e) => e.title.toLowerCase().includes(normQ)) : byProv;
    if (listSort === 'title') return sortByTitle(base);
    if (listSort === 'progress') return [...base].sort((a, b) => (b.progress ?? 0) - (a.progress ?? 0));
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalEntries, externalFilter, normQ, listSort, locale]);

  const activeStatusEntries = useMemo(() => {
    if (
      tab === 'saved' ||
      tab === 'history' ||
      tab === 'diary' ||
      tab === 'collections' ||
      tab === 'offline' ||
      tab === 'external'
    ) {
      return [];
    }
    const list = activeListsMap[tab] || [];
    const base = normQ ? list.filter((e) => e.title.toLowerCase().includes(normQ)) : list;
    if (listSort === 'title') return sortByTitle(base);
    if (listSort === 'progress') return [...base].sort((a, b) => (b.progress ?? 0) - (a.progress ?? 0));
    if (listSort === 'rating') {
      const kind = mediaMode === 'manga' ? 'manga' : 'anime';
      return [...base].sort(
        (a, b) =>
          (personalRatings[`${kind}:${b.mediaId}`] ?? b.score ?? 0) -
          (personalRatings[`${kind}:${a.mediaId}`] ?? a.score ?? 0)
      );
    }
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeListsMap, tab, normQ, listSort, personalRatings, mediaMode, locale]);

  const activeCollection = useMemo(
    () => collections.find((c) => c.id === activeCollectionId) || collections[0] || null,
    [collections, activeCollectionId]
  );

  const filteredCollectionItems = useMemo(() => {
    if (!activeCollection) return [];
    const base = normQ
      ? activeCollection.items.filter((x) => x.title.toLowerCase().includes(normQ))
      : activeCollection.items;
    if (listSort === 'title') return sortByTitle(base);
    if (listSort === 'rating') {
      return [...base].sort(
        (a, b) => (personalRatings[`${b.mediaType}:${b.id}`] ?? 0) - (personalRatings[`${a.mediaType}:${a.id}`] ?? 0)
      );
    }
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCollection, normQ, listSort, personalRatings, locale]);

  const filteredDiaryEntries = useMemo(
    () => (normQ ? activityEntries.filter((a) => a.title.toLowerCase().includes(normQ)) : activityEntries),
    [activityEntries, normQ]
  );

  const groupedDiary = useMemo(
    () => groupActivityByPeriod(filteredDiaryEntries),
    [filteredDiaryEntries]
  );

  const milestones = useMemo(() => {
    const items = [
      {
        key: 'firstSteps',
        label: t('badgeFirstSteps'),
        unlocked: activityStats.totalEpisodes >= 1 || activityStats.totalChapters >= 1
      },
      {
        key: 'marathoner',
        label: t('badgeMarathoner'),
        unlocked: activityStats.totalEpisodes >= 50
      },
      {
        key: 'centurion',
        label: t('badgeCenturion'),
        unlocked: activityStats.totalEpisodes >= 100 || activityStats.totalHours >= 40
      },
      {
        key: 'reader',
        label: t('badgeReader'),
        unlocked: activityStats.totalChapters >= 30
      },
      {
        key: 'curator',
        label: t('badgeCurator'),
        unlocked: collections.length >= 1
      }
    ];
    return items;
  }, [activityStats, collections.length, t]);

  const toolCandidates = useMemo<CollageCandidate[]>(() => {
    const list: CollageCandidate[] = [];
    for (const f of favs) {
      list.push({ id: f.id, title: f.title, cover: f.cover, mediaType: 'anime' });
    }
    for (const h of historyItems) {
      list.push({ id: h.id, title: h.title, cover: h.cover, mediaType: 'anime' });
    }
    for (const st of ['COMPLETED', 'CURRENT', 'PLANNING'] as const) {
      for (const e of mergedAnimeLists[st] || []) {
        list.push({ id: e.mediaId, title: e.title, cover: e.cover, mediaType: 'anime' });
      }
    }
    for (const mf of mangaFavs) {
      list.push({ id: mf.id, title: mf.title, cover: mf.cover, mediaType: 'manga' });
    }
    for (const st of ['COMPLETED', 'CURRENT', 'PLANNING'] as const) {
      for (const me of mergedMangaLists[st] || []) {
        list.push({ id: me.mediaId, title: me.title, cover: me.cover, mediaType: 'manga' });
      }
    }
    return list;
  }, [favs, historyItems, mergedAnimeLists, mergedMangaLists, mangaFavs]);

  const clearImportParam = () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('importCol');
      window.history.replaceState({}, '', url.toString());
    } catch {
      /* ignore */
    }
  };

  if (!libraryReady) {
    return (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="aspect-[2/3] skeleton" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* AniList Two-Way Sync Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-line/20 bg-surface/70 p-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-raised text-accent-hi">
            {viewer?.avatar?.medium ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={viewer.avatar.medium}
                alt={viewer.name}
                referrerPolicy="no-referrer"
                className="h-10 w-10 object-cover"
              />
            ) : (
              <Cloud className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            {isAniListConnected && viewer ? (
              <>
                <p className="truncate text-sm font-semibold text-text">
                  {tSet('signedInAs', { name: viewer.name })}
                </p>
                <p className="text-xs text-muted">{tAl('syncSub')}</p>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-text">{tAl('syncTitle')}</p>
                <p className="text-xs text-muted">{tAl('syncSub')}</p>
              </>
            )}
          </div>
        </div>

        {isAniListConnected && viewer ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={refreshAniListLibrary}
              disabled={anilistLoading}
              className="loft-btn loft-btn-secondary loft-btn-sm disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${anilistLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              {tAl('refresh')}
            </button>
            <a
              href={viewer.siteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="loft-btn loft-btn-secondary loft-btn-sm"
            >
              {tNav('aniListProfile')}
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        ) : (
          <div className="space-y-2 sm:max-w-md">
            <div className="flex flex-wrap items-center gap-2">
              {!clientId && (
                <input
                  value={clientInput}
                  onChange={(e) => {
                    setClientInput(e.target.value.replace(/\D/g, ''));
                    setClientIdMissingErr(false);
                  }}
                  placeholder={tSet('clientId')}
                  className="min-h-[42px] min-w-[180px] flex-1 rounded-xl border border-line/25 bg-surface px-3 py-2 text-xs text-text outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                />
              )}
              <button
                type="button"
                onClick={() => {
                  const chosen = (clientInput || clientId).trim();
                  if (chosen) setClientId(chosen);
                  const ok = login(chosen);
                  if (!ok) setClientIdMissingErr(true);
                }}
                className="loft-btn loft-btn-primary"
              >
                <Cloud className="h-4 w-4" aria-hidden="true" />
                {tAl('connect')}
              </button>
            </div>
            {clientIdMissingErr && <p className="text-xs text-amber-400">{tSet('clientIdRequired')}</p>}
            {anilistAuthError === 'POPUP_BLOCKED' && (
              <p className="text-xs text-amber-400">Popup bloqueado — permita pop-ups para entrar no AniList.</p>
            )}
            {anilistAuthError && anilistAuthError !== 'POPUP_BLOCKED' && (
              <p className="text-xs text-amber-400">{anilistAuthError}</p>
            )}
            {originUrl && (
              <p className="break-all text-[11px] text-muted">
                {tAl('redirectHint', { url: originUrl })}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Quick Resume Now (Latest Anime & Latest Manga) */}
      {(() => {
        const latestAnime = Object.values(continueMap).sort((a, b) => (b.updated || 0) - (a.updated || 0))[0] || null;
        const latestManga = [...mangaHistory].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0] || null;
        if (!latestAnime && !latestManga) return null;
        return (
          <div className="grid gap-3 md:grid-cols-2">
            {latestAnime && (
              <Link
                href={`/watch/${latestAnime.id}?ep=${latestAnime.ep || 1}`}
                className="group flex items-center gap-4 rounded-2xl border border-line/15 bg-surface/85 p-3.5 transition-all hover:border-accent-hi/50 hover:bg-raised"
              >
                <div className="h-20 w-14 shrink-0 overflow-hidden rounded-xl bg-card">
                  <CoverImage
                    src={latestAnime.cover}
                    animeId={latestAnime.id}
                    alt={latestAnime.title}
                    fallbackTitle={latestAnime.title}
                    loading="eager"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent-hi">
                    <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>{t('tabHistory')} · EP {latestAnime.ep || 1}{latestAnime.totalEpisodes ? ` / ${latestAnime.totalEpisodes}` : ''}</span>
                  </span>
                  <p className="truncate font-display text-sm font-bold text-text group-hover:text-accent-hi md:text-base">
                    {latestAnime.title}
                  </p>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
                    <div
                      className="h-full rounded-full bg-accent-hi"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            6,
                            latestAnime.duration && latestAnime.time
                              ? Math.round((latestAnime.time / latestAnime.duration) * 100)
                              : latestAnime.totalEpisodes
                                ? Math.round(((latestAnime.ep || 1) / latestAnime.totalEpisodes) * 100)
                                : 15
                          )
                        )}%`
                      }}
                    />
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent-hi" aria-hidden="true" />
              </Link>
            )}
            {latestManga && (
              <Link
                href={`/manga/${latestManga.id}`}
                className="group flex items-center gap-4 rounded-2xl border border-line/15 bg-surface/85 p-3.5 transition-all hover:border-accent-hi/50 hover:bg-raised"
              >
                <div className="h-20 w-14 shrink-0 overflow-hidden rounded-xl bg-card">
                  <CoverImage
                    src={latestManga.cover}
                    animeId={latestManga.id}
                    mediaType="manga"
                    alt={latestManga.title}
                    fallbackTitle={latestManga.title}
                    loading="eager"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent-hi">
                    <BookOpen className="h-3 w-3" aria-hidden="true" />
                    <span>
                      Cap. {latestManga.chapterNum}
                      {latestManga.totalChapters ? ` / ${latestManga.totalChapters}` : ''}
                      {latestManga.page ? ` · pág. ${latestManga.page}${latestManga.totalPages ? `/${latestManga.totalPages}` : ''}` : ''}
                    </span>
                  </span>
                  <p className="truncate font-display text-sm font-bold text-text group-hover:text-accent-hi md:text-base">
                    {latestManga.title}
                  </p>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
                    <div
                      className="h-full rounded-full bg-accent-hi"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            6,
                            typeof latestManga.readPct === 'number'
                              ? latestManga.readPct
                              : latestManga.totalPages && latestManga.page
                                ? Math.round((latestManga.page / latestManga.totalPages) * 100)
                                : 15
                          )
                        )}%`
                      }}
                    />
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent-hi" aria-hidden="true" />
              </Link>
            )}
          </div>
        );
      })()}

      {/* Stale / Forgotten (14+ days untouched) */}
      {(() => {
        const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
        const staleAnime = Object.values(continueMap)
          .filter((a) => (a.updated || 0) > 0 && (a.updated || 0) < cutoff && (!a.totalEpisodes || (a.ep || 1) < a.totalEpisodes))
          .sort((a, b) => (a.updated || 0) - (b.updated || 0))
          .slice(0, 4);
        const staleManga = mangaHistory
          .filter((m) => (m.updatedAt || 0) > 0 && (m.updatedAt || 0) < cutoff)
          .sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0))
          .slice(0, 2);
        if (!staleAnime.length && !staleManga.length) return null;
        return (
          <div className="rounded-2xl border border-line/15 bg-surface/75 p-4">
            <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-amber-400">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('tabHistory')} · 14d+</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {staleAnime.map((a) => (
                <Link
                  key={`sa-${a.id}`}
                  href={`/watch/${a.id}?ep=${a.ep || 1}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-line/15 bg-card/85 px-3 py-1.5 text-xs font-medium text-text transition-colors hover:border-accent-hi/50 hover:text-accent-hi"
                >
                  <Play className="h-3 w-3 shrink-0 fill-current text-accent-hi" aria-hidden="true" />
                  <span className="max-w-[160px] truncate">{a.title}</span>
                  <span className="font-mono text-[10px] text-muted">EP {a.ep || 1}</span>
                </Link>
              ))}
              {staleManga.map((m) => (
                <Link
                  key={`sm-${m.id}`}
                  href={`/manga/${m.id}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-line/15 bg-card/85 px-3 py-1.5 text-xs font-medium text-text transition-colors hover:border-accent-hi/50 hover:text-accent-hi"
                >
                  <BookOpen className="h-3 w-3 shrink-0 text-accent-hi" aria-hidden="true" />
                  <span className="max-w-[160px] truncate">{m.title}</span>
                  <span className="font-mono text-[10px] text-muted">Cap. {m.chapterNum}</span>
                </Link>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Watch & Read Activity Stats */}
      {(activityStats.totalAnime > 0 || activityStats.totalEpisodes > 0 || activityStats.totalChapters > 0) && (
        <div aria-label={t('statsTitle')} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="flex items-center gap-3 rounded-2xl border border-line/15 bg-surface/75 px-4 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-hi">
              <Tv className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-lg font-bold leading-tight tabular-nums text-text">
                {activityStats.totalAnime}
              </p>
              <p className="truncate text-[11px] font-medium text-muted">{t('statsAnime')}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-line/15 bg-surface/75 px-4 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-lg font-bold leading-tight tabular-nums text-text">
                {activityStats.totalEpisodes}
              </p>
              <p className="truncate text-[11px] font-medium text-muted">{t('statsEpisodes')}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-line/15 bg-surface/75 px-4 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-400">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-lg font-bold leading-tight tabular-nums text-text">
                ~{activityStats.totalHours}h
              </p>
              <p className="truncate text-[11px] font-medium text-muted">{t('statsHours')}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-line/15 bg-surface/75 px-4 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-500/15 text-sky-400">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-lg font-bold leading-tight tabular-nums text-text">
                {activityStats.totalChapters}
              </p>
              <p className="truncate text-[11px] font-medium text-muted">{t('statsChapters')}</p>
            </div>
          </div>
        </div>
      )}

      {/* Shared Collection Import Banner */}
      {pendingImport && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-accent-hi/40 bg-accent/10 p-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <p className="text-sm font-bold text-text">
              {t('importColTitle', { name: pendingImport.name })}
            </p>
            <p className="text-xs text-muted">
              {t('importColDesc', { count: pendingImport.items.length })}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const imported = importSharedCollection(pendingImport);
                if (imported) {
                  setActiveCollectionId(imported.id);
                  setTab('collections');
                }
                setPendingImport(null);
                clearImportParam();
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('importColConfirm')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingImport(null);
                clearImportParam();
              }}
              className="inline-flex min-h-[38px] items-center rounded-xl border border-line/20 bg-surface px-3 text-xs font-semibold text-muted hover:text-text"
            >
              {t('importColDismiss')}
            </button>
          </div>
        </div>
      )}

      {/* Milestones & Favorite Genres Strip */}
      {(activityStats.totalAnime > 0 || activityStats.totalChapters > 0 || topGenres.length > 0 || collections.length > 0) && (
        <div className="flex flex-col gap-3 rounded-2xl border border-line/15 bg-surface/65 p-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-text">
              <Trophy className="h-4 w-4 text-amber-400" aria-hidden="true" />
              <span>{t('milestonesTitle')}</span>
            </span>
            {milestones.map((m) => (
              <span
                key={m.key}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                  m.unlocked
                    ? 'border-amber-400/35 bg-amber-500/12 text-amber-300'
                    : 'border-line/15 bg-raised/50 text-muted/65'
                }`}
              >
                <Award className="h-3 w-3" aria-hidden="true" />
                <span>{m.label}</span>
              </span>
            ))}
          </div>

          {topGenres.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                {t('topGenresLabel')}
              </span>
              {topGenres.map((g) => (
                <span
                  key={g.genre}
                  className="rounded-lg border border-accent-hi/25 bg-accent/10 px-2 py-0.5 text-[11px] font-semibold text-accent-hi"
                >
                  {g.genre}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Media Switcher (Anime / Manga) + Studio Tools + Quick Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="loft-seg">
            <button
              type="button"
              data-active={mediaMode === 'anime'}
              onClick={() => setMediaMode('anime')}
              className="loft-seg-item"
            >
              <Tv className="h-4 w-4" aria-hidden="true" />
              <span>{tAl('animeTab')}</span>
            </button>
            <button
              type="button"
              data-active={mediaMode === 'manga'}
              onClick={() => {
                setMediaMode('manga');
                if (tab === 'external') setTab('saved');
              }}
              className="loft-seg-item"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>{tAl('mangaTab')}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCollageOpen(true)}
            className="loft-btn loft-btn-secondary loft-btn-sm"
          >
            <Grid3X3 className="h-4 w-4 text-accent-hi" aria-hidden="true" />
            <span>{t('openCollage')}</span>
          </button>

          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            className="loft-btn loft-btn-secondary loft-btn-sm"
          >
            <Scale className="h-4 w-4 text-accent-hi" aria-hidden="true" />
            <span>{t('openCompare')}</span>
          </button>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <select
            value={listSort}
            onChange={(e) => setListSort(e.target.value as 'default' | 'title' | 'progress' | 'rating')}
            aria-label={locale.startsWith('pt') ? 'Ordenar lista' : locale.startsWith('es') ? 'Ordenar lista' : 'Sort list'}
            className="min-h-[42px] rounded-xl border border-line/20 bg-surface/85 px-3 text-xs font-semibold text-text outline-none transition-colors focus:border-accent-hi focus:ring-2 focus:ring-accent-hi/20"
          >
            <option value="default">
              {locale.startsWith('pt') ? 'Ordem: Padrão' : locale.startsWith('es') ? 'Orden: Predeterminado' : 'Sort: Default'}
            </option>
            <option value="title">
              {locale.startsWith('pt') ? 'Título (A–Z)' : locale.startsWith('es') ? 'Título (A–Z)' : 'Title (A–Z)'}
            </option>
            <option value="progress">
              {locale.startsWith('pt') ? 'Progresso' : locale.startsWith('es') ? 'Progreso' : 'Progress'}
            </option>
            <option value="rating">
              {locale.startsWith('pt') ? 'Minha Nota' : locale.startsWith('es') ? 'Mi Nota' : 'My Rating'}
            </option>
          </select>

          <label className="relative inline-flex min-h-[42px] flex-1 items-center sm:w-60 sm:flex-none">
            <Search className="pointer-events-none absolute start-3 h-4 w-4 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={listQuery}
              onChange={(e) => setListQuery(e.target.value)}
              placeholder={t('filterPlaceholder')}
              aria-label={t('filterPlaceholder')}
              className="min-h-[42px] w-full rounded-xl border border-line/20 bg-surface/85 pe-3 ps-9 text-xs font-medium text-text placeholder:text-muted outline-none transition-colors focus:border-accent-hi focus:ring-2 focus:ring-accent-hi/20"
            />
          </label>
        </div>
      </div>

      {/* Streaming & Reading Library Tabs */}
      <div className="rounded-2xl border border-line/15 bg-surface/85 p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.22)] backdrop-blur-xl">
        <div role="tablist" aria-label={tNav('myList')} className="no-scrollbar flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'saved'}
            onClick={() => setTab('saved')}
            className={`relative inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              tab === 'saved' ? 'text-white' : 'text-muted hover:text-text'
            }`}
          >
            {tab === 'saved' && (
              <span className="absolute inset-0 rounded-xl bg-accent shadow-sm" aria-hidden="true" />
            )}
            <Bookmark className="relative z-10 h-4 w-4" aria-hidden="true" />
            <span className="relative z-10">{tTabs('saved')}</span>
            <span className={`relative z-10 text-xs tabular-nums ${tab === 'saved' ? 'text-white/85' : 'text-muted'}`}>
              · {activeFavsCount}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'history'}
            onClick={() => setTab('history')}
            className={`relative inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              tab === 'history' ? 'text-white' : 'text-muted hover:text-text'
            }`}
          >
            {tab === 'history' && (
              <span className="absolute inset-0 rounded-xl bg-accent shadow-sm" aria-hidden="true" />
            )}
            <Clock className="relative z-10 h-4 w-4" aria-hidden="true" />
            <span className="relative z-10">{tTabs('history')}</span>
            <span className={`relative z-10 text-xs tabular-nums ${tab === 'history' ? 'text-white/85' : 'text-muted'}`}>
              · {activeHistoryCount}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'diary'}
            onClick={() => setTab('diary')}
            className={`relative inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              tab === 'diary' ? 'text-white' : 'text-muted hover:text-text'
            }`}
          >
            {tab === 'diary' && (
              <span className="absolute inset-0 rounded-xl bg-accent shadow-sm" aria-hidden="true" />
            )}
            <History className="relative z-10 h-4 w-4" aria-hidden="true" />
            <span className="relative z-10">{t('diaryTab')}</span>
            <span className={`relative z-10 text-xs tabular-nums ${tab === 'diary' ? 'text-white/85' : 'text-muted'}`}>
              · {activityEntries.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'collections'}
            onClick={() => setTab('collections')}
            className={`relative inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              tab === 'collections' ? 'text-white' : 'text-muted hover:text-text'
            }`}
          >
            {tab === 'collections' && (
              <span className="absolute inset-0 rounded-xl bg-accent shadow-sm" aria-hidden="true" />
            )}
            <FolderOpen className="relative z-10 h-4 w-4" aria-hidden="true" />
            <span className="relative z-10">{t('collectionsTab')}</span>
            <span className={`relative z-10 text-xs tabular-nums ${tab === 'collections' ? 'text-white/85' : 'text-muted'}`}>
              · {collections.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'offline'}
            onClick={() => setTab('offline')}
            className={`relative inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              tab === 'offline' ? 'text-white' : 'text-muted hover:text-text'
            }`}
          >
            {tab === 'offline' && (
              <span className="absolute inset-0 rounded-xl bg-accent shadow-sm" aria-hidden="true" />
            )}
            <HardDriveDownload className="relative z-10 h-4 w-4" aria-hidden="true" />
            <span className="relative z-10">{tOff('tabLabel')}</span>
            <span className={`relative z-10 text-xs tabular-nums ${tab === 'offline' ? 'text-white/85' : 'text-muted'}`}>
              · {offlineItems.length + offlineMangaItems.length}
            </span>
          </button>

          {mediaMode === 'anime' && externalEntries.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'external'}
              onClick={() => setTab('external')}
              className={`relative inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                tab === 'external' ? 'text-white' : 'text-muted hover:text-text'
              }`}
            >
              {tab === 'external' && (
                <span className="absolute inset-0 rounded-xl bg-accent shadow-sm" aria-hidden="true" />
              )}
              <Cloud className="relative z-10 h-4 w-4" aria-hidden="true" />
              <span className="relative z-10">{t('externalTrackersTab')}</span>
              <span className={`relative z-10 text-xs tabular-nums ${tab === 'external' ? 'text-white/85' : 'text-muted'}`}>
                · {externalEntries.length}
              </span>
            </button>
          )}

          {ANILIST_STATUSES.map((st) => {
              const Icon = STATUS_ICONS[st];
              const count = activeListsMap[st]?.length ?? 0;
              const active = tab === st;
              const statusLabel =
                mediaMode === 'manga' ? tAl(`mangaStatuses.${st}`) : tAl(`statuses.${st}`);
              return (
                <button
                  key={st}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(st)}
                  className={`relative inline-flex min-h-[42px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                    active ? 'text-white' : 'text-muted hover:text-text'
                  }`}
                >
                  {active && (
                    <span className="absolute inset-0 rounded-xl bg-accent shadow-sm" aria-hidden="true" />
                  )}
                  <Icon className="relative z-10 h-4 w-4" aria-hidden="true" />
                  <span className="relative z-10">{statusLabel}</span>
                  <span className={`relative z-10 text-xs tabular-nums ${active ? 'text-white/85' : 'text-muted'}`}>
                    · {count}
                  </span>
                </button>
              );
            })}
        </div>
      </div>

      {tab === 'saved' && mediaMode === 'anime' && (
        !filteredAnimeFavs.length ? (
          <div className="py-16 text-center text-muted">
            <p className="mb-4">{t('empty')}</p>
            <Link
              href="/browse"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 py-2.5 font-semibold text-white transition-colors hover:bg-accent-hi"
            >
              {tNav('browse')}
            </Link>
          </div>
        ) : (
          <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {filteredAnimeFavs.map((f) => {
              const myScore = personalRatings[`anime:${f.id}`] || 0;
              const noteKey = `anime:${f.id}`;
              const savedNote = personalNotes[noteKey] || '';
              const isEditingNote = editingNoteKey === noteKey;
              return (
                <div key={f.id} className="group relative flex min-w-0 flex-col gap-1.5">
                  <Link
                    href={`/anime/${f.id}`}
                    data-nav-card="true"
                    className="flex min-w-0 flex-col gap-1.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                  >
                    <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card transition-transform duration-300 group-hover:-translate-y-1">
                      <CoverImage
                        src={f.cover}
                        animeId={f.id}
                        mediaType="anime"
                        alt={f.title}
                        fallbackTitle={f.title}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </div>
                    <span className="clamp-2 text-sm font-medium leading-snug text-text">{f.title}</span>
                  </Link>
                  <div className="flex items-center justify-between gap-1">
                    <label className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-muted">
                      <Star className={`h-3 w-3 ${myScore > 0 ? 'fill-amber-400 text-amber-400' : 'text-muted'}`} aria-hidden="true" />
                      <select
                        value={myScore}
                        onChange={(e) => setPersonalRating('anime', f.id, Number(e.target.value))}
                        aria-label={`${t('myRating')} · ${f.title}`}
                        className="bg-transparent text-[11px] font-semibold text-text/90 outline-none hover:text-accent-hi"
                      >
                        <option value={0} className="bg-surface text-text">{t('myRating')}</option>
                        {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n} className="bg-surface text-text">
                            {n}/10
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        if (isEditingNote) {
                          savePersonalNote('anime', f.id, editingNoteText);
                          setEditingNoteKey(null);
                        } else {
                          setEditingNoteKey(noteKey);
                          setEditingNoteText(savedNote);
                        }
                      }}
                      aria-label={t('personalNote')}
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                        savedNote ? 'text-accent-hi hover:bg-accent/15' : 'text-muted hover:bg-raised hover:text-text'
                      }`}
                    >
                      <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  {isEditingNote ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        savePersonalNote('anime', f.id, editingNoteText);
                        setEditingNoteKey(null);
                      }}
                      className="flex items-center gap-1"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={editingNoteText}
                        onChange={(e) => setEditingNoteText(e.target.value)}
                        onBlur={() => {
                          savePersonalNote('anime', f.id, editingNoteText);
                          setEditingNoteKey(null);
                        }}
                        placeholder={t('notePlaceholder')}
                        maxLength={280}
                        className="min-h-[30px] min-w-0 flex-1 rounded-lg border border-line/25 bg-surface px-2 text-[11px] text-text outline-none focus-visible:border-accent-hi"
                      />
                    </form>
                  ) : (
                    savedNote && (
                      <p className="line-clamp-2 text-[11px] leading-snug text-muted" title={savedNote}>
                        {savedNote}
                      </p>
                    )
                  )}
                  <button
                    type="button"
                    onClick={() => removeFav(f.id)}
                    aria-label={t('remove', { title: f.title })}
                    className="absolute end-2 top-2 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white backdrop-blur transition-colors hover:bg-red-500"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )
      )}

      {tab === 'saved' && mediaMode === 'manga' && (
        !filteredMangaFavs.length ? (
          <div className="py-16 text-center text-muted">
            <p className="mb-4">{tAl('emptyMangaStatus')}</p>
            <Link
              href="/manga"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 py-2.5 font-semibold text-white transition-colors hover:bg-accent-hi"
            >
              {tNav('manga')}
            </Link>
          </div>
        ) : (
          <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {filteredMangaFavs.map((f) => {
              const myScore = personalRatings[`manga:${f.id}`] || 0;
              return (
                <div key={f.id} className="group relative flex min-w-0 flex-col gap-1.5">
                  <Link
                    href={`/manga/${f.id}`}
                    data-nav-card="true"
                    className="flex min-w-0 flex-col gap-1.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                  >
                    <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card transition-transform duration-300 group-hover:-translate-y-1">
                      <CoverImage
                        src={f.cover}
                        animeId={f.id}
                        mediaType="manga"
                        alt={f.title}
                        fallbackTitle={f.title}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </div>
                    <span className="clamp-2 text-sm font-medium leading-snug text-text">{f.title}</span>
                  </Link>
                  <label className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-muted">
                    <Star className={`h-3 w-3 ${myScore > 0 ? 'fill-amber-400 text-amber-400' : 'text-muted'}`} aria-hidden="true" />
                    <select
                      value={myScore}
                      onChange={(e) => setPersonalRating('manga', f.id, Number(e.target.value))}
                      aria-label={`${t('myRating')} · ${f.title}`}
                      className="bg-transparent text-[11px] font-semibold text-text/90 outline-none hover:text-accent-hi"
                    >
                      <option value={0} className="bg-surface text-text">{t('myRating')}</option>
                      {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n} className="bg-surface text-text">
                          {n}/10
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => removeMangaFav(f.id)}
                    aria-label={t('remove', { title: f.title })}
                    className="absolute end-2 top-2 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white backdrop-blur transition-colors hover:bg-red-500"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )
      )}

      {tab === 'history' && mediaMode === 'anime' && (
        !filteredAnimeHistory.length ? (
          <div className="py-16 text-center text-muted">
            <p className="mb-4">{t('empty')}</p>
            <Link
              href="/browse"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 py-2.5 font-semibold text-white transition-colors hover:bg-accent-hi"
            >
              {tNav('browse')}
            </Link>
          </div>
        ) : (
          <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {filteredAnimeHistory.map((c) => {
              const pct =
                c.time && c.duration && c.duration > 0
                  ? Math.min(100, Math.round((c.time / c.duration) * 100))
                  : 0;
              const myScore = personalRatings[`anime:${c.id}`] || 0;
              const timeStr =
                typeof c.time === 'number' && Number.isFinite(c.time) && c.time >= 10
                  ? (() => {
                      const tot = Math.floor(c.time);
                      const h = Math.floor(tot / 3600);
                      const m = Math.floor((tot % 3600) / 60);
                      const s = tot % 60;
                      return h > 0
                        ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
                        : `${m}:${String(s).padStart(2, '0')}`;
                    })()
                  : null;
              const epBadge = c.totalEpisodes && c.totalEpisodes > 0 ? `EP ${c.ep}/${c.totalEpisodes}` : `EP ${c.ep}`;
              return (
                <div key={c.id} className="group relative flex min-w-0 flex-col gap-1.5">
                  <Link
                    href={`/watch/${c.id}?ep=${c.ep}`}
                    data-nav-card="true"
                    className="flex min-w-0 flex-col gap-1.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                  >
                    <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card transition-transform duration-300 group-hover:-translate-y-1">
                      <CoverImage
                        src={c.cover}
                        animeId={c.id}
                        mediaType="anime"
                        alt={c.title}
                        fallbackTitle={c.title}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
                      <span className="pointer-events-none absolute start-2 top-2 z-10 rounded-md bg-accent px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-white shadow">
                        {epBadge}
                      </span>
                      {timeStr && (
                        <span className="pointer-events-none absolute bottom-2.5 start-2 z-10 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-white backdrop-blur-sm">
                          {timeStr}
                        </span>
                      )}
                      <span className="pointer-events-none absolute bottom-2 end-2 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/75 text-white backdrop-blur transition-colors group-hover:bg-accent">
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      </span>
                      {pct > 0 && (
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-1.5 bg-white/25">
                          <div className="h-full bg-accent-hi" style={{ width: `${Math.max(4, pct)}%` }} />
                        </div>
                      )}
                    </div>
                    <span className="clamp-2 text-sm font-medium leading-snug text-text">{c.title}</span>
                    {(() => {
                      const metaLine = [c.format, c.year].filter(Boolean).join(' · ');
                      const score = typeof c.score === 'number' && c.score > 0 ? (c.score / 10).toFixed(1) : null;
                      if (!metaLine && !score) return null;
                      return (
                        <span className="flex items-center gap-1 truncate font-mono text-[11px] font-medium tabular-nums text-muted">
                          <span className="truncate">{metaLine}</span>
                          {score && (
                            <>
                              {metaLine && <span aria-hidden="true">·</span>}
                              <span className="shrink-0 font-semibold text-amber-400">★ {score}</span>
                            </>
                          )}
                        </span>
                      );
                    })()}
                  </Link>
                  <label className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-muted">
                    <Star className={`h-3 w-3 ${myScore > 0 ? 'fill-amber-400 text-amber-400' : 'text-muted'}`} aria-hidden="true" />
                    <select
                      value={myScore}
                      onChange={(e) => setPersonalRating('anime', c.id, Number(e.target.value))}
                      aria-label={`${t('myRating')} · ${c.title}`}
                      className="bg-transparent text-[11px] font-semibold text-text/90 outline-none hover:text-accent-hi"
                    >
                      <option value={0} className="bg-surface text-text">{t('myRating')}</option>
                      {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n} className="bg-surface text-text">
                          {n}/10
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => removeContinue(c.id)}
                    aria-label={t('remove', { title: c.title })}
                    className="absolute end-1.5 top-1.5 z-20 grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white backdrop-blur transition-colors hover:bg-red-500"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )
      )}

      {tab === 'history' && mediaMode === 'manga' && (
        !filteredMangaHistory.length ? (
          <div className="py-16 text-center text-muted">
            <p className="mb-4">{tAl('emptyMangaStatus')}</p>
            <Link
              href="/manga"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 py-2.5 font-semibold text-white transition-colors hover:bg-accent-hi"
            >
              {tNav('manga')}
            </Link>
          </div>
        ) : (
          <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {filteredMangaHistory.map((m) => {
              const myScore = personalRatings[`manga:${m.id}`] || 0;
              const chFloat = Number.parseFloat(m.chapterNum);
              const chPct =
                m.totalChapters && m.totalChapters > 0 && Number.isFinite(chFloat) && chFloat > 0
                  ? Math.min(100, Math.max(4, Math.round((chFloat / m.totalChapters) * 100)))
                  : 0;
              const pagePct =
                typeof m.readPct === 'number' && m.readPct > 0
                  ? Math.min(100, Math.max(4, Math.round(m.readPct)))
                  : m.page && m.totalPages
                    ? Math.min(100, Math.max(4, Math.round((m.page / m.totalPages) * 100)))
                    : chPct;
              const chBadge = m.totalChapters
                ? `${tAl('readChProgress', { ch: m.chapterNum })} / ${m.totalChapters}`
                : tAl('readChProgress', { ch: m.chapterNum });
              const originLabel =
                m.countryOfOrigin === 'KR'
                  ? 'Manhwa'
                  : m.countryOfOrigin === 'CN'
                    ? 'Manhua'
                    : m.format === 'NOVEL'
                      ? 'Novel'
                      : 'Mangá';
              const metaLine = [originLabel, m.year].filter(Boolean).join(' · ');
              const score = typeof m.score === 'number' && m.score > 0 ? (m.score / 10).toFixed(1) : null;
              return (
                <div key={m.id} className="group relative flex min-w-0 flex-col gap-1.5">
                  <Link
                    href={`/manga/${m.id}${m.chapterId ? `?ch=${encodeURIComponent(m.chapterId)}` : ''}`}
                    data-nav-card="true"
                    className="flex min-w-0 flex-col gap-1.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                  >
                    <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card transition-transform duration-300 group-hover:-translate-y-1">
                      <CoverImage
                        src={m.cover}
                        animeId={m.id}
                        mediaType="manga"
                        alt={m.title}
                        fallbackTitle={m.title}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
                      <span className="pointer-events-none absolute start-2 top-2 z-10 rounded-md bg-accent px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-white shadow">
                        {chBadge}
                      </span>
                      {m.page && m.totalPages ? (
                        <span className="pointer-events-none absolute bottom-2.5 start-2 z-10 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-white backdrop-blur-sm">
                          p. {m.page}/{m.totalPages}
                        </span>
                      ) : null}
                      <span className="pointer-events-none absolute bottom-2 end-2 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/75 text-white backdrop-blur transition-colors group-hover:bg-accent">
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      {pagePct > 0 && (
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-1.5 bg-white/25">
                          <div className="h-full bg-accent-hi" style={{ width: `${pagePct}%` }} />
                        </div>
                      )}
                    </div>
                    <span className="clamp-2 text-sm font-medium leading-snug text-text">{m.title}</span>
                    {(m.year || score) && (
                      <span className="flex items-center gap-1 truncate font-mono text-[11px] font-medium tabular-nums text-muted">
                        <span className="truncate">{metaLine}</span>
                        {score && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="shrink-0 font-semibold text-amber-400">★ {score}</span>
                          </>
                        )}
                      </span>
                    )}
                  </Link>
                  <label className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-muted">
                    <Star className={`h-3 w-3 ${myScore > 0 ? 'fill-amber-400 text-amber-400' : 'text-muted'}`} aria-hidden="true" />
                    <select
                      value={myScore}
                      onChange={(e) => setPersonalRating('manga', m.id, Number(e.target.value))}
                      aria-label={`${t('myRating')} · ${m.title}`}
                      className="bg-transparent text-[11px] font-semibold text-text/90 outline-none hover:text-accent-hi"
                    >
                      <option value={0} className="bg-surface text-text">{t('myRating')}</option>
                      {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n} className="bg-surface text-text">
                          {n}/10
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => removeMangaHistoryItem(m.id)}
                    aria-label={t('remove', { title: m.title })}
                    className="absolute end-1.5 top-1.5 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white backdrop-blur transition-colors hover:bg-red-500"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        )
      )}

      {tab === 'diary' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line/20 bg-surface/75 px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-text">
              <History className="h-4 w-4 text-accent-hi" aria-hidden="true" />
              <span>{t('diaryHeading')}</span>
            </div>
            {activityEntries.length > 0 && (
              <button
                type="button"
                onClick={clearActivityLog}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-red-500/10 px-3 text-xs font-semibold text-red-400 transition-colors hover:bg-red-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('diaryClear')}</span>
              </button>
            )}
          </div>

          {!filteredDiaryEntries.length ? (
            <div className="py-16 text-center text-sm text-muted">
              <p>{t('diaryEmpty')}</p>
            </div>
          ) : (
            <div className="space-y-5">
              {(['today', 'yesterday', 'week', 'older'] as ActivityPeriod[]).map((period) => {
                const items = groupedDiary[period];
                if (!items.length) return null;
                return (
                  <div key={period} className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-accent-hi">
                      {t(`diaryPeriods.${period}`)}
                    </h3>
                    <div className="divide-y divide-line/15 overflow-hidden rounded-2xl border border-line/20 bg-surface/80">
                      {items.map((entry) => {
                        const href =
                          entry.mediaType === 'manga'
                            ? `/manga/${entry.mediaId}`
                            : `/watch/${entry.mediaId}`;
                        const timeLabel = new Date(entry.at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit'
                        });
                        return (
                          <Link
                            key={entry.id}
                            href={href}
                            className="flex items-center justify-between gap-3 p-3 transition-colors hover:bg-raised/70"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="h-12 w-9 shrink-0 overflow-hidden rounded-lg border border-line/20 bg-card">
                                <CoverImage
                                  src={entry.cover}
                                  animeId={entry.mediaId}
                                  mediaType={entry.mediaType}
                                  preferHighRes={false}
                                  alt={entry.title}
                                  fallbackTitle={entry.title}
                                  className="h-full w-full object-cover"
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-text">
                                  {entry.title}
                                </p>
                                <p className="mt-0.5 text-xs font-medium text-muted">
                                  {entry.mediaType === 'manga' ? tAl('mangaTab') : tAl('animeTab')} · {entry.progressLabel}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted">
                              {timeLabel}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'collections' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 rounded-2xl border border-line/20 bg-surface/75 p-4 sm:flex-row sm:items-center sm:justify-between">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const created = createCollection(newCollectionName);
                if (created) {
                  setActiveCollectionId(created.id);
                  setNewCollectionName('');
                }
              }}
              className="flex flex-1 items-center gap-2 sm:max-w-sm"
            >
              <input
                type="text"
                value={newCollectionName}
                onChange={(e) => setNewCollectionName(e.target.value)}
                placeholder={t('newCollectionPlaceholder')}
                maxLength={48}
                className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-line/25 bg-raised px-3 text-xs font-medium text-text placeholder:text-muted outline-none focus-visible:border-accent-hi"
              />
              <button
                type="submit"
                disabled={!newCollectionName.trim()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-accent px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-hi disabled:opacity-45"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('createCollection')}</span>
              </button>
            </form>

            {activeCollection && (
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const tokenStr = encodeCollectionShare(activeCollection);
                      const shareUrl = `${window.location.origin}${window.location.pathname}?importCol=${tokenStr}`;
                      await navigator.clipboard.writeText(shareUrl);
                      setShareCopied(true);
                      window.setTimeout(() => setShareCopied(false), 2200);
                    } catch {
                      /* ignore */
                    }
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line/20 bg-raised px-3 text-xs font-semibold text-text transition-colors hover:border-accent-hi hover:bg-card"
                >
                  {shareCopied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Share2 className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                  )}
                  <span>{shareCopied ? t('shareCollectionCopied') : t('shareCollection')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteCollection(activeCollection.id)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-red-500/10 px-3 text-xs font-semibold text-red-400 transition-colors hover:bg-red-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('deleteCollection')}</span>
                </button>
              </div>
            )}
          </div>

          {!collections.length ? (
            <div className="py-16 text-center text-sm text-muted">
              <p>{t('collectionsEmpty')}</p>
            </div>
          ) : (
            <>
              <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
                {collections.map((col) => {
                  const active = activeCollection?.id === col.id;
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => setActiveCollectionId(col.id)}
                      className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-accent-hi bg-accent text-white'
                          : 'border-line/20 bg-surface text-text hover:bg-raised'
                      }`}
                    >
                      <span>{col.name}</span>
                      <span className="font-mono text-[11px] tabular-nums opacity-80">
                        · {col.items.length}
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeCollection && !filteredCollectionItems.length ? (
                <div className="py-12 text-center text-sm text-muted">
                  <p>{t('collectionItemsEmpty')}</p>
                </div>
              ) : (
                <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                  {filteredCollectionItems.map((item) => {
                    const noteKey = `${item.mediaType}:${item.id}`;
                    const savedNote = personalNotes[noteKey] || '';
                    const isEditingNote = editingNoteKey === noteKey;
                    const href = item.mediaType === 'manga' ? `/manga/${item.id}` : `/anime/${item.id}`;
                    return (
                      <div key={`${item.mediaType}:${item.id}`} className="group relative flex min-w-0 flex-col gap-1.5">
                        <Link
                          href={href}
                          data-nav-card="true"
                          className="flex min-w-0 flex-col gap-1.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                        >
                          <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card transition-transform duration-300 group-hover:-translate-y-1">
                            <CoverImage
                              src={item.cover}
                              animeId={item.id}
                              mediaType={item.mediaType}
                              alt={item.title}
                              fallbackTitle={item.title}
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                          </div>
                          <span className="clamp-2 text-sm font-medium leading-snug text-text">{item.title}</span>
                        </Link>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-medium uppercase text-muted">
                            {item.mediaType === 'manga' ? tAl('mangaTab') : tAl('animeTab')}
                          </span>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              if (isEditingNote) {
                                savePersonalNote(item.mediaType, item.id, editingNoteText);
                                setEditingNoteKey(null);
                              } else {
                                setEditingNoteKey(noteKey);
                                setEditingNoteText(savedNote);
                              }
                            }}
                            aria-label={t('personalNote')}
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                              savedNote ? 'text-accent-hi hover:bg-accent/15' : 'text-muted hover:bg-raised hover:text-text'
                            }`}
                          >
                            <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        {isEditingNote ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              savePersonalNote(item.mediaType, item.id, editingNoteText);
                              setEditingNoteKey(null);
                            }}
                          >
                            <input
                              type="text"
                              autoFocus
                              value={editingNoteText}
                              onChange={(e) => setEditingNoteText(e.target.value)}
                              onBlur={() => {
                                savePersonalNote(item.mediaType, item.id, editingNoteText);
                                setEditingNoteKey(null);
                              }}
                              placeholder={t('notePlaceholder')}
                              maxLength={280}
                              className="min-h-[30px] w-full rounded-lg border border-line/25 bg-surface px-2 text-[11px] text-text outline-none focus-visible:border-accent-hi"
                            />
                          </form>
                        ) : (
                          savedNote && (
                            <p className="line-clamp-2 text-[11px] leading-snug text-muted" title={savedNote}>
                              {savedNote}
                            </p>
                          )
                        )}
                        {activeCollection && (
                          <button
                            type="button"
                            onClick={() =>
                              toggleCollectionItem(activeCollection.id, {
                                id: item.id,
                                mediaType: item.mediaType,
                                title: item.title,
                                cover: item.cover
                              })
                            }
                            aria-label={t('remove', { title: item.title })}
                            className="absolute end-2 top-2 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white backdrop-blur transition-colors hover:bg-red-500"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'offline' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/20 bg-surface/70 px-4 py-3 text-xs">
            <div className="flex items-center gap-2 font-semibold text-text">
              <HardDriveDownload className="h-4 w-4 text-accent-hi" aria-hidden="true" />
              <span>
                {tOff('storageUsed', {
                  size: formatBytes(offlineTotalBytes),
                  count: offlineItems.length + offlineMangaItems.length
                })}
              </span>
            </div>
          </div>

          {!offlineItems.length && !offlineMangaItems.length ? (
            <div className="py-16 text-center text-muted">
              <p className="mx-auto mb-4 max-w-md text-sm">{tOff('emptyVault')}</p>
              <Link
                href="/browse"
                className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 py-2.5 font-semibold text-white transition-colors hover:bg-accent-hi"
              >
                {tNav('browse')}
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {offlineItems.length > 0 && (
                <div className="divide-y divide-line/15 overflow-hidden rounded-2xl border border-line/20 bg-surface/80">
                  {offlineItems.map((item) => (
                    <div key={item.key} className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        <Link
                          href={`/watch/${item.animeId}?ep=${item.ep}`}
                          className="h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-line/20 bg-card"
                        >
                          <CoverImage src={item.cover} animeId={item.animeId} mediaType="anime" preferHighRes={false} alt={item.animeTitle} fallbackTitle={item.animeTitle} className="h-full w-full object-cover" />
                        </Link>
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/watch/${item.animeId}?ep=${item.ep}`}
                            className="block truncate text-sm font-semibold text-text hover:text-accent-hi"
                          >
                            {item.animeTitle}
                          </Link>
                          <p className="mt-0.5 truncate text-xs font-medium text-muted">
                            EP {String(item.ep).padStart(2, '0')}
                            {item.epTitle ? ` · ${item.epTitle}` : ''}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-medium tabular-nums text-muted">
                            <span>{formatBytes(item.sizeBytes)}</span>
                            {item.kind === 'subtitles-only' && (
                              <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-400">
                                {tOff('subsOnlyTag')}
                              </span>
                            )}
                            {item.subtitleCount > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <Captions className="h-3 w-3 text-accent-hi" aria-hidden="true" />
                                {item.subtitleCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/watch/${item.animeId}?ep=${item.ep}`}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                          <span>{tOff('watchOffline')}</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => exportOfflineEpisodeToDevice(item.animeId, item.ep)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-raised px-3 text-xs font-semibold text-text transition-colors hover:bg-card"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{tOff('exportFile')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteOfflineEpisode(item.animeId, item.ep)}
                          aria-label={tOff('deleteOffline')}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-red-500/10 px-3 text-xs font-semibold text-red-400 transition-colors hover:bg-red-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {groupedOfflineManga.length > 0 && (
                <div className="space-y-3">
                  {groupedOfflineManga.map((group) => {
                    const isSingle = group.chapters.length === 1;
                    const isExpanded = isSingle || Boolean(expandedOfflineManga[group.mangaId]);
                    const primaryChapter = group.chapters[0];
                    return (
                      <div
                        key={`offline-manga-${group.mangaId}`}
                        className="overflow-hidden rounded-2xl border border-line/20 bg-surface/80"
                      >
                        <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-center gap-3">
                            <Link
                              href={`/manga/${group.mangaId}?ch=${encodeURIComponent(primaryChapter.chapterId)}`}
                              className="h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-line/20 bg-card"
                            >
                              <CoverImage
                                src={group.cover}
                                animeId={group.mangaId}
                                mediaType="manga"
                                preferHighRes={false}
                                alt={group.mangaTitle}
                                fallbackTitle={group.mangaTitle}
                                className="h-full w-full object-cover"
                              />
                            </Link>
                            <div className="min-w-0 flex-1">
                              <Link
                                href={`/manga/${group.mangaId}`}
                                className="block truncate text-sm font-semibold text-text hover:text-accent-hi"
                              >
                                {group.mangaTitle}
                              </Link>
                              <p className="mt-0.5 truncate text-xs font-medium text-muted">
                                {isSingle ? (
                                  <>
                                    {tAl('readChProgress', { ch: primaryChapter.chapterNum })}
                                    {primaryChapter.chapterTitle ? ` · ${primaryChapter.chapterTitle}` : ''}
                                  </>
                                ) : (
                                  tOff('chaptersSavedCount', { count: group.chapters.length })
                                )}
                              </p>
                              <p className="mt-1 text-[11px] font-medium tabular-nums text-muted">
                                {formatBytes(group.totalBytes)}
                                {isSingle ? ` · ${tManga('pagesCount', { n: primaryChapter.pageCount })}` : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/manga/${group.mangaId}?ch=${encodeURIComponent(primaryChapter.chapterId)}`}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
                            >
                              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{tOff('readOffline')}</span>
                            </Link>

                            {!isSingle && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedOfflineManga((prev) => ({
                                    ...prev,
                                    [group.mangaId]: !prev[group.mangaId]
                                  }))
                                }
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-line/20 bg-raised px-3 text-xs font-semibold text-text transition-colors hover:bg-card"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>{tManga('chaptersList')}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                isSingle
                                  ? deleteOfflineMangaChapter(group.mangaId, primaryChapter.chapterId)
                                  : deleteOfflineMangaSeries(group.mangaId)
                              }
                              aria-label={isSingle ? tOff('deleteOffline') : tOff('deleteAllSeries')}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-red-500/10 px-3 text-xs font-semibold text-red-400 transition-colors hover:bg-red-500/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              {!isSingle && <span>{tOff('deleteAllSeries')}</span>}
                            </button>
                          </div>
                        </div>

                        {!isSingle && isExpanded && (
                          <div className="divide-y divide-line/10 border-t border-line/15 bg-raised/35">
                            {group.chapters.map((m) => (
                              <div
                                key={m.key}
                                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-semibold text-text">
                                    {tAl('readChProgress', { ch: m.chapterNum })}
                                    {m.chapterTitle ? ` · ${m.chapterTitle}` : ''}
                                  </p>
                                  <p className="mt-0.5 text-[11px] font-medium tabular-nums text-muted">
                                    {formatBytes(m.sizeBytes)} · {tManga('pagesCount', { n: m.pageCount })}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Link
                                    href={`/manga/${m.mangaId}?ch=${encodeURIComponent(m.chapterId)}`}
                                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-accent/90 px-3 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
                                  >
                                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{tOff('readOffline')}</span>
                                  </Link>
                                  <button
                                    type="button"
                                    onClick={() => deleteOfflineMangaChapter(m.mangaId, m.chapterId)}
                                    aria-label={tOff('deleteOffline')}
                                    className="inline-flex min-h-[34px] items-center rounded-lg bg-red-500/10 px-2.5 text-xs font-semibold text-red-400 transition-colors hover:bg-red-500/20"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'external' && mediaMode === 'anime' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-line/15 bg-surface/75 p-1">
              {(['all', 'mal', 'kitsu', 'simkl'] as const).map((prov) => (
                <button
                  key={prov}
                  type="button"
                  onClick={() => setExternalFilter(prov)}
                  className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-bold uppercase transition-colors ${
                    externalFilter === prov ? 'bg-accent text-white' : 'text-muted hover:text-text'
                  }`}
                >
                  {prov === 'all' ? t('allProviders') : prov.toUpperCase()}
                </button>
              ))}
            </div>
            <Link
              href="/settings"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line/20 bg-surface px-3.5 text-xs font-semibold text-text hover:bg-raised"
            >
              <RefreshCw className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
              <span>{tSet('manageTrackers')}</span>
            </Link>
          </div>

          {!filteredExternalEntries.length ? (
            <div className="py-12 text-center text-sm text-muted">{t('externalEmpty')}</div>
          ) : (
            <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {filteredExternalEntries.map((entry) => {
                const href = entry.anilistId
                  ? `/anime/${entry.anilistId}`
                  : `/search?q=${encodeURIComponent(entry.title)}`;
                return (
                  <Link
                    key={`${entry.provider}:${entry.externalId}`}
                    href={href}
                    data-nav-card="true"
                    className="group flex min-w-0 flex-col gap-1.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                  >
                    <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card transition-transform duration-300 group-hover:-translate-y-1">
                      <CoverImage
                        src={entry.cover}
                        animeId={entry.anilistId ?? undefined}
                        mediaType="anime"
                        alt={entry.title}
                        fallbackTitle={entry.title}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <span className="absolute start-2 top-2 rounded-md bg-black/80 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-accent-hi backdrop-blur">
                        {entry.provider} · EP {entry.progress}
                        {entry.totalEpisodes ? `/${entry.totalEpisodes}` : ''}
                      </span>
                      {entry.score > 0 && (
                        <span className="absolute end-2 top-2 inline-flex items-center gap-0.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-amber-300 backdrop-blur">
                          <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                          {entry.score}
                        </span>
                      )}
                    </div>
                    <span className="clamp-2 text-sm font-medium leading-snug text-text">{entry.title}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab !== 'saved' && tab !== 'history' && tab !== 'diary' && tab !== 'collections' && tab !== 'offline' && tab !== 'external' && (
        anilistLoading && activeStatusEntries.length === 0 ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="aspect-[2/3] skeleton" />
            ))}
          </div>
        ) : activeStatusEntries.length === 0 ? (
          <div className="py-16 text-center text-muted">
            <p className="mb-4">
              {mediaMode === 'manga' ? tAl('emptyMangaStatus') : tAl('emptyStatus')}
            </p>
            <Link
              href={mediaMode === 'manga' ? '/manga' : '/browse'}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-accent px-5 py-2.5 font-semibold text-white transition-colors hover:bg-accent-hi"
            >
              {mediaMode === 'manga' ? tNav('manga') : tNav('browse')}
            </Link>
          </div>
        ) : (
          <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {activeStatusEntries.map((entry) => {
              const isManga = mediaMode === 'manga';
              const favActive = isManga ? isMangaFav(entry.mediaId) : isFav(entry.mediaId);
              const nextEp =
                entry.episodes && entry.progress >= entry.episodes
                  ? entry.episodes
                  : Math.max(1, entry.progress + 1);
              const cardHref = isManga ? `/manga/${entry.mediaId}` : `/anime/${entry.mediaId}`;
              const badgeText = isManga
                ? `${tAl('readChProgress', { ch: entry.progress })}${entry.chapters ? ` / ${entry.chapters}` : ''}`
                : `EP ${entry.progress}${entry.episodes ? ` / ${entry.episodes}` : ''}`;

              return (
                <div key={entry.mediaId} className="group relative flex min-w-0 flex-col gap-1.5">
                  <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-line/20 bg-card transition-transform duration-300 group-hover:-translate-y-1">
                    <Link
                      href={cardHref}
                      data-nav-card="true"
                      className="block h-full w-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                    >
                      <CoverImage
                        src={entry.cover}
                        animeId={entry.mediaId}
                        mediaType={isManga ? 'manga' : 'anime'}
                        isAdult={Boolean(entry.isAdult)}
                        alt={entry.title}
                        fallbackTitle={entry.title}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    </Link>
                    <span className="pointer-events-none absolute start-2 top-2 rounded-md bg-black/75 px-2 py-0.5 text-[11px] font-bold tabular-nums text-white backdrop-blur">
                      {badgeText}
                    </span>
                    {entry.score > 0 && (
                      <span className="pointer-events-none absolute end-2 top-2 inline-flex items-center gap-0.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-amber-300 backdrop-blur">
                        <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                        {entry.score}
                      </span>
                    )}

                    {/* Watch Next EP / Open Manga button */}
                    <Link
                      href={isManga ? `/manga/${entry.mediaId}` : `/watch/${entry.mediaId}?ep=${nextEp}`}
                      aria-label={isManga ? entry.title : `${tTabs('resumeEp', { ep: nextEp })} · ${entry.title}`}
                      className="absolute bottom-2 end-2 z-10 grid h-9 w-9 place-items-center rounded-full bg-accent text-white shadow transition-colors hover:bg-accent-hi"
                    >
                      {isManga ? (
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      )}
                    </Link>

                    {/* Two-way Favorite toggle button */}
                    <button
                      type="button"
                      onClick={() =>
                        isManga
                          ? toggleMangaFav({ id: entry.mediaId, title: entry.title, cover: entry.cover })
                          : toggleFav({ id: entry.mediaId, title: entry.title, cover: entry.cover })
                      }
                      aria-label={favActive ? t('favorited') : t('favorite')}
                      className={`absolute bottom-2 start-2 z-10 grid h-9 w-9 place-items-center rounded-full backdrop-blur transition-colors ${
                        favActive
                          ? 'bg-rose-500 text-white'
                          : 'bg-black/70 text-white hover:bg-rose-500'
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${favActive ? 'fill-current' : ''}`} aria-hidden="true" />
                    </button>
                  </div>

                  <Link
                    href={cardHref}
                    className="clamp-2 text-sm font-medium leading-snug text-text hover:text-accent-hi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-hi"
                  >
                    {entry.title}
                  </Link>
                </div>
              );
            })}
          </div>
        )
      )}

      <CollageMaker
        open={collageOpen}
        onClose={() => setCollageOpen(false)}
        candidates={toolCandidates}
      />

      <AnimeComparator
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        candidates={toolCandidates}
      />
    </div>
  );
}