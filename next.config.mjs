import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: 'https', hostname: 's4.anilist.co' },
      { protocol: 'https', hostname: 'img1.ak.crunchyroll.com' }
    ]
  }
};

export default withNextIntl(nextConfig);
import('@opennextjs/cloudflare').then(m => m.initOpenNextCloudflareForDev());
