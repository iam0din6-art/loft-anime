import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { isLocale, rtlLocales, locales } from '@/i18n/config';
import { AuthProvider } from '@/components/auth-provider';
import { Mascot } from '@/components/mascot';
import { DeviceOnboarding } from '@/components/device-onboarding';
import { ServiceWorkerRegister } from '@/components/service-worker-register';
import { MobileNav } from '@/components/mobile-nav';
import { InstallPrompt } from '@/components/install-prompt';
import { AppUpdater } from '@/components/app-updater';
import { KeyboardNavigation } from '@/components/keyboard-navigation';
import { DiscordPresenceTracker } from '@/components/discord-presence-tracker';
import { OfflineIndicator } from '@/components/offline-indicator';
import { AmbientBackdrop } from '@/components/ambient-backdrop';
import { GuardianSentinel, LoftGuardianModal, MaintenanceBanner } from '@/components/loft-guardian';
import { HolidayBanner } from '@/components/holiday-banner';
import { CommandPalette } from '@/components/command-palette';
import { JukeboxPlayer } from '@/components/jukebox-player';
import '../globals.css';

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
  params
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  const dir = rtlLocales.includes(locale) ? 'rtl' : 'ltr';
  const [messages, ta] = await Promise.all([getMessages(), getTranslations('a11y')]);

  const themeScript = `(function(){try{var r=document.documentElement;var t=localStorage.getItem('loft_theme');var ok={'dark':1,'cafe':1,'oled':1,'sakura':1,'light':1,'anilili':1,'animeflix':1,'emerald':1,'sunset':1,'midnight':1,'crimson':1};r.setAttribute('data-theme',t&&ok[t]?t:'dark');var d=localStorage.getItem('loft_device');if(d==='pc'||d==='tv'||d==='mobile'){r.setAttribute('data-device',d);}var sp=localStorage.getItem('loft_season');var s=(sp==='winter'||sp==='spring'||sp==='summer'||sp==='autumn')?sp:'';if(!s){var m=new Date().getMonth();s=(m===11||m<=1)?'winter':(m<=4?'spring':(m<=7?'summer':'autumn'));}r.setAttribute('data-season',s);var hp=localStorage.getItem('loft_holiday_pref');var hOk={'christmas':1,'newyear':1,'carnival':1,'valentines':1,'junina':1,'tanabata':1,'childrens':1,'halloween':1,'lunar':1};if(hp&&hOk[hp]){r.setAttribute('data-holiday',hp);}var pr=localStorage.getItem('loft_personalization_v1');if(pr){var p=JSON.parse(pr);if(p&&typeof p==='object'){if(p.radius==='sharp'||p.radius==='soft'||p.radius==='rounded'){r.setAttribute('data-radius',p.radius);r.style.setProperty('--loft-radius',p.radius==='sharp'?'6px':(p.radius==='soft'?'20px':'12px'));}if(p.density==='cozy'||p.density==='compact'||p.density==='balanced')r.setAttribute('data-density',p.density);if(p.cardStyle==='minimal'||p.cardStyle==='framed'||p.cardStyle==='glass')r.setAttribute('data-card-style',p.cardStyle);if(p.fontStyle==='editorial'||p.fontStyle==='tech'||p.fontStyle==='modern')r.setAttribute('data-font-style',p.fontStyle);if(p.particles==='off'||p.particles==='subtle'||p.particles==='rich'||p.particles==='normal')r.setAttribute('data-particles',p.particles);r.setAttribute('data-seasonal-decor',p.seasonalDecor===false?'off':'on');r.setAttribute('data-mascot-visible',p.mascotVisible===false?'off':'on');r.setAttribute('data-compact-header',p.compactHeader===true?'on':'off');r.setAttribute('data-entrance',p.entranceEffect===false?'off':'on');if(typeof p.accentHex==='string'&&/^#[0-9a-fA-F]{6}$/.test(p.accentHex)){var c=p.accentHex;var R=parseInt(c.slice(1,3),16),G=parseInt(c.slice(3,5),16),B=parseInt(c.slice(5,7),16);var Rh=Math.min(255,Math.round(R*0.72+255*0.28)),Gh=Math.min(255,Math.round(G*0.72+255*0.28)),Bh=Math.min(255,Math.round(B*0.72+255*0.28));r.style.setProperty('--c-accent',R+' '+G+' '+B);r.style.setProperty('--c-accent-hi',Rh+' '+Gh+' '+Bh);r.style.setProperty('--c-line',Rh+' '+Gh+' '+Bh);}}}}catch(e){}})();`;

  return (
    <html
      lang={locale}
      dir={dir}
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://s4.anilist.co" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://s4.anilist.co" />
        <link rel="preconnect" href="https://graphql.anilist.co" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://graphql.anilist.co" />
        <link rel="preconnect" href="https://uploads.mangadex.org" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://uploads.mangadex.org" />
        <link rel="dns-prefetch" href="https://api.mangadex.org" />
        <link rel="dns-prefetch" href="https://api.deezer.com" />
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
            <HolidayBanner />
            {children}
            <KeyboardNavigation />
            <CommandPalette />
            <JukeboxPlayer />
            <DiscordPresenceTracker />
            <MobileNav />
            <OfflineIndicator />
            <InstallPrompt />
            <AppUpdater />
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