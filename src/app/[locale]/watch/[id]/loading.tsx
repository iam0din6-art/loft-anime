export default function WatchLoading() {
  return (
    <div className="min-h-screen bg-bg text-text">
      <div className="border-b border-line/10 bg-surface/80 backdrop-blur-md">
        <div className="wrap flex h-14 items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl skeleton" />
            <div className="h-5 w-44 rounded-lg skeleton sm:w-64" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-9 w-24 rounded-xl skeleton" />
            <div className="h-9 w-9 rounded-xl skeleton" />
          </div>
        </div>
      </div>

      <main className="wrap py-4 md:py-6">
        <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-line/15 bg-black">
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="h-12 w-12 animate-spin rounded-full border-2 border-white/15 border-t-accent-hi" />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/15 bg-surface/75 p-3">
          <div className="flex items-center gap-2">
            <div className="h-10 w-24 rounded-xl skeleton" />
            <div className="h-10 w-28 rounded-xl skeleton" />
            <div className="h-10 w-24 rounded-xl skeleton" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-10 w-28 rounded-xl skeleton" />
            <div className="h-10 w-24 rounded-xl skeleton" />
            <div className="h-10 w-32 rounded-xl skeleton" />
          </div>
        </div>

        <div className="mt-6 grid grid-cols-5 gap-2 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="h-11 rounded-xl skeleton" />
          ))}
        </div>
      </main>
    </div>
  );
}
