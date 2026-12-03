import { Link } from 'react-router-dom';

export type GenreChipItem = { id: number; name: string };

type GenreChipsProps = {
  genres: GenreChipItem[];
};

/** Genre chips that deep-link into the filtered movie list (/movies?genre=<id>). */
export function GenreChips({ genres }: GenreChipsProps) {
  if (!genres.length) return null;
  return (
    <div className="movie-cinema-hero__genres">
      {genres.map((genre) => (
        genre.id > 0 ? (
          <Link key={genre.id} className="movie-genre-chip" to={`/movies?genre=${genre.id}`}>
            {genre.name}
          </Link>
        ) : (
          <span key={genre.name} className="movie-genre-chip">{genre.name}</span>
        )
      ))}
    </div>
  );
}
