import { NextRequest, NextResponse } from 'next/server';
import { getMangaDetail, serverAdultEnabled } from '@/lib/anilist';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

function normTitle(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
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
    links?: { al?: string };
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

function buildFeedParams(contentRatings: string[], offset: number): URLSearchParams {
  const params = new URLSearchParams({
    limit: '500',
    offset: String(offset),
    'order[chapter]': 'desc',
    includeEmptyPages: '0',
    includeExternalUrl: '0'
  });
  for (const r of contentRatings) params.append('contentRating[]', r);
  params.append('includes[]', 'scanlation_group');
  return params;
}

async function fetchFeedPage(
  mdId: string,
  contentRatings: string[],
  offset: number
): Promise<MangaDexFeedResponse | null> {
  const feedParams = buildFeedParams(contentRatings, offset);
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

function parseFeedItems(items: MangaDexFeedItem[]) {
  const langSet = new Set<string>();
  const dedupMap = new Map<string, RawChapterRow>();
  const langChapterCounts = new Map<string, Set<string>>();

  for (const ch of items) {
    if (ch.attributes?.externalUrl || (ch.attributes?.pages ?? 0) <= 0) continue;
    const lang = (ch.attributes?.translatedLanguage || 'en').toLowerCase();
    langSet.add(lang);
    const chapterStr = (ch.attributes?.chapter || '0').trim();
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

async function fetchFullFeed(mdId: string, contentRatings: string[]) {
  const first = await fetchFeedPage(mdId, contentRatings, 0);
  if (!first) return null;

  const allItems: MangaDexFeedItem[] = [...(first.data || [])];
  const total = typeof first.total === 'number' ? Math.min(first.total, 2000) : allItems.length;

  if (total > 500) {
    const offsets: number[] = [];
    for (let off = 500; off < total; off += 500) {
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
  'arise'
];

function scoreWcCandidate(slug: string, normTargets: string[]): number {
  const cleanSlug = normTitle(slug.replace(/-/g, ' '));
  if (!cleanSlug) return -1;

  let best = -1;
  for (const target of normTargets) {
    if (!target) continue;
    let s = 0;
    if (cleanSlug === target) {
      s = 1000;
    } else if (cleanSlug.startsWith(`${target} `) || target.startsWith(`${cleanSlug} `)) {
      s = 620 - Math.abs(cleanSlug.length - target.length);
    } else {
      continue;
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

async function fetchWeebCentralChapters(searchQueries: string[]): Promise<RawChapterRow[]> {
  const normTargets = Array.from(new Set(searchQueries.map(normTitle).filter((s) => s.length >= 2)));
  if (!normTargets.length) return [];

  try {
    const queries = searchQueries.slice(0, 3);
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
      for (const m of html.matchAll(/href="https:\/\/weebcentral\.com\/series\/([0-9A-Za-z]+)\/([^"]+)"/g)) {
        const seriesId = m[1];
        const slug = m[2];
        const score = scoreWcCandidate(slug, normTargets);
        if (score > bestScore) {
          bestScore = score;
          bestSeriesId = seriesId;
        }
      }
    }

    if (!bestSeriesId || bestScore < 500) return [];

    const listRes = await fetch(`https://weebcentral.com/series/${encodeURIComponent(bestSeriesId)}/full-chapter-list`, {
      cache: 'no-store',
      headers: { 'User-Agent': 'Mozilla/5.0', Referer: `https://weebcentral.com/series/${bestSeriesId}` },
      signal: AbortSignal.timeout(6500)
    });
    if (!listRes.ok) return [];

    const listHtml = await listRes.text();
    const rows: RawChapterRow[] = [];
    const seen = new Set<string>();

    const anchorRe = /<a[^>]+href="\/chapters\/([0-9A-Za-z]+)"[\s\S]*?<\/a>/g;
    let match: RegExpExecArray | null;
    while ((match = anchorRe.exec(listHtml)) !== null) {
      const wcId = match[1];
      const block = match[0];
      const labelMatch = block.match(/<span class="">([^<]+)<\/span>/);
      const rawLabel = (labelMatch?.[1] || '').replace(/\s+/g, ' ').trim();

      let chapterStr = '';
      let extraTitle: string | null = null;
      const numMatch = rawLabel.match(/(\d+(?:\.\d+)?)/);
      if (numMatch) {
        chapterStr = numMatch[1];
        const cleanedTitle = rawLabel
          .replace(/^(chapter|ch\.?|episode|ep\.?)\s*\d+(?:\.\d+)?\s*[-:—–]?\s*/i, '')
          .trim();
        if (cleanedTitle && !/^\d+(?:\.\d+)?$/.test(cleanedTitle)) {
          extraTitle = cleanedTitle;
        }
      } else if (/prologue/i.test(rawLabel)) {
        chapterStr = '0';
        extraTitle = rawLabel;
      } else {
        continue;
      }

      const key = `en:${chapterStr}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const dtMatch = block.match(/datetime="([^"]+)"/);
      rows.push({
        id: `wc:${wcId}`,
        chapter: chapterStr,
        volume: null,
        title: extraTitle,
        lang: 'en',
        pages: 0,
        group: 'WeebCentral',
        publishedAt: dtMatch?.[1] || null
      });
    }

    return rows;
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const anilistId = Number(params.id);
  if (!Number.isInteger(anilistId) || anilistId <= 0) {
    return NextResponse.json({ error: 'Invalid manga ID' }, { status: 400 });
  }

  const sp = req.nextUrl.searchParams;
  const userLocale = mapLocaleToMangaDexLang(sp.get('lang') || 'en');
  const allowAdult = serverAdultEnabled();

  try {
    const manga = await getMangaDetail(anilistId);
    if (!manga) {
      return NextResponse.json({ error: 'Manga not found' }, { status: 404 });
    }
    if (manga.isAdult && !allowAdult) {
      return NextResponse.json({ error: 'Adult filter enabled' }, { status: 403 });
    }

    const baseTitles = [manga.title.english, manga.title.romaji, manga.title.native].filter(
      (x): x is string => Boolean(x && x.trim())
    );
    const trimmedTitles = baseTitles
      .map((t) => t.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s*:\s*.*$/, '').trim())
      .filter((t) => t.length >= 3);

    const searchQueries = Array.from(new Set([...baseTitles, ...trimmedTitles])).slice(0, 4);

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

    for (const { q, rows } of searchResponses) {
      const targetNorm = normTitle(q);
      rows.forEach((item, idx) => {
        const alLink = item.attributes?.links?.al;
        if (alLink && alLink !== String(anilistId)) return;
        const isAlMatch = alLink === String(anilistId);
        const titles = [
          ...Object.values(item.attributes?.title || {}),
          ...(item.attributes?.altTitles || []).flatMap((o) => Object.values(o))
        ];
        const isExact = titles.some((t) => normTitle(t) === targetNorm);
        if (!isAlMatch && !isExact) return;
        const priority = (isAlMatch ? 1000 : 0) + (isExact ? 250 : 0) - idx;
        const prev = rankedCandidates.get(item.id);
        if (!prev || priority > prev.priority) {
          rankedCandidates.set(item.id, { item, priority, isAlMatch, isExact });
        }
      });
    }

    const candidates = Array.from(rankedCandidates.values())
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 6);

    let bestId: string | null = null;
    let bestFeed: ReturnType<typeof parseFeedItems> | null = null;

    if (candidates.length > 0) {
      const primary = candidates[0];
      const primaryFeed = await fetchFullFeed(primary.item.id, contentRatings);

      bestId = primary.item.id;
      bestFeed = primaryFeed;
      let bestScore = primaryFeed ? primaryFeed.maxPerLang * 100 + primaryFeed.chapters.length : -1;

      if ((!primaryFeed || primaryFeed.maxPerLang < 12) && candidates.length > 1) {
        const rest = candidates.slice(1, 6).filter((c) => c.isAlMatch || c.isExact);
        const probed = await Promise.all(
          rest.map(async (c) => ({
            id: c.item.id,
            priority: c.priority,
            feed: await fetchFullFeed(c.item.id, contentRatings).catch(() => null)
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
    const enCount = initialChapters.filter((c) => c.lang === 'en').length;
    const expectedTotal = manga.chapters || 0;
    const needsFallback =
      !manga.isAdult &&
      (initialChapters.length === 0 ||
        enCount < 20 ||
        (bestFeed?.maxPerLang || 0) < 45 ||
        (expectedTotal > 20 && enCount < expectedTotal * 0.7));

    const wcChapters = needsFallback
      ? await fetchWeebCentralChapters(
          searchQueries.filter((q) => !/[\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]/.test(q))
        )
      : [];

    const mergedMap = new Map<string, RawChapterRow>();
    for (const ch of initialChapters) {
      mergedMap.set(`${ch.lang}:${ch.chapter}`, ch);
    }
    for (const ch of wcChapters) {
      const k = `${ch.lang}:${ch.chapter}`;
      if (!mergedMap.has(k)) {
        mergedMap.set(k, ch);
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
      const completeTier = count >= 12 || count >= maxCount * 0.4 ? 0 : 1;
      let localeTier = 3;
      if (lang === userLocale || lang.startsWith(userLocale.slice(0, 2))) localeTier = 0;
      else if (lang === 'en') localeTier = 1;
      else if (lang === 'pt-br' || lang === 'pt') localeTier = 2;
      return completeTier * 10 + localeTier;
    };

    const languages = Object.keys(langCounts).sort(
      (a, b) => langOrder(a) - langOrder(b) || (langCounts[b] || 0) - (langCounts[a] || 0) || a.localeCompare(b)
    );

    return NextResponse.json(
      {
        mangadexId: bestId,
        languages,
        langCounts,
        chapters
      },
      {
        headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' }
      }
    );
  } catch {
    return NextResponse.json({ error: 'Manga API failed' }, { status: 502 });
  }
}
