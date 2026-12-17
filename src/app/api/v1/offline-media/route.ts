import { NextRequest } from 'next/server';
import { isSafeExternalHttpsUrl } from '@/lib/anime-api';
import { fetchWithTimeout } from '@/lib/edge-cache';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_BYTES = 64 * 1024 * 1024; // 64 MB cap per fetched media file or HLS segment

const BLOCKED_MIME_PREFIXES = [
  'text/html',
  'application/xhtml',
  'application/javascript',
  'text/javascript',
  'image/svg',
  'application/xml',
  'text/xml'
];

const ALLOWED_MIME_HINTS = [
  'video/',
  'audio/',
  'application/vnd.apple.mpegurl',
  'application/x-mpegurl',
  'audio/mpegurl',
  'application/octet-stream',
  'binary/octet-stream',
  'application/mp4',
  'text/vtt',
  'text/plain'
];

const MEDIA_EXT_RE = /\.(m3u8|ts|m4s|m4a|aac|mp4|webm|vtt|srt|key)(\?.*)?$/i;

export async function GET(req: NextRequest) {
  const rawUrl = (req.nextUrl.searchParams.get('url') || '').trim();
  const safeTarget = isSafeExternalHttpsUrl(rawUrl);
  if (!safeTarget) {
    return Response.json({ error: 'Invalid or disallowed HTTPS media URL' }, { status: 400 });
  }

  const rawRef = (req.nextUrl.searchParams.get('referer') || '').trim();
  const safeRef = rawRef ? isSafeExternalHttpsUrl(rawRef) : null;

  try {
    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (compatible; AnimeLoft-Offline/1.0)'
    };
    if (safeRef) {
      headers.Referer = safeRef.origin + '/';
    }

    const upstream = await fetchWithTimeout(
      safeTarget.toString(),
      {
        headers,
        redirect: 'follow'
      },
      25000
    );

    if (!upstream.ok) {
      return Response.json({ error: `Upstream HTTP ${upstream.status}` }, { status: 502 });
    }

    // Verify final redirected URL is still public HTTPS (guards open redirect SSRF)
    if (upstream.url && !isSafeExternalHttpsUrl(upstream.url)) {
      return Response.json({ error: 'Disallowed redirect target' }, { status: 403 });
    }

    const contentType = (upstream.headers.get('content-type') || 'application/octet-stream').toLowerCase();
    if (BLOCKED_MIME_PREFIXES.some((prefix) => contentType.includes(prefix))) {
      return Response.json({ error: 'Blocked upstream content type' }, { status: 415 });
    }

    const mimeAllowed =
      ALLOWED_MIME_HINTS.some((hint) => contentType.includes(hint)) ||
      MEDIA_EXT_RE.test(safeTarget.pathname);
    if (!mimeAllowed) {
      return Response.json({ error: 'Unsupported media content type' }, { status: 415 });
    }

    const clHeader = Number(upstream.headers.get('content-length') || 0);
    if (Number.isFinite(clHeader) && clHeader > MAX_BYTES) {
      return Response.json({ error: 'Media exceeds 64 MB per-request cap' }, { status: 413 });
    }

    const reader = upstream.body?.getReader();
    if (!reader) {
      return Response.json({ error: 'Empty upstream body' }, { status: 502 });
    }

    let total = 0;
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
            return;
          }
          if (value) {
            total += value.byteLength;
            if (total > MAX_BYTES) {
              await reader.cancel().catch(() => {});
              controller.error(new Error('Media exceeded 64 MB stream cap'));
              return;
            }
            controller.enqueue(value);
          }
        } catch (err) {
          controller.error(err);
        }
      },
      async cancel() {
        await reader.cancel().catch(() => {});
      }
    });

    const respHeaders: Record<string, string> = {
      'Content-Type': contentType.split(';')[0] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    };
    if (Number.isFinite(clHeader) && clHeader > 0) {
      respHeaders['Content-Length'] = String(clHeader);
    }

    return new Response(stream, {
      status: 200,
      headers: respHeaders
    });
  } catch {
    return Response.json({ error: 'Failed to fetch upstream media' }, { status: 502 });
  }
}
