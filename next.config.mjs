import createNextIntlPlugin from 'next-intl/plugin';
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  allowedDevOrigins: ['**.run.app'],
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 's4.anilist.co' },
      { protocol: 'https', hostname: 'img1.ak.crunchyroll.com' }
    ]
  }
};

// Guard local workerd initialization: some container/VM CPUs trigger SIGILL inside workerd
// and crash `next dev` with an unhandled MiniflareCoreError. Cloudflare production builds
// (`cf:build` / `cf:deploy`) do not use this hook, and local D1 dev can opt in with ENABLE_CF_DEV=1.
if (process.env.NODE_ENV === 'development' && process.env.ENABLE_CF_DEV === '1') {
  initOpenNextCloudflareForDev().catch((err) => {
    console.warn('[cloudflare-dev] Local Workers runtime unavailable:', err?.message || err);
  });
}

export default withNextIntl(nextConfig);
