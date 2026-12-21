import { setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { PartyLobby } from '@/components/party-lobby';

export const dynamic = 'force-dynamic';

export default async function PartyPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <PartyLobby />
      </main>
      <Footer />
    </>
  );
}
