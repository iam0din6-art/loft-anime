import type { MetadataRoute } from 'next';
import { locales } from '@/i18n/config';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.CF_PAGES_URL ||
    process.env.APP_URL ||
    'https://loft-anime.iam0din6.workers.dev'
  ).replace(/\/+$/, '');
  const now = new Date();
  const routes = ['', '/browse', '/manga', '/schedule', '/downloads', '/stats', '/about'];
  return locales.flatMap((locale) =>
    routes.map((route) => ({
      url: `${base}/${locale}${route}`,
      lastModified: now,
      changeFrequency: route === '' || route === '/schedule' ? 'daily' : 'weekly',
      priority: route === '' ? 0.9 : 0.7
    }))
  );
}