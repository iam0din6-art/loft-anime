import { Header } from '@/components/header';
import { Footer } from '@/components/footer';

export default function Loading() {
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap py-8 md:py-12">
          <div className="mb-8 space-y-2">
            <div className="h-9 w-52 skeleton" />
            <div className="h-4 w-72 skeleton" />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="h-80 rounded-2xl skeleton" />
            <div className="h-80 rounded-2xl skeleton" />
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
