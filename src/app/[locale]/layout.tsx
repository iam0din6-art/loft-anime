import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, unstable_setRequestLocale } from 'next-intl/server';
import { Manrope, Metal_Mania } from 'next/font/google';
import { notFound } from 'next/navigation';
import { isLocale, rtlLocales, locales } from '@/i18n/config';
import { AuthProvider } from '@/components/auth-provider';
import { Mascot } from '@/components/mascot';
import { DeviceOnboarding } from '@/components/device-onboarding';
import { ServiceWorkerRegister } from '@/components/service-worker-register';
import { MobileNav } from '@/components/mobile-nav';
import '../globals.css';

const manrope = Manrope({
  subsets: ['latin'],
  variable: '--font-manrope',
  display: 'swap'
});
const metal = Metal_Mania({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-metal',
  display: 'swap'
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: 'Anime Loft',
  description:
    'Open source, non-profit, multilingual anime catalog and player. Browse, watch, keep your list on your own device.',
  icons: {
    icon: '/assets/favicon-48.png',
    apple: '/assets/apple-touch-icon.png'
  },
  openGraph: {
    title: 'Anime Loft',
    description: 'Open source, non-profit, multilingual anime catalog and player.',
    images: ['/assets/og.png'],
    type: 'website'
  }
};

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params: { locale }
}: {
  children: React.ReactNode;
  params: { locale: string };
}) {
  if (!isLocale(locale)) notFound();
  unstable_setRequestLocale(locale);

  const dir = rtlLocales.includes(locale) ? 'rtl' : 'ltr';
  const messages = await getMessages();

  return (
    <html lang={locale} dir={dir} className={`${manrope.variable} ${metal.variable}`}>
      <body>
        <AuthProvider>
          <NextIntlClientProvider messages={messages}>
            {children}
            <MobileNav />
            <Mascot />
            <DeviceOnboarding />
            <ServiceWorkerRegister />
          </NextIntlClientProvider>
        </AuthProvider>
      </body>
    </html>
  );
}