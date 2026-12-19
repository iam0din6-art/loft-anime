import { NextRequest, NextResponse } from 'next/server';
import { getMangaDetailStatus, serverAdultEnabled } from '@/lib/anilist';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

function normTitle(s: string): string {
  return s
    .toLowerCase()
    .replace(/['’]s\b/gi, 's')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function compactTitle(s: string): string {
  return normTitle(s).replace(/\s+/g, '');
}

function mapLocaleToMangaDexLang(locale: string): string {
  const clean = locale.toLowerCase().trim();
  if (clean === 'pt') return 'pt-br';
  if (clean === 'zh') return 'zh';
  if (/^[a-z]{2}-[a-z]{2,4}$/.test(clean)) return clean;
  return clean.slice(0, 2) || 'en';
}

interface RawChapterRow {
  id: string;
  chapter: string;
  volume: string | null;
  title: string | null;
  lang: string;
  pages: number;
  group: string | null;
  publishedAt: string | null;
}

interface MangaDexSearchItem {
  id: string;
  attributes?: {
    links?: { al?: string; mal?: string };
    title?: Record<string, string>;
    altTitles?: Array<Record<string, string>>;
  };
}

interface MangaDexFeedItem {
  id: string;
  attributes?: {
    chapter?: string | null;
    volume?: string | null;
    title?: string | null;
    translatedLanguage?: string | null;
    pages?: number;
    publishAt?: string | null;
    externalUrl?: string | null;
  };
  relationships?: Array<{ type?: string; attributes?: { name?: string } }>;
}

interface MangaDexFeedResponse {
  total?: number;
  data?: MangaDexFeedItem[];
}

function buildFeedParams(
  contentRatings: string[],
  offset: number,
  langs?: string[]
): URLSearchParams {
  const params = new URLSearchParams({
    limit: '500',
    offset: String(offset),
    'order[chapter]': 'desc',
    includeEmptyPages: '0',
    includeExternalUrl: '0'
  });
  for (const r of contentRatings) params.append('contentRating[]', r);
  if (langs && langs.length > 0) {
    for (const l of langs) params.append('translatedLanguage[]', l);
  }
  params.append('includes[]', 'scanlation_group');
  return params;
}

async function fetchFeedPage(
  mdId: string,
  contentRatings: string[],
  offset: number,
  langs?: string[]
): Promise<MangaDexFeedResponse | null> {
  const feedParams = buildFeedParams(contentRatings, offset, langs);
  const res = await fetch(
    `https://api.mangadex.org/manga/${encodeURIComponent(mdId)}/feed?${feedParams.toString()}`,
    {
      cache: 'no-store',
      headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/2.0' },
      signal: AbortSignal.timeout(7000)
    }
  );
  if (!res.ok) return null;
  return (await res.json()) as MangaDexFeedResponse;
}

function rankUpload(ch: RawChapterRow): number {
  let score = Math.min(ch.pages, 200);
  if (ch.group) score += 25;
  if (ch.title && !/^ch\.?\s*\d+/i.test(ch.title.trim())) score += 15;
  return score;
}

function normalizeChapterKey(raw: string): string {
  const cleaned = raw.trim().replace(/^0+(\d)/, '$1');
  if (/^\d+\.0+$/.test(cleaned)) {
    return cleaned.replace(/\.0+$/, '');
  }
  if (/^\d+\.\d+$/.test(cleaned)) {
    return cleaned.replace(/(\.\d*?[1-9])0+$/, '$1');
  }
  return cleaned || '0';
}

function parseFeedItems(items: MangaDexFeedItem[]) {
  const langSet = new Set<string>();
  const dedupMap = new Map<string, RawChapterRow>();
  const langChapterCounts = new Map<string, Set<string>>();

  for (const ch of items) {
    if (ch.attributes?.externalUrl || (ch.attributes?.pages ?? 0) <= 0) continue;
    const lang = (ch.attributes?.translatedLanguage || 'en').toLowerCase();
    langSet.add(lang);
    const chapterStr = normalizeChapterKey(ch.attributes?.chapter || '0');
    const group = ch.relationships?.find((r) => r.type === 'scanlation_group')?.attributes?.name || null;
    const candidate: RawChapterRow = {
      id: ch.id,
      chapter: chapterStr,
      volume: ch.attributes?.volume || null,
      title: ch.attributes?.title?.trim() || null,
      lang,
      pages: ch.attributes?.pages || 0,
      group,
      publishedAt: ch.attributes?.publishAt || null
    };

    const dedupKey = `${lang}:${chapterStr}`;
    const existing = dedupMap.get(dedupKey);
    if (!existing || rankUpload(candidate) > rankUpload(existing)) {
      dedupMap.set(dedupKey, candidate);
    }

    if (!langChapterCounts.has(lang)) {
      langChapterCounts.set(lang, new Set());
    }
    langChapterCounts.get(lang)!.add(chapterStr);
  }

  let maxPerLang = 0;
  for (const set of langChapterCounts.values()) {
    if (set.size > maxPerLang) maxPerLang = set.size;
  }

  const chapters = Array.from(dedupMap.values()).sort((a, b) => {
    const diff = Number(b.chapter) - Number(a.chapter);
    if (Number.isFinite(diff) && diff !== 0) return diff;
    return b.chapter.localeCompare(a.chapter, undefined, { numeric: true });
  });

  return {
    chapters,
    langSet,
    maxPerLang
  };
}

async function fetchLangFeed(mdId: string, contentRatings: string[], lang: string): Promise<MangaDexFeedItem[]> {
  const first = await fetchFeedPage(mdId, contentRatings, 0, [lang]).catch(() => null);
  if (!first) return [];
  const items: MangaDexFeedItem[] = [...(first.data || [])];
  const total = typeof first.total === 'number' ? Math.min(first.total, 5000) : items.length;
  if (total > 500) {
    const offsets: number[] = [];
    for (let off = 500; off < total; off += 500) offsets.push(off);
    const extra = await Promise.all(
      offsets.map((off) => fetchFeedPage(mdId, contentRatings, off, [lang]).catch(() => null))
    );
    for (const p of extra) {
      if (p?.data?.length) items.push(...p.data);
    }
  }
  return items;
}

async function fetchFullFeed(mdId: string, contentRatings: string[], userLocale?: string) {
  const first = await fetchFeedPage(mdId, contentRatings, 0);
  if (!first) return null;

  const allItems: MangaDexFeedItem[] = [...(first.data || [])];
  const rawTotal = typeof first.total === 'number' ? first.total : allItems.length;

  // Popular series with >1500 multi-language uploads truncate at offset 5000 across all languages combined:
  // fetch primary languages explicitly so earlier chapters (1..200) are never cut off!
  if (rawTotal > 1500) {
    const targetLangs = Array.from(new Set([userLocale || 'en', 'en', 'pt-br', 'es', 'es-la', 'fr'].filter(Boolean)));
    const langBatches = await Promise.all(
      targetLangs.map((l) => fetchLangFeed(mdId, contentRatings, l))
    );
    for (const batch of langBatches) allItems.push(...batch);
  } else if (rawTotal > 500) {
    const offsets: number[] = [];
    for (let off = 500; off < rawTotal; off += 500) {
      offsets.push(off);
    }
    const extraPages = await Promise.all(
      offsets.map((off) => fetchFeedPage(mdId, contentRatings, off).catch(() => null))
    );
    for (const page of extraPages) {
      if (page?.data?.length) {
        allItems.push(...page.data);
      }
    }
  }

  return parseFeedItems(allItems);
}

const EXTRA_VARIANT_PENALTY = [
  'novel',
  'ragnarok',
  'volume version',
  'fan colored',
  'colored',
  'anthology',
  'doujinshi',
  'spin off',
  'arise',
  'gaiden',
  'episode nagi',
  'side story',
  'urek mazino',
  'official'
];

function stripLeadingArticle(norm: string): string {
  return norm.replace(/^(?:the|a|an)\s+/i, '').trim();
}

function scoreTitleCandidate(slug: string, normTargets: string[], compactTargets: string[]): number {
  const cleanSlug = normTitle(slug.replace(/-/g, ' '));
  const cleanSlugNoArt = stripLeadingArticle(cleanSlug);
  const compactSlug = cleanSlug.replace(/\s+/g, '');
  const compactSlugNoArt = cleanSlugNoArt.replace(/\s+/g, '');
  if (!cleanSlug) return -1;
  const slugWords = cleanSlugNoArt.split(/\s+/).filter(Boolean);

  let best = -1;
  for (let i = 0; i < normTargets.length; i++) {
    const target = normTargets[i];
    const targetNoArt = stripLeadingArticle(target);
    const targetCompact = compactTargets[i];
    const targetCompactNoArt = targetNoArt.replace(/\s+/g, '');
    if (!target) continue;
    let s = 0;
    if (cleanSlug === target || (cleanSlugNoArt && cleanSlugNoArt === targetNoArt)) {
      s = 1000;
    } else if (
      (compactSlug === targetCompact && compactSlug.length >= 4) ||
      (compactSlugNoArt === targetCompactNoArt && compactSlugNoArt.length >= 4)
    ) {
      // Handles titles like "Onepunch-Man" vs "One-Punch Man" and "The Max Level Returner" vs "Max-Level Returner"
      s = 960;
    } else if (cleanSlugNoArt.startsWith(`${targetNoArt} `) || targetNoArt.startsWith(`${cleanSlugNoArt} `)) {
      s = 740 - Math.abs(cleanSlugNoArt.length - targetNoArt.length) * 3;
    } else {
      const targetWords = targetNoArt.split(/\s+/).filter(Boolean);
      if (targetWords.length >= 2) {
        const matched = targetWords.filter((w) => slugWords.includes(w)).length;
        const overlap = matched / targetWords.length;
        if (overlap >= 0.78 && slugWords.length <= targetWords.length + 3) {
          s = 640 + Math.round(overlap * 80) - Math.abs(slugWords.length - targetWords.length) * 35;
        } else {
          continue;
        }
      } else {
        continue;
      }
    }

    for (const kw of EXTRA_VARIANT_PENALTY) {
      if (cleanSlug.includes(kw) && !target.includes(kw)) {
        s -= 550;
      }
    }
    if (s > best) best = s;
  }
  return best;
}

function buildSearchQueries(titles: string[]): string[] {
  return Array.from(
    new Set(
      titles.flatMap((q) => {
        const noPos = q.replace(/['’]s\b/gi, '').trim();
        const noDash = q.replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
        const noArt = q.replace(/^(?:the|a|an)\s+/i, '').trim();
        const noArtNoDash = noDash.replace(/^(?:the|a|an)\s+/i, '').trim();
        return [q, noPos, noDash, noArt, noArtNoDash].filter((s) => s.length >= 2);
      })
    )
  ).slice(0, 6);
}

async function fetchWeebCentralChapters(searchQueries: string[]): Promise<RawChapterRow[]> {
  const normTargets = Array.from(new Set(searchQueries.map(normTitle).filter((s) => s.length >= 2)));
  if (!normTargets.length) return [];
  const compactTargets = normTargets.map((t) => t.replace(/\s+/g, ''));

  try {
    const queries = buildSearchQueries(searchQueries);
    const searchPages = await Promise.all(
      queries.map(async (q) => {
        try {
          const r = await fetch(`https://weebcentral.com/search/data?text=${encodeURIComponent(q)}`, {
            cache: 'no-store',
            headers: { 'User-Agent': 'Mozilla/5.0' },
            signal: AbortSignal.timeout(4500)
          });
          return r.ok ? await r.text() : '';
        } catch {
          return '';
        }
      })
    );

    let bestSeriesId: string | null = null;
    let bestScore = 0;

    for (const html of searchPages) {
      if (!html) continue;
      for (const m of html.matchAll(/href="(?:https:\/\/weebcentral\.com)?\/series\/([0-9A-Za-z]+)\/([^"#?]+)"/g)) {
        const seriesId = m[1];
        const slug = m[2];
        const score = scoreTitleCandidate(slug, normTargets, compactTargets);
        if (score > bestScore) {
          bestScore = score;
          bestSeriesId = seriesId;
        }
      }
    }

    if (!bestSeriesId || bestScore < 480) return [];

    const listRes = await fetch(`https://weebcentral.com/series/${encodeURIComponent(bestSeriesId)}/full-chapter-list`, {
      cache: 'no-store',
      headers: { 'User-Agent': 'Mozilla/5.0', Referer: `https://weebcentral.com/series/${bestSeriesId}` },
      signal: AbortSignal.timeout(7000)
    });
    if (!listRes.ok) return [];

    const listHtml = await listRes.text();
    const rawParsed: Array<{
      wcId: string;
      rawLabel: string;
      seasonPrefix: string | null;
      localChapNum: string;
      extraTitle: string | null;
      publishedAt: string | null;
    }> = [];

    const anchorRe = /<a[^>]+href="(?:https:\/\/weebcentral\.com)?\/chapters\/([0-9A-Za-z]+)"[\s\S]*?<\/a>/g;
    let match: RegExpExecArray | null;
    while ((match = anchorRe.exec(listHtml)) !== null) {
      const wcId = match[1];
      const block = match[0];
      const labelMatch =
        block.match(/<span[^>]*>([^<]*(?:Chapter|Ch\.?|Ep\.?|Episode|Prologue|\d+)[^<]*)<\/span>/i) ||
        block.match(/<span[^>]*>([^<]+)<\/span>/);
      const rawLabel = (labelMatch?.[1] || block.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

      // Detect seasonal prefixes like "S3 - Chapter 235" or "Season 2 Episode 40" so we don't extract "3" instead of "235"
      const seasonMatch = rawLabel.match(/^(?:S|Season|Part)\s*(\d+)\s*(?:-|:|—|–)?\s*(.+)$/i);
      const seasonPrefix = seasonMatch ? `S${seasonMatch[1]}` : null;
      const bodyLabel = seasonMatch ? seasonMatch[2].trim() : rawLabel;

      const explicitChapMatch = bodyLabel.match(/(?:chapter|ch\.?|episode|ep\.?)\s*#?\s*(\d+(?:\.\d+)?)/i);
      const fallbackNumMatch = bodyLabel.match(/(\d+(?:\.\d+)?)/);
      const chosenMatch = explicitChapMatch || fallbackNumMatch;

      let localChapNum = '';
      let extraTitle: string | null = null;
      if (chosenMatch) {
        localChapNum = chosenMatch[1];
        const cleanedTitle = bodyLabel
          .replace(/^(chapter|ch\.?|episode|ep\.?)\s*#?\s*\d+(?:\.\d+)?\s*(?:-|:|—|–)?\s*/i, '')
          .trim();
        if (cleanedTitle && !/^\d+(?:\.\d+)?$/.test(cleanedTitle)) {
          extraTitle = cleanedTitle;
        }
      } else if (/prologue/i.test(bodyLabel)) {
        localChapNum = '0';
        extraTitle = bodyLabel;
      } else {
        continue;
      }

      const dtMatch = block.match(/datetime="([^"]+)"/);
      rawParsed.push({
        wcId,
        rawLabel,
        seasonPrefix,
        localChapNum,
        extraTitle: seasonPrefix ? (extraTitle ? `${seasonPrefix} · Ch. ${localChapNum} — ${extraTitle}` : `${seasonPrefix} · Ch. ${localChapNum}`) : extraTitle,
        publishedAt: dtMatch?.[1] || null
      });
    }

    // Check if multiple seasons reuse local chapter numbers (e.g. Tower of God S1 Ch.1, S2 Ch.1, S3 Ch.1)
    const hasSeasonReuse = rawParsed.some((item) => item.seasonPrefix !== null);
    const rows: RawChapterRow[] = [];
    const seen = new Set<string>();

    // WeebCentral lists newest chapter at index 0 -> oldest at index rawParsed.length - 1
    // Assign sequential integer numbers ONLY to main chapters bottom-up while preserving .5 specials cleanly
    let nextSeq = 1;
    const assignedSeq = new Array<string>(rawParsed.length);
    if (hasSeasonReuse) {
      for (let i = rawParsed.length - 1; i >= 0; i--) {
        const raw = rawParsed[i];
        if (/\.5$/.test(raw.localChapNum)) {
          assignedSeq[i] = `${Math.max(0, nextSeq - 1)}.5`;
        } else {
          assignedSeq[i] = String(nextSeq++);
        }
      }
    }

    rawParsed.forEach((item, idx) => {
      const chapterStr = hasSeasonReuse ? assignedSeq[idx] : item.localChapNum;
      const key = `en:${chapterStr}`;
      if (seen.has(key)) return;
      seen.add(key);

      rows.push({
        id: `wc:${item.wcId}`,
        chapter: chapterStr,
        volume: item.seasonPrefix,
        title: item.extraTitle,
        lang: 'en',
        pages: 0,
        group: 'WeebCentral',
        publishedAt: item.publishedAt
      });
    });

    return rows;
  } catch {
    return [];
  }
}

async function fetchMangaPillChapters(searchQueries: string[]): Promise<RawChapterRow[]> {
  const normTargets = Array.from(new Set(searchQueries.map(normTitle).filter((s) => s.length >= 2)));
  if (!normTargets.length) return [];
  const compactTargets = normTargets.map((t) => t.replace(/\s+/g, ''));

  try {
    const queries = buildSearchQueries(searchQueries).slice(0, 3);
    const searchPages = await Promise.all(
      queries.map(async (q) => {
        try {
          const r = await fetch(`https://mangapill.com/search?q=${encodeURIComponent(q)}`, {
            cache: 'no-store',
            headers: { 'User-Agent': 'Mozilla/5.0' },
            signal: AbortSignal.timeout(4500)
          });
          return r.ok ? await r.text() : '';
        } catch {
          return '';
        }
      })
    );

    let bestPath: string | null = null;
    let bestScore = 0;

    for (const html of searchPages) {
      if (!html) continue;
      for (const m of html.matchAll(/href="(\/manga\/(\d+)\/([^"#?]+))"/g)) {
        const fullPath = m[1];
        const slug = m[3];
        const score = scoreTitleCandidate(slug, normTargets, compactTargets);
        if (score > bestScore) {
          bestScore = score;
          bestPath = fullPath;
        }
      }
    }

    if (!bestPath || bestScore < 520) return [];

    const pageRes = await fetch(`https://mangapill.com${bestPath}`, {
      cache: 'no-store',
      headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://mangapill.com/' },
      signal: AbortSignal.timeout(6500)
    });
    if (!pageRes.ok) return [];

    const html = await pageRes.text();
    const rows: RawChapterRow[] = [];
    const seen = new Set<string>();

    for (const m of html.matchAll(/href="\/chapters\/([0-9-]+)\/([^"#?]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
      const chapToken = m[1];
      const slug = m[2];
      const label = m[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const numMatch =
        label.match(/(?:chapter|ch\.?)\s*#?\s*(\d+(?:\.\d+)?)/i) ||
        label.match(/(\d+(?:\.\d+)?)/);
      if (!numMatch) continue;
      const chapterStr = numMatch[1];
      const key = `en:${chapterStr}`;
      if (seen.has(key)) continue;
      seen.add(key);

      rows.push({
        id: `mp:${chapToken}/${slug}`,
        chapter: chapterStr,
        volume: null,
        title: null,
        lang: 'en',
        pages: 0,
        group: 'MangaPill',
        publishedAt: null
      });
    }

    return rows;
  } catch {
    return [];
  }
}

interface AsuraSeriesItem {
  slug?: string;
  title?: string;
  alt_titles?: string[];
}

interface AsuraChapterItem {
  number?: number | string;
  title?: string | null;
  page_count?: number;
  is_premium?: boolean;
  published_at?: string | null;
}

async function fetchAsuraChapters(searchQueries: string[]): Promise<RawChapterRow[]> {
  const normTargets = Array.from(new Set(searchQueries.map(normTitle).filter((s) => s.length >= 2)));
  if (!normTargets.length) return [];
  const compactTargets = normTargets.map((t) => t.replace(/\s+/g, ''));

  try {
    const queries = buildSearchQueries(searchQueries).slice(0, 4);
    const results = await Promise.all(
      queries.map(async (q) => {
        try {
          const r = await fetch(`https://api.asurascans.com/api/series?search=${encodeURIComponent(q)}`, {
            cache: 'no-store',
            headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/2.0' },
            signal: AbortSignal.timeout(5000)
          });
          if (!r.ok) return [] as AsuraSeriesItem[];
          const j = (await r.json()) as { data?: AsuraSeriesItem[] };
          return Array.isArray(j.data) ? j.data : [];
        } catch {
          return [] as AsuraSeriesItem[];
        }
      })
    );

    let bestSlug: string | null = null;
    let bestScore = 0;

    for (const list of results) {
      for (const item of list) {
        if (!item.slug) continue;
        const candidateNames = [item.title || '', item.slug, ...(item.alt_titles || [])].filter(Boolean);
        for (const name of candidateNames) {
          const score = scoreTitleCandidate(name, normTargets, compactTargets);
          if (score > bestScore) {
            bestScore = score;
            bestSlug = item.slug;
          }
        }
      }
    }

    if (!bestSlug || bestScore < 580) return [];

    const chRes = await fetch(`https://api.asurascans.com/api/series/${encodeURIComponent(bestSlug)}/chapters`, {
      cache: 'no-store',
      headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/2.0' },
      signal: AbortSignal.timeout(7000)
    });
    if (!chRes.ok) return [];

    const chJson = (await chRes.json()) as { data?: AsuraChapterItem[] };
    const list = Array.isArray(chJson.data) ? chJson.data : [];
    const rows: RawChapterRow[] = [];
    const seen = new Set<string>();

    for (const ch of list) {
      if (ch.number === undefined || ch.number === null) continue;
      if (ch.is_premium && (ch.page_count ?? 0) === 0) continue;
      const numStr = String(ch.number).trim();
      if (!numStr || seen.has(`en:${numStr}`)) continue;
      seen.add(`en:${numStr}`);

      rows.push({
        id: `as:${bestSlug}:${numStr}`,
        chapter: numStr,
        volume: null,
        title: ch.title?.trim() || null,
        lang: 'en',
        pages: ch.page_count ?? 0,
        group: 'AsuraScans',
        publishedAt: ch.published_at || null
      });
    }

    return rows;
  } catch {
    return [];
  }
}

async function fetchMangaKatanaChapters(searchQueries: string[]): Promise<RawChapterRow[]> {
  const normTargets = Array.from(new Set(searchQueries.map(normTitle).filter((s) => s.length >= 2)));
  if (!normTargets.length) return [];
  const compactTargets = normTargets.map((t) => t.replace(/\s+/g, ''));

  try {
    const queries = buildSearchQueries(searchQueries).slice(0, 3);
    let bestSeriesPath: string | null = null;
    let bestSeriesHtml: string | null = null;
    let bestScore = 0;

    const searchResponses = await Promise.all(
      queries.map(async (q) => {
        try {
          const r = await fetch(`https://mangakatana.com/?search=${encodeURIComponent(q)}&search_by=book_name`, {
            cache: 'no-store',
            redirect: 'follow',
            headers: { 'User-Agent': 'Mozilla/5.0' },
            signal: AbortSignal.timeout(5500)
          });
          if (!r.ok) return null;
          return { url: r.url, html: await r.text() };
        } catch {
          return null;
        }
      })
    );

    const candidateSlugs = new Set<string>();
    for (const res of searchResponses) {
      if (!res) continue;
      const directMatch = res.url.match(/\/manga\/([a-z0-9-]+\.\d+)/i);
      if (directMatch) {
        const h1 = res.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, '').trim() || directMatch[1];
        const score = Math.max(
          scoreTitleCandidate(h1, normTargets, compactTargets),
          scoreTitleCandidate(directMatch[1].replace(/\.\d+$/, ''), normTargets, compactTargets)
        );
        if (score > bestScore) {
          bestScore = score;
          bestSeriesPath = directMatch[1];
          bestSeriesHtml = res.html;
        }
        continue;
      }

      for (const m of res.html.matchAll(/href="(?:https:\/\/mangakatana\.com)?\/manga\/([a-z0-9-]+\.\d+)"/gi)) {
        const slugId = m[1];
        const slugOnly = slugId.replace(/\.\d+$/, '');
        if (scoreTitleCandidate(slugOnly, normTargets, compactTargets) >= 580) {
          candidateSlugs.add(slugId);
        }
      }
    }

    if ((!bestSeriesPath || bestScore < 600) && candidateSlugs.size > 0) {
      const topCandidates = Array.from(candidateSlugs).slice(0, 3);
      const probed = await Promise.all(
        topCandidates.map(async (slugId) => {
          try {
            const r = await fetch(`https://mangakatana.com/manga/${slugId}`, {
              cache: 'no-store',
              headers: { 'User-Agent': 'Mozilla/5.0' },
              signal: AbortSignal.timeout(6000)
            });
            if (!r.ok) return null;
            const html = await r.text();
            const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, '').trim() || '';
            const score = Math.max(
              scoreTitleCandidate(h1, normTargets, compactTargets),
              scoreTitleCandidate(slugId.replace(/\.\d+$/, ''), normTargets, compactTargets)
            );
            return { slugId, html, score };
          } catch {
            return null;
          }
        })
      );
      for (const item of probed) {
        if (item && item.score > bestScore) {
          bestScore = item.score;
          bestSeriesPath = item.slugId;
          bestSeriesHtml = item.html;
        }
      }
    }

    if (!bestSeriesPath || !bestSeriesHtml || bestScore < 580) return [];

    const rows: RawChapterRow[] = [];
    const seen = new Set<string>();
    const escPath = bestSeriesPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const linkRe = new RegExp(
      `<a[^>]+href="(?:https:\\/\\/mangakatana\\.com)?\\/manga\\/${escPath}\\/([a-z0-9._-]+)"[^>]*>([\\s\\S]*?)<\\/a>`,
      'gi'
    );

    let match: RegExpExecArray | null;
    while ((match = linkRe.exec(bestSeriesHtml)) !== null) {
      const chapSlug = match[1];
      if (!chapSlug || /^(?:fc|download|comment|bookmark)$/i.test(chapSlug)) continue;
      const rawText = match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const numMatch =
        chapSlug.match(/^c(?:h(?:apter)?)?[-_]?(\d+(?:\.\d+)?)/i) ||
        rawText.match(/(?:chapter|ch\.?)\s*#?\s*(\d+(?:\.\d+)?)/i);
      if (!numMatch) continue;
      const chapterStr = numMatch[1];
      if (seen.has(`en:${chapterStr}`)) continue;
      seen.add(`en:${chapterStr}`);

      const cleanTitle = rawText
        .replace(/^(?:chapter|ch\.?)\s*#?\s*\d+(?:\.\d+)?\s*(?:\[[^\]]+\])?\s*(?:-|:|—|–)?\s*/i, '')
        .trim();

      rows.push({
        id: `mk:${bestSeriesPath}/${chapSlug}`,
        chapter: chapterStr,
        volume: null,
        title: cleanTitle && !/^\d+(?:\.\d+)?$/.test(cleanTitle) ? cleanTitle : null,
        lang: 'en',
        pages: 0,
        group: 'MangaKatana',
        publishedAt: null
      });
    }

    return rows;
  } catch {
    return [];
  }
}

async function fetchMangakakalotGgChapters(searchQueries: string[]): Promise<RawChapterRow[]> {
  const normTargets = Array.from(new Set(searchQueries.map(normTitle).filter((s) => s.length >= 2)));
  if (!normTargets.length) return [];
  const compactTargets = normTargets.map((t) => t.replace(/\s+/g, ''));

  try {
    const queries = buildSearchQueries(searchQueries).slice(0, 4);
    const searchPages = await Promise.all(
      queries.map(async (q) => {
        const slugQuery = normTitle(q).replace(/\s+/g, '_');
        if (!slugQuery) return '';
        try {
          const r = await fetch(`https://www.mangakakalot.gg/search/story/${encodeURIComponent(slugQuery)}`, {
            cache: 'no-store',
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
            },
            signal: AbortSignal.timeout(5000)
          });
          return r.ok ? await r.text() : '';
        } catch {
          return '';
        }
      })
    );

    let bestSlug: string | null = null;
    let bestScore = 0;

    for (const html of searchPages) {
      if (!html) continue;
      for (const m of html.matchAll(/href=["'](?:https:\/\/www\.mangakakalot\.gg)?\/manga\/([a-z0-9-]+)["']/gi)) {
        const slug = m[1];
        if (!slug || slug.includes('/')) continue;
        const score = scoreTitleCandidate(slug, normTargets, compactTargets);
        if (score > bestScore) {
          bestScore = score;
          bestSlug = slug;
        }
      }
    }

    if (!bestSlug || bestScore < 520) return [];

    const chRes = await fetch(
      `https://www.mangakakalot.gg/api/manga/${encodeURIComponent(bestSlug)}/chapters?limit=2500&offset=0`,
      {
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Referer: `https://www.mangakakalot.gg/manga/${bestSlug}`
        },
        signal: AbortSignal.timeout(6500)
      }
    );
    if (!chRes.ok) return [];

    const chJson = (await chRes.json()) as {
      success?: boolean;
      data?: {
        chapters?: Array<{
          chapter_name?: string;
          chapter_slug?: string;
          chapter_num?: number | string;
          updated_at?: string | null;
        }>;
      };
    };

    const list = Array.isArray(chJson?.data?.chapters) ? chJson.data.chapters : [];
    const rows: RawChapterRow[] = [];
    const seen = new Set<string>();

    for (const ch of list) {
      const chapSlug = (ch.chapter_slug || '').trim();
      if (!chapSlug) continue;
      const rawNum =
        ch.chapter_num !== undefined && ch.chapter_num !== null
          ? String(ch.chapter_num)
          : chapSlug.match(/chapter[-_](\d+(?:\.\d+)?)/i)?.[1] || '';
      if (!rawNum) continue;
      const chapterStr = normalizeChapterKey(rawNum);
      const key = `en:${chapterStr}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const cleanTitle = (ch.chapter_name || '')
        .replace(/^(?:chapter|ch\.?)\s*#?\s*\d+(?:\.\d+)?\s*(?:-|:|—|–)?\s*/i, '')
        .trim();

      rows.push({
        id: `mkg:${bestSlug}/${chapSlug}`,
        chapter: chapterStr,
        volume: null,
        title: cleanTitle && !/^\d+(?:\.\d+)?$/.test(cleanTitle) ? cleanTitle : null,
        lang: 'en',
        pages: 0,
        group: 'MangaKakalot',
        publishedAt: ch.updated_at || null
      });
    }

    return rows;
  } catch {
    return [];
  }
}

interface MangaRouteResult {
  mangadexId: string | null;
  languages: string[];
  langCounts: Record<string, number>;
  chapters: RawChapterRow[];
}

const gManga = globalThis as typeof globalThis & {
  __loftMangaRouteCache?: Map<string, { data: MangaRouteResult; expiresAt: number }>;
  __loftMangaRouteInflight?: Map<string, Promise<MangaRouteResult | { error: string; status: number }>>;
};
const mangaRouteCache = gManga.__loftMangaRouteCache ?? (gManga.__loftMangaRouteCache = new Map());
const mangaRouteInflight = gManga.__loftMangaRouteInflight ?? (gManga.__loftMangaRouteInflight = new Map());

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params;
  const anilistId = Number(rawId);
  if (!Number.isInteger(anilistId) || anilistId <= 0) {
    return NextResponse.json({ error: 'Invalid manga ID' }, { status: 400 });
  }

  const sp = req.nextUrl.searchParams;
  const userLocale = mapLocaleToMangaDexLang(sp.get('lang') || 'en');
  const allowAdult = await serverAdultEnabled();
  const fresh = sp.get('fresh') === '1';
  const cacheKey = `${anilistId}:${userLocale}:${allowAdult ? '1' : '0'}`;

  if (!fresh) {
    const cached = mangaRouteCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return NextResponse.json(cached.data, {
        headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' }
      });
    }
    const inflight = mangaRouteInflight.get(cacheKey);
    if (inflight) {
      const res = await inflight;
      if ('error' in res) return NextResponse.json({ error: res.error }, { status: res.status });
      return NextResponse.json(res, {
        headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' }
      });
    }
  }

  const task = (async (): Promise<MangaRouteResult | { error: string; status: number }> => {
    try {
      const { manga, unavailable } = await getMangaDetailStatus(anilistId);
      if (!manga) {
        return unavailable
          ? { error: 'Manga metadata temporarily unavailable', status: 503 }
          : { error: 'Manga not found', status: 404 };
      }
      if (manga.isAdult && !allowAdult) {
        return { error: 'Adult filter enabled', status: 403 };
      }

    const baseTitles = [manga.title.english, manga.title.romaji, manga.title.native].filter(
      (x): x is string => Boolean(x && x.trim())
    );
    const synonymTitles = (manga.synonyms || []).filter(
      (x): x is string => Boolean(x && x.trim() && x.length >= 3 && x.length <= 80)
    );
    const trimmedTitles = [...baseTitles, ...synonymTitles]
      .map((t) => t.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s*:\s*.*$/, '').trim())
      .filter((t) => t.length >= 3);

    const allCandidateTitles = Array.from(new Set([...baseTitles, ...synonymTitles, ...trimmedTitles]));
    const searchQueries = allCandidateTitles.slice(0, 6);
    const latinQueries = Array.from(
      new Set(allCandidateTitles.filter((q) => !/[\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]/.test(q)))
    ).slice(0, 8);

    const contentRatings = allowAdult
      ? ['safe', 'suggestive', 'erotica', 'pornographic']
      : ['safe', 'suggestive', 'erotica'];

    const rankedCandidates = new Map<
      string,
      { item: MangaDexSearchItem; priority: number; isAlMatch: boolean; isExact: boolean }
    >();

    const searchResponses = await Promise.all(
      searchQueries.map(async (q) => {
        const searchParams = new URLSearchParams({
          title: q,
          limit: '10',
          'order[relevance]': 'desc'
        });
        for (const r of contentRatings) searchParams.append('contentRating[]', r);

        try {
          const res = await fetch(`https://api.mangadex.org/manga?${searchParams.toString()}`, {
            cache: 'no-store',
            headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/2.0' },
            signal: AbortSignal.timeout(5500)
          });
          if (!res.ok) return { q, rows: [] as MangaDexSearchItem[] };
          const json = (await res.json()) as { data?: MangaDexSearchItem[] };
          return { q, rows: json.data || [] };
        } catch {
          return { q, rows: [] as MangaDexSearchItem[] };
        }
      })
    );

    const malStr = manga.idMal ? String(manga.idMal) : null;
    for (const { q, rows } of searchResponses) {
      const targetNorm = stripLeadingArticle(normTitle(q));
      const targetCompact = targetNorm.replace(/\s+/g, '');
      const targetWords = targetNorm.split(/\s+/).filter(Boolean);
      rows.forEach((item, idx) => {
        const alLink = item.attributes?.links?.al;
        const malLink = item.attributes?.links?.mal;
        if (alLink && alLink !== String(anilistId)) return;
        const isAlMatch = alLink === String(anilistId);
        const isMalMatch = Boolean(malStr && malLink === malStr);
        const titles = [
          ...Object.values(item.attributes?.title || {}),
          ...(item.attributes?.altTitles || []).flatMap((o) => Object.values(o))
        ];
        const normTitles = titles.map((t) => stripLeadingArticle(normTitle(t))).filter(Boolean);
        const isExact = normTitles.some(
          (nt) => nt === targetNorm || (targetCompact.length >= 4 && nt.replace(/\s+/g, '') === targetCompact)
        );
        const isStrongFuzzy =
          !isExact &&
          targetWords.length >= 2 &&
          normTitles.some((nt) => {
            if (nt.startsWith(`${targetNorm} `) || targetNorm.startsWith(`${nt} `)) return true;
            const w = nt.split(/\s+/).filter(Boolean);
            const overlap = targetWords.filter((tw) => w.includes(tw)).length / targetWords.length;
            return overlap >= 0.85 && Math.abs(w.length - targetWords.length) <= 2;
          });
        if (!isAlMatch && !isMalMatch && !isExact && !isStrongFuzzy) return;
        const priority =
          (isAlMatch ? 1200 : 0) +
          (isMalMatch ? 650 : 0) +
          (isExact ? 280 : isStrongFuzzy ? 110 : 0) -
          idx;
        const prev = rankedCandidates.get(item.id);
        if (!prev || priority > prev.priority) {
          rankedCandidates.set(item.id, { item, priority, isAlMatch: isAlMatch || isMalMatch, isExact });
        }
      });
    }

    const candidates = Array.from(rankedCandidates.values())
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 6);

    const expectedTotal = manga.chapters || 0;
    let bestId: string | null = null;
    let bestFeed: ReturnType<typeof parseFeedItems> | null = null;

    if (candidates.length > 0) {
      const primary = candidates[0];
      const primaryFeed = await fetchFullFeed(primary.item.id, contentRatings, userLocale);

      bestId = primary.item.id;
      bestFeed = primaryFeed;
      let bestScore = primaryFeed ? primaryFeed.maxPerLang * 100 + primaryFeed.chapters.length : -1;

      const primaryEnCount = primaryFeed ? primaryFeed.chapters.filter((c) => c.lang === 'en').length : 0;
      const primaryLooksIncomplete =
        !primaryFeed ||
        primaryEnCount === 0 ||
        (expectedTotal > 0 ? primaryFeed.maxPerLang < expectedTotal * 0.92 : primaryFeed.maxPerLang < 80);

      if (primaryLooksIncomplete && candidates.length > 1) {
        const rest = candidates.slice(1, 6).filter((c) => c.isAlMatch || c.isExact);
        const probed = await Promise.all(
          rest.map(async (c) => ({
            id: c.item.id,
            priority: c.priority,
            feed: await fetchFullFeed(c.item.id, contentRatings, userLocale).catch(() => null)
          }))
        );

        for (const entry of probed) {
          if (!entry.feed || !entry.feed.chapters.length) continue;
          const score = entry.feed.maxPerLang * 100 + entry.feed.chapters.length;
          if (score > bestScore) {
            bestScore = score;
            bestId = entry.id;
            bestFeed = entry.feed;
          }
        }
      }
    }

    const initialChapters = bestFeed?.chapters || [];
    const enChaps = initialChapters.filter((c) => c.lang === 'en');
    const enIntSet = new Set(
      enChaps.map((c) => Math.floor(Number(c.chapter))).filter((n) => Number.isFinite(n) && n >= 1)
    );
    const highestAny = initialChapters.reduce((mx, c) => {
      const v = Math.floor(Number(c.chapter));
      return Number.isFinite(v) && v > mx ? v : mx;
    }, 0);
    const highestEn = enChaps.reduce((mx, c) => {
      const v = Math.floor(Number(c.chapter));
      return Number.isFinite(v) && v > mx ? v : mx;
    }, 0);

    // Run mirror aggregation for ALL series (including +18 & ongoing/long runs) whenever chapters may still be ahead
    const targetBaseline = Math.max(expectedTotal, highestAny, highestEn);
    const needsFallback =
      initialChapters.length === 0 ||
      manga.status === 'RELEASING' ||
      targetBaseline === 0 ||
      enIntSet.size < targetBaseline * 0.96 ||
      highestEn < targetBaseline ||
      enChaps.length < 2000;

    const [wcChapters, mkgChapters, mpChapters, asChapters, mkChapters] = needsFallback
      ? await Promise.all([
          fetchWeebCentralChapters(latinQueries),
          fetchMangakakalotGgChapters(latinQueries),
          fetchMangaPillChapters(latinQueries),
          fetchAsuraChapters(latinQueries),
          fetchMangaKatanaChapters(latinQueries)
        ])
      : [[], [], [], [], []];

    const mergedMap = new Map<string, RawChapterRow>();
    for (const ch of initialChapters) {
      const normCh = normalizeChapterKey(ch.chapter);
      mergedMap.set(`${ch.lang}:${normCh}`, { ...ch, chapter: normCh });
    }

    const rankedSources = [wcChapters, mkgChapters, asChapters, mkChapters, mpChapters].sort(
      (a, b) => b.length - a.length
    );

    for (const pool of rankedSources) {
      for (const ch of pool) {
        const normCh = normalizeChapterKey(ch.chapter);
        const k = `${ch.lang}:${normCh}`;
        if (!mergedMap.has(k)) {
          mergedMap.set(k, { ...ch, chapter: normCh });
        }
      }
    }

    const chapters = Array.from(mergedMap.values()).sort((a, b) => {
      const diff = Number(b.chapter) - Number(a.chapter);
      if (Number.isFinite(diff) && diff !== 0) return diff;
      return b.chapter.localeCompare(a.chapter, undefined, { numeric: true });
    });

    const langCounts: Record<string, number> = {};
    for (const ch of chapters) {
      langCounts[ch.lang] = (langCounts[ch.lang] || 0) + 1;
    }

    const langOrder = (lang: string) => {
      const count = langCounts[lang] || 0;
      const maxCount = Math.max(1, ...Object.values(langCounts));
      const completeTier = count >= maxCount * 0.7 || (maxCount <= 15 && count >= 1) ? 0 : 1;
      let localeTier = 3;
      if (lang === userLocale || lang.startsWith(userLocale.slice(0, 2))) localeTier = 0;
      else if (lang === 'en') localeTier = 1;
      else if (lang === 'pt-br' || lang === 'pt') localeTier = 2;
      return completeTier * 10 + localeTier;
    };

    const languages = Object.keys(langCounts).sort(
      (a, b) => langOrder(a) - langOrder(b) || (langCounts[b] || 0) - (langCounts[a] || 0) || a.localeCompare(b)
    );

    const payload: MangaRouteResult = {
      mangadexId: bestId,
      languages,
      langCounts,
      chapters
    };
    if (mangaRouteCache.size > 160) {
      const first = mangaRouteCache.keys().next().value;
      if (first) mangaRouteCache.delete(first);
    }
    mangaRouteCache.set(cacheKey, { data: payload, expiresAt: Date.now() + 10 * 60 * 1000 });
    return payload;
    } catch {
      return { error: 'Manga API failed', status: 502 };
    } finally {
      mangaRouteInflight.delete(cacheKey);
    }
  })();

  if (!fresh) mangaRouteInflight.set(cacheKey, task);
  const result = await task;
  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' }
  });
}
