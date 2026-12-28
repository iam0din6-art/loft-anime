import { Header } from '@/components/header';
import { Footer } from '@/components/footer';

export default function Loading() {
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap py-8 md:py-12">
          <div className="mb-8 space-y-2">
            <div className="h-9 w-56 skeleton" />
            <div className="h-4 w-80 skeleton" />
          </div>
          <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 rounded-2xl skeleton" />
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="h-72 rounded-2xl skeleton" />
            <div className="h-72 rounded-2xl skeleton" />
            <div className="h-64 rounded-2xl skeleton md:col-span-2" />
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
