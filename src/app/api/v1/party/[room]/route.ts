import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

interface PartyState {
  animeId: number;
  ep: number;
  time: number;
  playing: boolean;
  updatedAt: number;
  hostToken: string;
}

const g = globalThis as typeof globalThis & {
  __loftPartyRooms?: Map<string, PartyState>;
};
const rooms = g.__loftPartyRooms ?? (g.__loftPartyRooms = new Map<string, PartyState>());

function normalizeRoom(raw: string): string | null {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length < 4 || clean.length > 12) return null;
  return clean;
}

function purgeExpired() {
  const cutoff = Date.now() - 4 * 60 * 60 * 1000;
  for (const [k, v] of rooms.entries()) {
    if (v.updatedAt < cutoff) rooms.delete(k);
  }
  while (rooms.size > 400) {
    const first = rooms.keys().next().value;
    if (first) rooms.delete(first);
    else break;
  }
}

export async function GET(_req: NextRequest, { params }: { params: { room: string } }) {
  const code = normalizeRoom(params.room);
  if (!code) {
    return NextResponse.json({ error: 'Invalid room code' }, { status: 400 });
  }
  purgeExpired();
  const state = rooms.get(code);
  if (!state) {
    return NextResponse.json({ room: code, active: false }, { status: 200 });
  }
  return NextResponse.json(
    {
      room: code,
      active: true,
      animeId: state.animeId,
      ep: state.ep,
      time: state.time,
      playing: state.playing,
      updatedAt: state.updatedAt
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest, { params }: { params: { room: string } }) {
  const code = normalizeRoom(params.room);
  if (!code) {
    return NextResponse.json({ error: 'Invalid room code' }, { status: 400 });
  }
  purgeExpired();

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const animeId = Number(body.animeId);
  const ep = Number(body.ep);
  const time = Number(body.time) || 0;
  const playing = Boolean(body.playing);
  const hostToken = String(body.hostToken || '').slice(0, 64);

  if (!Number.isInteger(animeId) || animeId <= 0 || !Number.isInteger(ep) || ep < 1 || ep > 5000) {
    return NextResponse.json({ error: 'Invalid state fields' }, { status: 400 });
  }

  rooms.set(code, {
    animeId,
    ep,
    time: Math.max(0, Math.min(86400, time)),
    playing,
    updatedAt: Date.now(),
    hostToken
  });

  return NextResponse.json({ ok: true, room: code });
}
