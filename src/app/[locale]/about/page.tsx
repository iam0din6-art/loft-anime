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
  const isPt = locale.startsWith('pt');
  const isEs = locale.startsWith('es');

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap max-w-5xl py-8 md:py-12">
          <div className="border-b border-text/[0.08] pb-6">
            <h1 className="font-display text-3xl font-bold tracking-tight text-text md:text-5xl">{t('title')}</h1>
            <p className="mt-4 max-w-3xl text-base leading-relaxed text-muted md:text-lg">{t('intro')}</p>
          </div>

          <div className="mt-8">
            <AdblockTip variant="card" dismissible={false} />
          </div>

          <section className="mt-8 grid gap-6 md:grid-cols-2">
            <div className="space-y-3 rounded-2xl border border-text/[0.08] bg-surface/65 p-6">
              <h2 className="font-display text-xl font-bold tracking-tight text-text">{t('whyTitle')}</h2>
              <p className="text-sm leading-relaxed text-muted md:text-[15px]">{t('whyBody')}</p>
            </div>
            <div className="space-y-3 rounded-2xl border border-text/[0.08] bg-surface/65 p-6">
              <h2 className="font-display text-xl font-bold tracking-tight text-text">{t('npTitle')}</h2>
              <p className="text-sm leading-relaxed text-muted md:text-[15px]">{t('npBody')}</p>
            </div>
          </section>

          <section className="mt-8 space-y-4 rounded-2xl border border-text/[0.08] bg-surface/65 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-xl font-bold tracking-tight text-text">
                <Radio className="h-5 w-5 text-accent-hi" aria-hidden="true" />
                <span>{t('hlsShowcaseTitle')}</span>
              </h2>
              <a
                href="/api/v1"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-text/[0.1] bg-card px-3 py-1.5 font-mono text-xs font-semibold text-accent-hi transition-colors hover:bg-raised"
              >
                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>/api/v1</span>
              </a>
            </div>
            <p className="max-w-3xl text-sm leading-relaxed text-muted">{t('hlsShowcaseBody')}</p>
            <div className="grid gap-2.5 text-xs sm:grid-cols-3">
              {[
                { label: 'HLS 1 · Clean JP', text: tp('hlsRawClean') },
                { label: 'HLS 2 · Multi / DUB', text: tp('hlsLocaleDub') },
                { label: 'HLS 3 · Soft Sub', text: tp('hlsRaw1') }
              ].map(({ label, text }) => (
                <div
                  key={label}
                  className="flex flex-col gap-1.5 rounded-xl border border-text/[0.07] bg-card/70 px-3.5 py-3"
                >
                  <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wide text-accent-hi">
                    <Server className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{label} · 720p–1080p</span>
                  </span>
                  <span className="text-text/90">{text}</span>
                </div>
              ))}
            </div>
            <SubtitleDemoStage />
          </section>

          <section className="mt-8 grid gap-6 md:grid-cols-3">
            <div className="space-y-3 rounded-2xl border border-text/[0.08] bg-surface/65 p-5">
              <h2 className="font-display text-lg font-bold tracking-tight text-text">{t('legalTitle')}</h2>
              <p className="text-sm leading-relaxed text-muted">{t('legalBody')}</p>
            </div>
            <div className="space-y-3 rounded-2xl border border-text/[0.08] bg-surface/65 p-5">
              <h2 className="font-display text-lg font-bold tracking-tight text-text">{t('creditsTitle')}</h2>
              <p className="text-sm leading-relaxed text-muted">{t('creditsBody')}</p>
            </div>
            <div className="space-y-3 rounded-2xl border border-text/[0.08] bg-surface/65 p-5">
              <h2 className="font-display text-lg font-bold tracking-tight text-text">{t('madeTitle')}</h2>
              <p className="text-sm leading-relaxed text-muted">{t('madeBody')}</p>
            </div>
          </section>

          <section className="mt-10 space-y-4">
            <div className="border-b border-text/[0.08] pb-3">
              <h2 className="font-display text-xl font-bold tracking-tight text-text">{t('langsTitle')}</h2>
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
                        ? 'border-accent bg-raised/70 text-text'
                        : 'border-text/[0.08] bg-surface/65 text-text hover:border-text/20 hover:bg-raised/40'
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
              className="loft-btn loft-btn-discord"
            >
              {t('join')}
            </a>
            <Link href="/downloads" className="loft-btn loft-btn-secondary">
              {isPt ? 'Instalar App (PWA)' : isEs ? 'Instalar App (PWA)' : 'Install App (PWA)'}
            </Link>
            <Link href="/stats" className="loft-btn loft-btn-secondary">
              {isPt ? 'Estatísticas' : isEs ? 'Estadísticas' : 'Stats'}
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}