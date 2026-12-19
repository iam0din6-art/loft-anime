'use client';

const DB_NAME = 'loft_offline_manga_v1';
const DB_VERSION = 1;
const STORE_NAME = 'chapters';

export interface OfflineMangaChapterRecord {
  key: string; // `${mangaId}:${chapterId}`
  mangaId: number;
  chapterId: string;
  mangaTitle: string;
  chapterNum: string;
  chapterTitle: string | null;
  cover: string;
  lang: string;
  pages: Blob[];
  pageCount: number;
  sizeBytes: number;
  downloadedAt: number;
}

export type OfflineMangaChapterSummary = Omit<OfflineMangaChapterRecord, 'pages'>;

export function offlineMangaKey(mangaId: number, chapterId: string): string {
  return `${mangaId}:${chapterId}`;
}

function notifyMangaOfflineChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('loft:offline-manga-updated'));
    window.dispatchEvent(new CustomEvent('loft:offline-updated'));
  }
}

function openMangaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        store.createIndex('byManga', 'mangaId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open Manga IndexedDB'));
  });
}

export async function saveOfflineMangaChapter(record: OfflineMangaChapterRecord): Promise<void> {
  const db = await openMangaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB put failed'));
  });
  db.close();
  notifyMangaOfflineChanged();
}

export async function getOfflineMangaChapter(
  mangaId: number,
  chapterId: string
): Promise<OfflineMangaChapterRecord | null> {
  try {
    const db = await openMangaDb();
    const rec = await new Promise<OfflineMangaChapterRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(offlineMangaKey(mangaId, chapterId));
      req.onsuccess = () => resolve((req.result as OfflineMangaChapterRecord) || null);
      req.onerror = () => reject(req.error || new Error('IndexedDB get failed'));
    });
    db.close();
    return rec;
  } catch {
    return null;
  }
}

export async function listOfflineMangaChapters(): Promise<OfflineMangaChapterSummary[]> {
  try {
    const db = await openMangaDb();
    const all = await new Promise<OfflineMangaChapterRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OfflineMangaChapterRecord[]) || []);
      req.onerror = () => reject(req.error || new Error('IndexedDB getAll failed'));
    });
    db.close();
    return all
      .map((rec) => ({
        key: rec.key,
        mangaId: rec.mangaId,
        chapterId: rec.chapterId,
        mangaTitle: rec.mangaTitle,
        chapterNum: rec.chapterNum,
        chapterTitle: rec.chapterTitle,
        cover: rec.cover,
        lang: rec.lang,
        pageCount: rec.pageCount,
        sizeBytes: rec.sizeBytes,
        downloadedAt: rec.downloadedAt
      }))
      .sort((a, b) => b.downloadedAt - a.downloadedAt);
  } catch {
    return [];
  }
}

export async function listOfflineMangaChaptersForSeries(mangaId: number): Promise<OfflineMangaChapterSummary[]> {
  const all = await listOfflineMangaChapters();
  return all.filter((x) => x.mangaId === mangaId);
}

export async function deleteOfflineMangaChapter(mangaId: number, chapterId: string): Promise<void> {
  const db = await openMangaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(offlineMangaKey(mangaId, chapterId));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB delete failed'));
  });
  db.close();
  notifyMangaOfflineChanged();
}

export async function deleteOfflineMangaSeries(mangaId: number): Promise<void> {
  const db = await openMangaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const index = store.index('byManga');
    const req = index.getAllKeys(mangaId);
    req.onsuccess = () => {
      const keys = req.result || [];
      for (const key of keys) {
        store.delete(key);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB series delete failed'));
  });
  db.close();
  notifyMangaOfflineChanged();
}

export function createOfflineMangaPageUrls(record: OfflineMangaChapterRecord): {
  urls: string[];
  revoke: () => void;
} {
  const urls = (record.pages || []).map((blob) => URL.createObjectURL(blob));
  return {
    urls,
    revoke: () => {
      for (const u of urls) {
        try {
          URL.revokeObjectURL(u);
        } catch {
          /* ignore */
        }
      }
    }
  };
}

export async function downloadMangaChapterOffline(options: {
  mangaId: number;
  chapterId: string;
  mangaTitle: string;
  chapterNum: string;
  chapterTitle: string | null;
  cover: string;
  lang: string;
  isAdult?: boolean;
  signal?: AbortSignal;
  onProgress?: (percent: number, done: number, total: number) => void;
}): Promise<OfflineMangaChapterRecord> {
  const {
    mangaId,
    chapterId,
    mangaTitle,
    chapterNum,
    chapterTitle,
    cover,
    lang,
    isAdult = false,
    signal,
    onProgress
  } = options;

  onProgress?.(2, 0, 0);
  const res = await fetch(
    `/api/v1/manga/chapter/${encodeURIComponent(chapterId)}?anilistId=${mangaId}${isAdult ? '&adult=1' : ''}`,
    { signal }
  );
  if (!res.ok) throw new Error('CHAPTER_FETCH_FAILED');
  const data = (await res.json()) as { pages?: string[]; dataSaverPages?: string[] };
  const pageUrls = (data.pages && data.pages.length ? data.pages : data.dataSaverPages) || [];
  if (!pageUrls.length) throw new Error('NO_PAGES');

  const blobs: Blob[] = new Array(pageUrls.length);
  let totalBytes = 0;
  let completed = 0;
  let cursor = 0;
  const CONCURRENCY = 4;

  async function worker() {
    while (cursor < pageUrls.length) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const idx = cursor++;
      const url = pageUrls[idx];
      const imgRes = await fetch(url, { signal });
      if (!imgRes.ok) throw new Error(`PAGE_HTTP_${imgRes.status}`);
      const blob = await imgRes.blob();
      blobs[idx] = blob;
      totalBytes += blob.size;
      completed += 1;
      onProgress?.(Math.round((completed / pageUrls.length) * 95), completed, pageUrls.length);
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, pageUrls.length) }, () => worker()));

  const record: OfflineMangaChapterRecord = {
    key: offlineMangaKey(mangaId, chapterId),
    mangaId,
    chapterId,
    mangaTitle,
    chapterNum,
    chapterTitle,
    cover,
    lang,
    pages: blobs,
    pageCount: blobs.length,
    sizeBytes: totalBytes,
    downloadedAt: Date.now()
  };

  await saveOfflineMangaChapter(record);
  onProgress?.(100, blobs.length, blobs.length);
  return record;
}
