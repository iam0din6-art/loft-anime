import { setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { FriendProfileHub } from '@/components/friend-profile-hub';

export const dynamic = 'force-dynamic';

export default async function ProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <FriendProfileHub />
      </main>
      <Footer />
    </>
  );
}
