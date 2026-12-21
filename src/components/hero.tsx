import { getTranslations } from 'next-intl/server';
import { Media, coverOf, resolveHighResArtwork, titleOf } from '@/lib/anilist';
import { HeroCarousel, HeroSlide } from './hero-carousel';

function stripText(html?: string | null): string {
  if (!html) return '';
  const clean = html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  if (clean.length <= 140) return clean;
  const cut = clean.slice(0, 140);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

export async function Hero({ items, locale }: { items: Media[]; locale: string }) {
  const t = await getTranslations('hero');
  const tc = await getTranslations('common');
  if (!items.length) return null;

  const dayBadge = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit' }).format(new Date());

  const slides: HeroSlide[] = await Promise.all(
    items.slice(0, 6).map(async (m) => {
      const baseCover = coverOf(m);
      const fallbackArt = { poster: baseCover, fanart: m.bannerImage || baseCover };
      const art = await Promise.race([
        resolveHighResArtwork(
          m.id,
          baseCover,
          m.bannerImage || null,
          m.title.romaji || m.title.english,
          m.isAdult
        ).catch(() => fallbackArt),
        new Promise<{ poster: string; fanart: string }>((resolve) =>
          setTimeout(() => resolve(fallbackArt), 2500)
        )
      ]);
      const wideArt = art.fanart && art.fanart !== baseCover ? art.fanart : m.bannerImage || null;
      return {
        id: m.id,
        title: titleOf(m, locale),
        image: wideArt || art.poster || baseCover,
        cover: art.poster || baseCover,
        isLandscapeBanner: Boolean(wideArt),
        synopsis: stripText(m.description),
        format: m.format,
        year: m.seasonYear,
        episodesText: m.episodes ? tc('episodes', { n: m.episodes }) : null,
        score: m.averageScore ? (m.averageScore / 10).toFixed(1) : null,
        isAdult: m.isAdult,
        genres: m.genres,
        tags: m.tags,
        locale,
        trailerYoutubeId: m.trailer?.site === 'youtube' && m.trailer.id ? m.trailer.id : null
      };
    })
  );

  return (
    <HeroCarousel
      slides={slides}
      labels={{
        featured: t('featuredDaily', { date: dayBadge }),
        watchNow: t('watchNow'),
        details: t('details'),
        trailer: t('trailer')
      }}
    />
  );
}