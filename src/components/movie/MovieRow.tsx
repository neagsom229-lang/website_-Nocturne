import { useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../Icon';
import { useFetchWithRetry } from '../../lib/useFetchWithRetry';
import { fetchDiscoverMovies, type MediaKind, type MovieSummary } from '../../lib/moviesApi';
import { MoviePosterCard } from './MoviePosterCard';
import { RowCarousel } from './RowCarousel';

function RowSkeleton() {
  return (
    <div className="row-carousel__track" aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="poster-card poster-card--skeleton">
          <div className="poster-card__art skeleton" />
          <div className="poster-card__body">
            <span className="skeleton skeleton--line" style={{ width: '72%' }} />
            <span className="skeleton skeleton--line" style={{ width: '40%', height: 10 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MovieRow({
  title,
  fetcher,
  seeAllHref,
  savedIds,
  onSave,
  emptyText = 'Nothing here right now.',
  variant = 'default',
}: {
  title: string;
  fetcher: () => Promise<MovieSummary[]>;
  seeAllHref?: string;
  savedIds: Set<string>;
  onSave: (movie: MovieSummary) => void;
  emptyText?: string;
  variant?: 'default' | 'upcoming';
}) {
  const stableFetcher = useCallback(() => fetcher(), [fetcher]);
  const { data, loading, error, retry } = useFetchWithRetry<MovieSummary[]>(stableFetcher, []);

  return (
    <section className="movie-row" aria-labelledby={`row-${slug(title)}`}>
      <div className="movie-row__head">
        <h2 className="t-h2" id={`row-${slug(title)}`}>{title}</h2>
        {seeAllHref ? (
          <Link className="movie-row__seeall" to={seeAllHref}>
            See all <Icon name="arrow-right" size={14} />
          </Link>
        ) : null}
      </div>

      {loading ? (
        <RowSkeleton />
      ) : error ? (
        <div className="movie-row__error" role="status">
          <span>Couldn’t load “{title}”.</span>
          <button type="button" className="btn btn--ghost btn--sm" onClick={retry}>
            <Icon name="refresh" size={14} /> Retry
          </button>
        </div>
      ) : data.length === 0 ? (
        <p className="t-small t-mute">{emptyText}</p>
      ) : (
        <RowCarousel label={title}>
          {data.map((movie) => (
            <div className="row-carousel__item" key={movie.tmdb_id}>
              <MoviePosterCard
                movie={movie}
                saved={savedIds.has(String(movie.tmdb_id))}
                onSave={onSave}
              />
              {variant === 'upcoming' ? (
                <span className="poster-card__badge">{movie.year ? `Releases ${movie.year}` : 'Coming soon'}</span>
              ) : null}
            </div>
          ))}
        </RowCarousel>
      )}
    </section>
  );
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** A store row that fetches a TMDB genre's discover feed independently. */
export function GenreMovieRow({
  genreId,
  genreName,
  mediaType,
  savedIds,
  onSave,
}: {
  genreId: number;
  genreName: string;
  mediaType: MediaKind;
  savedIds: Set<string>;
  onSave: (movie: MovieSummary) => void;
}) {
  const fetcher = useCallback(
    () => fetchDiscoverMovies({ genre: genreId, mediaType }).then((response) => response.results),
    [genreId, mediaType],
  );
  return (
    <MovieRow
      title={genreName}
      fetcher={fetcher}
      savedIds={savedIds}
      onSave={onSave}
      emptyText={`No ${genreName.toLowerCase()} titles right now.`}
    />
  );
}

/** Responsive poster grid used by search and browse results. */
export function PosterGrid({
  movies,
  savedIds,
  savingIds,
  onSave,
}: {
  movies: MovieSummary[];
  savedIds: Set<string>;
  savingIds?: Set<string>;
  onSave: (movie: MovieSummary) => void;
}) {
  return (
    <div className="movie-results__grid">
      {movies.map((movie) => (
        <MoviePosterCard
          key={`${movie.media_type ?? 'movie'}-${movie.tmdb_id}`}
          movie={movie}
          saved={savedIds.has(String(movie.tmdb_id))}
          saving={savingIds?.has(String(movie.tmdb_id))}
          onSave={onSave}
        />
      ))}
    </div>
  );
}
