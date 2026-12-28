'use client';

import { useEffect, useState } from 'react';
import { Calculator, Check, Clock, Copy, Download, Play, Plus, StickyNote, Trash2 } from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';

interface TimestampNote {
  id: string;
  ep: number;
  timeSec: number;
  timeLabel: string;
  text: string;
  createdAt: number;
}

const NOTES_PREFIX = 'loft_ep_notes_v1_';

function parseTimeToSeconds(raw: string): number {
  const parts = raw
    .trim()
    .split(':')
    .map((x) => Number(x));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 1) return Math.round(parts[0]);
  if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
  if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  return 0;
}

export function EpisodeNotesPanel({
  animeId,
  totalEpisodes,
  watchedUpTo,
  durationMin
}: {
  animeId: number;
  totalEpisodes: number;
  watchedUpTo: number;
  durationMin: number | null;
}) {
  const locale = useLocale();
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');

  const [epsPerDay, setEpsPerDay] = useState(2);
  const [notes, setNotes] = useState<TimestampNote[]>([]);
  const [epInput, setEpInput] = useState(Math.max(1, watchedUpTo || 1));
  const [timeInput, setTimeInput] = useState('00:00');
  const [textInput, setTextInput] = useState('');
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const storageKey = `${NOTES_PREFIX}${animeId}`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as TimestampNote[];
        if (Array.isArray(parsed)) setNotes(parsed);
      }
    } catch {
      setNotes([]);
    }
  }, [storageKey]);

  const remaining = Math.max(0, totalEpisodes - watchedUpTo);
  const perEpMin = Math.max(5, durationMin || 24);
  const totalRemHours = Math.round(((remaining * perEpMin) / 60) * 10) / 10;
  const daysNeeded = remaining > 0 ? Math.ceil(remaining / Math.max(1, epsPerDay)) : 0;
  const finishDate = useMemoDate(daysNeeded, locale);

  function addNote(e: React.FormEvent) {
    e.preventDefault();
    const cleanText = textInput.trim();
    if (!cleanText) return;
    const sec = parseTimeToSeconds(timeInput);
    const note: TimestampNote = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      ep: Math.max(1, Math.min(totalEpisodes || 2000, epInput || 1)),
      timeSec: sec,
      timeLabel: timeInput.trim() || '00:00',
      text: cleanText.slice(0, 180),
      createdAt: Date.now()
    };
    const next = [note, ...notes].slice(0, 50);
    setNotes(next);
    setTextInput('');
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function removeNote(id: string) {
    const next = notes.filter((n) => n.id !== id);
    setNotes(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  function formatNotesMarkdown() {
    const sorted = [...notes].sort((a, b) => a.ep - b.ep || a.timeSec - b.timeSec);
    const header = isPt
      ? `# Notas do anime #${animeId}\n\n`
      : isEs
        ? `# Notas del anime #${animeId}\n\n`
        : `# Notes for anime #${animeId}\n\n`;
    return (
      header +
      sorted.map((n) => `- **EP ${n.ep} · ${n.timeLabel}** — ${n.text}`).join('\n') +
      '\n'
    );
  }

  async function copyNotes() {
    if (notes.length === 0) return;
    try {
      await navigator.clipboard.writeText(formatNotesMarkdown());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  function exportNotesMarkdown() {
    if (notes.length === 0) return;
    const blob = new Blob([formatNotesMarkdown()], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `animeloft-notes-${animeId}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-text/[0.1] bg-surface/65 px-4 text-xs font-semibold text-text transition-colors hover:border-text/25 hover:text-accent-hi"
      >
        <Calculator className="h-3.5 w-3.5 text-accent-hi" aria-hidden="true" />
        <span>
          {isPt
            ? `Calculadora de Maratona & Notas (${notes.length})`
            : isEs
              ? `Calculadora y Notas (${notes.length})`
              : `Marathon Calculator & Notes (${notes.length})`}
        </span>
      </button>

      {open && (
        <div className="grid gap-4 rounded-2xl border border-text/[0.08] bg-surface/65 p-4 md:grid-cols-2 md:p-5">
          {/* Marathon Calculator */}
          <div className="space-y-3">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-text">
              <Clock className="h-4 w-4 text-accent-hi" aria-hidden="true" />
              <span>{isPt ? 'Quando termino este anime?' : 'Finish date calculator'}</span>
            </h3>
            {remaining > 0 ? (
              <>
                <label className="flex items-center gap-3 text-xs font-medium text-muted">
                  <span>{isPt ? 'Episódios por dia:' : 'Episodes per day:'}</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={epsPerDay}
                    onChange={(e) => setEpsPerDay(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                    className="w-16 rounded-lg border border-text/[0.1] bg-card px-2 py-1 font-mono text-xs text-text outline-none focus:border-accent-hi"
                  />
                </label>
                <div className="rounded-xl border border-text/[0.08] bg-card/75 p-3 text-xs text-muted">
                  <p>
                    {isPt ? 'Restam' : 'Remaining'}:{' '}
                    <strong className="font-mono text-text">{remaining} ep</strong> (~{totalRemHours}h)
                  </p>
                  <p className="mt-1">
                    {isPt ? 'Conclusão estimada' : 'Estimated finish'}:{' '}
                    <strong className="font-mono text-accent-hi">
                      {daysNeeded}d · {finishDate}
                    </strong>
                  </p>
                </div>
              </>
            ) : (
              <p className="text-xs text-emerald-400">
                {isPt ? 'Você já chegou ao último episódio registrado!' : 'You are caught up!'}
              </p>
            )}
          </div>

          {/* Timestamp Notes */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold text-text">
                <StickyNote className="h-4 w-4 text-accent-hi" aria-hidden="true" />
                <span>{isPt ? 'Notas por minuto' : isEs ? 'Notas por minuto' : 'Timestamped notes'}</span>
              </h3>
              {notes.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={copyNotes}
                    className="inline-flex items-center gap-1 rounded-lg border border-text/[0.1] bg-card px-2 py-1 text-[11px] font-semibold text-muted transition-colors hover:border-text/25 hover:text-text"
                  >
                    {copied ? (
                      <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3 w-3 text-accent-hi" aria-hidden="true" />
                    )}
                    <span>
                      {copied
                        ? isPt
                          ? 'Copiado'
                          : isEs
                            ? 'Copiado'
                            : 'Copied'
                        : isPt
                          ? 'Copiar'
                          : isEs
                            ? 'Copiar'
                            : 'Copy'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={exportNotesMarkdown}
                    className="inline-flex items-center gap-1 rounded-lg border border-text/[0.1] bg-card px-2 py-1 text-[11px] font-semibold text-muted transition-colors hover:border-text/25 hover:text-text"
                  >
                    <Download className="h-3 w-3 text-accent-hi" aria-hidden="true" />
                    <span>.md</span>
                  </button>
                </div>
              )}
            </div>
            <form onSubmit={addNote} className="flex flex-wrap gap-2">
              <input
                type="number"
                min={1}
                value={epInput}
                onChange={(e) => setEpInput(Math.max(1, Number(e.target.value) || 1))}
                aria-label="Episode"
                placeholder="EP"
                className="w-14 rounded-lg border border-text/[0.1] bg-card px-2 py-1.5 font-mono text-xs text-text outline-none focus:border-accent-hi"
              />
              <input
                type="text"
                value={timeInput}
                onChange={(e) => setTimeInput(e.target.value)}
                aria-label="Timestamp"
                placeholder="14:22"
                className="w-16 rounded-lg border border-text/[0.1] bg-card px-2 py-1.5 font-mono text-xs text-text outline-none focus:border-accent-hi"
              />
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={isPt ? 'Momento favorito...' : 'Favorite moment...'}
                className="min-w-[140px] flex-1 rounded-lg border border-text/[0.1] bg-card px-2.5 py-1.5 text-xs text-text outline-none focus:border-accent-hi"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white hover:bg-accent-hi"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>

            {notes.length > 0 && (
              <div className="max-h-40 space-y-1.5 overflow-y-auto pe-1">
                {notes.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-text/[0.07] bg-card/75 px-3 py-2 text-xs"
                  >
                    <Link
                      href={`/watch/${animeId}?ep=${n.ep}&t=${n.timeSec}`}
                      className="flex min-w-0 flex-1 items-center gap-2 hover:text-accent-hi"
                    >
                      <Play className="h-3 w-3 shrink-0 fill-current text-accent-hi" aria-hidden="true" />
                      <span className="shrink-0 font-mono font-semibold text-accent-hi">
                        EP {n.ep} · {n.timeLabel}
                      </span>
                      <span className="truncate text-text">{n.text}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => removeNote(n.id)}
                      aria-label="Delete"
                      className="shrink-0 text-muted hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function useMemoDate(daysAhead: number, locale: string): string {
  if (daysAhead <= 0) return '';
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' });
}
