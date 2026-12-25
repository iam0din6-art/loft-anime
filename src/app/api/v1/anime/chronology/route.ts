import { NextRequest } from 'next/server';
import { queryAniList, serverAdultEnabled } from '@/lib/anilist';
import { upgradeCoverUrl } from '@/lib/anilist-helpers';

export const dynamic = 'force-dynamic';

export interface ChronologyItem {
  id: number;
  title: string;
  romaji: string | null;
  format: string | null;
  status: string | null;
  seasonYear: number | null;
  startDate: { year: number | null; month: number | null; day: number | null };
  episodes: number | null;
  averageScore: number | null;
  cover: string;
  isAdult: boolean;
  isMain: boolean;
  isCurrent: boolean;
  relationTag: 'MAIN' | 'MOVIE' | 'SIDE_STORY' | 'SPIN_OFF' | 'ALTERNATIVE' | 'SUMMARY' | 'EXTRA';
  step: number;
}

interface RawMediaNode {
  id: number;
  type?: string | null;
  isAdult?: boolean | null;
  format?: string | null;
  status?: string | null;
  seasonYear?: number | null;
  episodes?: number | null;
  averageScore?: number | null;
  startDate?: { year?: number | null; month?: number | null; day?: number | null } | null;
  title?: { english?: string | null; romaji?: string | null; native?: string | null } | null;
  coverImage?: { extraLarge?: string | null; large?: string | null; medium?: string | null } | null;
  bannerImage?: string | null;
  relations?: {
    edges?: Array<{
      relationType?: string | null;
      node?: {
        id: number;
        type?: string | null;
        format?: string | null;
        isAdult?: boolean | null;
      } | null;
    } | null> | null;
  } | null;
}

interface CachedChronology {
  items: ChronologyItem[];
  expiresAt: number;
}

const g = globalThis as typeof globalThis & {
  __loftChronologyCache?: Map<string, CachedChronology>;
};
const chronologyCache = g.__loftChronologyCache ?? (g.__loftChronologyCache = new Map());

const FOLLOW_RELATIONS = new Set([
  'PREQUEL',
  'SEQUEL',
  'PARENT',
  'SIDE_STORY',
  'SPIN_OFF',
  'ALTERNATIVE',
  'SUMMARY'
]);

const MAIN_RELATIONS = new Set(['PREQUEL', 'SEQUEL']);
const MAX_NODES = 48;
const MAX_DEPTH = 10;

const BATCH_QUERY = `query($ids: [Int]) {
  Page(page: 1, perPage: 25) {
    media(id_in: $ids, type: ANIME) {
      id
      type
      isAdult
      format
      status
      seasonYear
      episodes
      averageScore
      startDate { year month day }
      title { english romaji native }
      coverImage { extraLarge large medium }
      bannerImage
      relations {
        edges {
          relationType
          node {
            id
            type
            format
            isAdult
          }
        }
      }
    }
  }
}`;

function dateKey(n: RawMediaNode): number {
  const y = n.startDate?.year || n.seasonYear || 0;
  if (!y) {
    // Announced entries without a year belong at the end chronologically
    return n.status === 'NOT_YET_RELEASED' ? 99999999 : 99990000;
  }
  const m = n.startDate?.month || 13;
  const d = n.startDate?.day || 32;
  return y * 10000 + m * 100 + d;
}

function classifyTag(
  node: RawMediaNode,
  isMain: boolean,
  edgeHint: string | null
): ChronologyItem['relationTag'] {
  if (node.format === 'MOVIE') return isMain ? 'MOVIE' : edgeHint === 'SUMMARY' ? 'SUMMARY' : 'MOVIE';
  if (isMain) return 'MAIN';
  if (edgeHint === 'SIDE_STORY') return 'SIDE_STORY';
  if (edgeHint === 'SPIN_OFF') return 'SPIN_OFF';
  if (edgeHint === 'SUMMARY') return 'SUMMARY';
  if (edgeHint === 'ALTERNATIVE') return 'ALTERNATIVE';
  return 'EXTRA';
}

function topologicalChronologicalSort(
  nodes: RawMediaNode[],
  orderedEdges: Array<[number, number]>
): RawMediaNode[] {
  const byId = new Map<number, RawMediaNode>();
  const indeg = new Map<number, number>();
  const adj = new Map<number, Set<number>>();

  for (const n of nodes) {
    byId.set(n.id, n);
    indeg.set(n.id, 0);
    adj.set(n.id, new Set());
  }

  for (const [from, to] of orderedEdges) {
    if (!byId.has(from) || !byId.has(to) || from === to) continue;
    const set = adj.get(from)!;
    if (!set.has(to)) {
      set.add(to);
      indeg.set(to, (indeg.get(to) || 0) + 1);
    }
  }

  const ready: RawMediaNode[] = [];
  for (const [id, deg] of indeg.entries()) {
    if (deg === 0) ready.push(byId.get(id)!);
  }

  const result: RawMediaNode[] = [];
  const placed = new Set<number>();

  while (ready.length > 0) {
    ready.sort((a, b) => {
      const diff = dateKey(a) - dateKey(b);
      if (diff !== 0) return diff;
      return a.id - b.id;
    });
    const cur = ready.shift()!;
    if (placed.has(cur.id)) continue;
    placed.add(cur.id);
    result.push(cur);
    for (const nextId of adj.get(cur.id) || []) {
      const nextDeg = (indeg.get(nextId) || 1) - 1;
      indeg.set(nextId, nextDeg);
      if (nextDeg === 0) {
        const nextNode = byId.get(nextId);
        if (nextNode) ready.push(nextNode);
      }
    }
  }

  // Fallback for any cycle left over
  if (result.length < nodes.length) {
    const rest = nodes.filter((n) => !placed.has(n.id)).sort((a, b) => dateKey(a) - dateKey(b) || a.id - b.id);
    result.push(...rest);
  }

  return result;
}

