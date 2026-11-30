import { Header } from '@/components/header';
import { Footer } from '@/components/footer';

export default function Loading() {
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen pt-24">
        <div className="wrap">
          <div className="flex flex-col gap-6 md:flex-row">
            <div className="aspect-[2/3] w-40 shrink-0 animate-pulse rounded-2xl bg-white/5 md:w-56" />
            <div className="flex-1 space-y-3">
              <div className="h-8 w-2/3 animate-pulse rounded-lg bg-white/10" />
              <div className="h-4 w-1/3 animate-pulse rounded bg-white/5" />
              <div className="h-4 w-full animate-pulse rounded bg-white/5" />
              <div className="h-4 w-5/6 animate-pulse rounded bg-white/5" />
              <div className="h-10 w-40 animate-pulse rounded-xl bg-white/10" />
            </div>
          </div>
          <div className="mt-8 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="aspect-video animate-pulse rounded-lg bg-white/5" />
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}