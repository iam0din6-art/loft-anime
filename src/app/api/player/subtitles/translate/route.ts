import { NextRequest, NextResponse } from 'next/server';
import { edgeCacheGet, edgeCachePut, fetchWithTimeout } from '@/lib/edge-cache';
import { normalizeSubtitleToWebVtt } from '@/lib/vtt-clean';

export const dynamic = 'force-dynamic';

const ALLOWED_TARGET_LANGS = new Set([
  'pt',
  'en',
  'es',
  'fr',
  'de',
  'it',
  'ja',
  'ko',
  'ru',
  'zh',
  'ar',
  'hi',
  'bn',
  'tr',
  'pl',
  'id',
  'vi',
  'th',
  'nl',
  'uk'
]);

const gTr = globalThis as typeof globalThis & {
  __loftVttTrCache?: Map<string, { vtt: string; expiresAt: number }>;
};
const trMemCache = gTr.__loftVttTrCache ?? (gTr.__loftVttTrCache = new Map());
const TR_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const TR_MAX_ENTRIES = 80;
const DELIM = '\n[[[LOFT_SEP]]]\n';

function readMem(key: string): string | null {
  const hit = trMemCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    trMemCache.delete(key);
    return null;
  }
  return hit.vtt;
}

function writeMem(key: string, vtt: string): void {
  if (trMemCache.size >= TR_MAX_ENTRIES) {
    const oldest = trMemCache.keys().next().value;
    if (oldest) trMemCache.delete(oldest);
  }
  trMemCache.set(key, { vtt, expiresAt: Date.now() + TR_CACHE_TTL_MS });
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

function mapToTranslateCode(iso: string): string {
  if (iso === 'pt') return 'pt-BR';
  if (iso === 'zh') return 'zh-CN';
  return iso;
}

interface ParsedCue {
  header: string;
  timing: string;
  text: string;
}

function parseVttCues(vtt: string): ParsedCue[] {
  const blocks = vtt.replace(/\r\n/g, '\n').split(/\n{2,}/);
  const cues: ParsedCue[] = [];
  for (const block of blocks) {
    const lines = block.trim().split('\n');
    const timingIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingIdx < 0) continue;
    const header = timingIdx > 0 ? lines.slice(0, timingIdx).join('\n') : '';
    const timing = lines[timingIdx];
    const text = lines.slice(timingIdx + 1).join('\n').trim();
    if (!text) continue;
    cues.push({ header, timing, text });
  }
  return cues;
}

async function translateBatch(texts: string[], sourceLang: string, targetCode: string): Promise<string[] | null> {
  const joined = texts.join(DELIM);
  const params = new URLSearchParams({
    client: 'gtx',
    sl: sourceLang && sourceLang !== 'auto' ? sourceLang : 'auto',
    tl: targetCode,
    dt: 't',
    q: joined
  });

  const url = `https://translate.googleapis.com/translate_a/single?${params.toString()}`;
  const res = await fetchWithTimeout(
    url,
    {
      headers: {
        'User-Agent': 'Mozilla/5.0',
        Accept: 'application/json'
      }
    },
    8000
  );
  if (!res.ok) return null;

  const json = (await res.json()) as unknown;
  if (!Array.isArray(json) || !Array.isArray(json[0])) return null;
  const translated = (json[0] as unknown[])
    .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
    .join('');

  if (!translated.trim()) return null;

  const parts = translated.split(/\s*\[\[\[\s*LOFT_SEP\s*\]\]\]\s*/i);
  if (parts.length !== texts.length) {
    return null;
  }
  return parts.map((p) => p.trim());
}

function legacyEncodingForLang(lang: string): string {
  const code = lang.toLowerCase().trim().slice(0, 2);
  if (code === 'ru' || code === 'uk' || code === 'bg' || code === 'sr') return 'windows-1251';
  if (code === 'pl' || code === 'cs' || code === 'sk' || code === 'hu' || code === 'ro' || code === 'hr' || code === 'sl')
    return 'windows-1250';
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
      ...(status === 200 ? { 'Cache-Control': 'public, max-age=21600, s-maxage=21600' } : {}),
      'Access-Control-Allow-Origin': '*'
    }
  });
}

