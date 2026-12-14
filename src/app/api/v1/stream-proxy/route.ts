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

function makeProxyHref(targetUrl: string, referer?: string | null): string {
  const qs = new URLSearchParams({ url: targetUrl });
  if (referer) qs.set('referer', referer);
  return `/api/v1/stream-proxy?${qs.toString()}`;
}

function rewriteM3u8(manifestText: string, baseUrl: string, referer?: string | null): string {
  const lines = manifestText.split(/\r?\n/);
  return lines
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        // Rewrite URI="..." inside #EXT-X-KEY, #EXT-X-MAP, #EXT-X-MEDIA, etc.
        if (trimmed.includes('URI="')) {
          return line.replace(/URI="([^"]+)"/g, (_m, rawUri: string) => {
            const abs = resolvePlaylistUri(baseUrl, rawUri);
            if (!isSafeExternalHttpsUrl(abs)) return `URI="${rawUri}"`;
            return `URI="${makeProxyHref(abs, referer)}"`;
          });
        }
        return line;
      }
      const abs = resolvePlaylistUri(baseUrl, trimmed);
      if (!isSafeExternalHttpsUrl(abs)) return line;
      return makeProxyHref(abs, referer);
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
  if (buf.length < 380) return -1;
  const limit = Math.min(MAX_TS_UNWRAP_BYTES, buf.length - 377);
  for (let i = 0; i < limit; i++) {
    if (buf[i] === 0x47 && buf[i + 188] === 0x47 && buf[i + 376] === 0x47) {
      return i;
    }
  }
  return -1;
}

const DIRECT_VIDEO_CHUNK_BYTES = 6 * 1024 * 1024; // 6 MB bounded range window bypasses Googlevideo open-range throttling (~340 KB/s -> ~20+ MB/s)

const STREAM_READ_IDLE_MS = 24000;

async function readChunkWithIdleTimeout(
  reader: ReadableStreamDefaultReader<Uint8Array>
): Promise<ReadableStreamReadResult<Uint8Array>> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Upstream stream read stalled')), STREAM_READ_IDLE_MS);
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

async function fetchUpstreamWithRetry(targetUrl: string, headers: Record<string, string>): Promise<Response> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const connectCtrl = new AbortController();
    const connectTimer = setTimeout(() => connectCtrl.abort(), 14000);
    try {
      const res = await fetch(targetUrl, {
        headers,
        redirect: 'follow',
        cache: 'no-store',
        signal: connectCtrl.signal
      });
      if (res.status >= 500 && attempt === 0) {
        await res.body?.cancel().catch(() => {});
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt === 1) throw err;
    } finally {
      clearTimeout(connectTimer);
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
    if (safeRef) {
      reqHeaders.Referer = `${safeRef.origin}/`;
      reqHeaders.Origin = safeRef.origin;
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

    const upstream = await fetchUpstreamWithRetry(safeTarget.toString(), reqHeaders);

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

    const finalUrl = upstream.url || safeTarget.toString();
    const contentType = (upstream.headers.get('content-type') || 'application/octet-stream').toLowerCase();
    if (BLOCKED_MIME_PREFIXES.some((p) => contentType.includes(p))) {
      return Response.json({ error: 'Blocked upstream content type' }, { status: 415 });
    }

    const isLikelyPlaylist =
      contentType.includes('mpegurl') ||
      contentType.includes('m3u8') ||
      /\.m3u8(\?|$)/i.test(safeTarget.pathname) ||
      /\.m3u8(\?|$)/i.test(safeTarget.search);

    const isLikelySubtitle =
      contentType.includes('text/vtt') || /\.vtt(\?|$)/i.test(safeTarget.pathname);

    const allowedBinary =
      contentType.startsWith('video/') ||
      contentType.startsWith('audio/') ||
      contentType.includes('octet-stream') ||
      contentType.includes('mp4') ||
      contentType.includes('mp2t') ||
      contentType.includes('image/') ||
      MEDIA_EXT_RE.test(safeTarget.pathname) ||
      safeTarget.pathname.includes('/cdn');

    const isDirectMediaStream =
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

    if (!isLikelyPlaylist && !isLikelySubtitle && !allowedBinary) {
      return Response.json({ error: 'Unsupported media content type' }, { status: 415 });
    }

    const reader = upstream.body ? upstream.body.getReader() : null;
    const headChunks: Uint8Array[] = [];
    let headBytes = 0;

    // Sniff up to 512 bytes (enough to detect #EXTM3U / WEBVTT / PNG/JPEG header cloaking)
    if (reader) {
      while (headBytes < 512) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          headChunks.push(value);
          headBytes += value.byteLength;
        }
      }
    }

    const peek = concatUint8(headChunks, headBytes);
    const headAscii = Buffer.from(peek.subarray(0, Math.min(256, peek.byteLength))).toString('utf8').trimStart();

    // Case 1: Actual HLS playlist (including disguised Content-Type like image/jpeg!)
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

    // Case 2: VTT Subtitles
    if (isLikelySubtitle || headAscii.startsWith('WEBVTT')) {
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

    // Case 3: Image-cloaked MPEG-TS segment (e.g. PNG header prepended to 0x47 sync packets)
    const isPngMagic = peek.length >= 4 && peek[0] === 0x89 && peek[1] === 0x50 && peek[2] === 0x4e && peek[3] === 0x47;
    const isJpegMagic = peek.length >= 3 && peek[0] === 0xff && peek[1] === 0xd8 && peek[2] === 0xff;
    const isGifMagic = peek.length >= 3 && peek[0] === 0x47 && peek[1] === 0x49 && peek[2] === 0x46;

    let firstStreamChunk = peek;
    let outMime = contentType.split(';')[0] || 'application/octet-stream';
    let unwrappedDelta = 0;

    if (isPngMagic || isJpegMagic || isGifMagic || contentType.startsWith('image/')) {
      // Read enough to see up to 4 KB for clean 0x47 ... 0x47 ... 0x47 TS sync check
      while (headBytes < 4096 && reader) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          headChunks.push(value);
          headBytes += value.byteLength;
        }
      }
      const probe = concatUint8(headChunks, headBytes);
      const syncOffset = findMpegTsSyncOffset(probe);
      if (syncOffset >= 0) {
        firstStreamChunk = probe.subarray(syncOffset);
        unwrappedDelta = syncOffset;
        outMime = 'video/mp2t';
      } else {
        firstStreamChunk = probe;
      }
    }

    const outHeaders = new Headers({
      'Content-Type': outMime,
      'Cache-Control': 'no-store',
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
