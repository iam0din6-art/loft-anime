import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, unstable_setRequestLocale } from 'next-intl/server';
import { JetBrains_Mono, Outfit, Plus_Jakarta_Sans } from 'next/font/google';
import { notFound } from 'next/navigation';
import { isLocale, rtlLocales, locales } from '@/i18n/config';
import { AuthProvider } from '@/components/auth-provider';
import { Mascot } from '@/components/mascot';
import { DeviceOnboarding } from '@/components/device-onboarding';
import { ServiceWorkerRegister } from '@/components/service-worker-register';
import { MobileNav } from '@/components/mobile-nav';
import { InstallPrompt } from '@/components/install-prompt';
import { KeyboardNavigation } from '@/components/keyboard-navigation';
import { DiscordPresenceTracker } from '@/components/discord-presence-tracker';
import { OfflineIndicator } from '@/components/offline-indicator';
import { AmbientBackdrop } from '@/components/ambient-backdrop';
import { GuardianSentinel, LoftGuardianModal, MaintenanceBanner } from '@/components/loft-guardian';
import '../globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap'
});
const outfit = Outfit({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-outfit',
  display: 'swap'
});
const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
  display: 'swap'
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: 'Anime Loft',
  description:
    'Private, non-profit, multilingual anime catalog and player. Browse, watch, keep your list on your own device.',
  applicationName: 'Anime Loft',
  manifest: '/manifest.json',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'Anime Loft' },
  icons: {
    icon: '/assets/favicon-48.png',
    apple: '/assets/apple-touch-icon.png'
  },
  openGraph: {
    title: 'Anime Loft',
    description: 'Non-profit, multilingual anime catalog and player.',
    images: ['/assets/og.png'],
    type: 'website'
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Anime Loft',
    description: 'Non-profit, multilingual anime catalog and player.',
    images: ['/assets/og.png']
  },
  keywords: ['anime', 'streaming', 'AniList', 'Discord', 'HLS', 'player']
};

export const viewport: Viewport = {
  themeColor: '#050b14',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover'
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
  const ta = await getTranslations('a11y');

  const themeScript = `(function(){try{var t=localStorage.getItem('loft_theme');var ok={'dark':1,'cafe':1,'oled':1,'sakura':1,'light':1,'anilili':1,'animeflix':1,'emerald':1,'sunset':1,'midnight':1,'crimson':1};document.documentElement.setAttribute('data-theme',t&&ok[t]?t:'dark');var d=localStorage.getItem('loft_device');if(d==='pc'||d==='tv'||d==='mobile'){document.documentElement.setAttribute('data-device',d);}var sp=localStorage.getItem('loft_season');var s=(sp==='winter'||sp==='spring'||sp==='summer'||sp==='autumn')?sp:'';if(!s){var m=new Date().getMonth();s=(m===11||m<=1)?'winter':(m<=4?'spring':(m<=7?'summer':'autumn'));}document.documentElement.setAttribute('data-season',s);}catch(e){}})();`;

  return (
    <html
      lang={locale}
      dir={dir}
      suppressHydrationWarning
      className={`${jakarta.variable} ${outfit.variable} ${jetbrains.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:font-semibold focus:text-white"
        >
          {ta('skip')}
        </a>
        <AuthProvider>
          <NextIntlClientProvider messages={messages}>
            <AmbientBackdrop />
            <MaintenanceBanner />
            {children}
            <KeyboardNavigation />
            <DiscordPresenceTracker />
            <MobileNav />
            <OfflineIndicator />
            <InstallPrompt />
            <Mascot />
            <GuardianSentinel />
            <LoftGuardianModal />
            <DeviceOnboarding />
            <ServiceWorkerRegister />
          </NextIntlClientProvider>
        </AuthProvider>
      </body>
    </html>
  );
}