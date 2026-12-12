import { Header } from '@/components/header';
import { Footer } from '@/components/footer';

export default function MangaLoading() {
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap">
          <div className="mb-6 space-y-2">
            <div className="h-8 w-52 skeleton" />
            <div className="h-4 w-80 max-w-full skeleton" />
          </div>
          <div className="mb-6 h-32 skeleton rounded-2xl" />
          <div className="card-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 18 }).map((_, i) => (
              <div key={i} className="aspect-[2/3] skeleton" />
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
