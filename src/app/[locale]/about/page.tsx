import { unstable_setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';

export const dynamic = 'force-dynamic';

export default async function AboutPage({ params: { locale } }: { params: { locale: string } }) {
  unstable_setRequestLocale(locale);
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen pt-24">
        <div className="wrap max-w-3xl">
          <h1 className="text-3xl font-semibold md:text-4xl">About Anime Loft 🌸</h1>

          <p className="mt-6 text-lg text-muted">
            Anime Loft is a quiet corner of the internet to just watch anime — no ads, no paywall, no hassle.
          </p>

          <section className="mt-10 space-y-4">
            <h2 className="text-xl font-semibold">Why it exists</h2>
            <p className="text-muted">
              It started with a simple idea: come home, open the site, and press play. No noise, no pop-ups, no
              subscriptions. A place built <strong className="text-text">for the community</strong>, to help and
              strengthen anyone who just wants to watch in peace.
            </p>
          </section>

          <section className="mt-10 space-y-4">
            <h2 className="text-xl font-semibold">Non-profit & open source</h2>
            <p className="text-muted">
              Anime Loft is <strong className="text-text">non-profit</strong>. There are no ads and no paywall. The code
              is open source — study it, improve it, make it yours. It hosts no video files: streams come from
              third-party providers and catalog data from AniList.
            </p>
          </section>

          <section className="mt-10 space-y-4">
            <h2 className="text-xl font-semibold">Made in Brazil, with friends from Discord</h2>
            <p className="text-muted">
              The project is maintained by a Brazilian developer together with a few friends met on Discord — from fan
              to fan. 🌙
            </p>
          </section>

          <section className="mt-10 space-y-4">
            <h2 className="text-xl font-semibold">Many languages</h2>
            <p className="text-muted">
              The interface is available in 8 languages (English, Português, Español, Français, 中文, हिन्दी, العربية
              with RTL, বাংলা) and grows with the community.
            </p>
          </section>

          <div className="mt-12 flex flex-wrap gap-3">
            <a href="https://discord.gg/3qeKkseWSs" target="_blank" rel="noopener noreferrer" className="rounded-xl bg-[#5865F2] px-5 py-2.5 font-semibold text-white">
              Join the Discord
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