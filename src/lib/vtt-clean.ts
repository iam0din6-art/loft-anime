const ASS_DRAWING_PATH_RE = /^m\s+-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?(?:\s+[lbspc]\s+-?\d+(?:\.\d+)?){2,}/im;
const ASS_SIGN_TAG_RE = /\{\\[^}]*(?:an[4-9]|pos\(|move\(|org\(|clip\(|iclip\(|fr[xyz]?|fsc[xy]|fax|fay)/i;
const ASS_SIGN_STYLE_RE =
  /\b(signs?|hud|screen|status|skill|system|quest|mission|window|popup|tooltip|panel|overlay|menu|alert|warning|notice|board|caption|title|note|card|info|top|op|ed|romaji|kanji|lyric|karaoke|fx|banner|label|credit|typeset|placa|tela|sistema)\b/i;

export const RPG_HUD_PREFIX_RE =
  /^(?:\[[^\]]{1,60}\]|【[^】]{1,60}】|《[^》]{1,60}》|(?:item|skill|skills|status|habilidade|habilidades|sistema|system|miss[aã]o|quest|informa[cç][aã]o|informa[cç][oõ]es|objetivo|objective|goal|aviso|alerta|warning|alert|notifica[cç][aã]o|recompensa|reward|penalidade|penalty|dificuldade|difficulty|atributo|atributos|efeito|efeitos|effect|effects|condi[cç][aã]o|condi[cç][oõ]es|condition|restri[cç][aã]o|restri[cç][oõ]es|restriction|durabilidade|durability|raridade|rarity|classifica[cç][aã]o|rank|tier|dano|attack|ataque|defesa|defense|recarga|cooldown|custo|cost|descri[cç][aã]o|description|t[ií]tulo|title|classe|class|ra[cç]a|race|n[ií]vel|level|lv\.?|hp|mp|sp|xp|exp|str|agi|vit|int|dex|luk|for[cç]a|agilidade|vitalidade|intelig[eê]ncia|destreza|sorte|mana|stamina|estamina|poder\s+de\s+ataque|taxa\s+cr[ií]tica|alcance|range|tempo\s+de\s+conjura[cç][aã]o)\b(?:\s+d[aeo]\s+\w+){0,2}\s*(?:[:+\-/\[]|$))/i;

export const RPG_STAT_ROW_RE =
  /^.{1,36}\s*(?:·|\t|:)\s*(?:\[\d+\s*\/\s*\d+\]|[+-]\d+(?:[.,]\d+)?%?|\d[\d.,]*\s*\/\s*\d[\d.,]*)$/m;

export const SPOKEN_DIALOGUE_START_RE = /^[-–—"“'‘¡¿]/;

const WIN1252_REVERSE_MAP: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f
};

export function repairDoubleEncodedUtf8(input: string): string {
  if (!/Ã[\u0080-\u00BF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013\u2014\u2018-\u201E\u2020-\u2022\u2026\u2030\u2039\u203A\u20AC\u2122]/.test(input)) {
    return input;
  }
  try {
    const bytes = new Uint8Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const code = input.charCodeAt(i);
      const mapped = WIN1252_REVERSE_MAP[code];
      if (mapped !== undefined) {
        bytes[i] = mapped;
      } else if (code <= 0xff) {
        bytes[i] = code;
      } else {
        return input;
      }
    }
    const fixed = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return fixed;
  } catch {
    return input;
  }
}

export function isAssVectorDrawing(rawText: string): boolean {
  if (/\{\\[^}]*p[1-9]\d*[^}]*\}/i.test(rawText)) return true;
  const plain = rawText.replace(/\{\\[^}]*\}/g, '').trim();
  return ASS_DRAWING_PATH_RE.test(plain);
}

export function cleanSubtitleTextBlock(rawText: string): string {
  const cleaned = rawText
    .replace(/\u200B/g, '')
    .replace(/\[SIGN\]/gi, '')
    .replace(/\\N|\\n/g, '\n')
    .replace(/\\h/g, ' ')
    .replace(/\{\*\}[^{}\n]*\{\*([^}\n]+)\}/g, '$1')
    .replace(/\{\*([^}\n]*)\}/g, '$1')
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/<\/?font[^>]*>/gi, '')
    .replace(/<\/?(?:b|i|u|s|c|ruby|rt|rp)(?:\.[^>]*)?>/gi, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]{3,}/g, ' · ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!cleaned || isAssVectorDrawing(cleaned)) return '';
  return cleaned;
}

export function isRpgHudOrScreenSignText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (SPOKEN_DIALOGUE_START_RE.test(trimmed)) {
    const lines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length <= 2) return false;
  }

  const lines = trimmed
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (RPG_HUD_PREFIX_RE.test(trimmed) || RPG_STAT_ROW_RE.test(trimmed)) {
    return true;
  }

  // Classic multi-line RPG status/skill/item panel (e.g. 3+ short lines, or 2+ "Label: Value" rows)
  let keyValLines = 0;
  let hudPrefixLines = 0;
  for (const line of lines) {
    if (RPG_HUD_PREFIX_RE.test(line) || RPG_STAT_ROW_RE.test(line)) hudPrefixLines += 1;
    if (/^[^.!?]{1,28}:\s*\S.{0,64}$/.test(line) && !/^[-–—"“]/.test(line)) keyValLines += 1;
  }
  if (hudPrefixLines >= 1 && (lines.length >= 2 || trimmed.length > 48)) return true;
  if (keyValLines >= 2) return true;
  if (lines.length >= 3 && lines.every((l) => l.length <= 42 && !/[?!]$/.test(l))) return true;

  // Bracketed screen sign standalone header without conversational verbs
  if (lines.length === 1 && /^(?:\[[^\]]{1,48}\]|【[^】]{1,48}】|《[^》]{1,48}》)$/.test(lines[0])) {
    return true;
  }

  return false;
}

