import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AddToPlaylistButton } from '../components/AddToPlaylistButton';
import { CommentThread } from '../components/CommentThread';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icon';
import { SmartImage } from '../components/SmartImage';
import { useWorkspacePlayer } from '../components/WorkspaceShell';
import { fetchMediaLibrary } from '../lib/mediaApi';
import {
  fetchMovieDetails,
  fetchNowPlayingMovies,
  fetchTrendingMovies,
  fetchUpcomingMovies,
  saveMovie,
  searchMovies,
  type MovieDetails,
  type MovieSummary,
} from '../lib/moviesApi';
import { useFetchWithRetry } from '../lib/useFetchWithRetry';

const ReactPlayer = lazy(() => import('react-player/youtube'));

function MovieCard({ movie, featured = false }: { movie: MovieSummary; featured?: boolean }) {
  return (
    <article className={`media-card movie-card ${featured ? 'movie-card--featured' : ''}`}>
      <Link to={`/movies/${movie.tmdb_id}`} className="media-card__art" aria-label={`View ${movie.title}`}>
        {movie.poster_url
          ? <SmartImage src={movie.poster_url} alt="" loading="lazy" />
          : <span className="media-card__fallback"><Icon name="play-circle" size={28} /></span>}
        <span className="media-card__type">MOVIE</span>
        {movie.rating !== null ? <span className="movie-card__rating">★ {movie.rating.toFixed(1)}</span> : null}
        <span className="movie-card__hover-play" aria-hidden="true"><Icon name="play" size={18} /> View</span>
      </Link>
      <div className="media-card__body">
        <h2><Link to={`/movies/${movie.tmdb_id}`}>{movie.title}</Link></h2>
        <p>{movie.year ?? 'Release date unavailable'}</p>
        <div className="media-card__actions">
          <AddToPlaylistButton
            label={`Add ${movie.title} to a playlist`}
            ensureMediaSaved={() => saveMovie(movie.tmdb_id)}
          />
          <Link className="media-card__play-link" to={`/movies/${movie.tmdb_id}`}>
            Details <Icon name="arrow-right" size={14} />
          </Link>
        </div>
      </div>
    </article>
  );
}

function MovieStoreHero({ movie }: { movie: MovieSummary | null }) {
  if (!movie) return null;
  return (
    <section className="movie-hero" aria-label="Featured movie">
      <div className="movie-hero__bg">
        {movie.poster_url ? <SmartImage src={movie.poster_url} alt="" loading="eager" /> : null}
        <div className="movie-hero__shade" />
      </div>
      <div className="movie-hero__content">
        <p className="t-eyebrow">NOCTURNE MOVIE STORE</p>
        <h2 className="movie-hero__title">{movie.title}</h2>
        <p className="movie-hero__meta">
          {movie.year ?? 'Coming soon'}
          {movie.rating !== null ? ` · ★ ${movie.rating.toFixed(1)}` : ''}
        </p>
        <p className="movie-hero__overview">{movie.overview || 'Discover tonight’s featured screening.'}</p>
        <div className="movie-hero__actions">
          <Link className="btn btn--primary" to={`/movies/${movie.tmdb_id}`}>
            <Icon name="play" size={16} /> Open details & trailer
          </Link>
          <AddToPlaylistButton
            label={`Save ${movie.title}`}
            ensureMediaSaved={() => saveMovie(movie.tmdb_id)}
          />
        </div>
      </div>
      <div className="movie-hero__poster">
        {movie.poster_url ? <SmartImage src={movie.poster_url} alt={`Poster for ${movie.title}`} loading="eager" /> : null}
      </div>
    </section>
  );
}

function MovieRow({ title, movies, empty }: { title: string; movies: MovieSummary[]; empty: string }) {
  if (!movies.length) {
    return (
      <section className="movie-section">
        <div className="movie-section-heading"><h2 className="t-h2">{title}</h2></div>
        <p className="t-small t-mute">{empty}</p>
      </section>
    );
  }
  return (
    <section className="movie-section">
      <div className="movie-section-heading"><h2 className="t-h2">{title}</h2></div>
      <div className="media-grid">{movies.map((movie) => <MovieCard key={`${title}-${movie.tmdb_id}`} movie={movie} />)}</div>
    </section>
  );
}

