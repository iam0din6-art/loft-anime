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

    const candidates = Array.from(
      new Set(
        [manga.title.english, manga.title.romaji, manga.title.native].filter((x): x is string =>
          Boolean(x && x.trim())
        )
      )
    ).slice(0, 3);

    const contentRatings = allowAdult
      ? ['safe', 'suggestive', 'erotica', 'pornographic']
      : ['safe', 'suggestive'];

    let matchedMdId: string | null = null;
    for (const q of candidates) {
      const searchParams = new URLSearchParams({
        title: q,
        limit: '8',
        'order[relevance]': 'desc'
      });
      for (const r of contentRatings) searchParams.append('contentRating[]', r);

      const res = await fetch(`https://api.mangadex.org/manga?${searchParams.toString()}`, {
        cache: 'no-store',
        headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/2.0' },
        signal: AbortSignal.timeout(5000)
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        data?: Array<{
          id: string;
          attributes?: {
            links?: { al?: string };
            title?: Record<string, string>;
            altTitles?: Array<Record<string, string>>;
          };
        }>;
      };
      const rows = json.data || [];
      if (!rows.length) continue;

      const byAniList = rows.find((item) => item.attributes?.links?.al === String(anilistId));
      if (byAniList) {
        matchedMdId = byAniList.id;
        break;
      }

      const targetNorm = normTitle(q);
      const exact = rows.find((item) => {
        const titles = [
          ...Object.values(item.attributes?.title || {}),
          ...(item.attributes?.altTitles || []).flatMap((o) => Object.values(o))
        ];
        return titles.some((t) => normTitle(t) === targetNorm);
      });
      matchedMdId = (exact || rows[0]).id;
      if (matchedMdId) break;
    }

    if (!matchedMdId) {
      return NextResponse.json({ mangadexId: null, chapters: [], languages: [] });
    }

    const feedParams = new URLSearchParams({
      limit: '500',
      'order[chapter]': 'desc',
      includeEmptyPages: '0'
    });
    for (const r of contentRatings) feedParams.append('contentRating[]', r);
    feedParams.append('includes[]', 'scanlation_group');

    const feedRes = await fetch(
      `https://api.mangadex.org/manga/${encodeURIComponent(matchedMdId)}/feed?${feedParams.toString()}`,
      {
        cache: 'no-store',
        headers: { Accept: 'application/json', 'User-Agent': 'AnimeLoft/2.0' },
        signal: AbortSignal.timeout(6500)
      }
    );
    if (!feedRes.ok) {
      return NextResponse.json({ mangadexId: matchedMdId, chapters: [], languages: [] });
    }

    const feedJson = (await feedRes.json()) as {
      data?: Array<{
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
      }>;
    };

    const langSet = new Set<string>();
    const dedupMap = new Map<string, RawChapterRow>();

    const rankUpload = (ch: RawChapterRow): number => {
      let score = Math.min(ch.pages, 200);
      if (ch.group) score += 25;
      if (ch.title && !/^ch\.?\s*\d+/i.test(ch.title.trim())) score += 15;
      return score;
    };

    for (const ch of feedJson.data || []) {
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
    }

    const chapters = Array.from(dedupMap.values()).sort((a, b) => {
      const diff = Number(b.chapter) - Number(a.chapter);
      if (Number.isFinite(diff) && diff !== 0) return diff;
      return b.chapter.localeCompare(a.chapter, undefined, { numeric: true });
    });

    const langOrder = (lang: string) => {
      if (lang === userLocale || lang.startsWith(userLocale.slice(0, 2))) return 0;
      if (lang === 'en') return 1;
      if (lang === 'pt-br' || lang === 'pt') return 2;
      return 3;
    };

    const languages = Array.from(langSet).sort((a, b) => langOrder(a) - langOrder(b) || a.localeCompare(b));

    return NextResponse.json(
      {
        mangadexId: matchedMdId,
        languages,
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
