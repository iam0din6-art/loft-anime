import { NextRequest, NextResponse } from 'next/server';
import { clearAnimeApiCaches, resolveHlsFromEndpoints } from '@/lib/anime-api';
import { SITE_VERSION, getEnvMaintenanceSections } from '@/lib/site-status';

export const dynamic = 'force-dynamic';

type ServiceStatus = 'ok' | 'degraded' | 'down';

interface ServiceProbe {
  id: 'anilist' | 'hls' | 'subtitles' | 'manga' | 'aniskip' | 'oauth' | 'party';
  status: ServiceStatus;
  latencyMs: number;
  detail?: string;
}

interface HealthSnapshot {
  ok: boolean;
  degraded: boolean;
  version: string;
  checkedAt: string;
  totalLatencyMs: number;
  maintenanceSections: ReturnType<typeof getEnvMaintenanceSections>;
  services: ServiceProbe[];
}

const gHealth = globalThis as typeof globalThis & {
  __loftHealthCache?: { data: HealthSnapshot; expiresAt: number };
  __loftPartyRooms?: Map<string, unknown>;
};

async function runTimed<T>(fn: () => Promise<T>): Promise<{ value?: T; latencyMs: number; error?: unknown }> {
  const start = Date.now();
  try {
    const value = await fn();
    return { value, latencyMs: Date.now() - start };
  } catch (error) {
    return { error, latencyMs: Date.now() - start };
  }
}

async function probeAniList(): Promise<ServiceProbe> {
  const res = await runTimed(async () => {
    const r = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: 'query { Page(perPage: 1) { media(type: ANIME) { id } } }' }),
      signal: AbortSignal.timeout(4000),
      cache: 'no-store'
    });
    if (!r.ok) return { ok: false, code: r.status };
    const j = (await r.json()) as { data?: { Page?: { media?: unknown[] } } };
    return { ok: Array.isArray(j.data?.Page?.media), code: r.status };
  });
  if (res.error || !res.value) {
    return { id: 'anilist', status: 'down', latencyMs: res.latencyMs, detail: 'Timeout / Network error' };
  }
  return {
    id: 'anilist',
    status: res.value.ok ? 'ok' : res.value.code >= 500 ? 'down' : 'degraded',
    latencyMs: res.latencyMs,
    detail: `HTTP ${res.value.code}`
  };
}

async function probeHls(): Promise<ServiceProbe> {
  const res = await runTimed(async () => {
    const data = await resolveHlsFromEndpoints({
      anilistId: 154587,
      title: "Frieren: Beyond Journey's End",
      ep: 1,
      audio: 'sub'
    });
    return { count: data.sources.length, tracks: data.tracks.length };
  });
  if (res.error || !res.value || res.value.count === 0) {
    return { id: 'hls', status: 'degraded', latencyMs: res.latencyMs, detail: 'Embed mirrors active (0 direct HLS)' };
  }
  return {
    id: 'hls',
    status: 'ok',
    latencyMs: res.latencyMs,
    detail: `${res.value.count} stream${res.value.count === 1 ? '' : 's'} resolved`
  };
}

async function probeSubtitles(): Promise<ServiceProbe> {
  const res = await runTimed(async () => {
    const r = await fetch('https://opensubtitles-v3.strem.io/subtitles/series/tt21209876:1:1.json', {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
      cache: 'no-store'
    });
    if (!r.ok) return { ok: false, count: 0, code: r.status };
    const j = (await r.json()) as { subtitles?: unknown[] };
    const count = Array.isArray(j.subtitles) ? j.subtitles.length : 0;
    return { ok: count > 0, count, code: r.status };
  });
  if (res.error || !res.value) {
    return { id: 'subtitles', status: 'degraded', latencyMs: res.latencyMs, detail: 'OpenSubtitles timeout' };
  }
  return {
    id: 'subtitles',
    status: res.value.ok ? 'ok' : 'degraded',
    latencyMs: res.latencyMs,
    detail: res.value.ok ? `${res.value.count} tracks probed` : `HTTP ${res.value.code}`
  };
}

