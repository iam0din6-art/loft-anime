import { Header } from '@/components/header';
import { Footer } from '@/components/footer';

export default function Loading() {
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap py-8 md:py-12">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="h-9 w-48 skeleton" />
              <div className="h-4 w-72 skeleton" />
            </div>
            <div className="h-10 w-32 rounded-xl skeleton" />
          </div>
          <div className="space-y-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-24 rounded-2xl skeleton" />
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
