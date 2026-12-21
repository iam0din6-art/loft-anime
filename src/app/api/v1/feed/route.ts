import { NextRequest, NextResponse } from 'next/server';
import { coverOf, getWeeklySchedule } from '@/lib/anilist';

export const dynamic = 'force-dynamic';

function escXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const format = (sp.get('format') || 'rss').toLowerCase();
  const idsParam = (sp.get('ids') || '').trim();
  const filterIds = new Set(
    idsParam
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0)
  );
  const origin = req.nextUrl.origin;

  try {
    const entries = await getWeeklySchedule();
    const filtered = (
      filterIds.size > 0 ? entries.filter((e) => filterIds.has(e.media.id)) : entries
    )
      .slice()
      .sort((a, b) => a.airingAt - b.airingAt)
      .slice(0, 60);

    const items = filtered.map((item) => {
      const title =
        item.media.title.english || item.media.title.romaji || item.media.title.native || 'Untitled';
      const pubDate = new Date(item.airingAt * 1000).toUTCString();
      const link = `${origin}/watch/${item.media.id}?ep=${item.episode}`;
      const cover = coverOf(item.media);
      return {
        id: item.id,
        mediaId: item.media.id,
        title,
        episode: item.episode,
        airingAt: item.airingAt,
        airingIso: new Date(item.airingAt * 1000).toISOString(),
        pubDate,
        link,
        cover,
        format: item.media.format,
        score: item.media.averageScore
      };
    });

    if (format === 'json') {
      return NextResponse.json(
        {
          feed: 'Anime Loft Release Feed',
          personalized: filterIds.size > 0,
          total: items.length,
          items
        },
        {
          headers: {
            'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
            'Access-Control-Allow-Origin': '*'
          }
        }
      );
    }

    const xmlItems = items
      .map(
        (it) => `    <item>
      <title>${escXml(`${it.title} — EP ${it.episode}`)}</title>
      <link>${escXml(it.link)}</link>
      <guid isPermaLink="false">animeloft-${it.mediaId}-ep-${it.episode}</guid>
      <pubDate>${escXml(it.pubDate)}</pubDate>
      <description>${escXml(
        `Episode ${it.episode} of ${it.title}${it.format ? ` (${it.format})` : ''}`
      )}</description>${
          it.cover
            ? `\n      <enclosure url="${escXml(it.cover)}" type="image/jpeg" length="0" />`
            : ''
        }
    </item>`
      )
      .join('\n');

    const rss = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escXml(filterIds.size > 0 ? 'Anime Loft — My List Feed' : 'Anime Loft — Releases')}</title>
    <link>${escXml(origin)}</link>
    <description>Upcoming and recent anime episode releases from Anime Loft.</description>
    <lastBuildDate>${escXml(new Date().toUTCString())}</lastBuildDate>
    <atom:link href="${escXml(req.nextUrl.toString())}" rel="self" type="application/rss+xml" />
${xmlItems}
  </channel>
</rss>`;

    return new NextResponse(rss, {
      status: 200,
      headers: {
        'Content-Type': 'application/rss+xml; charset=utf-8',
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        'Access-Control-Allow-Origin': '*'
      }
    });
  } catch {
    return NextResponse.json({ error: 'Failed to generate feed' }, { status: 502 });
  }
}
