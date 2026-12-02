import { memo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../Icon';
import { SmartImage } from '../SmartImage';
import { prefetchMovieDetails, type MovieSummary } from '../../lib/moviesApi';
import { tmdbSrcSet, tmdbSized } from './tmdbImage';

export type MovieCardHandlers = {
  saved: boolean;
  saving?: boolean;
  onSave: (movie: MovieSummary) => void;
};

function ratingLabel(rating: number | null): string | null {
  return rating !== null && Number.isFinite(rating) ? `★ ${rating.toFixed(1)}` : null;
}

export const MoviePosterCard = memo(function MoviePosterCard({
  movie,
  saved,
  saving,
  onSave,
}: { movie: MovieSummary } & MovieCardHandlers) {
  const isTv = movie.media_type === 'tv';
  const detailHref = isTv ? `/tv/${movie.tmdb_id}` : `/movies/${movie.tmdb_id}`;
  const rating = ratingLabel(movie.rating);

  const prefetch = useCallback(() => {
    if (isTv) return;
    void prefetchMovieDetails(String(movie.tmdb_id)).catch(() => {});
  }, [isTv, movie.tmdb_id]);

  return (
    <article
      className="poster-card"
      onMouseEnter={prefetch}
      onFocus={prefetch}
    >
      <div className="poster-card__art">
        <Link to={detailHref} className="poster-card__link" aria-label={`View ${movie.title}`}>
          {movie.poster_url ? (
            <SmartImage
              src={tmdbSized(movie.poster_url, 342) ?? movie.poster_url}
              srcSet={tmdbSrcSet(movie.poster_url)}
              sizes="(max-width: 480px) 45vw, (max-width: 900px) 30vw, 200px"
              width={342}
              height={513}
              alt={`Poster for ${movie.title}`}
              loading="lazy"
              decoding="async"
            />
          ) : (
            <span className="poster-card__fallback" aria-hidden="true"><Icon name="play-circle" size={32} /></span>
          )}
          {rating ? <span className="poster-card__rating">{rating}</span> : null}
        </Link>
        <div className="poster-card__actions">
          <Link to={isTv ? detailHref : `${detailHref}?trailer=1`} className="poster-card__action" aria-label={`Play trailer for ${movie.title}`}>
            <Icon name="play" size={16} />
          </Link>
          <button
            type="button"
            className={`poster-card__action${saved ? ' is-saved' : ''}`}
            aria-label={saved ? `${movie.title} is saved` : `Save ${movie.title}`}
            aria-pressed={saved}
            disabled={saving}
            onClick={() => onSave(movie)}
          >
            <Icon name={saved ? 'check' : 'bookmark'} size={16} />
          </button>
        </div>
      </div>
      <div className="poster-card__body">
        <Link to={detailHref} className="poster-card__title">{movie.title}</Link>
        <span className="poster-card__meta">
          {movie.year ?? '—'}
          {saved ? <span className="poster-card__saved" aria-hidden="true"> · Saved</span> : null}
        </span>
      </div>
    </article>
  );
});
