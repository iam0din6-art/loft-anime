import { Header } from '@/components/header';
import { Footer } from '@/components/footer';

export default function Loading() {
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap py-8 md:py-12">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="h-9 w-48 skeleton" />
              <div className="h-4 w-72 skeleton" />
            </div>
            <div className="h-10 w-36 rounded-xl skeleton" />
          </div>
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-20 rounded-2xl skeleton" />
            ))}
          </div>
          <div className="mb-6 h-12 w-full max-w-xl rounded-xl skeleton" />
          <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="aspect-[2/3] skeleton" />
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
