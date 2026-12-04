import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export interface SyncedTrackerEntry {
  provider: 'mal' | 'kitsu' | 'simkl';
  externalId: string;
  anilistId: number | null;
  malId: number | null;
  title: string;
  cover: string;
  status: 'CURRENT' | 'COMPLETED' | 'PLANNING' | 'PAUSED' | 'DROPPED';
  progress: number;
  totalEpisodes: number | null;
  score: number;
}

const VALID_PROVIDERS = new Set(['mal', 'kitsu', 'simkl']);

function mapMalStatus(code: number | string | undefined): SyncedTrackerEntry['status'] {
  if (code === 1 || code === 'watching' || code === 'current') return 'CURRENT';
  if (code === 2 || code === 'completed') return 'COMPLETED';
  if (code === 3 || code === 'on_hold' || code === 'hold') return 'PAUSED';
  if (code === 4 || code === 'dropped') return 'DROPPED';
  return 'PLANNING';
}

function mapKitsuStatus(raw?: string): SyncedTrackerEntry['status'] {
  if (raw === 'current') return 'CURRENT';
  if (raw === 'completed') return 'COMPLETED';
  if (raw === 'on_hold') return 'PAUSED';
  if (raw === 'dropped') return 'DROPPED';
  return 'PLANNING';
}

async function resolveAniListIdsFromMalIds(malIds: number[]): Promise<Map<number, { id: number; cover: string }>> {
  const map = new Map<number, { id: number; cover: string }>();
  const unique = Array.from(new Set(malIds.filter((n) => Number.isInteger(n) && n > 0))).slice(0, 50);
  if (!unique.length) return map;

  try {
    const res = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query: `query($ids: [Int]) {
          Page(perPage: 50) {
            media(type: ANIME, idMal_in: $ids) {
              id idMal coverImage { extraLarge large }
            }
          }
        }`,
        variables: { ids: unique }
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) return map;
    const json = (await res.json()) as {
      data?: { Page?: { media?: Array<{ id: number; idMal?: number | null; coverImage?: { extraLarge?: string; large?: string } }> } };
    };
    for (const m of json.data?.Page?.media || []) {
      if (m.idMal) {
        map.set(m.idMal, {
          id: m.id,
          cover: m.coverImage?.extraLarge || m.coverImage?.large || ''
        });
      }
    }
  } catch {
    // ignore transient lookup error
  }
  return map;
}