function normalizeAssTime(raw: string): string {
  const m = raw.trim().match(/^(\d+):(\d{2}):(\d{2})\.(\d{1,3})$/);
  if (!m) return raw.trim();
  const h = m[1].padStart(2, '0');
  const min = m[2];
  const s = m[3];
  const ms = m[4].length === 2 ? `${m[4]}0` : m[4].padEnd(3, '0').slice(0, 3);
  return `${h}:${min}:${s}.${ms}`;
}

function isTopVttSetting(settingTail: string): boolean {
  const pct = settingTail.match(/\bline:(\d+(?:\.\d+)?)%/i);
  if (pct && Number(pct[1]) <= 45) return true;
  const row = settingTail.match(/\bline:(\d+)(?:\s|$)/i);
  if (row && Number(row[1]) >= 0 && Number(row[1]) <= 5) return true;
  return false;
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
    const text = cleanSubtitleTextBlock(rawDialogue);
    if (!text) continue;

    const isSign =
      ASS_SIGN_TAG_RE.test(rawDialogue) ||
      ASS_SIGN_STYLE_RE.test(style) ||
      ASS_SIGN_STYLE_RE.test(actor) ||
      isRpgHudOrScreenSignText(text);

    const dedup = `${start}|${end}|${isSign ? '1' : '0'}|${text}`;
    if (seen.has(dedup)) continue;
    seen.add(dedup);

    out.push(isSign ? `${start} --> ${end} line:8% align:center` : `${start} --> ${end}`);
    out.push(text);
    out.push('');
  }
  return `${out.join('\n')}\n`;
}

export function normalizeSubtitleToWebVtt(rawText: string): string {
  const repaired = repairDoubleEncodedUtf8(rawText);
  const cleaned = repaired
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim();

  if (!cleaned) return 'WEBVTT\n\n';

  if (/^\[Script Info\]/i.test(cleaned) || /^Dialogue:/m.test(cleaned)) {
    return convertAssToWebVtt(cleaned);
  }

  const out: string[] = ['WEBVTT', ''];
  const seen = new Set<string>();
  const blocks = cleaned.split(/\n{2,}/);

  for (const block of blocks) {
    const rawLines = block.split('\n').map((l) => l.trimEnd());
    if (!rawLines.length) continue;
    const first = rawLines[0].trim();
    if (
      first.startsWith('WEBVTT') ||
      first.startsWith('NOTE') ||
      first.startsWith('STYLE') ||
      first.startsWith('REGION')
    ) {
      continue;
    }

    const timeIdx = rawLines.findIndex((l) =>
      /^(?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3}\s*-->\s*(?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3}/.test(l.trim())
    );
    if (timeIdx < 0) continue;

    const normalizeCueTime = (raw: string): string => {
      const fixed = raw.replace(/,(\d{1,3})$/, (_, ms: string) => `.${ms.padEnd(3, '0')}`);
      const hms = fixed.match(/^(\d{1,2}):(\d{1,2}):(\d{2})(\.\d{1,3})?$/);
      if (hms) {
        return `${hms[1].padStart(2, '0')}:${hms[2].padStart(2, '0')}:${hms[3]}${(hms[4] || '.000').padEnd(4, '0')}`;
      }
      const ms = fixed.match(/^(\d{1,2}):(\d{2})(\.\d{1,3})?$/);
      if (ms) {
        return `00:${ms[1].padStart(2, '0')}:${ms[2]}${(ms[3] || '.000').padEnd(4, '0')}`;
      }
      return fixed;
    };
    const rawTimeLine = rawLines[timeIdx].trim();
    const [startPart, restPart = ''] = rawTimeLine.split('-->');
    const restTokens = restPart.trim().split(/\s+/);
    const endToken = normalizeCueTime(restTokens[0] || '');
    const settingsTail = restTokens.slice(1).join(' ');
    const baseTimeLine = `${normalizeCueTime(startPart.trim())} --> ${endToken}`;

    const rawBody = rawLines.slice(timeIdx + 1).join('\n');
    if (isAssVectorDrawing(rawBody)) continue;

    const hasSignMarkers =
      rawBody.includes('\u200B') ||
      /\[SIGN\]/i.test(rawBody) ||
      ASS_SIGN_TAG_RE.test(rawBody) ||
      isTopVttSetting(settingsTail);

    const body = cleanSubtitleTextBlock(rawBody);
    if (!body) continue;

    const isSign = hasSignMarkers || isRpgHudOrScreenSignText(body);
    const finalTimeLine = isSign
      ? isTopVttSetting(settingsTail) && settingsTail
        ? `${baseTimeLine} ${settingsTail}`
        : `${baseTimeLine} line:8% align:center`
      : settingsTail
        ? `${baseTimeLine} ${settingsTail}`
        : baseTimeLine;

    const dedup = `${baseTimeLine}|${isSign ? '1' : '0'}|${body}`;
    if (seen.has(dedup)) continue;
    seen.add(dedup);

    out.push(finalTimeLine);
    out.push(body);
    out.push('');
  }

  return `${out.join('\n')}\n`;
}
