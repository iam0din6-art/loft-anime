import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export interface PartyChatMessage {
  id: string;
  sender: string;
  text: string;
  reaction?: string;
  ts: number;
}

export interface PartyParticipant {
  id: string;
  name: string;
  isHost: boolean;
  lastSeen: number;
}

interface PartyState {
  animeId: number;
  ep: number;
  time: number;
  playing: boolean;
  seq: number;
  updatedAt: number;
  hostToken: string;
  hostName: string;
  messages: PartyChatMessage[];
  participants: Record<string, PartyParticipant>;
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

function sanitizePlainText(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/[<>&"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

const ALLOWED_REACTIONS = new Set(['🔥', '😂', '😭', '🤯', '❤️', '👏']);
const PARTICIPANT_TTL_MS = 25_000;

function pruneParticipants(participants: Record<string, PartyParticipant>, now: number) {
  for (const [id, p] of Object.entries(participants)) {
    if (now - p.lastSeen > PARTICIPANT_TTL_MS) {
      delete participants[id];
    }
  }
}

function purgeExpired() {
  const now = Date.now();
  const cutoff = now - 4 * 60 * 60 * 1000;
  for (const [k, v] of rooms.entries()) {
    pruneParticipants(v.participants, now);
    if (v.updatedAt < cutoff) rooms.delete(k);
  }
  while (rooms.size > 400) {
    const first = rooms.keys().next().value;
    if (first) rooms.delete(first);
    else break;
  }
}

function projectTime(state: PartyState, now: number): number {
  if (!state.playing) return Math.max(0, state.time);
  const elapsedSec = Math.max(0, (now - state.updatedAt) / 1000);
  // Clamp runaway projection if host went quiet for >5m
  return Math.max(0, state.time + Math.min(elapsedSec, 300));
}

function buildPublicSnapshot(code: string, state: PartyState, now: number) {
  pruneParticipants(state.participants, now);
  const members = Object.values(state.participants).sort((a, b) => Number(b.isHost) - Number(a.isHost) || b.lastSeen - a.lastSeen);
  const hostActive = members.some((m) => m.isHost);
  return {
    room: code,
    active: true,
    animeId: state.animeId,
    ep: state.ep,
    time: state.time,
    projectedTime: projectTime(state, now),
    playing: state.playing,
    seq: state.seq,
    updatedAt: state.updatedAt,
    serverTime: now,
    hostName: state.hostName,
    hostActive,
    participantCount: Math.max(1, members.length),
    members: members.slice(0, 24).map((m) => ({ name: m.name, isHost: m.isHost })),
    messages: state.messages.slice(-50)
  };
}

export async function GET(req: NextRequest, props: { params: Promise<{ room: string }> }) {
  const params = await props.params;
  const code = normalizeRoom(params.room);
  if (!code) {
    return NextResponse.json({ error: 'Invalid room code' }, { status: 400 });
  }
  purgeExpired();
  const now = Date.now();
  const state = rooms.get(code);
  if (!state) {
    return NextResponse.json(
      {
        room: code,
        active: false,
        serverTime: now,
        participantCount: 0,
        members: [],
        messages: []
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const sp = req.nextUrl.searchParams;
  const pid = sanitizePlainText(sp.get('pid'), 40).replace(/\s/g, '');
  const pname = sanitizePlainText(sp.get('name'), 28);
  const isHost = sp.get('role') === 'host';
  if (pid) {
    state.participants[pid] = {
      id: pid,
      name: pname || (isHost ? state.hostName || 'Host' : 'Guest'),
      isHost,
      lastSeen: now
    };
  }

  return NextResponse.json(buildPublicSnapshot(code, state, now), {
    headers: { 'Cache-Control': 'no-store' }
  });
}

export async function POST(req: NextRequest, props: { params: Promise<{ room: string }> }) {
  const params = await props.params;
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

  const now = Date.now();
  const existing = rooms.get(code);
  const pid = sanitizePlainText(body.pid, 40).replace(/\s/g, '');
  const senderName = sanitizePlainText(body.sender || body.name, 28);

  if (body.action === 'leave') {
    if (existing && pid) {
      delete existing.participants[pid];
    }
    return NextResponse.json({ ok: true, room: code, serverTime: now });
  }

  if (body.action === 'heartbeat') {
    if (!existing) {
      return NextResponse.json({ ok: false, active: false, room: code, serverTime: now });
    }
    if (pid) {
      const isHost = body.role === 'host';
      existing.participants[pid] = {
        id: pid,
        name: senderName || (isHost ? existing.hostName || 'Host' : 'Guest'),
        isHost,
        lastSeen: now
      };
    }
    return NextResponse.json({ ok: true, ...buildPublicSnapshot(code, existing, now) });
  }

  if (body.action === 'chat') {
    const sender = senderName || 'Guest';
    const text = sanitizePlainText(body.text, 240);
    const rawReaction = typeof body.reaction === 'string' ? body.reaction.trim() : '';
    const reaction = ALLOWED_REACTIONS.has(rawReaction) ? rawReaction : undefined;

    if (!text && !reaction) {
      return NextResponse.json({ error: 'Empty chat message' }, { status: 400 });
    }

    const baseState: PartyState = existing ?? {
      animeId: Math.max(1, Number(body.animeId) || 1),
      ep: Math.max(1, Number(body.ep) || 1),
      time: 0,
      playing: true,
      seq: 1,
      updatedAt: now,
      hostToken: '',
      hostName: 'Host',
      messages: [],
      participants: {}
    };

    if (pid) {
      baseState.participants[pid] = {
        id: pid,
        name: sender,
        isHost: body.role === 'host',
        lastSeen: now
      };
    }

    const msg: PartyChatMessage = {
      id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      sender,
      text: text || reaction || '',
      reaction,
      ts: now
    };

    baseState.messages = [...baseState.messages, msg].slice(-50);
    rooms.set(code, baseState);
    return NextResponse.json({
      ok: true,
      message: msg,
      ...buildPublicSnapshot(code, baseState, now)
    });
  }

  const animeId = Number(body.animeId);
  const ep = Number(body.ep);
  const rawTime = Number(body.time);
  const time = Number.isFinite(rawTime) ? Math.max(0, Math.min(86400, rawTime)) : 0;
  const playing = body.playing === undefined ? true : Boolean(body.playing);
  const hostToken = String(body.hostToken || '').slice(0, 64);
  const hostName = senderName || existing?.hostName || 'Host';

  if (!Number.isInteger(animeId) || animeId <= 0 || !Number.isInteger(ep) || ep < 1 || ep > 5000) {
    return NextResponse.json({ error: 'Invalid state fields' }, { status: 400 });
  }

  // Only allow host who created room (or when room has no host token yet) to mutate playback state
  if (existing && existing.hostToken && hostToken && existing.hostToken !== hostToken) {
    // Still register participant heartbeat & return authoritative state without corrupting host state
    if (pid) {
      existing.participants[pid] = {
        id: pid,
        name: senderName || 'Guest',
        isHost: false,
        lastSeen: now
      };
    }
    return NextResponse.json({ ok: false, rejected: true, ...buildPublicSnapshot(code, existing, now) });
  }

  const participants = existing?.participants ?? {};
  if (pid) {
    participants[pid] = {
      id: pid,
      name: hostName,
      isHost: true,
      lastSeen: now
    };
  }

  const stateChanged =
    !existing ||
    existing.animeId !== animeId ||
    existing.ep !== ep ||
    existing.playing !== playing ||
    Math.abs(projectTime(existing, now) - time) > 1.2;

  const nextState: PartyState = {
    animeId,
    ep,
    time,
    playing,
    seq: (existing?.seq ?? 0) + (stateChanged ? 1 : 0),
    updatedAt: now,
    hostToken: existing?.hostToken || hostToken,
    hostName,
    messages: existing?.messages ?? [],
    participants
  };

  rooms.set(code, nextState);
  return NextResponse.json({ ok: true, ...buildPublicSnapshot(code, nextState, now) });
}