export function MoviesPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q')?.trim() ?? '';
  const [input, setInput] = useState(query);

  useEffect(() => setInput(query), [query]);

  const fetchFn = useCallback(() => {
    if (query) return searchMovies(query).then((results) => ({ results, upcoming: [] as MovieSummary[], nowPlaying: [] as MovieSummary[] }));
    return Promise.all([fetchTrendingMovies(), fetchUpcomingMovies(), fetchNowPlayingMovies()]).then(([trending, upcoming, nowPlaying]) => ({
      results: trending,
      upcoming,
      nowPlaying,
    }));
  }, [query]);

  const { data, loading, degraded, error, retry } = useFetchWithRetry(fetchFn, { results: [] as MovieSummary[], upcoming: [] as MovieSummary[], nowPlaying: [] as MovieSummary[] });
  const movies = useMemo(() => (query ? (Array.isArray(data) ? data : (data.results ?? [])) : (data.results ?? [])), [query, data]);
  const upcoming = useMemo(() => (query ? [] : (data.upcoming ?? [])), [query, data]);
  const nowPlaying = useMemo(() => (query ? [] : ((data as { nowPlaying?: MovieSummary[] }).nowPlaying ?? [])), [query, data]);
  const heroMovie = useMemo(() => (query ? null : movies[0] ?? null), [query, movies]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextQuery = input.trim();
    setParams(nextQuery ? { q: nextQuery } : {});
  }

  return (
    <section className="media-page movie-store">
      <header className="media-page__heading movie-store__heading">
        <p className="t-eyebrow">THE LATE-NIGHT SCREENING ROOM</p>
        <h1 className="t-h1">Movie Store<br /><em>browse, preview, save.</em></h1>
        <p className="t-body">Discover trending titles, watch trailers instantly, and build your personal watch library.</p>
      </header>

      <form className="movie-search" onSubmit={submitSearch} role="search">
        <label className="sr-only" htmlFor="movie-search">Search movies</label>
        <Icon name="search" size={18} />
        <input
          id="movie-search"
          type="search"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Search movies, actors, or titles..."
          maxLength={200}
        />
        {query ? <button type="button" className="btn btn--ghost btn--sm" onClick={() => setParams({})}>Clear</button> : null}
        <button className="btn btn--primary btn--sm" type="submit">Search</button>
      </form>

      {degraded || error ? (
        <div className="discovery-retry" role="status" style={{ marginBottom: '16px' }}>
          <span>Couldn't reach TMDB right now. {movies.length ? 'Showing cached results.' : 'Try again in a moment.'}</span>
          <button type="button" onClick={retry}>Retry</button>
        </div>
      ) : null}

      {loading ? (
        <div className="media-grid" role="status" aria-label="Loading movies">
          {Array.from({ length: 8 }, (_, index) => <div className="media-skeleton" key={index}><div className="media-skeleton__art" /></div>)}
        </div>
      ) : movies.length ? (
        <>
          {!query ? <MovieStoreHero movie={heroMovie} /> : null}
          <MovieRow title={query ? `Results for “${query}”` : 'Trending this week'} movies={query ? movies : movies.slice(1, 13)} empty="No titles found." />
          {!query ? <MovieRow title="Now playing" movies={nowPlaying.slice(0, 6)} empty="Now playing titles are unavailable." /> : null}
          {!query ? <MovieRow title="Coming soon" movies={upcoming.slice(0, 6)} empty="Upcoming titles are unavailable." /> : null}
        </>
      ) : (
        <EmptyState
          icon="search"
          title={degraded ? "Couldn't reach TMDB." : "No movies found."}
          body={degraded ? "Check your connection or TMDB API key, then retry." : "Try another title or clear your search to see what's trending."}
        />
      )}
    </section>
  );
}

function getYouTubeEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtu.be')) {
      const id = parsed.pathname.replace('/', '');
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (parsed.hostname.includes('youtube.com')) {
      const id = parsed.searchParams.get('v');
      if (id) return `https://www.youtube.com/embed/${id}`;
      if (parsed.pathname.startsWith('/embed/')) return url;
    }
  } catch { /* ignore */ }
  return null;
}