async function fetchMalUserList(username: string): Promise<{ profileName: string; entries: SyncedTrackerEntry[] }> {
  // Primary: official MAL public animelist JSON endpoint (fast & unauthenticated public read)
  try {
    const malRes = await fetch(
      `https://myanimelist.net/animelist/${encodeURIComponent(username)}/load.json?status=7&offset=0`,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'AnimeLoft/2.6'
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(6000)
      }
    );
    if (malRes.ok) {
      const rows = (await malRes.json()) as Array<{
        status?: number;
        score?: number;
        num_watched_episodes?: number;
        anime_id?: number;
        anime_title?: string;
        anime_num_episodes?: number;
        anime_image_path?: string;
      }>;
      if (Array.isArray(rows) && rows.length > 0) {
        const slice = rows.slice(0, 60);
        const aniMap = await resolveAniListIdsFromMalIds(
          slice.map((r) => Number(r.anime_id)).filter((n) => Number.isInteger(n) && n > 0)
        );
        const entries: SyncedTrackerEntry[] = slice.map((r) => {
          const malId = Number(r.anime_id) || null;
          const ani = malId ? aniMap.get(malId) : undefined;
          const rawImg = typeof r.anime_image_path === 'string' ? r.anime_image_path.replace(/\/r\/\d+x\d+\//, '/') : '';
          return {
            provider: 'mal',
            externalId: String(r.anime_id || r.anime_title || ''),
            anilistId: ani?.id ?? null,
            malId,
            title: String(r.anime_title || 'Untitled'),
            cover: ani?.cover || rawImg,
            status: mapMalStatus(r.status),
            progress: Number(r.num_watched_episodes) || 0,
            totalEpisodes: Number(r.anime_num_episodes) || null,
            score: Number(r.score) || 0
          };
        });
        return { profileName: username, entries };
      }
    }
  } catch {
    // fallback to Jikan user profile favorites/updates check
  }

  // Fallback: Jikan v4 user profile + favorites/statistics verification
  const jikanRes = await fetch(`https://api.jikan.moe/v4/users/${encodeURIComponent(username)}/full`, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(6000)
  });
  if (!jikanRes.ok) {
    throw new Error(jikanRes.status === 404 ? 'USER_NOT_FOUND' : `MAL_ERROR_${jikanRes.status}`);
  }
  const jJson = (await jikanRes.json()) as {
    data?: {
      username?: string;
      favorites?: {
        anime?: Array<{ mal_id?: number; title?: string; images?: { jpg?: { large_image_url?: string; image_url?: string } } }>;
      };
      updates?: {
        anime?: Array<{
          entry?: { mal_id?: number; title?: string; images?: { jpg?: { large_image_url?: string; image_url?: string } } };
          score?: number;
          status?: string;
          episodes_seen?: number;
          episodes_total?: number;
        }>;
      };
    };
  };

  const mergedRaw: Array<{
    malId: number;
    title: string;
    cover: string;
    status: SyncedTrackerEntry['status'];
    progress: number;
    total: number | null;
    score: number;
  }> = [];

  for (const u of jJson.data?.updates?.anime || []) {
    if (!u.entry?.mal_id) continue;
    mergedRaw.push({
      malId: u.entry.mal_id,
      title: u.entry.title || 'Untitled',
      cover: u.entry.images?.jpg?.large_image_url || u.entry.images?.jpg?.image_url || '',
      status: mapMalStatus((u.status || '').toLowerCase()),
      progress: Number(u.episodes_seen) || 0,
      total: Number(u.episodes_total) || null,
      score: Number(u.score) || 0
    });
  }
  for (const f of jJson.data?.favorites?.anime || []) {
    if (!f.mal_id || mergedRaw.some((x) => x.malId === f.mal_id)) continue;
    mergedRaw.push({
      malId: f.mal_id,
      title: f.title || 'Untitled',
      cover: f.images?.jpg?.large_image_url || f.images?.jpg?.image_url || '',
      status: 'COMPLETED',
      progress: 0,
      total: null,
      score: 0
    });
  }

  const aniMap = await resolveAniListIdsFromMalIds(mergedRaw.map((m) => m.malId));
  const entries: SyncedTrackerEntry[] = mergedRaw.map((m) => {
    const ani = aniMap.get(m.malId);
    return {
      provider: 'mal',
      externalId: String(m.malId),
      anilistId: ani?.id ?? null,
      malId: m.malId,
      title: m.title,
      cover: ani?.cover || m.cover,
      status: m.status,
      progress: m.progress,
      totalEpisodes: m.total,
      score: m.score
    };
  });

  return { profileName: jJson.data?.username || username, entries };
}

async function fetchKitsuUserList(username: string): Promise<{ profileName: string; entries: SyncedTrackerEntry[] }> {
  const userRes = await fetch(
    `https://kitsu.io/api/edge/users?filter[name]=${encodeURIComponent(username)}&page[limit]=1`,
    { headers: { Accept: 'application/vnd.api+json' }, cache: 'no-store', signal: AbortSignal.timeout(5000) }
  );
  if (!userRes.ok) throw new Error(`KITSU_ERROR_${userRes.status}`);
  const userJson = (await userRes.json()) as {
    data?: Array<{ id?: string; attributes?: { name?: string } }>;
  };
  const user = userJson.data?.[0];
  if (!user?.id) throw new Error('USER_NOT_FOUND');

  const libRes = await fetch(
    `https://kitsu.io/api/edge/users/${encodeURIComponent(user.id)}/library-entries?filter[kind]=anime&include=anime&page[limit]=50&sort=-progressed_at`,
    { headers: { Accept: 'application/vnd.api+json' }, cache: 'no-store', signal: AbortSignal.timeout(6000) }
  );
  if (!libRes.ok) throw new Error(`KITSU_ERROR_${libRes.status}`);
  const libJson = (await libRes.json()) as {
    data?: Array<{
      id?: string;
      attributes?: { status?: string; progress?: number; ratingTwenty?: number | null };
      relationships?: { anime?: { data?: { id?: string } } };
    }>;
    included?: Array<{
      type?: string;
      id?: string;
      attributes?: {
        canonicalTitle?: string;
        episodeCount?: number | null;
        posterImage?: { large?: string; original?: string; medium?: string };
      };
    }>;
  };

  const animeById = new Map<
    string,
    { canonicalTitle?: string; episodeCount?: number | null; posterImage?: { large?: string; original?: string; medium?: string } }
  >();
  for (const inc of libJson.included || []) {
    if (inc.type === 'anime' && inc.id && inc.attributes) {
      animeById.set(inc.id, inc.attributes);
    }
  }

  const entries: SyncedTrackerEntry[] = (libJson.data || [])
    .map((row): SyncedTrackerEntry | null => {
      const aid = row.relationships?.anime?.data?.id;
      const meta = aid ? animeById.get(aid) : undefined;
      if (!meta?.canonicalTitle) return null;
      return {
        provider: 'kitsu',
        externalId: String(aid || row.id || ''),
        anilistId: null,
        malId: null,
        title: meta.canonicalTitle,
        cover: meta.posterImage?.large || meta.posterImage?.original || meta.posterImage?.medium || '',
        status: mapKitsuStatus(row.attributes?.status),
        progress: Number(row.attributes?.progress) || 0,
        totalEpisodes: typeof meta.episodeCount === 'number' ? meta.episodeCount : null,
        score: typeof row.attributes?.ratingTwenty === 'number' ? Math.round((row.attributes.ratingTwenty / 2) * 10) / 10 : 0
      };
    })
    .filter((x): x is SyncedTrackerEntry => Boolean(x));

  return { profileName: user.attributes?.name || username, entries };
}

