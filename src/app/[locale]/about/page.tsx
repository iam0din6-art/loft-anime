import { unstable_setRequestLocale, getTranslations } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { AdblockTip } from '@/components/adblock-tip';
import { Link } from '@/i18n/navigation';
import { FEATURED_LOCALES } from '@/i18n/config';

export const dynamic = 'force-dynamic';

export default async function AboutPage({ params: { locale } }: { params: { locale: string } }) {
  unstable_setRequestLocale(locale);
  const t = await getTranslations('about');

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap max-w-3xl">
          <h1 className="text-3xl font-semibold md:text-4xl">{t('title')}</h1>

          <p className="mt-6 text-lg text-muted">{t('intro')}</p>

          <div className="mt-8">
            <AdblockTip variant="card" dismissible={false} />
          </div>

          <section className="mt-10 space-y-4">
            <h2 className="text-xl font-semibold">{t('whyTitle')}</h2>
            <p className="text-muted">{t('whyBody')}</p>
          </section>

          <section className="mt-10 space-y-4">
            <h2 className="text-xl font-semibold">{t('npTitle')}</h2>
            <p className="text-muted">{t('npBody')}</p>
          </section>

          <section className="mt-10 space-y-4 rounded-2xl border border-line/15 bg-surface/75 p-5">
            <h2 className="text-xl font-semibold">{t('legalTitle')}</h2>
            <p className="text-sm leading-relaxed text-muted">{t('legalBody')}</p>
          </section>

          <section className="mt-10 space-y-4">
            <h2 className="text-xl font-semibold">{t('creditsTitle')}</h2>
            <p className="text-muted">{t('creditsBody')}</p>
          </section>

          <section className="mt-10 space-y-4">
            <h2 className="text-xl font-semibold">{t('madeTitle')}</h2>
            <p className="text-muted">{t('madeBody')}</p>
          </section>

          <section className="mt-10 space-y-4">
            <h2 className="text-xl font-semibold">{t('langsTitle')}</h2>
            <p className="text-muted">{t('langsBody')}</p>
            <div className="grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-4">
              {FEATURED_LOCALES.map((loc) => {
                const active = locale === loc.code;
                return (
                  <Link
                    key={loc.code}
                    href="/about"
                    locale={loc.code}
                    className={`flex flex-col rounded-xl border px-3.5 py-2.5 transition-colors ${
                      active
                        ? 'border-accent-hi bg-raised/70 text-text ring-1 ring-accent-hi'
                        : 'border-line/20 bg-surface/70 text-text hover:border-accent-hi/60 hover:bg-raised/40'
                    }`}
                  >
                    <span className="text-sm font-semibold">{loc.label}</span>
                    <span className="text-xs text-muted">{loc.region}</span>
                  </Link>
                );
              })}
            </div>
          </section>

          <div className="mt-12 flex flex-wrap gap-3">
            <a href="https://discord.gg/3qeKkseWSs" target="_blank" rel="noopener noreferrer" className="rounded-xl bg-[#5865F2] px-5 py-2.5 font-semibold text-white">
              {t('join')}
            </a>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}