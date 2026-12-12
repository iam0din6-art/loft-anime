import { Header } from '@/components/header';
import { Footer } from '@/components/footer';

export default function HomeLoading() {
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="mx-auto w-full max-w-[1600px] px-0 md:px-6 lg:px-8">
          <div className="h-[clamp(380px,54vh,620px)] min-h-[380px] skeleton md:rounded-3xl" />
        </div>
        <div className="wrap mt-8 space-y-10">
          <div className="flex gap-2 overflow-hidden">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-10 w-24 shrink-0 skeleton rounded-xl" />
            ))}
          </div>
          {[0, 1].map((rowIdx) => (
            <div key={rowIdx} className="space-y-3.5">
              <div className="h-7 w-48 skeleton" />
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="aspect-[2/3] skeleton" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </main>
      <Footer />
    </>
  );
}
