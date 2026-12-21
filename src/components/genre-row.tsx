import { ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { getGenres } from '@/lib/anilist';

const GENRE_ACCENTS: Record<string, string> = {
  Action: '#ef4444',
  Adventure: '#f59e0b',
  Comedy: '#fbbf24',
  Drama: '#8b5cf6',
  Ecchi: '#f43f5e',
  Fantasy: '#a855f7',
  Hentai: '#dc2626',
  Horror: '#64748b',
  'Mahou Shoujo': '#ec4899',
  Mecha: '#06b6d4',
  Music: '#14b8a6',
  Mystery: '#6366f1',
  Psychological: '#7c3aed',
  Romance: '#fb7185',
  'Sci-Fi': '#0ea5e9',
  'Slice of Life': '#10b981',
  Sports: '#f97316',
  Supernatural: '#3b82f6',
  Thriller: '#e11d48'
};

export async function GenreRow({ title }: { title: string }) {
  let genres: string[] = [];
  try {
    genres = await getGenres();
  } catch {
    return null;
  }
  if (!genres.length) return null;

  return (
    <section className="wrap mt-10 md:mt-12">
      <div className="mb-4 border-b border-line/10 pb-2.5">
        <h2 className="text-lg font-semibold tracking-tight text-text md:text-2xl">{title}</h2>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {genres.map((g) => {
          const hex = GENRE_ACCENTS[g] || '#0193e9';
          return (
            <Link
              key={g}
              href={g === 'Hentai' ? '/browse?genre=Hentai&adult=1' : `/browse?genre=${encodeURIComponent(g)}`}
              className="group relative flex min-h-[52px] items-center justify-between gap-2 overflow-hidden rounded-xl border border-line/15 bg-surface/80 px-3.5 py-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent-hi/50 hover:bg-raised"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-18"
                style={{ background: `radial-gradient(circle at 92% 50%, ${hex}, transparent 72%)` }}
              />
              <span className="relative truncate text-xs font-semibold text-text/90 transition-colors group-hover:text-text sm:text-sm">
                {g}
              </span>
              <ChevronRight
                className="relative h-3.5 w-3.5 shrink-0 text-muted opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-accent-hi group-hover:opacity-100"
                aria-hidden="true"
              />
            </Link>
          );
        })}
      </div>
    </section>
  );
}