async function probeManga(): Promise<ServiceProbe> {
  const res = await runTimed(async () => {
    const r = await fetch('https://api.mangadex.org/manga?limit=1', {
      headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft-Guardian/2.6' },
      signal: AbortSignal.timeout(4000),
      cache: 'no-store'
    });
    if (!r.ok) return { ok: false, code: r.status };
    const j = (await r.json()) as { data?: unknown[] };
    return { ok: Array.isArray(j.data), code: r.status };
  });
  if (res.error || !res.value) {
    return { id: 'manga', status: 'down', latencyMs: res.latencyMs, detail: 'MangaDex unreachable' };
  }
  return {
    id: 'manga',
    status: res.value.ok ? 'ok' : res.value.code >= 500 ? 'down' : 'degraded',
    latencyMs: res.latencyMs,
    detail: `HTTP ${res.value.code}`
  };
}

async function probeAniSkip(): Promise<ServiceProbe> {
  const res = await runTimed(async () => {
    const r = await fetch('https://api.aniskip.com/v2/skip-times/52991/1?types=op&episodeLength=0', {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
      cache: 'no-store'
    });
    return { ok: r.ok || r.status === 404, code: r.status };
  });
  if (res.error || !res.value) {
    return { id: 'aniskip', status: 'degraded', latencyMs: res.latencyMs, detail: 'AniSkip timeout' };
  }
  return {
    id: 'aniskip',
    status: res.value.ok ? 'ok' : 'degraded',
    latencyMs: res.latencyMs,
    detail: `HTTP ${res.value.code}`
  };
}

function probeOAuthConfig(): ServiceProbe {
  const hasDiscord = Boolean(process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET);
  return {
    id: 'oauth',
    status: hasDiscord ? 'ok' : 'degraded',
    latencyMs: 0,
    detail: hasDiscord ? 'Discord OAuth active' : 'Discord OAuth optional'
  };
}

function probeWatchParty(): ServiceProbe {
  const activeRooms = gHealth.__loftPartyRooms?.size ?? 0;
  return {
    id: 'party',
    status: 'ok',
    latencyMs: 0,
    detail: `${activeRooms} room${activeRooms === 1 ? '' : 's'} active`
  };
}

export async function GET(req: NextRequest) {
  const fresh = req.nextUrl.searchParams.get('fresh') === '1';
  if (!fresh && gHealth.__loftHealthCache && Date.now() < gHealth.__loftHealthCache.expiresAt) {
    return NextResponse.json(gHealth.__loftHealthCache.data, {
      status: 200,
      headers: { 'Cache-Control': 'no-store, max-age=0' }
    });
  }

  const start = Date.now();
  const [anilist, hls, subtitles, manga, aniskip] = await Promise.all([
    probeAniList(),
    probeHls(),
    probeSubtitles(),
    probeManga(),
    probeAniSkip()
  ]);
  const oauth = probeOAuthConfig();
  const party = probeWatchParty();

  const services: ServiceProbe[] = [anilist, hls, subtitles, manga, aniskip, party, oauth];
  const hasCoreOutage = [anilist, manga].some((s) => s.status === 'down');
  const degraded = services.some((s) => s.status === 'degraded' || s.status === 'down');

  const snapshot: HealthSnapshot = {
    ok: !hasCoreOutage,
    degraded,
    version: SITE_VERSION,
    checkedAt: new Date().toISOString(),
    totalLatencyMs: Date.now() - start,
    maintenanceSections: getEnvMaintenanceSections(),
    services
  };

  gHealth.__loftHealthCache = { data: snapshot, expiresAt: Date.now() + 25_000 };

  return NextResponse.json(snapshot, {
    status: 200,
    headers: { 'Cache-Control': 'no-store, max-age=0' }
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { action?: string };
    if (body.action === 'flush-cache') {
      clearAnimeApiCaches();
      gHealth.__loftHealthCache = undefined;
      return NextResponse.json({ ok: true, flushed: true });
    }
  } catch {
    // ignore malformed body
  }
  return NextResponse.json({ ok: false }, { status: 400 });
}
