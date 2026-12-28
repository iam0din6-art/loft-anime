import { NextRequest, NextResponse } from 'next/server';
import { edgeCacheGet, edgeCachePut, fetchWithTimeout } from '@/lib/edge-cache';
import { normalizeSubtitleToWebVtt } from '@/lib/vtt-clean';

export const dynamic = 'force-dynamic';

const gVtt = globalThis as typeof globalThis & {
  __loftVttCache?: Map<string, { vtt: string; expiresAt: number }>;
};
const vttMemCache = gVtt.__loftVttCache ?? (gVtt.__loftVttCache = new Map());
const VTT_CACHE_TTL_MS = 60 * 60 * 1000;
const VTT_MAX_ENTRIES = 120;

function readVttMem(key: string): string | null {
  const hit = vttMemCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    vttMemCache.delete(key);
    return null;
  }
  return hit.vtt;
}

function writeVttMem(key: string, vtt: string): void {
  if (vttMemCache.size >= VTT_MAX_ENTRIES) {
    const oldest = vttMemCache.keys().next().value;
    if (oldest) vttMemCache.delete(oldest);
  }
  vttMemCache.set(key, { vtt, expiresAt: Date.now() + VTT_CACHE_TTL_MS });
}

function isAllowedSubtitleHost(raw: string): URL | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase();
    const allowed =
      /^subs\d*\.strem\.io$/.test(host) ||
      host === 'opensubtitles-v3.strem.io' ||
      host.endsWith('.opensubtitles.org') ||
      host === 'jimaku.cc' ||
      host === 'raw.githubusercontent.com' ||
      host === 'mysubsplay.com' ||
      host.endsWith('.mysubsplay.com') ||
      host === 'settlar.io' ||
      host.endsWith('.settlar.io');
    return allowed ? u : null;
  } catch {
    return null;
  }
}

function legacyEncodingForLang(lang: string): string {
  const code = lang.toLowerCase().trim().slice(0, 2);
  if (code === 'ru' || code === 'uk' || code === 'bg' || code === 'sr') return 'windows-1251';
  if (code === 'pl' || code === 'cs' || code === 'sk' || code === 'hu' || code === 'ro' || code === 'hr' || code === 'sl') return 'windows-1250';
  if (code === 'el') return 'windows-1253';
  if (code === 'tr') return 'windows-1254';
  if (code === 'he') return 'windows-1255';
  if (code === 'ar' || code === 'fa') return 'windows-1256';
  if (code === 'ja') return 'shift_jis';
  return 'windows-1252';
}

function vttResponse(vtt: string, status = 200) {
  return new NextResponse(vtt, {
    status,
    headers: {
      'Content-Type': 'text/vtt; charset=utf-8',
      ...(status === 200 ? { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } : {}),
      'Access-Control-Allow-Origin': '*'
    }
  });
}

export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get('url') || '';
  const langHint = req.nextUrl.searchParams.get('lang') || '';
  const target = isAllowedSubtitleHost(rawUrl);

  if (!target) {
    return NextResponse.json({ error: 'Invalid or disallowed subtitle URL' }, { status: 400 });
  }

  const cacheKey = `vtt-v3:${langHint.toLowerCase().trim().slice(0, 5)}:${target.toString()}`;
  const memHit = readVttMem(cacheKey);
  if (memHit) return vttResponse(memHit);

  const edgeHit = await edgeCacheGet<{ vtt: string }>(cacheKey);
  if (edgeHit?.vtt) {
    writeVttMem(cacheKey, edgeHit.vtt);
    return vttResponse(edgeHit.vtt);
  }

  try {
    const upstream = await fetchWithTimeout(
      target.toString(),
      {
        headers: {
          Accept: 'text/vtt, text/plain, */*',
          'User-Agent': 'Mozilla/5.0'
        }
      },
      6000
    );

    if (!upstream.ok) {
      return vttResponse('WEBVTT\n\n', 502);
    }

    const buf = await upstream.arrayBuffer();
    if (buf.byteLength > 3 * 1024 * 1024) {
      return NextResponse.json({ error: 'Subtitle file too large' }, { status: 413 });
    }

    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      const fallbackCharset = legacyEncodingForLang(langHint);
      try {
        text = new TextDecoder(fallbackCharset).decode(buf);
      } catch {
        text = new TextDecoder('windows-1252').decode(buf);
      }
    }
    const vtt = normalizeSubtitleToWebVtt(text);
    if (vtt.length > 16 && vtt.includes('-->')) {
      writeVttMem(cacheKey, vtt);
      await edgeCachePut(cacheKey, { vtt }, 3600);
    }

    return vttResponse(vtt);
  } catch {
    return vttResponse('WEBVTT\n\n', 502);
  }
}
