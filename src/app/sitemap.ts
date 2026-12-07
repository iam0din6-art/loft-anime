import type { MetadataRoute } from 'next';
import { locales } from '@/i18n/config';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || 'https://loft-anime.vercel.app').replace(/\/+$/, '');
  const now = new Date();
  const routes = ['', '/browse', '/manga', '/schedule', '/about'];
  return locales.flatMap((locale) =>
    routes.map((route) => ({
      url: `${base}/${locale}${route}`,
      lastModified: now,
      changeFrequency: route === '' || route === '/schedule' ? 'daily' : 'weekly',
      priority: route === '' ? 0.9 : 0.7
    }))
  );
}