import { NextRequest, NextResponse } from 'next/server';
import { DEFAULT_SERVERS, buildEmbedUrl } from '@/lib/servers';

export const dynamic = 'force-dynamic';

interface HealthEntry {
  ok: boolean;
  checkedAt: number;
}

const healthCache = new Map<string, HealthEntry>();
const CACHE_TTL_MS = 3 * 60 * 1000;

function setHealthCache(url: string, ok: boolean, checkedAt: number) {
  if (healthCache.size > 300) {
    const first = healthCache.keys().next().value;
    if (first) healthCache.delete(first);
  }
  healthCache.set(url, { ok, checkedAt });
}

async function probeEmbed(url: string): Promise<boolean> {
  const now = Date.now();
  const cached = healthCache.get(url);
  if (cached && now - cached.checkedAt < CACHE_TTL_MS) {
    return cached.ok;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });

    if (!res.ok) {
      setHealthCache(url, false, now);
      return false;
    }

    if (res.url.includes('suspendedpage') || res.url.includes('cgi-sys')) {
      setHealthCache(url, false, now);
      return false;
    }

    const snippet = (await res.text()).slice(0, 2048).toLowerCase();
    const looksBroken =
      snippet.includes('<title>error - megaplay</title>') ||
      snippet.includes('account suspended') ||
      snippet.includes('404: this page could not be found');

    const ok = !looksBroken;
    setHealthCache(url, ok, now);
    return ok;
  } catch {
    setHealthCache(url, false, now);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: NextRequest) {
  const anilistId = Number(req.nextUrl.searchParams.get('anilistId'));
  const malIdRaw = req.nextUrl.searchParams.get('malId');
  const malId = malIdRaw ? Number(malIdRaw) : null;
  const ep = Math.max(1, Number(req.nextUrl.searchParams.get('ep')) || 1);
  const audio = req.nextUrl.searchParams.get('audio') === 'dub' ? 'dub' : 'sub';

  if (!Number.isInteger(anilistId) || anilistId <= 0) {
    return NextResponse.json({ error: 'Invalid anilistId' }, { status: 400 });
  }

  const candidates = DEFAULT_SERVERS.map((s) => ({
    id: s.id,
    label: s.label,
    url: buildEmbedUrl(s, {
      anilistId,
      malId: malId && Number.isInteger(malId) && malId > 0 ? malId : null,
      ep,
      audio
    })
  })).filter((c): c is { id: string; label: string; url: string } => Boolean(c.url));

  const checked = await Promise.all(
    candidates.map(async (c) => ({
      ...c,
      healthy: await probeEmbed(c.url)
    }))
  );

  return NextResponse.json({ servers: checked });
}
