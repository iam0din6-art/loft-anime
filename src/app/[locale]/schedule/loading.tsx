import { Header } from '@/components/header';
import { Footer } from '@/components/footer';

export default function ScheduleLoading() {
  return (
    <>
      <Header />
      <main id="main" className="min-h-screen">
        <div className="wrap space-y-6">
          <div className="space-y-2">
            <div className="h-8 w-52 skeleton" />
            <div className="h-4 w-72 max-w-full skeleton" />
          </div>
          <div className="flex gap-2 overflow-hidden">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="h-[54px] min-w-[92px] shrink-0 skeleton rounded-2xl" />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className="h-32 skeleton rounded-2xl" />
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
