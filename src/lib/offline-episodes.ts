'use client';

import type { HlsSubtitleTrack } from '@/components/hls-player';

const DB_NAME = 'loft_offline_v1';
const DB_VERSION = 1;
const STORE_NAME = 'episodes';

export interface OfflineSubtitleBlob {
  label: string;
  lang: string;
  vttText: string;
}

export interface OfflineSegmentChunk {
  token: string;
  blob: Blob;
}

export interface OfflineEpisodeRecord {
  key: string; // `${animeId}:${ep}`
  animeId: number;
  ep: number;
  animeTitle: string;
  epTitle: string | null;
  cover: string;
  kind: 'hls-bundle' | 'direct-video' | 'subtitles-only';
  mimeType: string;
  videoBlob?: Blob;
  manifestText?: string;
  segments?: OfflineSegmentChunk[];
  subtitles: OfflineSubtitleBlob[];
  sourceUrl?: string;
  sizeBytes: number;
  downloadedAt: number;
}

export type OfflineEpisodeSummary = Omit<OfflineEpisodeRecord, 'videoBlob' | 'segments' | 'manifestText'> & {
  hasVideo: boolean;
  subtitleCount: number;
};

export interface OfflineDownloadProgress {
  phase: 'resolving' | 'manifest' | 'segments' | 'video' | 'subtitles' | 'saving';
  percent: number;
  completedSegments: number;
  totalSegments: number;
  receivedBytes: number;
}

export interface OfflinePlayableSource {
  playUrl: string | null;
  isHls: boolean;
  tracks: HlsSubtitleTrack[];
  revoke: () => void;
}

