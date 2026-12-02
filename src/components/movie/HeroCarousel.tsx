import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../Icon';
import { SmartImage } from '../SmartImage';
import { prefetchMovieDetails, type GenreMap, type MovieSummary } from '../../lib/moviesApi';
import { tmdbSrcSet, tmdbSized } from './tmdbImage';

const AUTO_ADVANCE_MS = 8000;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function HeroCarousel({
  movies,
  genreMap,
  savedIds,
  onSave,
}: {
  movies: MovieSummary[];
  genreMap: GenreMap;
  savedIds: Set<string>;
  onSave: (movie: MovieSummary) => void;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const regionRef = useRef<HTMLDivElement>(null);
  const count = movies.length;

  const go = useCallback((next: number) => {
    if (count === 0) return;
    setIndex(((next % count) + count) % count);
  }, [count]);

  // Auto-advance, paused on hover/focus/hidden tab and when reduced motion is set.
  useEffect(() => {
    if (count <= 1 || paused || prefersReducedMotion()) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % count);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  useEffect(() => {
    const onVisibility = () => setPaused(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  if (count === 0) return null;
  const movie = movies[index];
  const genres = (movie.genre_ids ?? [])
    .map((id) => genreMap[id])
    .filter(Boolean)
    .slice(0, 3)
    .join(' · ');
  const saved = savedIds.has(String(movie.tmdb_id));

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowRight') { event.preventDefault(); go(index + 1); }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); go(index - 1); }
  }

  return (
    <section
      ref={regionRef}
      className="hero-carousel"
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured screenings"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
      onKeyDown={onKeyDown}
      tabIndex={0}
    >
      <div className="hero-carousel__backdrops">
        {movies.map((item, i) => (
          <div
            key={item.tmdb_id}
            className={`hero-carousel__backdrop${i === index ? ' is-active' : ''}`}
            aria-hidden={i === index ? undefined : true}
          >
            {item.backdrop_url || item.poster_url ? (
              <SmartImage
                src={tmdbSized(item.backdrop_url ?? item.poster_url, 1280) ?? (item.backdrop_url ?? item.poster_url ?? '')}
                srcSet={tmdbSrcSet(item.backdrop_url ?? item.poster_url, [780, 1280])}
                sizes="100vw"
                alt=""
                loading={i === 0 ? 'eager' : 'lazy'}
                fetchPriority={i === 0 ? 'high' : 'auto'}
              />
            ) : null}
          </div>
        ))}
        <div className="hero-carousel__scrim" aria-hidden="true" />
      </div>

      <div className="hero-carousel__content">
        <p className="t-eyebrow">THE LATE-NIGHT SCREENING ROOM</p>
        <h2 className="hero-carousel__title">{movie.title}</h2>
        <p className="hero-carousel__meta">
          {movie.year ?? 'Coming soon'}
          {movie.rating !== null ? ` · ★ ${movie.rating.toFixed(1)}` : ''}
          {genres ? ` · ${genres}` : ''}
        </p>
        <p className="hero-carousel__overview">{movie.overview || 'Discover tonight’s featured screening.'}</p>
        <div className="hero-carousel__actions">
          <Link className="btn btn--primary" to={`/movies/${movie.tmdb_id}?trailer=1`} onMouseEnter={() => void prefetchMovieDetails(String(movie.tmdb_id)).catch(() => {})}>
            <Icon name="play" size={16} /> Watch trailer
          </Link>
          <Link className="btn btn--ghost" to={`/movies/${movie.tmdb_id}`}>
            Details
          </Link>
          <button
            type="button"
            className={`btn btn--ghost hero-carousel__save${saved ? ' is-saved' : ''}`}
            aria-pressed={saved}
            onClick={() => onSave(movie)}
          >
            <Icon name={saved ? 'check' : 'bookmark'} size={16} /> {saved ? 'Saved' : 'Watchlist'}
          </button>
        </div>
      </div>

      <div className="hero-carousel__controls">
        <button type="button" className="hero-carousel__nav" aria-label="Previous featured title" onClick={() => go(index - 1)}>
          <Icon name="chevron-left" size={20} />
        </button>
        <div className="hero-carousel__dots" aria-label="Featured titles">
          {movies.map((item, i) => (
            <button
              key={item.tmdb_id}
              type="button"
              aria-current={i === index ? 'true' : undefined}
              aria-label={`Show ${item.title}`}
              className={`hero-carousel__dot${i === index ? ' is-active' : ''}`}
              onClick={() => go(i)}
            />
          ))}
        </div>
        <button type="button" className="hero-carousel__nav" aria-label="Next featured title" onClick={() => go(index + 1)}>
          <Icon name="chevron-right" size={20} />
        </button>
      </div>
    </section>
  );
}
