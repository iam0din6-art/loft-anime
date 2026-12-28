import { Header } from '@/components/header';
import { Footer } from '@/components/footer';

export default function Loading() {
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap py-8 md:py-12">
          <div className="mb-10 flex flex-col gap-6 sm:flex-row sm:items-start">
            <div className="h-56 w-40 shrink-0 rounded-2xl skeleton" />
            <div className="flex-1 space-y-3">
              <div className="h-9 w-64 skeleton" />
              <div className="h-4 w-40 skeleton" />
              <div className="h-4 w-full max-w-2xl skeleton" />
              <div className="h-4 w-5/6 max-w-xl skeleton" />
              <div className="h-4 w-2/3 max-w-md skeleton" />
            </div>
          </div>
          <div className="mb-4 h-7 w-44 skeleton" />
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
