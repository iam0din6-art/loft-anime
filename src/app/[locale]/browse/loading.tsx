import { Header } from '@/components/header';
import { Footer } from '@/components/footer';

export default function Loading() {
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen pt-24">
        <div className="wrap">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div className="h-8 w-40 animate-pulse rounded-lg bg-white/10" />
            <div className="h-4 w-24 animate-pulse rounded bg-white/5" />
          </div>
          <div className="mb-6 h-28 animate-pulse rounded-2xl bg-white/5" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 18 }).map((_, i) => (
              <div key={i} className="aspect-[2/3] animate-pulse rounded-xl bg-white/5" />
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}