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
    <section className="wrap mt-10 md:mt-12">
      <h2 className="mb-3.5 text-lg font-semibold tracking-tight text-text md:text-2xl">{title}</h2>
      <div className="flex flex-wrap gap-2">
        {genres.map((g) => (
          <Link
            key={g}
            href={`/browse?genre=${encodeURIComponent(g)}`}
            className="rounded-lg border border-line/15 bg-surface/80 px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-accent-hi/50 hover:bg-raised hover:text-text sm:text-sm"
          >
            {g}
          </Link>
        ))}
      </div>
    </section>
  );
}