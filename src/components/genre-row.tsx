import { Link } from '@/i18n/navigation';
import { getGenres } from '@/lib/anilist';

export async function GenreRow({ title }: { title: string }) {
  let genres: string[] = [];
  try {
    genres = await getGenres();
  } catch {
    return null;
  }
  if (!genres.length) return null;

  return (
    <section className="wrap mt-12">
      <h2 className="mb-4 flex items-center gap-3 text-xl font-semibold md:text-2xl">
        <span className="inline-block h-6 w-1.5 rounded-full bg-accent" />
        {title}
      </h2>
      <div className="flex flex-wrap gap-2">
        {genres.map((g) => (
          <Link
            key={g}
            href={`/browse?genre=${encodeURIComponent(g)}`}
            className="rounded-full border border-line/25 bg-surface px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:border-accent-hi hover:text-text"
          >
            {g}
          </Link>
        ))}
      </div>
    </section>
  );
}