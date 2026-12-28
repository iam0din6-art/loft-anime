import { Header } from '@/components/header';
import { Footer } from '@/components/footer';

export default function Loading() {
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap py-8 md:py-12">
          <div className="mx-auto max-w-2xl space-y-6">
            <div className="space-y-2 text-center">
              <div className="mx-auto h-9 w-52 skeleton" />
              <div className="mx-auto h-4 w-80 max-w-full skeleton" />
            </div>
            <div className="h-72 rounded-2xl skeleton" />
            <div className="h-40 rounded-2xl skeleton" />
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
