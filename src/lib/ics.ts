export interface IcsEventInput {
  id?: string;
  uid?: string;
  title: string;
  description?: string;
  startSec?: number;
  startMs?: number;
  durationMin?: number;
  durationMinutes?: number;
  url?: string;
}

function toIcsUtc(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function buildIcsContent(ev: IcsEventInput): string {
  const startMs =
    typeof ev.startMs === 'number'
      ? ev.startMs
      : typeof ev.startSec === 'number'
        ? ev.startSec * 1000
        : Date.now();
  const rawDuration =
    typeof ev.durationMinutes === 'number'
      ? ev.durationMinutes
      : typeof ev.durationMin === 'number'
        ? ev.durationMin
        : 25;
  const endMs = startMs + Math.max(5, rawDuration) * 60_000;
  const nowStr = toIcsUtc(Date.now());
  const rawId = ev.uid || ev.id || `${startMs}`;
  const uid = `${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}@animeloft.app`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Anime Loft//Release Reminder//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${nowStr}`,
    `DTSTART:${toIcsUtc(startMs)}`,
    `DTEND:${toIcsUtc(endMs)}`,
    `SUMMARY:${escapeIcsText(ev.title)}`,
    ev.description ? `DESCRIPTION:${escapeIcsText(ev.description)}` : '',
    ev.url ? `URL:${escapeIcsText(ev.url)}` : '',
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(ev.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ].filter(Boolean);

  return `${lines.join('\r\n')}\r\n`;
}

export function downloadIcsReminder(ev: IcsEventInput, filenameBase = 'anime-reminder') {
  if (typeof window === 'undefined') return;
  const ics = buildIcsContent(ev);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const safeName = filenameBase
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'anime-reminder';
  a.download = `${safeName}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
