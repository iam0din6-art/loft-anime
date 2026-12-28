'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Captions,
  Check,
  Download,
  FileVideo,
  HardDriveDownload,
  Layers,
  Loader2,
  Play,
  Trash2,
  X
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { HlsSubtitleTrack } from './hls-player';
import {
  type OfflineDownloadProgress,
  type OfflineEpisodeRecord,
  deleteOfflineEpisode,
  downloadEpisodeMedia,
  exportOfflineEpisodeToDevice,
  formatBytes,
  getOfflineEpisode,
  saveLocalVideoOffline
} from '@/lib/offline-episodes';

interface BatchQueueItem {
  ep: number;
  status: 'queued' | 'running' | 'done' | 'subs-only' | 'error';
  percent: number;
  bytes: number;
}

export function OfflineDownloadModal({
  open,
  onClose,
  anime,
  currentEp,
  totalEpisodes,
  episodeMeta,
  activeHlsUrl,
  audio,
  subtitles,
  downloadedSet,
  onPlayOffline
}: {
  open: boolean;
  onClose: () => void;
  anime: { id: number; title: string; cover: string; format?: string | null; isAdult?: boolean };
  currentEp: number;
  totalEpisodes: number;
  episodeMeta: Record<number, { title: string | null }>;
  activeHlsUrl: string;
  audio: 'sub' | 'dub';
  subtitles: HlsSubtitleTrack[];
  downloadedSet: Set<number>;
  onPlayOffline: (epNum: number) => void;
}) {
  const t = useTranslations('offline');

  const [mode, setMode] = useState<'single' | 'batch'>('single');
  const [urlInput, setUrlInput] = useState(activeHlsUrl);
  const [existingRec, setExistingRec] = useState<OfflineEpisodeRecord | null>(null);
  const [singleDownloading, setSingleDownloading] = useState(false);
  const [singleProgress, setSingleProgress] = useState<OfflineDownloadProgress | null>(null);
  const [singleError, setSingleError] = useState<string | null>(null);

  // Batch selection state
  const maxSelectable = Math.min(Math.max(1, totalEpisodes), 200);
  const [rangeStart, setRangeStart] = useState(currentEp);
  const [rangeEnd, setRangeEnd] = useState(Math.min(maxSelectable, currentEp + 4));
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchItems, setBatchItems] = useState<BatchQueueItem[]>([]);

  const [resolvingStream, setResolvingStream] = useState(false);

  const singleAbortRef = useRef<AbortController | null>(null);
  const batchAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setUrlInput(activeHlsUrl);
  }, [activeHlsUrl, currentEp]);

  useEffect(() => {
    if (!open || activeHlsUrl.trim()) return;
    let alive = true;
    setResolvingStream(true);
    const customEndpoint = (typeof window !== 'undefined' ? localStorage.getItem('loft_hls_api') : '') || '';
    const params = new URLSearchParams({
      audio,
      title: anime.title,
      mode: 'hls',
      withSubs: '1'
    });
    if (anime.isAdult) params.set('adult', '1');
    if (anime.format) params.set('format', anime.format);
    if (customEndpoint.trim()) params.set('endpoint', customEndpoint.trim());

    fetch(`/api/v1/stream/${anime.id}/${currentEp}?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { hls?: { sources?: Array<{ url: string }> } } | null) => {
        if (!alive) return;
        const found = d?.hls?.sources?.[0]?.url || '';
        if (found) setUrlInput((prev) => prev.trim() || found);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setResolvingStream(false);
      });

    return () => {
      alive = false;
    };
  }, [open, activeHlsUrl, anime.id, anime.title, anime.format, anime.isAdult, currentEp, audio]);

  useEffect(() => {
    setRangeStart(currentEp);
    setRangeEnd(Math.min(maxSelectable, currentEp + 4));
  }, [currentEp, maxSelectable]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    getOfflineEpisode(anime.id, currentEp).then((rec) => {
      if (alive) setExistingRec(rec);
    });
    function onEscape() {
      singleAbortRef.current?.abort();
      batchAbortRef.current?.abort();
      onClose();
    }
    window.addEventListener('loft:escape', onEscape);
    return () => {
      alive = false;
      window.removeEventListener('loft:escape', onEscape);
    };
  }, [open, anime.id, currentEp, downloadedSet, onClose]);

  if (!open) return null;

  async function startSingleDownload(includeVideo: boolean) {
    setSingleError(null);
    setSingleDownloading(true);
    const ac = new AbortController();
    singleAbortRef.current = ac;

    try {
      const rec = await downloadEpisodeMedia({
        animeId: anime.id,
        ep: currentEp,
        animeTitle: anime.title,
        epTitle: episodeMeta[currentEp]?.title || null,
        cover: anime.cover,
        streamUrl: includeVideo ? urlInput.trim() || null : null,
        subtitleTracks: subtitles,
        signal: ac.signal,
        onProgress: (p) => setSingleProgress(p)
      });
      setExistingRec(rec);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        const msg = (err as Error)?.message || '';
        setSingleError(
          msg === 'NO_STREAM_OR_SUBS'
            ? t('noStreamFound')
            : t('downloadFailed')
        );
      }
    } finally {
      setSingleDownloading(false);
      singleAbortRef.current = null;
    }
  }

  async function handleLocalVideoAttach(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSingleError(null);
    setSingleDownloading(true);
    try {
      const rec = await saveLocalVideoOffline({
        animeId: anime.id,
        ep: currentEp,
        animeTitle: anime.title,
        epTitle: episodeMeta[currentEp]?.title || null,
        cover: anime.cover,
        file,
        subtitleTracks: subtitles
      });
      setExistingRec(rec);
    } catch {
      setSingleError(t('downloadFailed'));
    } finally {
      setSingleDownloading(false);
    }
  }

  async function startBatchDownload() {
    const from = Math.max(1, Math.min(rangeStart, rangeEnd));
    const to = Math.min(maxSelectable, Math.max(rangeStart, rangeEnd));
    const eps: number[] = [];
    for (let n = from; n <= to; n++) eps.push(n);
    if (!eps.length) return;

    const initialQueue: BatchQueueItem[] = eps.map((epNum) => ({
      ep: epNum,
      status: 'queued',
      percent: 0,
      bytes: 0
    }));
    setBatchItems(initialQueue);
    setBatchRunning(true);

    const ac = new AbortController();
    batchAbortRef.current = ac;
    const customEndpoint = (typeof window !== 'undefined' ? localStorage.getItem('loft_hls_api') : '') || '';

    for (const epNum of eps) {
      if (ac.signal.aborted) break;
      setBatchItems((prev) =>
        prev.map((it) => (it.ep === epNum ? { ...it, status: 'running', percent: 5 } : it))
      );

      try {
        const params = new URLSearchParams({
          audio,
          title: anime.title,
          mode: 'hls',
          withSubs: '1'
        });
        if (anime.isAdult) params.set('adult', '1');
        if (anime.format) params.set('format', anime.format);
        if (customEndpoint.trim()) params.set('endpoint', customEndpoint.trim());

        const streamRes = await fetch(`/api/v1/stream/${anime.id}/${epNum}?${params.toString()}`, {
          signal: ac.signal
        });
        const streamData = streamRes.ok
          ? ((await streamRes.json()) as {
              hls?: { sources?: Array<{ url: string }>; tracks?: HlsSubtitleTrack[] };
              subtitles?: HlsSubtitleTrack[];
            })
          : null;

        const epHlsUrl = streamData?.hls?.sources?.[0]?.url || (epNum === currentEp ? urlInput.trim() : '');
        const epSubs: HlsSubtitleTrack[] = [
          ...(streamData?.hls?.tracks || []),
          ...(streamData?.subtitles || [])
        ];

        const savedRec = await downloadEpisodeMedia({
          animeId: anime.id,
          ep: epNum,
          animeTitle: anime.title,
          epTitle: episodeMeta[epNum]?.title || null,
          cover: anime.cover,
          streamUrl: epHlsUrl || null,
          subtitleTracks: epSubs,
          signal: ac.signal,
          onProgress: (p) => {
            setBatchItems((prev) =>
              prev.map((it) =>
                it.ep === epNum ? { ...it, percent: p.percent, bytes: p.receivedBytes } : it
              )
            );
          }
        });

        setBatchItems((prev) =>
          prev.map((it) =>
            it.ep === epNum
              ? {
                  ...it,
                  status: savedRec.kind === 'subtitles-only' ? 'subs-only' : 'done',
                  percent: 100,
                  bytes: savedRec.sizeBytes
                }
              : it
          )
        );
      } catch (err) {
        if ((err as Error)?.name === 'AbortError' || ac.signal.aborted) break;
        setBatchItems((prev) =>
          prev.map((it) => (it.ep === epNum ? { ...it, status: 'error', percent: 0 } : it))
        );
      }
    }

    setBatchRunning(false);
    batchAbortRef.current = null;
  }

  const batchCompleted = batchItems.filter((i) => i.status === 'done' || i.status === 'subs-only').length;

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-loft-modal="true"
      className="fixed inset-0 z-[120] flex items-end justify-center bg-black/75 p-2 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('modalTitle')}
    >
      <div className="w-full max-w-xl divide-y divide-text/[0.08] overflow-hidden rounded-2xl border border-text/[0.12] bg-surface text-text shadow-[0_24px_64px_rgba(0,0,0,0.45)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <HardDriveDownload className="h-5 w-5 shrink-0 text-accent-hi" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-text sm:text-base">{t('modalTitle')}</h2>
              <p className="truncate text-xs text-muted">{anime.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              singleAbortRef.current?.abort();
              batchAbortRef.current?.abort();
              onClose();
            }}
            aria-label={t('close')}
            className="grid h-9 w-9 place-items-center rounded-xl bg-raised text-muted transition-colors hover:bg-card hover:text-text"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex gap-1.5 bg-card/45 px-4 py-2.5 sm:px-5">
          <button
            type="button"
            onClick={() => setMode('single')}
            className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold transition-colors ${
              mode === 'single'
                ? 'bg-accent text-white shadow-sm'
                : 'bg-raised/70 text-muted hover:bg-raised hover:text-text'
            }`}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('singleTab', { ep: currentEp })}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('batch')}
            className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold transition-colors ${
              mode === 'batch'
                ? 'bg-accent text-white shadow-sm'
                : 'bg-raised/70 text-muted hover:bg-raised hover:text-text'
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('batchTab')}</span>
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[70vh] space-y-4 overflow-y-auto p-4 sm:p-5">
          {mode === 'single' ? (
            <>
              {existingRec && (
                <div className="space-y-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {existingRec.kind === 'subtitles-only'
                          ? t('subsSavedBadge', { count: existingRec.subtitles.length })
                          : t('videoSavedBadge')}
                      </span>
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-muted">
                      {formatBytes(existingRec.sizeBytes)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {existingRec.kind !== 'subtitles-only' && (
                      <button
                        type="button"
                        onClick={() => {
                          onPlayOffline(currentEp);
                          onClose();
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white transition-colors hover:bg-emerald-500"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>{t('watchOffline')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => exportOfflineEpisodeToDevice(anime.id, currentEp)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-text/[0.1] bg-raised px-3.5 text-xs font-semibold text-text transition-colors hover:bg-card"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('exportFile')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteOfflineEpisode(anime.id, currentEp);
                        setExistingRec(null);
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-red-500/15 px-3 text-xs font-semibold text-red-400 transition-colors hover:bg-red-500/30"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('deleteOffline')}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <label className="flex items-center justify-between gap-2 text-xs font-semibold text-text">
                  <span>{t('streamUrlLabel')}</span>
                  {resolvingStream && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-hi" aria-hidden="true" />
                  )}
                </label>
                <input
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://.../master.m3u8 ou .mp4"
                  className="min-h-[42px] w-full rounded-xl border border-text/[0.12] bg-card px-3 text-xs text-text outline-none focus-visible:border-accent-hi"
                />
                <p className="text-[11px] leading-relaxed text-muted">{t('streamUrlHint')}</p>
              </div>

              {singleDownloading && singleProgress && (
                <div className="space-y-1.5 rounded-xl border border-text/[0.1] bg-card p-3">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>{t(`phase.${singleProgress.phase}`)}</span>
                    <span className="tabular-nums text-accent-hi">
                      {singleProgress.percent}% · {formatBytes(singleProgress.receivedBytes)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-raised">
                    <div
                      className="h-full bg-accent-hi transition-[width] duration-200"
                      style={{ width: `${singleProgress.percent}%` }}
                    />
                  </div>
                </div>
              )}

              {singleError && (
                <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-500">
                  {singleError}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                {singleDownloading ? (
                  <button
                    type="button"
                    onClick={() => singleAbortRef.current?.abort()}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-500"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    <span>{t('cancelDownload')}</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={!urlInput.trim()}
                      onClick={() => startSingleDownload(true)}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-white transition-colors hover:bg-accent-hi disabled:opacity-40"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>{t('downloadEpisode', { ep: currentEp })}</span>
                    </button>

                    {subtitles.length > 0 && (
                      <button
                        type="button"
                        onClick={() => startSingleDownload(false)}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-text/[0.1] bg-raised px-3.5 text-xs font-semibold text-text transition-colors hover:bg-card"
                      >
                        <Captions className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                        <span>{t('saveSubsOnly', { count: subtitles.length })}</span>
                      </button>
                    )}

                    <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-text/[0.1] bg-raised px-3.5 text-xs font-semibold text-text transition-colors hover:bg-card">
                      <FileVideo className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                      <span>{t('importLocalVideo')}</span>
                      <input
                        type="file"
                        accept="video/*,.mp4,.webm,.mkv"
                        onChange={handleLocalVideoAttach}
                        className="sr-only"
                      />
                    </label>
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="text-xs leading-relaxed text-muted">{t('batchDesc')}</p>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-text">{t('fromEp')}</span>
                  <input
                    type="number"
                    min={1}
                    max={maxSelectable}
                    value={rangeStart}
                    onChange={(e) => setRangeStart(Math.max(1, Number(e.target.value) || 1))}
                    className="min-h-[42px] w-full rounded-xl border border-text/[0.12] bg-card px-3 text-sm font-semibold tabular-nums text-text outline-none focus-visible:border-accent-hi"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-text">{t('toEp')}</span>
                  <input
                    type="number"
                    min={1}
                    max={maxSelectable}
                    value={rangeEnd}
                    onChange={(e) => setRangeEnd(Math.min(maxSelectable, Math.max(1, Number(e.target.value) || 1)))}
                    className="min-h-[42px] w-full rounded-xl border border-text/[0.12] bg-card px-3 text-sm font-semibold tabular-nums text-text outline-none focus-visible:border-accent-hi"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                {[5, 12, 24].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => {
                      setRangeStart(currentEp);
                      setRangeEnd(Math.min(maxSelectable, currentEp + count - 1));
                    }}
                    className="min-h-[34px] rounded-lg border border-text/[0.1] bg-raised px-3 text-xs font-semibold text-text hover:bg-card"
                  >
                    +{count} EPs
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setRangeStart(1);
                    setRangeEnd(maxSelectable);
                  }}
                  className="min-h-[34px] rounded-lg border border-text/[0.1] bg-raised px-3 text-xs font-semibold text-text hover:bg-card"
                >
                  {t('allSeason')} (1–{maxSelectable})
                </button>
              </div>

              {batchItems.length > 0 && (
                <div className="space-y-2 rounded-xl border border-text/[0.1] bg-card p-3">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>{t('queueProgress', { done: batchCompleted, total: batchItems.length })}</span>
                    {batchRunning && <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-hi" />}
                  </div>
                  <div className="max-h-44 divide-y divide-text/[0.08] overflow-y-auto">
                    {batchItems.map((it) => (
                      <div key={it.ep} className="flex items-center justify-between gap-2 py-2 text-xs">
                        <span className="font-semibold tabular-nums">EP {String(it.ep).padStart(2, '0')}</span>
                        <span
                          className={`tabular-nums font-medium ${
                            it.status === 'done'
                              ? 'text-emerald-400'
                              : it.status === 'subs-only'
                                ? 'text-sky-400'
                                : it.status === 'error'
                                  ? 'text-amber-400'
                                  : it.status === 'running'
                                    ? 'text-accent-hi'
                                    : 'text-muted'
                          }`}
                        >
                          {it.status === 'running'
                            ? `${it.percent}%`
                            : it.status === 'done'
                              ? formatBytes(it.bytes)
                              : t(`queueStatus.${it.status}`)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {batchRunning ? (
                  <button
                    type="button"
                    onClick={() => batchAbortRef.current?.abort()}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-500"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    <span>{t('stopQueue')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startBatchDownload}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-white transition-colors hover:bg-accent-hi"
                  >
                    <Layers className="h-4 w-4" aria-hidden="true" />
                    <span>{t('startBatch', { count: Math.max(1, Math.min(maxSelectable, Math.max(rangeStart, rangeEnd)) - Math.max(1, Math.min(rangeStart, rangeEnd)) + 1) })}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
