import { Header } from '@/components/header';
import { Footer } from '@/components/footer';

export default function MangaDetailLoading() {
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="border-b border-line/15 bg-surface py-8">
          <div className="wrap flex flex-col gap-6 sm:flex-row">
            <div className="aspect-[2/3] w-36 shrink-0 skeleton rounded-2xl sm:w-44" />
            <div className="flex-1 space-y-3 pt-2">
              <div className="h-4 w-40 skeleton" />
              <div className="h-9 w-80 max-w-full skeleton" />
              <div className="h-4 w-56 skeleton" />
              <div className="h-20 max-w-2xl skeleton" />
            </div>
          </div>
        </div>
        <div className="wrap space-y-4 py-8">
          <div className="h-16 skeleton rounded-2xl" />
          <div className="h-96 skeleton rounded-2xl" />
        </div>
      </main>
      <Footer />
    </>
  );
}
