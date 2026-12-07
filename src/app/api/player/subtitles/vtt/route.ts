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

function normalizeAssTime(raw: string): string {
  // ASS timestamps look like 0:01:23.45 (centiseconds) -> 00:01:23.450
  const m = raw.trim().match(/^(\d+):(\d{2}):(\d{2})\.(\d{1,3})$/);
  if (!m) return raw.trim();
  const h = m[1].padStart(2, '0');
  const min = m[2];
  const s = m[3];
  const ms = m[4].length === 2 ? `${m[4]}0` : m[4].padEnd(3, '0').slice(0, 3);
  return `${h}:${min}:${s}.${ms}`;
}

function convertAssToWebVtt(cleaned: string): string {
  const out: string[] = ['WEBVTT', ''];
  for (const line of cleaned.split('\n')) {
    if (!/^Dialogue:/i.test(line)) continue;
    const body = line.replace(/^Dialogue:\s*/i, '');
    const parts = body.split(',');
    if (parts.length < 10) continue;
    const start = normalizeAssTime(parts[1] || '');
    const end = normalizeAssTime(parts[2] || '');
    const text = parts
      .slice(9)
      .join(',')
      .replace(/\\N|\\n/g, '\n')
      .replace(/\{\\[^}]*\}/g, '')
      .trim();
    if (!start || !end || !text) continue;
    out.push(`${start} --> ${end}`);
    out.push(text);
    out.push('');
  }
  return `${out.join('\n')}\n`;
}

function srtToWebVtt(rawText: string): string {
  const repaired = repairDoubleEncodedUtf8(rawText);
  const cleaned = repaired
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim();

  if (cleaned.startsWith('WEBVTT')) {
    return `${cleaned
      .replace(/\{\\[^}]*\}/g, '')
      .replace(/<\/?font[^>]*>/gi, '')}\n`;
  }

  if (/^\[Script Info\]/i.test(cleaned) || /^Dialogue:/m.test(cleaned)) {
    return convertAssToWebVtt(cleaned);
  }

  const lines = cleaned
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/<\/?font[^>]*>/gi, '')
    .split('\n');
  const out: string[] = ['WEBVTT', ''];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\d{1,2}:\d{2}:\d{2},\d{3}\s*-->\s*\d{1,2}:\d{2}:\d{2},\d{3}/.test(line)) {
      out.push(line.replace(/(\d{1,2}:\d{2}:\d{2}),(\d{3})/g, (_, hms, ms) => {
        const parts = hms.split(':');
        return `${parts[0].padStart(2, '0')}:${parts[1]}:${parts[2]}.${ms}`;
      }));
    } else if (/^\d+$/.test(line.trim()) && i + 1 < lines.length && /-->/.test(lines[i + 1])) {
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
      signal: AbortSignal.timeout(6500)
    });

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
