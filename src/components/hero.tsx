import { getTranslations } from 'next-intl/server';
import { Media, coverOf, titleOf } from '@/lib/anilist';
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

  const slides: HeroSlide[] = items.slice(0, 5).map((m) => ({
    id: m.id,
    title: titleOf(m, locale),
    image: m.bannerImage || coverOf(m),
    cover: coverOf(m),
    synopsis: stripText(m.description),
    format: m.format,
    year: m.seasonYear,
    episodesText: m.episodes ? tc('episodes', { n: m.episodes }) : null,
    score: m.averageScore ? (m.averageScore / 10).toFixed(1) : null
  }));

  return (
    <HeroCarousel
      slides={slides}
      labels={{
        featured: t('featured'),
        watchNow: t('watchNow'),
        details: t('details')
      }}
    />
  );
}