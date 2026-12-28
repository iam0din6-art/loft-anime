import { NextRequest } from 'next/server';
import { isSafeExternalHttpsUrl } from '@/lib/anime-api';
import { normalizeSubtitleToWebVtt } from '@/lib/vtt-clean';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_BYTES = 48 * 1024 * 1024; // 48 MB cap per segmented chunk
const MAX_VIDEO_STREAM_BYTES = 2048 * 1024 * 1024; // 2 GB cap for chunk-streamed direct MP4/WebM episodes
const MAX_TEXT_SNIFF_BYTES = 2 * 1024 * 1024; // 2 MB cap when buffering playlist/subtitle text
const MAX_TS_UNWRAP_BYTES = 16384; // Scan first 16 KB for disguised TS packet sync byte 0x47
const PROXY_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const BLOCKED_MIME_PREFIXES = [
  'text/html',
  'application/xhtml',
  'application/javascript',
  'text/javascript',
  'image/svg',
  'application/xml',
  'text/xml'
];

const MEDIA_EXT_RE = /\.(m3u8|ts|m4s|m4a|aac|mp4|webm|vtt|srt|key)(\?.*)?$/i;

function resolvePlaylistUri(baseUrl: string, ref: string): string {
  try {
    return new URL(ref.trim(), baseUrl).toString();
  } catch {
    return ref.trim();
  }
}

function makeProxyHref(targetUrl: string, referer?: string | null, isSeg = false): string {
  const qs = new URLSearchParams({ url: targetUrl });
  if (referer) qs.set('referer', referer);
  if (isSeg) qs.set('seg', '1');
  return `/api/v1/stream-proxy?${qs.toString()}`;
}

function parseStreamInfHeight(attrLine: string): number {
  const resMatch = attrLine.match(/\bRESOLUTION\s*=\s*(\d+)\s*x\s*(\d+)/i);
  if (resMatch) {
    const w = Number(resMatch[1]);
    const h = Number(resMatch[2]);
    if (Number.isFinite(h) && h > 0) return h;
    if (Number.isFinite(w) && w > 0) return Math.round((w * 9) / 16);
  }
  const nameMatch = attrLine.match(/\b(?:NAME|VIDEO)\s*=\s*"([^"]+)"/i);
  if (nameMatch) {
    const pMatch = nameMatch[1].match(/\b(2160|1440|1080|720|540|480|360|240)p\b/i);
    if (pMatch) return Number(pMatch[1]);
  }
  return 0;
}

function filterMasterVariantsTo720to1080(lines: string[]): string[] {
  interface VariantBlock {
    startIdx: number;
    endIdx: number; // inclusive
    height: number;
    lines: string[];
  }
  const variants: VariantBlock[] = [];
  const otherLines: string[] = [];

  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (/^#EXT-X-STREAM-INF:/i.test(trimmed)) {
      const block = [lines[i]];
      let j = i + 1;
      while (j < lines.length) {
        const nextTrim = lines[j].trim();
        block.push(lines[j]);
        if (nextTrim && !nextTrim.startsWith('#')) {
          break;
        }
        j++;
      }
      variants.push({
        startIdx: i,
        endIdx: j,
        height: parseStreamInfHeight(trimmed),
        lines: block
      });
      i = j + 1;
      continue;
    }
    otherLines.push(lines[i]);
    i++;
  }

  if (variants.length <= 1) return lines;

  // Keep only 720p..1080p variants when at least one variant falls in that range
  const withHeight = variants.filter((v) => v.height > 0);
  if (withHeight.length === 0) return lines;

  const inRange = withHeight.filter((v) => v.height >= 700 && v.height <= 1080);
  let selected: VariantBlock[];
  if (inRange.length > 0) {
    selected = inRange;
  } else {
    // Safety fallback: if stream has >1080p only, pick lowest >=720p; otherwise keep highest available so playback never breaks
    const above720 = withHeight.filter((v) => v.height >= 700).sort((a, b) => a.height - b.height);
    if (above720.length > 0) {
      selected = [above720[0]];
    } else {
      const sortedDesc = [...withHeight].sort((a, b) => b.height - a.height);
      selected = [sortedDesc[0]];
    }
  }

  const out: string[] = [];
  for (const line of otherLines) {
    out.push(line);
  }
  for (const v of selected) {
    out.push(...v.lines);
  }
  return out;
}