export function MovieDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [movie, setMovie] = useState<MovieDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [mediaLibraryId, setMediaLibraryId] = useState<string | null>(null);
  const [showInlineTrailer, setShowInlineTrailer] = useState(false);
  const { playExternalMedia } = useWorkspacePlayer();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setShowInlineTrailer(false);
    void fetchMovieDetails(id).then((res) => {
      if (active) setMovie(res);
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load this movie.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    void fetchMediaLibrary().then((items) => {
      if (!active) return;
      const savedMovie = items.find((item) => item.provider === 'tmdb' && item.externalId === id);
      if (savedMovie?.id) {
        setMediaLibraryId(savedMovie.id);
        setSaved(true);
      }
    }).catch((loadError: unknown) => console.warn('Could not check saved movie status:', loadError));
    return () => { active = false; };
  }, [id]);

  async function keepMovie() {
    if (!movie) return;
    setSaving(true);
    setError('');
    try {
      const libraryId = await saveMovie(movie.tmdb_id);
      setMediaLibraryId(libraryId);
      setSaved(true);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save this movie.');
    } finally {
      setSaving(false);
    }
  }

  function playTrailer() {
    if (!movie?.trailer_url) return;
    setShowInlineTrailer(true);
    playExternalMedia({
      type: 'video',
      provider: 'youtube',
      externalId: `tmdb-${movie.tmdb_id}-trailer`,
      title: `${movie.title} · Trailer`,
      artist: 'Movie trailer',
      thumbnailUrl: movie.backdrop_url ?? movie.poster_url,
      streamUrl: movie.trailer_url,
      externalUrl: movie.trailer_url,
    });
  }

  if (loading) return <section className="media-page movie-detail-page"><div className="music-loading" role="status">Opening the screening room…</div></section>;
  if (error && !movie) return <section className="media-page movie-detail-page"><div className="music-error" role="alert">{error}</div><button className="btn btn--ghost" onClick={() => navigate('/movies')}>Back to movies</button></section>;
  if (!movie) return null;

  const embedUrl = movie.trailer_url ? getYouTubeEmbedUrl(movie.trailer_url) : null;

  return (
    <section className="media-page movie-detail-page">
      <div className="movie-detail-hero">
        {movie.backdrop_url || movie.poster_url ? (
          <SmartImage className="movie-detail-hero__bg" src={movie.backdrop_url ?? movie.poster_url ?? ''} alt="" loading="eager" />
        ) : null}
        <div className="movie-detail-hero__shade" />
        <div className="movie-detail-hero__content">
          <Link className="movie-back" to="/movies"><Icon name="arrow-left" size={16} /> Back to store</Link>
          <p className="t-eyebrow">NOW SHOWING IN NOCTURNE</p>
          <h1 className="t-h1">{movie.title}</h1>
          <p className="movie-detail__meta">
            {movie.year ?? 'Release date unavailable'}
            {movie.runtime ? ` · ${movie.runtime} min` : ''}
            {movie.rating !== null ? ` · ★ ${movie.rating.toFixed(1)}` : ''}
          </p>
          {movie.genres.length ? <p className="movie-detail__genres">{movie.genres.join(' · ')}</p> : null}
          <div className="movie-detail__actions">
            {movie.trailer_url ? (
              <button className="btn btn--primary" type="button" onClick={playTrailer}>
                <Icon name="play" size={16} /> {showInlineTrailer ? 'Playing trailer' : 'Watch trailer'}
              </button>
            ) : <p className="t-small t-mute">No trailer is available for this title.</p>}
            <button className="btn btn--ghost" type="button" onClick={() => void keepMovie()} disabled={saving || saved}>
              <Icon name={saved ? 'check' : 'bookmark'} size={16} /> {saved ? 'Saved to Library' : saving ? 'Saving…' : 'Save to Library'}
            </button>
            <AddToPlaylistButton
              label={`Add ${movie.title} to a playlist`}
              ensureMediaSaved={() => saveMovie(movie.tmdb_id)}
            />
          </div>
        </div>
      </div>

      {error ? <div className="music-error" role="alert" style={{ marginTop: 16 }}>{error}</div> : null}

      <div className="movie-detail__layout movie-detail__layout--store">
        <div className="movie-detail__poster-col">
          {movie.poster_url ? <SmartImage className="movie-detail__poster" src={movie.poster_url} alt={`Poster for ${movie.title}`} /> : null}
          <div className="movie-detail__facts">
            <div><span className="t-small t-mute">Release</span><strong>{movie.year ?? '—'}</strong></div>
            <div><span className="t-small t-mute">Rating</span><strong>{movie.rating !== null ? `★ ${movie.rating.toFixed(1)}` : '—'}</strong></div>
            <div><span className="t-small t-mute">Runtime</span><strong>{movie.runtime ? `${movie.runtime} min` : '—'}</strong></div>
          </div>
        </div>

        <div className="movie-detail__copy">
          <section className="movie-detail__section">
            <h2 className="t-h2">Overview</h2>
            <p className="t-body">{movie.overview || 'No overview is available yet.'}</p>
          </section>

          {showInlineTrailer && embedUrl ? (
            <section className="movie-detail__section movie-trailer-block" aria-label="Trailer">
              <div className="movie-section-heading"><h2 className="t-h2">Trailer</h2><span className="t-small t-mute">Watching on Nocturne</span></div>
              <div className="movie-trailer-frame">
                <Suspense fallback={<div className="movie-trailer-frame__loading">Loading trailer…</div>}>
                  <ReactPlayer url={movie.trailer_url ?? embedUrl} width="100%" height="100%" controls playing />
                </Suspense>
              </div>
            </section>
          ) : movie.trailer_url ? (
            <section className="movie-detail__section">
              <div className="movie-trailer-prompt">
                <div>
                  <h2 className="t-h2">Watch trailer</h2>
                  <p className="t-small t-mute">Play the official trailer right here without leaving the store.</p>
                </div>
                <button className="btn btn--primary" type="button" onClick={playTrailer}><Icon name="play" size={16} /> Play trailer</button>
              </div>
            </section>
          ) : null}

          {movie.cast.length ? (
            <section className="movie-detail__section movie-cast">
              <h2 className="t-h2">Cast</h2>
              <div className="movie-cast-grid">
                {movie.cast.slice(0, 8).map((person) => (
                  <div className="movie-cast-card" key={`${person.id}-${person.name}`}>
                    <strong>{person.name}</strong>
                    <span>{person.character || 'Cast'}</span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <section className="movie-detail__section">
            {mediaLibraryId ? (
              <div id="comments"><CommentThread mediaLibraryId={mediaLibraryId} /></div>
            ) : (
              <div id="comments" className="comment-thread">
                <h2>Notes from the room</h2>
                <p>Save this movie to your library to open its conversation.</p>
              </div>
            )}
          </section>
        </div>
      </div>
    </section>
  );
}