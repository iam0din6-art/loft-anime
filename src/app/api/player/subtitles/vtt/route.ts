import { NextRequest, NextResponse } from 'next/server';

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

function repairDoubleEncodedUtf8(input: string): string {
  if (!/Ã[\u0080-\u00BF]/.test(input)) return input;
  try {
    const fixed = Buffer.from(input, 'latin1').toString('utf8');
    return fixed.includes('\uFFFD') ? input : fixed;
  } catch {
    return input;
  }
}

function srtToWebVtt(rawText: string): string {
  const repaired = repairDoubleEncodedUtf8(rawText);
  const cleaned = repaired
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/<\/?font[^>]*>/gi, '')
    .trim();

  if (cleaned.startsWith('WEBVTT')) {
    return `${cleaned}\n`;
  }

  const lines = cleaned.split('\n');
  const out: string[] = ['WEBVTT', ''];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Convert SRT cue timestamps: 00:01:23,456 --> 00:01:26,789
    if (/^\d{1,2}:\d{2}:\d{2},\d{3}\s*-->\s*\d{1,2}:\d{2}:\d{2},\d{3}/.test(line)) {
      out.push(line.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2'));
    } else if (/^\d+$/.test(line.trim()) && i + 1 < lines.length && /-->/.test(lines[i + 1])) {
      // Drop standalone numeric SRT cue index before timestamp line for clean WebVTT
      continue;
    } else {
      out.push(line);
    }
  }

  return `${out.join('\n')}\n`;
}

export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get('url') || '';
  const target = isAllowedSubtitleHost(rawUrl);

  if (!target) {
    return NextResponse.json({ error: 'Invalid or disallowed subtitle URL' }, { status: 400 });
  }

  try {
    const upstream = await fetch(target.toString(), {
      cache: 'no-store',
      headers: {
        Accept: 'text/vtt, text/plain, */*',
        'User-Agent': 'Mozilla/5.0'
      },
      signal: AbortSignal.timeout(6000)
    });

    if (!upstream.ok) {
      return new NextResponse('WEBVTT\n\n', {
        status: 502,
        headers: { 'Content-Type': 'text/vtt; charset=utf-8' }
      });
    }

    const buf = await upstream.arrayBuffer();
    if (buf.byteLength > 2 * 1024 * 1024) {
      return NextResponse.json({ error: 'Subtitle file too large' }, { status: 413 });
    }

    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch {
      text = new TextDecoder('windows-1252').decode(buf);
    }
    const vtt = srtToWebVtt(text);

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
