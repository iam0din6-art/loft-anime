import { unstable_setRequestLocale, getTranslations } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';

export const dynamic = 'force-dynamic';

export default async function AboutPage({ params: { locale } }: { params: { locale: string } }) {
  unstable_setRequestLocale(locale);
  const t = await getTranslations('about');

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen pt-24">
        <div className="wrap max-w-3xl">
          <h1 className="text-3xl font-semibold md:text-4xl">{t('title')}</h1>

          <p className="mt-6 text-lg text-muted">{t('intro')}</p>

          <section className="mt-10 space-y-4">
            <h2 className="text-xl font-semibold">{t('whyTitle')}</h2>
            <p className="text-muted">{t('whyBody')}</p>
          </section>

          <section className="mt-10 space-y-4">
            <h2 className="text-xl font-semibold">{t('npTitle')}</h2>
            <p className="text-muted">{t('npBody')}</p>
          </section>

          <section className="mt-10 space-y-4">
            <h2 className="text-xl font-semibold">{t('madeTitle')}</h2>
            <p className="text-muted">{t('madeBody')}</p>
          </section>

          <section className="mt-10 space-y-4">
            <h2 className="text-xl font-semibold">{t('langsTitle')}</h2>
            <p className="text-muted">{t('langsBody')}</p>
          </section>

          <div className="mt-12 flex flex-wrap gap-3">
            <a href="https://discord.gg/3qeKkseWSs" target="_blank" rel="noopener noreferrer" className="rounded-xl bg-[#5865F2] px-5 py-2.5 font-semibold text-white">
              {t('join')}
            </a>
            <a href="https://github.com/iam0din6-art/AnimeLoft" target="_blank" rel="noopener noreferrer" className="rounded-xl bg-raised px-5 py-2.5 font-semibold text-text hover:bg-card">
              GitHub
            </a>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}