import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

interface RelayPresenceRecord {
  mode: 'watching' | 'reading' | 'browsing' | 'idle';
  details: string;
  state: string;
  animeId?: number;
  mangaId?: number;
  episode?: number;
  chapter?: string;
  audio?: 'sub' | 'dub';
  cover?: string;
  url?: string;
  startedAt: number;
  updatedAt: number;
}

const g = globalThis as typeof globalThis & {
  __loftPresenceRelay?: Map<string, RelayPresenceRecord>;
};
const store = g.__loftPresenceRelay ?? (g.__loftPresenceRelay = new Map<string, RelayPresenceRecord>());

function normalizeKey(raw: string | null | undefined): string | null {
  const clean = String(raw || '').trim();
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(clean)) return null;
  return clean;
}

function purgeExpired() {
  const cutoff = Date.now() - 30 * 60 * 1000;
  for (const [k, v] of store.entries()) {
    if (v.updatedAt < cutoff) store.delete(k);
  }
  while (store.size > 1000) {
    const first = store.keys().next().value;
    if (first) store.delete(first);
    else break;
  }
}

export async function GET(req: NextRequest) {
  const key = normalizeKey(req.nextUrl.searchParams.get('key'));
  if (!key) {
    return NextResponse.json({ error: 'Invalid sync key' }, { status: 400 });
  }
  purgeExpired();

  const rec = store.get(key);
  if (!rec) {
    return NextResponse.json({ active: false, activity: null }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const stale = Date.now() - rec.updatedAt > 5 * 60 * 1000;
  return NextResponse.json(
    {
      active: !stale && rec.mode !== 'idle',
      activity: stale ? null : rec
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const key = normalizeKey(typeof body.key === 'string' ? body.key : '');
  if (!key) {
    return NextResponse.json({ error: 'Invalid sync key' }, { status: 400 });
  }

  purgeExpired();

  const act = (body.activity && typeof body.activity === 'object' ? body.activity : body) as Record<string, unknown>;
  const rawMode = String(act.mode || 'idle');
  const mode: RelayPresenceRecord['mode'] =
    rawMode === 'watching' || rawMode === 'reading' || rawMode === 'browsing' ? rawMode : 'idle';

  const cleanText = (v: unknown, max: number) =>
    String(v ?? '')
      .replace(/[<>\u0000-\u001f]/g, ' ')
      .trim()
      .slice(0, max);

  const safeUrl = (v: unknown) => {
    const s = String(v ?? '').trim();
    return /^https?:\/\//i.test(s) ? s.slice(0, 320) : undefined;
  };

  const record: RelayPresenceRecord = {
    mode,
    details: cleanText(act.details, 128) || 'Anime Loft',
    state: cleanText(act.state, 128),
    animeId: Number.isInteger(Number(act.animeId)) ? Number(act.animeId) : undefined,
    mangaId: Number.isInteger(Number(act.mangaId)) ? Number(act.mangaId) : undefined,
    episode: Number.isInteger(Number(act.episode)) ? Number(act.episode) : undefined,
    chapter: cleanText(act.chapter, 24) || undefined,
    audio: act.audio === 'dub' ? 'dub' : act.audio === 'sub' ? 'sub' : undefined,
    cover: safeUrl(act.cover),
    url: safeUrl(act.url),
    startedAt: typeof act.startedAt === 'number' && Number.isFinite(act.startedAt) ? act.startedAt : Date.now(),
    updatedAt: Date.now()
  };

  store.set(key, record);
  return NextResponse.json({ ok: true });
}