export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get('url') || '';
  const targetIso = (req.nextUrl.searchParams.get('target') || '').toLowerCase().trim().slice(0, 2);
  const sourceLang = (req.nextUrl.searchParams.get('sourceLang') || 'auto').toLowerCase().trim().slice(0, 2);

  const sourceUrl = isAllowedSubtitleHost(rawUrl);
  if (!sourceUrl) {
    return NextResponse.json({ error: 'Invalid or disallowed subtitle URL' }, { status: 400 });
  }
  if (!ALLOWED_TARGET_LANGS.has(targetIso)) {
    return NextResponse.json({ error: 'Unsupported target language' }, { status: 400 });
  }

  const cacheKey = `vtt-tr-v1:${targetIso}:${sourceUrl.toString()}`;
  const memHit = readMem(cacheKey);
  if (memHit) return vttResponse(memHit);

  const edgeHit = await edgeCacheGet<{ vtt: string }>(cacheKey);
  if (edgeHit?.vtt) {
    writeMem(cacheKey, edgeHit.vtt);
    return vttResponse(edgeHit.vtt);
  }

  try {
    const sourceHost = sourceUrl.hostname.toLowerCase();
    const fetchHeaders: Record<string, string> = {
      Accept: 'text/vtt, text/plain, */*',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    };
    if (sourceHost === 'mysubsplay.com' || sourceHost.endsWith('.mysubsplay.com')) {
      fetchHeaders.Referer = 'https://megaplay.buzz/';
    }
    const upstream = await fetchWithTimeout(
      sourceUrl.toString(),
      { headers: fetchHeaders },
      6500
    );
    if (!upstream.ok) {
      return NextResponse.json({ error: 'Source subtitle fetch failed' }, { status: 502 });
    }

    const buf = await upstream.arrayBuffer();
    if (buf.byteLength > 2.5 * 1024 * 1024) {
      return NextResponse.json({ error: 'Subtitle file too large' }, { status: 413 });
    }

    let rawText: string;
    try {
      rawText = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      try {
        rawText = new TextDecoder(legacyEncodingForLang(sourceLang)).decode(buf);
      } catch {
        rawText = new TextDecoder('windows-1252').decode(buf);
      }
    }

    const normalized = normalizeSubtitleToWebVtt(rawText);
    const cues = parseVttCues(normalized);
    if (!cues.length) {
      return NextResponse.json({ error: 'No cues found in source subtitle' }, { status: 422 });
    }

    // Build compact batches under ~3,200 chars each so a full episode finishes quickly
    const batches: ParsedCue[][] = [];
    let currentBatch: ParsedCue[] = [];
    let currentLen = 0;
    for (const cue of cues.slice(0, 900)) {
      const addLen = cue.text.length + DELIM.length;
      if (currentBatch.length > 0 && (currentLen + addLen > 3200 || currentBatch.length >= 60)) {
        batches.push(currentBatch);
        currentBatch = [];
        currentLen = 0;
      }
      currentBatch.push(cue);
      currentLen += addLen;
    }
    if (currentBatch.length > 0) batches.push(currentBatch);

    const targetCode = mapToTranslateCode(targetIso);
    const sl = sourceLang && ALLOWED_TARGET_LANGS.has(sourceLang) ? mapToTranslateCode(sourceLang) : 'auto';
    const translatedCues: ParsedCue[] = [];

    // Process up to 3 batches concurrently to keep upstream rate-limits happy and latency low
    for (let i = 0; i < batches.length; i += 3) {
      const slice = batches.slice(i, i + 3);
      const results = await Promise.all(
        slice.map(async (batch) => {
          const texts = batch.map((c) => c.text);
          const tr = await translateBatch(texts, sl, targetCode).catch(() => null);
          return batch.map((cue, idx) => ({
            ...cue,
            text: tr?.[idx] || cue.text
          }));
        })
      );
      for (const r of results) translatedCues.push(...r);
    }

    // Include untranslated tail only if a giant file exceeded 900 cues
    if (cues.length > 900) {
      translatedCues.push(...cues.slice(900));
    }

    const out = [
      'WEBVTT',
      '',
      ...translatedCues.map((c) => (c.header ? `${c.header}\n${c.timing}\n${c.text}` : `${c.timing}\n${c.text}`))
    ].join('\n\n');

    writeMem(cacheKey, out);
    await edgeCachePut(cacheKey, { vtt: out }, 6 * 60 * 60);

    return vttResponse(out);
  } catch {
    return NextResponse.json({ error: 'Subtitle translation failed' }, { status: 502 });
  }
}