function rewriteM3u8(manifestText: string, baseUrl: string, referer?: string | null): string {
  const rawLines = manifestText.split(/\r?\n/);
  const lines = rawLines.some((l) => /^#EXT-X-STREAM-INF:/i.test(l.trim()))
    ? filterMasterVariantsTo720to1080(rawLines)
    : rawLines;
  return lines
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        // Rewrite URI="..." inside #EXT-X-KEY, #EXT-X-MAP, #EXT-X-MEDIA, #EXT-X-I-FRAME-STREAM-INF, etc.
        if (trimmed.includes('URI="')) {
          return line.replace(/URI="([^"]+)"/g, (_m, rawUri: string) => {
            const abs = resolvePlaylistUri(baseUrl, rawUri);
            if (!isSafeExternalHttpsUrl(abs)) return `URI="${rawUri}"`;
            const isSubManifest = /\.m3u8(\?|$)/i.test(abs);
            return `URI="${makeProxyHref(abs, referer, !isSubManifest)}"`;
          });
        }
        return line;
      }
      const abs = resolvePlaylistUri(baseUrl, trimmed);
      if (!isSafeExternalHttpsUrl(abs)) return line;
      const isSubManifest = /\.m3u8(\?|$)/i.test(abs);
      return makeProxyHref(abs, referer, !isSubManifest);
    })
    .join('\n');
}

function concatUint8(chunks: Uint8Array[], totalLen: number): Uint8Array {
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

function findMpegTsSyncOffset(buf: Uint8Array): number {
  if (buf.length < 188) {
    return buf.length > 0 && buf[0] === 0x47 ? 0 : -1;
  }
  if (buf.length < 380) {
    const limitShort = Math.min(MAX_TS_UNWRAP_BYTES, buf.length - 188);
    for (let i = 0; i < limitShort; i++) {
      if (buf[i] === 0x47 && buf[i + 188] === 0x47) {
        return i;
      }
    }
    return buf[0] === 0x47 ? 0 : -1;
  }
  const limit = Math.min(MAX_TS_UNWRAP_BYTES, buf.length - 377);
  for (let i = 0; i < limit; i++) {
    if (buf[i] === 0x47 && buf[i + 188] === 0x47 && buf[i + 376] === 0x47) {
      return i;
    }
  }
  return -1;
}

function hasFmp4BoxHeader(buf: Uint8Array): boolean {
  if (buf.length < 8) return false;
  const tag = String.fromCharCode(buf[4], buf[5], buf[6], buf[7]);
  return tag === 'ftyp' || tag === 'styp' || tag === 'moof' || tag === 'sidx' || tag === 'moov';
}

function hasAudioAdtsOrId3Header(buf: Uint8Array): boolean {
  if (buf.length < 4) return false;
  const isId3 = buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33;
  const isAdts = buf[0] === 0xff && (buf[1] & 0xf0) === 0xf0;
  return isId3 || isAdts;
}

const DIRECT_VIDEO_CHUNK_BYTES = 6 * 1024 * 1024; // 6 MB bounded range window bypasses Googlevideo open-range throttling (~340 KB/s -> ~20+ MB/s)

const STREAM_READ_IDLE_MS = 10000;

async function readChunkWithIdleTimeout(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  timeoutMs = STREAM_READ_IDLE_MS
): Promise<ReadableStreamReadResult<Uint8Array>> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Upstream stream read stalled')), timeoutMs);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function streamWithPrependedChunk(
  firstChunk: Uint8Array,
  reader: ReadableStreamDefaultReader<Uint8Array> | null
): ReadableStream<Uint8Array> {
  let sentFirst = false;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if (!sentFirst) {
          sentFirst = true;
          if (firstChunk.byteLength > 0) {
            controller.enqueue(firstChunk);
            return;
          }
        }
        if (!reader) {
          controller.close();
          return;
        }
        const { value, done } = await readChunkWithIdleTimeout(reader);
        if (done) {
          controller.close();
          return;
        }
        if (value) controller.enqueue(value);
      } catch (err) {
        reader?.cancel().catch(() => {});
        try {
          controller.error(err instanceof Error ? err : new Error('Upstream stream aborted'));
        } catch {
          // ignore already-closed controller
        }
      }
    },
    cancel() {
      reader?.cancel().catch(() => {});
    }
  });
}