export function offlineKey(animeId: number, ep: number): string {
  return `${animeId}:${ep}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb >= 10) return `${mb.toFixed(0)} MB`;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function notifyOfflineChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('loft:offline-updated'));
  }
}

function openOfflineDb(): Promise<IDBDatabase> {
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
        store.createIndex('byAnime', 'animeId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function saveOfflineEpisode(record: OfflineEpisodeRecord): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB put failed'));
  });
  db.close();
  notifyOfflineChanged();
}

export async function getOfflineEpisode(animeId: number, ep: number): Promise<OfflineEpisodeRecord | null> {
  try {
    const db = await openOfflineDb();
    const record = await new Promise<OfflineEpisodeRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(offlineKey(animeId, ep));
      req.onsuccess = () => resolve((req.result as OfflineEpisodeRecord) || null);
      req.onerror = () => reject(req.error || new Error('IndexedDB get failed'));
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

export async function listOfflineEpisodes(): Promise<OfflineEpisodeSummary[]> {
  try {
    const db = await openOfflineDb();
    const all = await new Promise<OfflineEpisodeRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OfflineEpisodeRecord[]) || []);
      req.onerror = () => reject(req.error || new Error('IndexedDB getAll failed'));
    });
    db.close();
    return all
      .map((rec) => ({
        key: rec.key,
        animeId: rec.animeId,
        ep: rec.ep,
        animeTitle: rec.animeTitle,
        epTitle: rec.epTitle,
        cover: rec.cover,
        kind: rec.kind,
        mimeType: rec.mimeType,
        subtitles: rec.subtitles,
        sourceUrl: rec.sourceUrl,
        sizeBytes: rec.sizeBytes,
        downloadedAt: rec.downloadedAt,
        hasVideo: rec.kind !== 'subtitles-only',
        subtitleCount: rec.subtitles?.length || 0
      }))
      .sort((a, b) => b.downloadedAt - a.downloadedAt);
  } catch {
    return [];
  }
}

export async function listOfflineEpisodesForAnime(animeId: number): Promise<OfflineEpisodeSummary[]> {
  const all = await listOfflineEpisodes();
  return all.filter((item) => item.animeId === animeId).sort((a, b) => a.ep - b.ep);
}

export async function deleteOfflineEpisode(animeId: number, ep: number): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(offlineKey(animeId, ep));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB delete failed'));
  });
  db.close();
  notifyOfflineChanged();
}

export async function getOfflineStorageStats(): Promise<{ totalBytes: number; count: number; quotaBytes: number | null }> {
  const list = await listOfflineEpisodes();
  const totalBytes = list.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
  let quotaBytes: number | null = null;
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      if (typeof est.quota === 'number') quotaBytes = est.quota;
    }
  } catch {
    // ignore
  }
  return { totalBytes, count: list.length, quotaBytes };
}

export function createOfflinePlayableSource(record: OfflineEpisodeRecord): OfflinePlayableSource {
  const urlsToRevoke: string[] = [];

  const subtitleTracks: HlsSubtitleTrack[] = (record.subtitles || []).map((sub) => {
    const vttBlob = new Blob([sub.vttText], { type: 'text/vtt;charset=utf-8' });
    const url = URL.createObjectURL(vttBlob);
    urlsToRevoke.push(url);
    return { url, label: sub.label, lang: sub.lang, kind: 'subtitles' };
  });

  if (record.kind === 'direct-video' && record.videoBlob) {
    const playUrl = URL.createObjectURL(record.videoBlob);
    urlsToRevoke.push(playUrl);
    return {
      playUrl,
      isHls: false,
      tracks: subtitleTracks,
      revoke: () => urlsToRevoke.forEach((u) => URL.revokeObjectURL(u))
    };
  }

  if (record.kind === 'hls-bundle' && record.manifestText && record.segments?.length) {
    let manifest = record.manifestText;
    for (const seg of record.segments) {
      const segUrl = URL.createObjectURL(seg.blob);
      urlsToRevoke.push(segUrl);
      manifest = manifest.split(seg.token).join(segUrl);
    }
    const m3u8Blob = new Blob([manifest], { type: 'application/vnd.apple.mpegurl' });
    const playUrl = URL.createObjectURL(m3u8Blob);
    urlsToRevoke.push(playUrl);
    return {
      playUrl,
      isHls: true,
      tracks: subtitleTracks,
      revoke: () => urlsToRevoke.forEach((u) => URL.revokeObjectURL(u))
    };
  }

  return {
    playUrl: null,
    isHls: false,
    tracks: subtitleTracks,
    revoke: () => urlsToRevoke.forEach((u) => URL.revokeObjectURL(u))
  };
}

export async function exportOfflineEpisodeToDevice(animeId: number, ep: number): Promise<boolean> {
  const rec = await getOfflineEpisode(animeId, ep);
  if (!rec) return false;

  let exportBlob: Blob | null = null;
  let ext = 'mp4';

  if (rec.kind === 'direct-video' && rec.videoBlob) {
    exportBlob = rec.videoBlob;
    ext = rec.mimeType.includes('webm') ? 'webm' : 'mp4';
  } else if (rec.kind === 'hls-bundle' && rec.segments?.length) {
    // Only concatenate media segments (exclude key blobs)
    const videoParts = rec.segments
      .filter((s) => s.token.startsWith('__SEG_'))
      .map((s) => s.blob);
    exportBlob = new Blob(videoParts, { type: 'video/mp2t' });
    ext = 'ts';
  } else if (rec.subtitles?.length) {
    exportBlob = new Blob([rec.subtitles[0].vttText], { type: 'text/vtt;charset=utf-8' });
    ext = 'vtt';
  }

  if (!exportBlob) return false;

  const safeTitle = rec.animeTitle
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 48) || `Anime_${rec.animeId}`;
  const url = URL.createObjectURL(exportBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeTitle}_EP${String(rec.ep).padStart(2, '0')}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return true;
}

async function fetchMediaResilient(
  targetUrl: string,
  signal?: AbortSignal,
  referer?: string
): Promise<Response> {
  const attempts = 2;
  let lastErr: unknown;

  for (let i = 0; i < attempts; i++) {
    try {
      if (targetUrl.startsWith('/')) {
        const sameOrigin = await fetch(targetUrl, { signal });
        if (!sameOrigin.ok) throw new Error(`HTTP ${sameOrigin.status}`);
        return sameOrigin;
      }
      try {
        const direct = await fetch(targetUrl, { signal, mode: 'cors' });
        if (direct.ok) return direct;
      } catch {
        // CORS or network hiccup -> fall back to proxy
      }
      const proxyParams = new URLSearchParams({ url: targetUrl });
      if (referer) proxyParams.set('referer', referer);
      const proxied = await fetch(`/api/v1/offline-media?${proxyParams.toString()}`, { signal });
      if (!proxied.ok) {
        throw new Error(`HTTP ${proxied.status}`);
      }
      return proxied;
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
      lastErr = err;
      if (i + 1 < attempts) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('DOWNLOAD_FETCH_FAILED');
}

function resolveUri(baseUrl: string, relOrAbs: string): string {
  const cleanRel = relOrAbs.trim();
  try {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://loft-anime.iam0din6.workers.dev';
    const fullBase = baseUrl.startsWith('/') ? `${origin}${baseUrl}` : baseUrl;
    const resolved = new URL(cleanRel, fullBase);
    if (baseUrl.startsWith('/') && resolved.origin === origin) {
      return `${resolved.pathname}${resolved.search}`;
    }
    return resolved.toString();
  } catch {
    return cleanRel;
  }
}

function pickBestVariantFromMaster(masterText: string, baseUrl: string): string | null {
  const lines = masterText.split(/\r?\n/);
  let bestBandwidth = -1;
  let bestUrl: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith('#EXT-X-STREAM-INF')) continue;
    const bwMatch = line.match(/BANDWIDTH=(\d+)/i);
    const resMatch = line.match(/RESOLUTION=\d+x(\d+)/i);
    const score = (resMatch ? Number(resMatch[1]) * 10000 : 0) + (bwMatch ? Number(bwMatch[1]) : 0);

    for (let j = i + 1; j < lines.length; j++) {
      const next = lines[j].trim();
      if (!next || next.startsWith('#')) continue;
      if (score >= bestBandwidth) {
        bestBandwidth = score;
        bestUrl = resolveUri(baseUrl, next);
      }
      break;
    }
  }
  return bestUrl;
}

export async function downloadSubtitlesBundle(
  tracks: HlsSubtitleTrack[],
  signal?: AbortSignal
): Promise<OfflineSubtitleBlob[]> {
  const saved: OfflineSubtitleBlob[] = [];
  for (const tr of tracks.slice(0, 8)) {
    try {
      const res = await fetchMediaResilient(tr.url, signal);
      const text = await res.text();
      if (text && text.trim().length > 10) {
        saved.push({
          label: tr.label,
          lang: tr.lang || 'und',
          vttText: text.startsWith('WEBVTT') ? text : `WEBVTT\n\n${text}`
        });
      }
    } catch {
      // skip unavailable subtitle track
    }
  }
  return saved;
}

export async function downloadEpisodeMedia(options: {
  animeId: number;
  ep: number;
  animeTitle: string;
  epTitle: string | null;
  cover: string;
  streamUrl?: string | null;
  subtitleTracks?: HlsSubtitleTrack[];
  signal?: AbortSignal;
  onProgress?: (p: OfflineDownloadProgress) => void;
}): Promise<OfflineEpisodeRecord> {
  const {
    animeId,
    ep,
    animeTitle,
    epTitle,
    cover,
    streamUrl,
    subtitleTracks = [],
    signal,
    onProgress
  } = options;

  let totalBytes = 0;

  onProgress?.({
    phase: 'subtitles',
    percent: 4,
    completedSegments: 0,
    totalSegments: 0,
    receivedBytes: 0
  });
  const savedSubs = await downloadSubtitlesBundle(subtitleTracks, signal);
  for (const s of savedSubs) totalBytes += s.vttText.length;

  const cleanUrl = (streamUrl || '').trim();
  if (!cleanUrl) {
    if (savedSubs.length === 0) {
      throw new Error('NO_STREAM_OR_SUBS');
    }
    const rec: OfflineEpisodeRecord = {
      key: offlineKey(animeId, ep),
      animeId,
      ep,
      animeTitle,
      epTitle,
      cover,
      kind: 'subtitles-only',
      mimeType: 'text/vtt',
      subtitles: savedSubs,
      sizeBytes: totalBytes,
      downloadedAt: Date.now()
    };
    onProgress?.({ phase: 'saving', percent: 95, completedSegments: 0, totalSegments: 0, receivedBytes: totalBytes });
    await saveOfflineEpisode(rec);
    onProgress?.({ phase: 'saving', percent: 100, completedSegments: 0, totalSegments: 0, receivedBytes: totalBytes });
    return rec;
  }

  let decodedForExt = cleanUrl;
  try {
    decodedForExt = decodeURIComponent(cleanUrl);
  } catch {
    decodedForExt = cleanUrl;
  }
  const isExplicitMp4 = /(?:\?|&)ext=mp4(?:&|$)|\.mp4(\?|$|&)/i.test(decodedForExt);
  const isM3u8 = !isExplicitMp4 && (/\.m3u8(\?|$|&)/i.test(decodedForExt) || decodedForExt.includes('stream-proxy'));
  if (!isM3u8) {
    onProgress?.({
      phase: 'video',
      percent: 10,
      completedSegments: 0,
      totalSegments: 1,
      receivedBytes: totalBytes
    });
    const res = await fetchMediaResilient(cleanUrl, signal);
    const mime = res.headers.get('content-type') || 'video/mp4';
    const expectedLen = Number(res.headers.get('content-length') || 0);
    const reader = res.body?.getReader();

    let videoBlob: Blob;
    if (reader) {
      const parts: Uint8Array[] = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          parts.push(value);
          received += value.byteLength;
          const pct = expectedLen > 0 ? Math.min(92, Math.round((received / expectedLen) * 85) + 10) : 50;
          onProgress?.({
            phase: 'video',
            percent: pct,
            completedSegments: 0,
            totalSegments: 1,
            receivedBytes: totalBytes + received
          });
        }
      }
      videoBlob = new Blob(parts.map((p) => p.slice().buffer), { type: mime });
      totalBytes += received;
    } else {
      videoBlob = await res.blob();
      totalBytes += videoBlob.size;
    }

    const rec: OfflineEpisodeRecord = {
      key: offlineKey(animeId, ep),
      animeId,
      ep,
      animeTitle,
      epTitle,
      cover,
      kind: 'direct-video',
      mimeType: videoBlob.type || 'video/mp4',
      videoBlob,
      subtitles: savedSubs,
      sourceUrl: cleanUrl,
      sizeBytes: totalBytes,
      downloadedAt: Date.now()
    };
    onProgress?.({ phase: 'saving', percent: 96, completedSegments: 1, totalSegments: 1, receivedBytes: totalBytes });
    await saveOfflineEpisode(rec);
    onProgress?.({ phase: 'saving', percent: 100, completedSegments: 1, totalSegments: 1, receivedBytes: totalBytes });
    return rec;
  }

  // HLS .m3u8 bundle downloader
  onProgress?.({ phase: 'manifest', percent: 8, completedSegments: 0, totalSegments: 0, receivedBytes: totalBytes });
  let activeUrl = cleanUrl;
  const masterRes = await fetchMediaResilient(activeUrl, signal);
  let playlistText = await masterRes.text();

  if (playlistText.includes('#EXT-X-STREAM-INF')) {
    const variantUrl = pickBestVariantFromMaster(playlistText, activeUrl);
    if (!variantUrl) throw new Error('NO_HLS_VARIANT');
    activeUrl = variantUrl;
    const varRes = await fetchMediaResilient(activeUrl, signal, cleanUrl);
    playlistText = await varRes.text();
  }

  const lines = playlistText.split(/\r?\n/);
  const rewrittenLines: string[] = [];
  const fetchQueue: Array<{ token: string; uri: string }> = [];
  let segCounter = 0;
  let auxCounter = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      rewrittenLines.push(line);
      continue;
    }
    if (trimmed.startsWith('#EXT-X-KEY') || trimmed.startsWith('#EXT-X-MAP')) {
      const uriMatch = trimmed.match(/URI="([^"]+)"/i);
      if (uriMatch?.[1]) {
        const token = `__AUX_${auxCounter++}__`;
        fetchQueue.push({ token, uri: resolveUri(activeUrl, uriMatch[1]) });
        rewrittenLines.push(trimmed.replace(uriMatch[1], token));
      } else {
        rewrittenLines.push(line);
      }
      continue;
    }
    if (trimmed.startsWith('#')) {
      rewrittenLines.push(line);
      continue;
    }
    const token = `__SEG_${segCounter++}__`;
    fetchQueue.push({ token, uri: resolveUri(activeUrl, trimmed) });
    rewrittenLines.push(token);
  }

  if (segCounter === 0) {
    throw new Error('EMPTY_HLS_PLAYLIST');
  }

  const segments: OfflineSegmentChunk[] = new Array(fetchQueue.length);
  let completed = 0;
  const CONCURRENCY = 3;
  let cursor = 0;

  async function worker() {
    while (cursor < fetchQueue.length) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const idx = cursor++;
      const item = fetchQueue[idx];
      const res = await fetchMediaResilient(item.uri, signal, activeUrl);
      const blob = await res.blob();
      segments[idx] = { token: item.token, blob };
      completed += 1;
      totalBytes += blob.size;
      onProgress?.({
        phase: 'segments',
        percent: Math.min(94, Math.round((completed / fetchQueue.length) * 84) + 10),
        completedSegments: completed,
        totalSegments: fetchQueue.length,
        receivedBytes: totalBytes
      });
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, fetchQueue.length) }, () => worker()));

  const rec: OfflineEpisodeRecord = {
    key: offlineKey(animeId, ep),
    animeId,
    ep,
    animeTitle,
    epTitle,
    cover,
    kind: 'hls-bundle',
    mimeType: 'application/vnd.apple.mpegurl',
    manifestText: rewrittenLines.join('\n'),
    segments,
    subtitles: savedSubs,
    sourceUrl: cleanUrl,
    sizeBytes: totalBytes,
    downloadedAt: Date.now()
  };

  onProgress?.({
    phase: 'saving',
    percent: 96,
    completedSegments: fetchQueue.length,
    totalSegments: fetchQueue.length,
    receivedBytes: totalBytes
  });
  await saveOfflineEpisode(rec);
  onProgress?.({
    phase: 'saving',
    percent: 100,
    completedSegments: fetchQueue.length,
    totalSegments: fetchQueue.length,
    receivedBytes: totalBytes
  });
  return rec;
}

export async function saveLocalVideoOffline(options: {
  animeId: number;
  ep: number;
  animeTitle: string;
  epTitle: string | null;
  cover: string;
  file: File;
  subtitleTracks?: HlsSubtitleTrack[];
}): Promise<OfflineEpisodeRecord> {
  const { animeId, ep, animeTitle, epTitle, cover, file, subtitleTracks = [] } = options;
  const savedSubs = await downloadSubtitlesBundle(subtitleTracks);
  const subBytes = savedSubs.reduce((sum, s) => sum + s.vttText.length, 0);

  const rec: OfflineEpisodeRecord = {
    key: offlineKey(animeId, ep),
    animeId,
    ep,
    animeTitle,
    epTitle,
    cover,
    kind: 'direct-video',
    mimeType: file.type || 'video/mp4',
    videoBlob: file,
    subtitles: savedSubs,
    sizeBytes: file.size + subBytes,
    downloadedAt: Date.now()
  };
  await saveOfflineEpisode(rec);
  return rec;
}
