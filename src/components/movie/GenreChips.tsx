import { Link } from 'react-router-dom';

export type GenreChipItem = { id: number; name: string };

type GenreChipsProps = {
  genres: GenreChipItem[];
};

/** Genre chips that deep-link into the filtered movie list (/movies?genre=<id>). */
export function GenreChips({ genres }: GenreChipsProps) {
  const seen = new Set<string>();
  const safe = (genres ?? []).filter((g): g is GenreChipItem => {
    if (!g || typeof g.name !== 'string' || !g.name.length) return false;
    const key = `${g.id}-${g.name}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (!safe.length) return null;
  return (
    <div className="movie-cinema-hero__genres">
      {safe.map((genre, index) => (
        genre.id > 0 ? (
          <Link key={`${genre.id}-${genre.name}`} className="movie-genre-chip" to={`/movies?genre=${genre.id}`}>
            {genre.name}
          </Link>
        ) : (
          <span key={`${genre.name}-${index}`} className="movie-genre-chip">{genre.name}</span>
        )
      ))}
    </div>
  );
}