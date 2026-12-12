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
      <h2 className="mb-4 text-lg font-semibold tracking-tight text-text md:text-2xl">{title}</h2>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {genres.map((g) => {
          const hex = GENRE_ACCENTS[g] || '#0193e9';
          return (
            <Link
              key={g}
              href={`/browse?genre=${encodeURIComponent(g)}`}
              className="group relative flex min-h-[50px] items-center justify-between gap-2 overflow-hidden rounded-xl border border-line/15 bg-surface/80 px-3.5 py-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent-hi/50 hover:bg-raised"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-10 transition-opacity duration-200 group-hover:opacity-20"
                style={{ background: `radial-gradient(circle at 90% 50%, ${hex}, transparent 72%)` }}
              />
              <span className="relative truncate text-xs font-semibold text-text/90 transition-colors group-hover:text-text sm:text-sm">
                {g}
              </span>
              <span
                aria-hidden="true"
                className="relative h-2 w-2 shrink-0 rounded-full opacity-80 transition-transform duration-200 group-hover:scale-125"
                style={{ backgroundColor: hex }}
              />
            </Link>
          );
        })}
      </div>
    </section>
  );
}