import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const base = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.CF_PAGES_URL ||
    process.env.APP_URL ||
    'https://animeloft.pages.dev'
  ).replace(/\/+$/, '');
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/watch/', '/*/watch/'] },
    sitemap: `${base}/sitemap.xml`
  };
}