export async function GET(req: NextRequest) {
  const rawId = req.nextUrl.searchParams.get('id') || '';
  const seedId = Number(rawId);
  if (!Number.isInteger(seedId) || seedId <= 0) {
    return Response.json({ error: 'Invalid anime ID' }, { status: 400 });
  }

  const allowAdult = await serverAdultEnabled();
  const cacheKey = `chron-v1:${allowAdult ? 'nsfw' : 'sfw'}:${seedId}`;
  const cached = chronologyCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return Response.json(
      { items: cached.items },
      { headers: { 'Cache-Control': allowAdult ? 'private, max-age=1800' : 'public, max-age=21600' } }
    );
  }

  try {
    const nodesById = new Map<number, RawMediaNode>();
    const mainSet = new Set<number>([seedId]);
    const edgeHints = new Map<number, string>();
    const seqEdges: Array<[number, number]> = [];
    const queued = new Set<number>([seedId]);
    let frontier: number[] = [seedId];

    // Phase 1: Explore full PREQUEL/SEQUEL chain first (prioritizing main story order)
    // Phase 2: Collect adjacent side stories/movies/spin-offs within remaining budget
    for (let depth = 0; depth < MAX_DEPTH && frontier.length > 0 && nodesById.size < MAX_NODES; depth++) {
      const batch = frontier.slice(0, 24);
      frontier = frontier.slice(24);

      const data = await queryAniList<{ Page?: { media?: RawMediaNode[] } }>(BATCH_QUERY, { ids: batch });
      const fetched = data?.Page?.media || [];

      for (const node of fetched) {
        if (!node || !node.id || nodesById.has(node.id)) continue;
        if (node.isAdult && !allowAdult) continue;
        if (node.format === 'MUSIC') continue;
        nodesById.set(node.id, node);

        const isNodeMain = mainSet.has(node.id);

        for (const edge of node.relations?.edges || []) {
          const relType = edge?.relationType;
          const target = edge?.node;
          if (!relType || !target || target.type !== 'ANIME') continue;
          if (target.isAdult && !allowAdult) continue;
          if (target.format === 'MUSIC') continue;
          if (!FOLLOW_RELATIONS.has(relType)) continue;

          if (relType === 'SEQUEL') {
            seqEdges.push([node.id, target.id]);
          } else if (relType === 'PREQUEL') {
            seqEdges.push([target.id, node.id]);
          }

          if (isNodeMain && MAIN_RELATIONS.has(relType)) {
            mainSet.add(target.id);
          }
          if (!edgeHints.has(target.id) || (MAIN_RELATIONS.has(relType) && !MAIN_RELATIONS.has(edgeHints.get(target.id)!))) {
            edgeHints.set(target.id, relType);
          }

          if (!queued.has(target.id) && queued.size < MAX_NODES) {
            queued.add(target.id);
            if (MAIN_RELATIONS.has(relType)) {
              frontier.unshift(target.id);
            } else if (depth < 3) {
              frontier.push(target.id);
            }
          }
        }
      }
    }

    const seedNode = nodesById.get(seedId);
    if (!seedNode) {
      return Response.json({ items: [] }, { headers: { 'Cache-Control': 'no-store' } });
    }

    // Re-propagate mainSet transitively over PREQUEL/SEQUEL edges found across hops
    let changed = true;
    while (changed) {
      changed = false;
      for (const [from, to] of seqEdges) {
        if (!nodesById.has(from) || !nodesById.has(to)) continue;
        if (mainSet.has(from) && !mainSet.has(to)) {
          mainSet.add(to);
          changed = true;
        } else if (mainSet.has(to) && !mainSet.has(from)) {
          mainSet.add(from);
          changed = true;
        }
      }
    }

    const sortedNodes = topologicalChronologicalSort(Array.from(nodesById.values()), seqEdges);

    // Filter out pure ALTERNATIVE reboots if they duplicate? No—keep them tagged as ALTERNATIVE under Extras
    const items: ChronologyItem[] = sortedNodes.map((n, idx) => {
      const isMain = mainSet.has(n.id);
      const rawCover =
        n.coverImage?.extraLarge || n.coverImage?.large || n.coverImage?.medium || n.bannerImage || '';
      const cover = upgradeCoverUrl(rawCover) || '';
      return {
        id: n.id,
        title: n.title?.english || n.title?.romaji || n.title?.native || `Anime #${n.id}`,
        romaji: n.title?.romaji || null,
        format: n.format || null,
        status: n.status || null,
        seasonYear: n.seasonYear || n.startDate?.year || null,
        startDate: {
          year: n.startDate?.year ?? null,
          month: n.startDate?.month ?? null,
          day: n.startDate?.day ?? null
        },
        episodes: n.episodes ?? null,
        averageScore: n.averageScore ?? null,
        cover,
        isAdult: Boolean(n.isAdult),
        isMain,
        isCurrent: n.id === seedId,
        relationTag: classifyTag(n, isMain, edgeHints.get(n.id) || null),
        step: idx + 1
      };
    });

    if (chronologyCache.size > 300) {
      const oldest = chronologyCache.keys().next().value;
      if (oldest !== undefined) chronologyCache.delete(oldest);
    }
    chronologyCache.set(cacheKey, {
      items,
      expiresAt: Date.now() + 6 * 60 * 60 * 1000
    });

    return Response.json(
      { items },
      { headers: { 'Cache-Control': allowAdult ? 'private, max-age=1800' : 'public, max-age=21600' } }
    );
  } catch {
    return Response.json({ items: [], error: 'Chronology unavailable' }, { status: 502 });
  }
}
