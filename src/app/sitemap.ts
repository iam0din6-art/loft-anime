import type { MetadataRoute } from 'next';
import { locales } from '@/i18n/config';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL || 'https://loft-anime.vercel.app';
  const now = new Date();
  return locales.map((locale) => ({
    url: `${base}/${locale}`,
    lastModified: now,
    changeFrequency: 'daily',
    priority: 0.8
  }));
}