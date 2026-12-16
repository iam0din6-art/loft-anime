import { NextRequest, NextResponse } from 'next/server';
import { fetchWithTimeout } from '@/lib/edge-cache';
import { normalizeSubtitleToWebVtt } from '@/lib/vtt-clean';

export const dynamic = 'force-dynamic';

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
      host === 'raw.githubusercontent.com';
    return allowed ? u : null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get('url') || '';
  const target = isAllowedSubtitleHost(rawUrl);

  if (!target) {
    return NextResponse.json({ error: 'Invalid or disallowed subtitle URL' }, { status: 400 });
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
      6500
    );

    if (!upstream.ok) {
      return new NextResponse('WEBVTT\n\n', {
        status: 502,
        headers: { 'Content-Type': 'text/vtt; charset=utf-8' }
      });
    }

    const buf = await upstream.arrayBuffer();
    if (buf.byteLength > 3 * 1024 * 1024) {
      return NextResponse.json({ error: 'Subtitle file too large' }, { status: 413 });
    }

    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      text = new TextDecoder('windows-1252').decode(buf);
    }
    const vtt = normalizeSubtitleToWebVtt(text);

    return new NextResponse(vtt, {
      status: 200,
      headers: {
        'Content-Type': 'text/vtt; charset=utf-8',
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
        'Access-Control-Allow-Origin': '*'
      }
    });
  } catch {
    return new NextResponse('WEBVTT\n\n', {
      status: 502,
      headers: { 'Content-Type': 'text/vtt; charset=utf-8' }
    });
  }
}
