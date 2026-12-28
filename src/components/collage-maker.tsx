'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { Download, Grid3X3, Loader2, Search, Shuffle, Trash2, X } from 'lucide-react';
import { CoverImage } from './cover-image';

export interface CollageCandidate {
  id: number;
  title: string;
  cover: string;
  mediaType?: 'anime' | 'manga';
}

interface SearchApiItem {
  id: number;
  title?: { preferred?: string; romaji?: string; english?: string };
  cover?: string;
}

interface CollageMakerProps {
  open: boolean;
  onClose: () => void;
  candidates: CollageCandidate[];
}

function dedupeCandidates(items: CollageCandidate[]): CollageCandidate[] {
  const seen = new Set<string>();
  const out: CollageCandidate[] = [];
  for (const item of items) {
    if (!item || !item.id || !item.cover) continue;
    const key = `${item.mediaType || 'anime'}:${item.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function loadProxyImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `/api/v1/cover-proxy?url=${encodeURIComponent(src)}`;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function CollageMaker({ open, onClose, candidates }: CollageMakerProps) {
  const t = useTranslations('list');
  const pool = useMemo(() => dedupeCandidates(candidates), [candidates]);

  const [slots, setSlots] = useState<(CollageCandidate | null)[]>(() => Array(9).fill(null));
  const [selectedSlot, setSelectedSlot] = useState<number>(0);
  const [heading, setHeading] = useState('My 3×3 Anime Loft');
  const [showTitles, setShowTitles] = useState(true);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<CollageCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);

  // Prefill empty collage on first open
  useEffect(() => {
    if (!open) return;
    setExportError(false);
    setSlots((prev) => {
      const hasAny = prev.some(Boolean);
      if (hasAny) return prev;
      return Array.from({ length: 9 }, (_, i) => pool[i] || null);
    });
  }, [open, pool]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const clean = query.trim();
    if (!clean) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    let alive = true;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/v1/search?q=${encodeURIComponent(clean)}`);
        if (!res.ok) throw new Error('Search failed');
        const json = (await res.json()) as { results?: SearchApiItem[] };
        if (!alive) return;
        const mapped: CollageCandidate[] = (json.results || [])
          .filter((r) => Boolean(r.id && r.cover))
          .slice(0, 12)
          .map((r) => ({
            id: r.id,
            title: r.title?.preferred || r.title?.english || r.title?.romaji || `#${r.id}`,
            cover: r.cover || '',
            mediaType: 'anime'
          }));
        setSearchResults(mapped);
      } catch {
        if (alive) setSearchResults([]);
      } finally {
        if (alive) setSearching(false);
      }
    }, 280);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query, open]);

  if (!open) return null;

  const displayedPicker = query.trim() ? searchResults : pool.slice(0, 18);

  const assignToSlot = (item: CollageCandidate) => {
    setSlots((prev) => {
      const next = [...prev];
      next[selectedSlot] = item;
      return next;
    });
    const nextEmpty = slots.findIndex((s, i) => i > selectedSlot && !s);
    if (nextEmpty >= 0) setSelectedSlot(nextEmpty);
    else setSelectedSlot((selectedSlot + 1) % 9);
  };

  const shuffleFromLibrary = () => {
    const copy = [...pool];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setSlots(Array.from({ length: 9 }, (_, i) => copy[i] || null));
  };

  const exportPng = async () => {
    setExporting(true);
    setExportError(false);
    try {
      const size = 1080;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('No 2D context');

      // Deep dark studio background gradient
      const bgGrad = ctx.createLinearGradient(0, 0, size, size);
      bgGrad.addColorStop(0, '#070b14');
      bgGrad.addColorStop(0.55, '#0d1424');
      bgGrad.addColorStop(1, '#11182c');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, size, size);

      // Header title
      const cleanTitle = heading.trim().slice(0, 44) || 'My 3×3 Anime Loft';
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 30px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cleanTitle, size / 2, 34);

      const loadedImages = await Promise.all(
        slots.map((slot) => (slot?.cover ? loadProxyImage(slot.cover) : Promise.resolve(null)))
      );

      const padX = 48;
      const topY = 66;
      const gap = 16;
      const cellSize = Math.floor((size - padX * 2 - gap * 2) / 3); // ~317px

      for (let i = 0; i < 9; i++) {
        const row = Math.floor(i / 3);
        const col = i % 3;
        const x = padX + col * (cellSize + gap);
        const y = topY + row * (cellSize + gap);
        const slot = slots[i];
        const img = loadedImages[i];

        ctx.save();
        drawRoundedRect(ctx, x, y, cellSize, cellSize, 14);
        ctx.clip();

        if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
          // Center cover crop
          const scale = Math.max(cellSize / img.naturalWidth, cellSize / img.naturalHeight);
          const drawW = img.naturalWidth * scale;
          const drawH = img.naturalHeight * scale;
          const dx = x + (cellSize - drawW) / 2;
          const dy = y + (cellSize - drawH) / 2;
          ctx.drawImage(img, dx, dy, drawW, drawH);
        } else {
          const tileGrad = ctx.createLinearGradient(x, y, x + cellSize, y + cellSize);
          tileGrad.addColorStop(0, '#172036');
          tileGrad.addColorStop(1, '#1e2942');
          ctx.fillStyle = tileGrad;
          ctx.fillRect(x, y, cellSize, cellSize);

          ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
          ctx.font = '700 28px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`#${i + 1}`, x + cellSize / 2, y + cellSize / 2);
        }

        if (showTitles && slot?.title) {
          const barGrad = ctx.createLinearGradient(x, y + cellSize - 68, x, y + cellSize);
          barGrad.addColorStop(0, 'rgba(7, 11, 20, 0)');
          barGrad.addColorStop(1, 'rgba(7, 11, 20, 0.92)');
          ctx.fillStyle = barGrad;
          ctx.fillRect(x, y + cellSize - 68, cellSize, 68);

          ctx.fillStyle = '#f8fafc';
          ctx.font = '600 17px system-ui, -apple-system, Segoe UI, sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'bottom';
          let label = slot.title;
          while (label.length > 3 && ctx.measureText(label).width > cellSize - 24) {
            label = `${label.slice(0, -2)}…`;
          }
          ctx.fillText(label, x + 12, y + cellSize - 10);
        }

        ctx.restore();

        // Subtle tile border
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 2;
        drawRoundedRect(ctx, x, y, cellSize, cellSize, 14);
        ctx.stroke();
      }

      // Footer watermark
      ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
      ctx.font = '600 16px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ANIME LOFT · 3×3 COLLAGE', size / 2, size - 20);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('Failed to encode PNG');

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `animeloft-3x3-${Date.now().toString(36)}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-loft-modal="true"
      role="dialog"
      aria-modal="true"
      aria-label={t('collageTitle')}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-text/[0.12] bg-surface shadow-[0_24px_64px_rgba(0,0,0,0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-text/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent/15 text-accent-hi">
              <Grid3X3 className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-text">{t('collageTitle')}</h2>
              <p className="text-xs text-muted">{t('collageDesc')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('closeModal')}
            className="grid h-10 w-10 place-items-center rounded-xl bg-raised text-muted transition-colors hover:bg-card hover:text-text"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid flex-1 gap-5 overflow-y-auto p-5 lg:grid-cols-[1.05fr_0.95fr]">
          {/* Left: 3x3 interactive grid */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="text"
                value={heading}
                onChange={(e) => setHeading(e.target.value)}
                maxLength={44}
                aria-label={t('collageCaptionLabel')}
                placeholder={t('collageCaptionLabel')}
                className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-text/[0.12] bg-raised px-3 text-xs font-semibold text-text outline-none focus-visible:border-accent-hi"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-text/[0.1] bg-raised px-3 py-2 text-xs font-medium text-text">
                <input
                  type="checkbox"
                  checked={showTitles}
                  onChange={(e) => setShowTitles(e.target.checked)}
                  className="accent-accent"
                />
                <span>{t('collageShowTitles')}</span>
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-text/[0.1] bg-[#070b14] p-3">
              {slots.map((slot, idx) => {
                const isActive = selectedSlot === idx;
                return (
                  <div
                    key={idx}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedSlot(idx)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedSlot(idx);
                      }
                    }}
                    className={`group relative aspect-square cursor-pointer overflow-hidden rounded-xl border-2 transition-colors focus-visible:outline-none ${
                      isActive
                        ? 'border-accent-hi ring-2 ring-accent/40'
                        : 'border-white/10 hover:border-white/30'
                    }`}
                  >
                    {slot ? (
                      <>
                        <CoverImage
                          src={slot.cover}
                          animeId={slot.id}
                          mediaType={slot.mediaType || 'anime'}
                          alt={slot.title}
                          fallbackTitle={slot.title}
                          className="h-full w-full object-cover"
                        />
                        {showTitles && (
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-2 pb-1.5 pt-5">
                            <p className="truncate text-[11px] font-semibold text-white">{slot.title}</p>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSlots((prev) => {
                              const next = [...prev];
                              next[idx] = null;
                              return next;
                            });
                            setSelectedSlot(idx);
                          }}
                          aria-label={t('remove', { title: slot.title })}
                          className="absolute end-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/75 text-white opacity-90 transition-colors hover:bg-red-500"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </>
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-surface/60 text-xs font-bold text-muted">
                        <span>#{idx + 1}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={shuffleFromLibrary}
                  disabled={!pool.length}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-text/[0.1] bg-raised px-3 text-xs font-semibold text-text transition-colors hover:bg-card disabled:opacity-45"
                >
                  <Shuffle className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
                  <span>{t('collageShuffle')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSlots(Array(9).fill(null))}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-text/[0.1] bg-raised px-3 text-xs font-semibold text-muted transition-colors hover:bg-card hover:text-text"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('collageClear')}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={exportPng}
                disabled={exporting || !slots.some(Boolean)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-white shadow transition-colors hover:bg-accent-hi disabled:opacity-45"
              >
                {exporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{exporting ? t('collageExporting') : t('collageExport')}</span>
              </button>
            </div>
            {exportError && (
              <p className="text-xs font-medium text-amber-400">{t('collageExportError')}</p>
            )}
          </div>

          {/* Right: Slot picker from library or live search */}
          <div className="flex flex-col gap-3 rounded-2xl border border-text/[0.08] bg-raised/40 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-text">
                {t('collagePickSlot', { n: selectedSlot + 1 })}
              </p>
            </div>

            <label className="relative flex items-center">
              <Search className="pointer-events-none absolute start-3 h-4 w-4 text-muted" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('collageSearchPlaceholder')}
                className="min-h-[40px] w-full rounded-xl border border-text/[0.1] bg-surface pe-3 ps-9 text-xs text-text placeholder:text-muted outline-none focus-visible:border-accent-hi"
              />
            </label>

            {searching ? (
              <div className="flex flex-1 items-center justify-center py-12 text-xs text-muted">
                <Loader2 className="me-2 h-4 w-4 animate-spin" aria-hidden="true" />
              </div>
            ) : !displayedPicker.length ? (
              <div className="flex flex-1 items-center justify-center py-10 text-center text-xs text-muted">
                {t('collagePickerEmpty')}
              </div>
            ) : (
              <div className="grid max-h-[380px] grid-cols-3 gap-2 overflow-y-auto pe-1">
                {displayedPicker.map((cand) => (
                  <button
                    key={`${cand.mediaType || 'anime'}:${cand.id}`}
                    type="button"
                    onClick={() => assignToSlot(cand)}
                    className="group flex flex-col gap-1 rounded-xl border border-text/[0.08] bg-surface/80 p-1.5 text-start transition-colors hover:border-accent-hi"
                  >
                    <div className="aspect-[2/3] w-full overflow-hidden rounded-lg bg-card">
                      <CoverImage
                        src={cand.cover}
                        animeId={cand.id}
                        mediaType={cand.mediaType || 'anime'}
                        preferHighRes={false}
                        alt={cand.title}
                        fallbackTitle={cand.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </div>
                    <span className="line-clamp-2 text-[11px] font-medium leading-tight text-text">
                      {cand.title}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
