import { Header } from '@/components/header';
import { Footer } from '@/components/footer';

export default function Loading() {
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap py-8 md:py-12">
          <div className="mb-6 space-y-2">
            <div className="h-9 w-48 skeleton" />
            <div className="h-4 w-72 skeleton" />
          </div>
          <div className="mb-6 h-12 w-full max-w-md rounded-xl skeleton" />
          <div className="h-96 rounded-2xl skeleton" />
        </div>
      </main>
      <Footer />
    </>
  );
}
