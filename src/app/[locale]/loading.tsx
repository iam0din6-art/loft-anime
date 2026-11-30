export default function Loading() {
  return (
    <main id="main" className="min-h-screen pt-24">
      <div className="wrap">
        <div className="skeleton mb-6 h-[clamp(300px,50vh,520px)] w-full rounded-3xl" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <div className="skeleton aspect-[2/3] w-full" />
              <div className="skeleton h-3 w-4/5 rounded" />
              <div className="skeleton h-3 w-2/5 rounded" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}