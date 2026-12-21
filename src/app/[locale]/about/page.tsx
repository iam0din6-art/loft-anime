import { setRequestLocale, getTranslations } from 'next-intl/server';
import { Code2, Radio, Server } from 'lucide-react';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { AdblockTip } from '@/components/adblock-tip';
import { SubtitleDemoStage } from '@/components/subtitle-demo-stage';
import { Link } from '@/i18n/navigation';
import { FEATURED_LOCALES } from '@/i18n/config';

export const dynamic = 'force-dynamic';

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('about');
  const tp = await getTranslations('player');

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap max-w-5xl py-8 md:py-12">
          <div className="border-b border-line/15 pb-6">
            <h1 className="font-display text-3xl font-bold tracking-tight text-text md:text-5xl">{t('title')}</h1>
            <p className="mt-4 max-w-3xl text-base leading-relaxed text-muted md:text-lg">{t('intro')}</p>
          </div>

          <div className="mt-8">
            <AdblockTip variant="card" dismissible={false} />
          </div>

          <section className="mt-8 grid gap-6 md:grid-cols-2">
            <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/75 p-6">
              <h2 className="text-xl font-semibold text-text">{t('whyTitle')}</h2>
              <p className="text-sm leading-relaxed text-muted md:text-[15px]">{t('whyBody')}</p>
            </div>
            <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/75 p-6">
              <h2 className="text-xl font-semibold text-text">{t('npTitle')}</h2>
              <p className="text-sm leading-relaxed text-muted md:text-[15px]">{t('npBody')}</p>
            </div>
          </section>

          <section className="mt-8 space-y-4 rounded-2xl border border-line/15 bg-surface/80 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-xl font-semibold text-text">
                <Radio className="h-5 w-5 text-accent-hi" aria-hidden="true" />
                <span>{t('hlsShowcaseTitle')}</span>
              </h2>
              <a
                href="/api/v1"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-line/20 bg-card px-3 py-1.5 font-mono text-xs font-semibold text-accent-hi transition-colors hover:bg-raised"
              >
                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>/api/v1</span>
              </a>
            </div>
            <p className="max-w-3xl text-sm leading-relaxed text-muted">{t('hlsShowcaseBody')}</p>
            <div className="grid gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
              {[
                tp('hlsEnglish', { lang: locale.toUpperCase() }),
                tp('hlsLocaleDub'),
                tp('hlsRaw1'),
                tp('hlsRaw2')
              ].map((description) => (
                <div
                  key={description}
                  className="flex items-center gap-2.5 rounded-xl border border-line/15 bg-card/70 px-3.5 py-2.5"
                >
                  <Server className="h-3.5 w-3.5 shrink-0 text-accent-hi" aria-hidden="true" />
                  <span className="text-text/90">{description}</span>
                </div>
              ))}
            </div>
            <SubtitleDemoStage />
          </section>

          <section className="mt-8 grid gap-6 md:grid-cols-3">
            <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/75 p-5">
              <h2 className="text-lg font-semibold text-text">{t('legalTitle')}</h2>
              <p className="text-sm leading-relaxed text-muted">{t('legalBody')}</p>
            </div>
            <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/75 p-5">
              <h2 className="text-lg font-semibold text-text">{t('creditsTitle')}</h2>
              <p className="text-sm leading-relaxed text-muted">{t('creditsBody')}</p>
            </div>
            <div className="space-y-3 rounded-2xl border border-line/15 bg-surface/75 p-5">
              <h2 className="text-lg font-semibold text-text">{t('madeTitle')}</h2>
              <p className="text-sm leading-relaxed text-muted">{t('madeBody')}</p>
            </div>
          </section>

          <section className="mt-10 space-y-4">
            <div className="border-b border-line/10 pb-2.5">
              <h2 className="text-xl font-semibold text-text">{t('langsTitle')}</h2>
              <p className="mt-1 text-sm text-muted">{t('langsBody')}</p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-4">
              {FEATURED_LOCALES.map((loc) => {
                const active = locale === loc.code;
                return (
                  <Link
                    key={loc.code}
                    href="/about"
                    locale={loc.code}
                    className={`flex flex-col rounded-xl border px-3.5 py-3 transition-colors ${
                      active
                        ? 'border-accent-hi bg-raised/70 text-text ring-1 ring-accent-hi'
                        : 'border-line/15 bg-surface/70 text-text hover:border-accent-hi/60 hover:bg-raised/40'
                    }`}
                  >
                    <span className="text-sm font-semibold">{loc.label}</span>
                    <span className="text-xs text-muted">{loc.region}</span>
                  </Link>
                );
              })}
            </div>
          </section>

          <div className="mt-10 flex flex-wrap gap-3">
            <a
              href="https://discord.gg/3qeKkseWSs"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[#5865F2] px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
            >
              {t('join')}
            </a>
            <Link
              href="/downloads"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-line/20 bg-surface px-5 py-2.5 text-sm font-semibold text-text transition-colors hover:border-accent-hi/50 hover:bg-raised"
            >
              Downloads
            </Link>
            <Link
              href="/stats"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-line/20 bg-surface px-5 py-2.5 text-sm font-semibold text-text transition-colors hover:border-accent-hi/50 hover:bg-raised"
            >
              Stats
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}