import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export interface SkipInterval {
  type: 'op' | 'ed';
  startTime: number;
  endTime: number;
}

const g = globalThis as typeof globalThis & {
  __loftSkipCache?: Map<string, { intervals: SkipInterval[]; expiresAt: number }>;
};
const skipCache = g.__loftSkipCache ?? (g.__loftSkipCache = new Map());

export async function GET(req: NextRequest) {
  const malId = Number(req.nextUrl.searchParams.get('malId'));
  const ep = Math.max(1, Number(req.nextUrl.searchParams.get('ep')) || 1);

  if (!Number.isInteger(malId) || malId <= 0) {
    return NextResponse.json({ intervals: [] });
  }

  const key = `${malId}:${ep}`;
  const hit = skipCache.get(key);
  if (hit && Date.now() < hit.expiresAt) {
    return NextResponse.json({ intervals: hit.intervals });
  }

  try {
    const res = await fetch(
      `https://api.aniskip.com/v2/skip-times/${malId}/${ep}?types=op&types=ed&episodeLength=0`,
      {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(3000)
      }
    );

    const intervals: SkipInterval[] = [];
    if (res.ok) {
      const json = (await res.json()) as {
        found?: boolean;
        results?: { skipType?: string; interval?: { startTime?: number; endTime?: number } }[];
      };
      if (json.found && Array.isArray(json.results)) {
        for (const r of json.results) {
          if (
            (r.skipType === 'op' || r.skipType === 'ed') &&
            typeof r.interval?.startTime === 'number' &&
            typeof r.interval?.endTime === 'number'
          ) {
            intervals.push({
              type: r.skipType,
              startTime: r.interval.startTime,
              endTime: r.interval.endTime
            });
          }
        }
      }
    }

    if (skipCache.size > 300) {
      const first = skipCache.keys().next().value;
      if (first) skipCache.delete(first);
    }
    skipCache.set(key, { intervals, expiresAt: Date.now() + 60 * 60 * 1000 });
    return NextResponse.json({ intervals });
  } catch {
    return NextResponse.json({ intervals: [] });
  }
}
