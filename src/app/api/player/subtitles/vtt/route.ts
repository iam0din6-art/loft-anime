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

const ASS_DRAWING_PATH_RE = /^m\s+-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?(?:\s+[lbspc]\s+-?\d+(?:\.\d+)?){2,}/i;
const ASS_SIGN_TAG_RE = /\{\\[^}]*(?:an[4-9]|pos\(|move\(|org\(|clip\(|iclip\()/i;
const ASS_SIGN_STYLE_RE = /\b(signs?|hud|screen|status|skill|system|quest|mission|window|popup|tooltip|panel|overlay|menu|alert|warning|notice|board|caption|title|note|card|info|top|op|ed|romaji|kanji|lyric|karaoke|fx|banner|label|credit|typeset)\b/i;

function isAssVectorDrawing(rawText: string): boolean {
  if (/\{\\[^}]*p[1-9]\d*[^}]*\}/i.test(rawText)) return true;
  const plain = rawText.replace(/\{\\[^}]*\}/g, '').trim();
  return ASS_DRAWING_PATH_RE.test(plain);
}

function cleanSubtitleTextBlock(rawText: string): string {
  return rawText
    .replace(/\\N|\\n/g, '\n')
    .replace(/\\h/g, ' ')
    .replace(/\{\*\}[^{}\n]*\{\*([^}\n]+)\}/g, '$1')
    .replace(/\{\*([^}\n]*)\}/g, '$1')
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/<\/?font[^>]*>/gi, '')
    .replace(/<\/?(?:b|i|u|s|ruby|rt|rp)>/gi, '')
    .replace(/[ \t]{3,}/g, ' · ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function convertAssToWebVtt(cleaned: string): string {
  const out: string[] = ['WEBVTT', ''];
  const seen = new Set<string>();
  let startIdx = 1;
  let endIdx = 2;
  let styleIdx = 3;
  let nameIdx = 4;
  let textIdx = 9;

  for (const line of cleaned.split('\n')) {
    if (/^Format:/i.test(line)) {
      const cols = line
        .replace(/^Format:\s*/i, '')
        .split(',')
        .map((c) => c.trim().toLowerCase());
      const sI = cols.indexOf('start');
      const eI = cols.indexOf('end');
      const stI = cols.indexOf('style');
      const nI = cols.indexOf('name');
      const tI = cols.indexOf('text');
      if (sI >= 0 && eI >= 0 && tI >= 0) {
        startIdx = sI;
        endIdx = eI;
        styleIdx = stI >= 0 ? stI : 3;
        nameIdx = nI >= 0 ? nI : 4;
        textIdx = tI;
      }
      continue;
    }

    if (!/^Dialogue:/i.test(line)) continue;
    const body = line.replace(/^Dialogue:\s*/i, '');
    const parts = body.split(',');
    if (parts.length <= textIdx) continue;

    const start = normalizeAssTime(parts[startIdx] || '');
    const end = normalizeAssTime(parts[endIdx] || '');
    const style = (parts[styleIdx] || '').trim();
    const actor = (parts[nameIdx] || '').trim();
    const rawDialogue = parts.slice(textIdx).join(',');

    if (!start || !end || isAssVectorDrawing(rawDialogue)) continue;
    const isSign =
      ASS_SIGN_TAG_RE.test(rawDialogue) ||
      ASS_SIGN_STYLE_RE.test(style) ||
      ASS_SIGN_STYLE_RE.test(actor);

    const text = cleanSubtitleTextBlock(rawDialogue);
    if (!text) continue;

    const dedup = `${start}|${end}|${isSign ? '1' : '0'}|${text}`;
    if (seen.has(dedup)) continue;
    seen.add(dedup);

    out.push(isSign ? `${start} --> ${end} line:8% align:center` : `${start} --> ${end}`);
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
      .replace(/\{\*\}[^{}\n]*\{\*([^}\n]+)\}/g, '$1')
      .replace(/\{\*([^}\n]*)\}/g, '$1')
      .replace(/\{\\[^}]*\}/g, (tag) => (ASS_SIGN_TAG_RE.test(tag) ? '[\u200BSIGN]' : ''))
      .replace(/<\/?font[^>]*>/gi, '')}\n`;
  }

  if (/^\[Script Info\]/i.test(cleaned) || /^Dialogue:/m.test(cleaned)) {
    return convertAssToWebVtt(cleaned);
  }

  const out: string[] = ['WEBVTT', ''];
  const seen = new Set<string>();
  const blocks = cleaned.split(/\n{2,}/);

  for (const block of blocks) {
    const rawLines = block.split('\n').map((l) => l.trimEnd());
    const timeIdx = rawLines.findIndex((l) =>
      /^\d{1,2}:\d{2}:\d{2}[.,]\d{3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[.,]\d{3}/.test(l)
    );
    if (timeIdx < 0) continue;

    const timeLine = rawLines[timeIdx].replace(/(\d{1,2}:\d{2}:\d{2}),(\d{3})/g, (_, hms, ms) => {
      const parts = hms.split(':');
      return `${parts[0].padStart(2, '0')}:${parts[1]}:${parts[2]}.${ms}`;
    });

    const rawBody = rawLines.slice(timeIdx + 1).join('\n');
    if (isAssVectorDrawing(rawBody)) continue;

    const hasTopSignTag = ASS_SIGN_TAG_RE.test(rawBody);
    const body = cleanSubtitleTextBlock(rawBody);
    if (!body) continue;

    const hasLineSetting = /\bline:/i.test(timeLine);
    const finalTimeLine =
      hasTopSignTag && !hasLineSetting ? `${timeLine.trim()} line:8% align:center` : timeLine.trim();

    const dedup = `${finalTimeLine}|${body}`;
    if (seen.has(dedup)) continue;
    seen.add(dedup);

    out.push(finalTimeLine);
    out.push(body);
    out.push('');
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
