import { Link } from '@/i18n/navigation';

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-screen place-items-center px-4">
      <div className="text-center">
        <p className="font-display text-7xl text-accent-hi">404</p>
        <h1 className="mt-2 text-2xl font-semibold">This page wandered off</h1>
        <p className="mt-2 text-muted">The page you’re looking for doesn’t exist or moved.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/" className="rounded-xl bg-accent px-5 py-2.5 font-semibold text-white hover:bg-accent-hi">
            Back home
          </Link>
          <Link href="/browse" className="rounded-xl bg-raised px-5 py-2.5 font-semibold text-text hover:bg-card">
            Browse
          </Link>
        </div>
      </div>
    </main>
  );
}