async function readRemaining(
  initialChunks: Uint8Array[],
  initialBytes: number,
  reader: ReadableStreamDefaultReader<Uint8Array> | null,
  capBytes: number
): Promise<Uint8Array | null> {
  const chunks = [...initialChunks];
  let total = initialBytes;
  if (reader) {
    while (total <= capBytes) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > capBytes) {
          reader.cancel().catch(() => {});
          return null;
        }
        chunks.push(value);
      }
    }
  }
  return concatUint8(chunks, total);
}

async function fetchUpstreamWithRetry(
  targetUrl: string,
  headers: Record<string, string>,
  clientSignal?: AbortSignal
): Promise<Response> {
  let lastErr: unknown = null;
  const maxAttempts = 3;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (clientSignal?.aborted) {
      throw new Error('Client aborted request');
    }
    const connectCtrl = new AbortController();
    const connectTimer = setTimeout(() => connectCtrl.abort(), 9000);
    const onClientAbort = () => connectCtrl.abort();
    clientSignal?.addEventListener('abort', onClientAbort, { once: true });
    try {
      const res = await fetch(targetUrl, {
        headers,
        redirect: 'follow',
        signal: connectCtrl.signal
      });
      if ((res.status >= 500 || res.status === 429) && attempt < maxAttempts - 1) {
        await res.body?.cancel().catch(() => {});
        await new Promise((r) => setTimeout(r, 180 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (clientSignal?.aborted || attempt >= maxAttempts - 1) throw err;
      await new Promise((r) => setTimeout(r, 180 * (attempt + 1)));
    } finally {
      clearTimeout(connectTimer);
      clientSignal?.removeEventListener('abort', onClientAbort);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Upstream fetch failed');
}

export async function GET(req: NextRequest) {
  const rawUrl = (req.nextUrl.searchParams.get('url') || '').trim();
  const safeTarget = isSafeExternalHttpsUrl(rawUrl);
  if (!safeTarget) {
    return Response.json({ error: 'Invalid or disallowed HTTPS stream URL' }, { status: 400 });
  }

  const rawRef = (req.nextUrl.searchParams.get('referer') || '').trim();
  const safeRef = rawRef ? isSafeExternalHttpsUrl(rawRef) : null;
  const extHint = (req.nextUrl.searchParams.get('ext') || '').trim().toLowerCase();

  try {
    const reqHeaders: Record<string, string> = {
      'User-Agent': PROXY_UA,
      Accept: '*/*',
      'Accept-Encoding': 'identity'
    };
    const isSettlarHost =
      safeTarget.hostname === 'settlar.io' || safeTarget.hostname.endsWith('.settlar.io');
    if (safeRef && !isSettlarHost) {
      const isZillaHost = safeTarget.hostname.endsWith('zilla-networks.com');
      reqHeaders.Referer = isZillaHost ? safeRef.toString() : `${safeRef.origin}/`;
      if (!isZillaHost) {
        reqHeaders.Origin = safeRef.origin;
      }
      reqHeaders['Sec-Fetch-Dest'] = 'empty';
      reqHeaders['Sec-Fetch-Mode'] = 'cors';
      reqHeaders['Sec-Fetch-Site'] =
        safeRef.origin === safeTarget.origin ? 'same-origin' : 'cross-site';
    }

    const isDirectVideoHint =
      safeTarget.hostname.endsWith('.googlevideo.com') ||
      extHint === 'mp4' ||
      extHint === 'webm' ||
      /\.(mp4|webm)(\?|$)/i.test(safeTarget.pathname);

    const range = req.headers.get('range');
    if (range) {
      const rangeMatch = range.trim().match(/^bytes=(\d+)-(\d*)$/i);
      if (rangeMatch && isDirectVideoHint) {
        const start = Number(rangeMatch[1]);
        const rawEnd = rangeMatch[2] ? Number(rangeMatch[2]) : null;
        if (Number.isFinite(start) && start >= 0) {
          const boundedEnd =
            rawEnd !== null && Number.isFinite(rawEnd) && rawEnd >= start
              ? Math.min(rawEnd, start + DIRECT_VIDEO_CHUNK_BYTES - 1)
              : start + DIRECT_VIDEO_CHUNK_BYTES - 1;
          reqHeaders.Range = `bytes=${start}-${boundedEnd}`;
        }
      } else if (/^bytes=\d*-\d*$/i.test(range.trim())) {
        reqHeaders.Range = range.trim();
      }
    }

    const upstream = await fetchUpstreamWithRetry(safeTarget.toString(), reqHeaders, req.signal);

    if (upstream.status === 416) {
      const cr416 = upstream.headers.get('content-range');
      return new Response(null, {
        status: 416,
        headers: {
          ...(cr416 ? { 'Content-Range': cr416 } : {}),
          'Accept-Ranges': 'bytes',
          'Access-Control-Allow-Origin': '*'
        }
      });
    }

    if (!upstream.ok && upstream.status !== 206) {
      return Response.json({ error: `Upstream HTTP ${upstream.status}` }, { status: 502 });
    }

    if (upstream.url && !isSafeExternalHttpsUrl(upstream.url)) {
      return Response.json({ error: 'Disallowed redirect target' }, { status: 403 });
    }

    const hasSegHint = req.nextUrl.searchParams.get('seg') === '1';
    const finalUrl = upstream.url || safeTarget.toString();
    const contentType = (upstream.headers.get('content-type') || 'application/octet-stream').toLowerCase();
    if (!hasSegHint && BLOCKED_MIME_PREFIXES.some((p) => contentType.includes(p))) {
      return Response.json({ error: 'Blocked upstream content type' }, { status: 415 });
    }

    const isLikelyPlaylist =
      contentType.includes('mpegurl') ||
      contentType.includes('m3u8') ||
      /\.m3u8(\?|$)/i.test(safeTarget.pathname) ||
      /\.m3u8(\?|$)/i.test(safeTarget.search);

    const isLikelySubtitle =
      contentType.includes('text/vtt') ||
      contentType.includes('text/srt') ||
      contentType.includes('subrip') ||
      /\.(vtt|srt|ass|ssa)(\?|$)/i.test(safeTarget.pathname);

    const allowedBinary =
      hasSegHint ||
      contentType.startsWith('video/') ||
      contentType.startsWith('audio/') ||
      contentType.includes('octet-stream') ||
      contentType.includes('mp4') ||
      contentType.includes('mp2t') ||
      contentType.includes('image/') ||
      MEDIA_EXT_RE.test(safeTarget.pathname) ||
      safeTarget.pathname.includes('/cdn');

    const isDirectMediaStream =
      !hasSegHint &&
      !isLikelyPlaylist &&
      !isLikelySubtitle &&
      (isDirectVideoHint ||
        contentType.startsWith('video/') ||
        contentType.startsWith('audio/') ||
        contentType.includes('mp4') ||
        /\.(mp4|webm)(\?|$)/i.test(safeTarget.pathname));

    const cl = Number(upstream.headers.get('content-length') || 0);
    const activeCap = isDirectMediaStream ? MAX_VIDEO_STREAM_BYTES : MAX_BYTES;
    if (Number.isFinite(cl) && cl > activeCap) {
      return Response.json({ error: 'Stream segment exceeds cap' }, { status: 413 });
    }

    const reader = upstream.body ? upstream.body.getReader() : null;
    const headChunks: Uint8Array[] = [];
    let headBytes = 0;

    // Sniff initial bytes fast (512B for direct media, 1KB for normal segments, 4KB only when cloaked as image/text/unknown)
    const isCloakedMime =
      contentType.startsWith('image/') ||
      contentType.startsWith('text/plain') ||
      contentType.includes('trolltech') ||
      !MEDIA_EXT_RE.test(safeTarget.pathname);
    const minSniffBytes = isDirectMediaStream ? 512 : isCloakedMime ? 4096 : 1024;
    if (reader) {
      while (headBytes < minSniffBytes) {
        const { value, done } = await readChunkWithIdleTimeout(reader, 8000);
        if (done) break;
        if (value && value.byteLength > 0) {
          headChunks.push(value);
          headBytes += value.byteLength;
        }
      }
    }

    const peek = concatUint8(headChunks, headBytes);
    if (peek.byteLength === 0 && upstream.status === 200 && req.method !== 'HEAD') {
      await reader?.cancel().catch(() => {});
      return Response.json({ error: 'Empty upstream media response' }, { status: 502 });
    }
    const headAscii = Buffer.from(peek.subarray(0, Math.min(384, peek.byteLength))).toString('utf8').trimStart();
    const isSniffedSubtitle =
      headAscii.startsWith('WEBVTT') ||
      /^\d+\r?\n\d{1,2}:\d{2}:\d{2}[.,]\d{1,3}\s*-->/.test(headAscii) ||
      /^\[Script Info\]/i.test(headAscii);

    // Case 1: Actual HLS playlist (including disguised Content-Type like image/jpeg or text/plain!)
    if (isLikelyPlaylist || headAscii.startsWith('#EXTM3U')) {
      const fullBuf = await readRemaining(headChunks, headBytes, reader, MAX_TEXT_SNIFF_BYTES);
      if (!fullBuf) {
        return Response.json({ error: 'Playlist exceeds cap' }, { status: 413 });
      }
      const text = Buffer.from(fullBuf).toString('utf8');
      if (text.trimStart().startsWith('#EXTM3U')) {
        const rewritten = rewriteM3u8(text, finalUrl, safeRef?.toString() || null);
        return new Response(rewritten, {
          status: 200,
          headers: {
            'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
            'Cache-Control': 'no-store',
            'Access-Control-Allow-Origin': '*',
            'Cross-Origin-Resource-Policy': 'cross-origin',
            'X-Content-Type-Options': 'nosniff'
          }
        });
      }
      if (text.trimStart().startsWith('WEBVTT')) {
        return new Response(normalizeSubtitleToWebVtt(text), {
          status: 200,
          headers: {
            'Content-Type': 'text/vtt; charset=utf-8',
            'Cache-Control': 'public, max-age=1800',
            'Access-Control-Allow-Origin': '*',
            'Cross-Origin-Resource-Policy': 'cross-origin',
            'X-Content-Type-Options': 'nosniff'
          }
        });
      }
      return new Response(Buffer.from(fullBuf), {
        status: 200,
        headers: {
          'Content-Type': contentType.split(';')[0] || 'application/octet-stream',
          'Cache-Control': 'no-store',
          'Access-Control-Allow-Origin': '*',
          'Cross-Origin-Resource-Policy': 'cross-origin',
          'X-Content-Type-Options': 'nosniff'
        }
      });
    }

    // Case 2: WebVTT / SRT / ASS Subtitles
    if (isLikelySubtitle || isSniffedSubtitle) {
      const fullBuf = await readRemaining(headChunks, headBytes, reader, MAX_TEXT_SNIFF_BYTES);
      if (!fullBuf) {
        return Response.json({ error: 'Subtitle exceeds cap' }, { status: 413 });
      }
      const text = Buffer.from(fullBuf).toString('utf8');
      return new Response(normalizeSubtitleToWebVtt(text), {
        status: 200,
        headers: {
          'Content-Type': 'text/vtt; charset=utf-8',
          'Cache-Control': 'public, max-age=1800',
          'Access-Control-Allow-Origin': '*',
          'Cross-Origin-Resource-Policy': 'cross-origin',
          'X-Content-Type-Options': 'nosniff'
        }
      });
    }

    // Case 3: Unwrap disguised MPEG-TS segments (.ico, .jpg, .png, text/vnd.trolltech.linguist) & verify binary container
    let firstStreamChunk = peek;
    let outMime = contentType.split(';')[0] || 'application/octet-stream';
    let unwrappedDelta = 0;

    if (!isDirectMediaStream) {
      const syncOffset = findMpegTsSyncOffset(peek);
      const isFmp4 = hasFmp4BoxHeader(peek);
      const isAudioAdts = hasAudioAdtsOrId3Header(peek);
      const isHtmlDoc = /^<!doctype html|^<html\b/i.test(headAscii);

      if (isHtmlDoc) {
        await reader?.cancel().catch(() => {});
        return Response.json({ error: 'Blocked HTML stream response' }, { status: 415 });
      }

      if (syncOffset >= 0) {
        firstStreamChunk = syncOffset > 0 ? peek.subarray(syncOffset) : peek;
        unwrappedDelta = syncOffset;
        outMime = 'video/mp2t';
      } else if (isFmp4) {
        outMime = 'video/mp4';
      } else if (isAudioAdts) {
        outMime = 'audio/aac';
      } else if (!allowedBinary) {
        await reader?.cancel().catch(() => {});
        return Response.json({ error: 'Unsupported media content type' }, { status: 415 });
      } else if (
        contentType.includes('trolltech') ||
        contentType.startsWith('text/plain') ||
        contentType.startsWith('image/')
      ) {
        outMime = 'application/octet-stream';
      }
    }

    const isCacheableSegment =
      hasSegHint ||
      (!isDirectMediaStream && /\.(ts|m4s|m4a|aac|key)(\?|$)/i.test(safeTarget.pathname));

    const outHeaders = new Headers({
      'Content-Type': outMime,
      'Cache-Control': isCacheableSegment
        ? 'public, max-age=3600, stale-while-revalidate=600'
        : 'no-store',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'X-Content-Type-Options': 'nosniff'
    });
    const acceptRanges = upstream.headers.get('accept-ranges');
    const contentRange = upstream.headers.get('content-range');
    const upstreamEncoded = Boolean(upstream.headers.get('content-encoding'));
    if (unwrappedDelta === 0 && (acceptRanges || upstream.status === 206 || isDirectMediaStream)) {
      outHeaders.set('Accept-Ranges', acceptRanges || 'bytes');
    }
    if (contentRange && unwrappedDelta === 0) outHeaders.set('Content-Range', contentRange);
    if (!upstreamEncoded && cl > unwrappedDelta && unwrappedDelta === 0) {
      outHeaders.set('Content-Length', String(cl));
    }

    return new Response(streamWithPrependedChunk(firstStreamChunk, reader), {
      status: upstream.status === 206 && unwrappedDelta === 0 ? 206 : 200,
      headers: outHeaders
    });
  } catch {
    return Response.json({ error: 'Failed to proxy stream' }, { status: 502 });
  }
}

export async function HEAD(req: NextRequest) {
  const rawUrl = (req.nextUrl.searchParams.get('url') || '').trim();
  const safeTarget = isSafeExternalHttpsUrl(rawUrl);
  if (!safeTarget) {
    return new Response(null, { status: 400 });
  }
  const rawRef = (req.nextUrl.searchParams.get('referer') || '').trim();
  const safeRef = rawRef ? isSafeExternalHttpsUrl(rawRef) : null;
  const reqHeaders: Record<string, string> = {
    'User-Agent': PROXY_UA,
    Accept: '*/*',
    Range: 'bytes=0-1'
  };
  const isSettlarHead =
    safeTarget.hostname === 'settlar.io' || safeTarget.hostname.endsWith('.settlar.io');
  if (safeRef && !isSettlarHead) {
    const isZillaHost = safeTarget.hostname.endsWith('zilla-networks.com');
    reqHeaders.Referer = isZillaHost ? safeRef.toString() : `${safeRef.origin}/`;
    reqHeaders['Sec-Fetch-Dest'] = 'empty';
    reqHeaders['Sec-Fetch-Mode'] = 'cors';
    reqHeaders['Sec-Fetch-Site'] =
      safeRef.origin === safeTarget.origin ? 'same-origin' : 'cross-site';
  }
  try {
    const upstream = await fetchUpstreamWithRetry(safeTarget.toString(), reqHeaders, req.signal);
    const outHeaders = new Headers({
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges'
    });
    const ct = upstream.headers.get('content-type');
    if (ct) outHeaders.set('Content-Type', ct.split(';')[0]);
    const cr = upstream.headers.get('content-range');
    if (cr) {
      outHeaders.set('Content-Range', cr);
      const totalMatch = cr.match(/\/(\d+)$/);
      if (totalMatch) outHeaders.set('Content-Length', totalMatch[1]);
    } else {
      const cl = upstream.headers.get('content-length');
      if (cl) outHeaders.set('Content-Length', cl);
    }
    await upstream.body?.cancel().catch(() => {});
    return new Response(null, {
      status: upstream.status === 206 || upstream.ok ? 200 : upstream.status,
      headers: outHeaders
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