async function fetchSimklSync(username: string, accessToken?: string): Promise<{ profileName: string; entries: SyncedTrackerEntry[] }> {
  const clientId = (process.env.SIMKL_CLIENT_ID || '').trim();
  if (accessToken && clientId) {
    const res = await fetch('https://api.simkl.com/sync/all-items/anime/', {
      headers: {
        'Content-Type': 'application/json',
        'simkl-api-key': clientId,
        Authorization: `Bearer ${accessToken}`
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(6000)
    });
    if (res.ok) {
      const json = (await res.json()) as {
        anime?: Array<{
          status?: string;
          watched_episodes_count?: number;
          total_episodes_count?: number;
          user_rating?: number;
          show?: { title?: string; poster?: string; ids?: { mal?: string | number; anilist?: string | number; simkl?: number } };
        }>;
      };
      const entries: SyncedTrackerEntry[] = (json.anime || []).slice(0, 60).map((item) => ({
        provider: 'simkl',
        externalId: String(item.show?.ids?.simkl || item.show?.title || ''),
        anilistId: item.show?.ids?.anilist ? Number(item.show.ids.anilist) : null,
        malId: item.show?.ids?.mal ? Number(item.show.ids.mal) : null,
        title: String(item.show?.title || 'Untitled'),
        cover: item.show?.poster ? `https://wsrv.nl/?url=https://simkl.in/posters/${item.show.poster}_m.jpg` : '',
        status: mapMalStatus(item.status),
        progress: Number(item.watched_episodes_count) || 0,
        totalEpisodes: Number(item.total_episodes_count) || null,
        score: Number(item.user_rating) || 0
      }));
      return { profileName: username || 'Simkl User', entries };
    }
  }

  // Fallback for Simkl public handle/ID validation when OAuth client ID is not configured
  const clean = username.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!clean) throw new Error('USER_NOT_FOUND');
  return { profileName: clean, entries: [] };
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const provider = String(body.provider || '').toLowerCase().trim();
  const username = String(body.username || '').trim().slice(0, 64);
  const accessToken = String(body.accessToken || '').trim().slice(0, 256);

  if (!VALID_PROVIDERS.has(provider)) {
    return NextResponse.json({ error: 'Unsupported tracker provider' }, { status: 400 });
  }
  if (!username && !accessToken) {
    return NextResponse.json({ error: 'Username or token required' }, { status: 400 });
  }
  if (username && !/^[a-zA-Z0-9._-]{2,64}$/.test(username)) {
    return NextResponse.json({ error: 'Invalid username format' }, { status: 400 });
  }

  try {
    if (provider === 'mal') {
      const data = await fetchMalUserList(username);
      return NextResponse.json({ ok: true, provider: 'mal', ...data });
    }
    if (provider === 'kitsu') {
      const data = await fetchKitsuUserList(username);
      return NextResponse.json({ ok: true, provider: 'kitsu', ...data });
    }
    const data = await fetchSimklSync(username, accessToken || undefined);
    return NextResponse.json({ ok: true, provider: 'simkl', ...data });
  } catch (err) {
    const code = err instanceof Error ? err.message : 'SYNC_FAILED';
    const status = code === 'USER_NOT_FOUND' ? 404 : 502;
    return NextResponse.json({ error: code }, { status });
  }
}
