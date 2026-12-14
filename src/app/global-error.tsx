'use client';

export default function GlobalError({
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#050b14] text-[#eef2ff] antialiased">
        <main className="grid min-h-screen place-items-center px-4 text-center">
          <div className="max-w-md space-y-4">
            <h1 className="text-2xl font-bold">Something went wrong</h1>
            <p className="text-sm text-[#94a3b8]">
              A rendering error occurred. Reload or return to Anime Loft.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={reset}
                className="inline-flex min-h-[44px] items-center rounded-xl bg-[#0ea5e9] px-5 text-sm font-semibold text-white hover:bg-[#38bdf8]"
              >
                Try again
              </button>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- global-error renders outside the layout; a full reload is intended */}
              <a
                href="/pt"
                className="inline-flex min-h-[44px] items-center rounded-xl bg-[#0f172a] px-5 text-sm font-semibold text-[#eef2ff] hover:bg-[#1e293b]"
              >
                Home
              </a>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
