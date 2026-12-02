import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AddToPlaylistButton } from '../components/AddToPlaylistButton';
import { CommentThread } from '../components/CommentThread';
import { EmptyState } from '../components/EmptyState';
import { Icon } from '../components/Icon';
import { SmartImage } from '../components/SmartImage';
import { useToast } from '../components/Toast';
import { useWorkspacePlayer } from '../components/WorkspaceShell';
import { HeroCarousel } from '../components/movie/HeroCarousel';
import { GenreMovieRow, MovieRow, PosterGrid } from '../components/movie/MovieRow';
import { MovieToolbar } from '../components/movie/MovieToolbar';
import { tmdbSized } from '../components/movie/tmdbImage';
import { fetchMediaLibrary } from '../lib/mediaApi';
import {
  fetchDiscoverMovies,
  fetchGenres,
  fetchMovieDetails,
  fetchNowPlayingMovies,
  fetchSimilarMovies,
  fetchTopRatedMovies,
  fetchTrendingMovies,
  fetchUpcomingMovies,
  saveMovie,
  searchMovies,
  type GenreMap,
  type MediaKind,
  type MovieDetails,
  type MovieSummary,
} from '../lib/moviesApi';
import { useFetchWithRetry } from '../lib/useFetchWithRetry';
import { useRecentSearches } from '../lib/useRecentSearches';

const ReactPlayer = lazy(() => import('react-player/youtube'));

const DEFAULT_SORT = 'popularity.desc';

const GENRE_PICKS: Record<MediaKind, string[]> = {
  movie: ['Action', 'Comedy', 'Drama', 'Science Fiction', 'Horror', 'Romance'],
  tv: ['Drama', 'Comedy', 'Action & Adventure', 'Mystery', 'Sci-Fi & Fantasy', 'Romance'],
};

function GridSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div className="movie-results__grid" role="status" aria-label="Loading titles">
      {Array.from({ length: count }, (_, index) => (
        <div className="poster-card poster-card--skeleton" key={index}>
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

function ResultsError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="movie-row__error" role="status">
      <span>{message}</span>
      <button type="button" className="btn btn--ghost btn--sm" onClick={onRetry}>
        <Icon name="refresh" size={14} /> Retry
      </button>
    </div>
  );
}

function SearchResults({
  query,
  mediaType,
  savedIds,
  savingIds,
  onSave,
}: {
  query: string;
  mediaType: MediaKind;
  savedIds: Set<string>;
  savingIds: Set<string>;
  onSave: (movie: MovieSummary) => void;
}) {
  const fetcher = useCallback(
    () => searchMovies(query, undefined, mediaType),
    [query, mediaType],
  );
  const { data, loading, error, retry } = useFetchWithRetry<MovieSummary[]>(fetcher, []);

  if (loading) return <GridSkeleton count={12} />;
  if (error) return <ResultsError message="Search is unavailable right now." onRetry={retry} />;
  if (!data.length) {
    return (
      <EmptyState
        icon="search"
        title="No titles found."
        body={`Nothing matched “${query}”. Try another title, or clear the search to browse the store.`}
      />
    );
  }
  return <PosterGrid movies={data} savedIds={savedIds} savingIds={savingIds} onSave={onSave} />;
}

function BrowseResults({
  mediaType,
  genre,
  sort,
  year,
  minRating,
  savedIds,
  savingIds,
  onSave,
}: {
  mediaType: MediaKind;
  genre: number | null;
  sort: string;
  year: number | null;
  minRating: number | null;
  savedIds: Set<string>;
  savingIds: Set<string>;
  onSave: (movie: MovieSummary) => void;
}) {
  const [extra, setExtra] = useState<MovieSummary[]>([]);
  const [nextPage, setNextPage] = useState(2);
  const [moreLoading, setMoreLoading] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [totalPages, setTotalPages] = useState(1);

  const fetcher = useCallback(
    () => fetchDiscoverMovies({
      genre: genre ?? undefined,
      sort,
      year: year ?? undefined,
      minRating: minRating ?? undefined,
      mediaType,
    }).then((response) => {
      setTotalPages(response.total_pages ?? 1);
      return response.results;
    }),
    [genre, sort, year, minRating, mediaType],
  );

  const { data, loading, error, retry } = useFetchWithRetry<MovieSummary[]>(fetcher, []);

  async function loadMore() {
    setMoreLoading(true);
    setMoreError(false);
    try {
      const response = await fetchDiscoverMovies({
        genre: genre ?? undefined,
        sort,
        year: year ?? undefined,
        minRating: minRating ?? undefined,
        mediaType,
        page: nextPage,
      });
      setExtra((current) => [...current, ...response.results]);
      setTotalPages(response.total_pages ?? totalPages);
      setNextPage((current) => current + 1);
    } catch {
      setMoreError(true);
    } finally {
      setMoreLoading(false);
    }
  }

  if (loading) return <GridSkeleton count={12} />;
  if (error) return <ResultsError message="Browse results are unavailable right now." onRetry={retry} />;
  if (!data.length) {
    return (
      <EmptyState
        icon="filter"
        title="No titles match those filters."
        body="Try a different genre, release year, or rating."
      />
    );
  }

  return (
    <div className="movie-results">
      <PosterGrid movies={[...data, ...extra]} savedIds={savedIds} savingIds={savingIds} onSave={onSave} />
      {nextPage <= totalPages ? (
        <div className="movie-results__more">
          <button type="button" className="btn btn--ghost" onClick={() => void loadMore()} disabled={moreLoading}>
            {moreLoading ? 'Loading…' : 'Load more'}
          </button>
          {moreError ? <span className="t-small t-mute">Couldn’t load more. Try again.</span> : null}
        </div>
      ) : null}
    </div>
  );
}

export function MoviesPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q')?.trim() ?? '';
  const mediaType: MediaKind = params.get('type') === 'tv' ? 'tv' : 'movie';
  const genreParam = params.get('genre');
  const genre = genreParam && Number.isFinite(Number(genreParam)) ? Number(genreParam) : null;
  const sort = params.get('sort') || DEFAULT_SORT;
  const yearParam = params.get('year');
  const year = yearParam && Number.isFinite(Number(yearParam)) ? Number(yearParam) : null;
  const ratingParam = params.get('rating');
  const minRating = ratingParam && Number.isFinite(Number(ratingParam)) ? Number(ratingParam) : null;

  const { recents, addRecent, removeRecent, clearRecents } = useRecentSearches();
  const toast = useToast();

  const [genres, setGenres] = useState<GenreMap>({});
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    fetchGenres(undefined, mediaType)
      .then((map) => { if (active) setGenres(map); })
      .catch(() => { /* genres are optional chrome */ });
    return () => { active = false; };
  }, [mediaType]);

  useEffect(() => {
    let active = true;
    fetchMediaLibrary()
      .then((items) => {
        if (!active) return;
        setSavedIds(new Set(
          items
            .filter((item) => item.provider === 'tmdb')
            .map((item) => item.externalId),
        ));
      })
      .catch(() => { /* library is optional chrome */ });
    return () => { active = false; };
  }, []);

  const updateParams = useCallback((patch: Record<string, string | null>) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === '') next.delete(key);
        else next.set(key, value);
      }
      return next;
    }, { replace: true });
  }, [setParams]);

  const handleSave = useCallback(async (movie: MovieSummary) => {
    const key = String(movie.tmdb_id);
    if (savedIds.has(key)) {
      toast.push(`“${movie.title}” is already in your library`);
      return;
    }
    setSavingIds((current) => new Set(current).add(key));
    try {
      await saveMovie(movie.tmdb_id, movie.media_type ?? mediaType);
      setSavedIds((current) => new Set(current).add(key));
      toast.push(`Saved “${movie.title}” to your library`);
    } catch {
      toast.push('Could not save that title. Try again.');
    } finally {
      setSavingIds((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  }, [mediaType, savedIds, toast]);

  const trendingFetcher = useCallback(
    () => fetchTrendingMovies(undefined, mediaType),
    [mediaType],
  );
  const nowPlayingFetcher = useCallback(() => fetchNowPlayingMovies(), []);
  const upcomingFetcher = useCallback(() => fetchUpcomingMovies(), []);
  const topRatedFetcher = useCallback(
    () => fetchTopRatedMovies(1, undefined, mediaType).then((response) => response.results),
    [mediaType],
  );

  const { data: trending, loading: trendingLoading } = useFetchWithRetry<MovieSummary[]>(trendingFetcher, []);

  const genreRows = useMemo(() => {
    const entries = Object.entries(genres).map(([id, name]) => ({ id: Number(id), name }));
    return GENRE_PICKS[mediaType]
      .map((name) => entries.find((entry) => entry.name === name))
      .filter((entry): entry is { id: number; name: string } => Boolean(entry))
      .slice(0, 4);
  }, [genres, mediaType]);

  const browsing = !query && (
    genre !== null || sort !== DEFAULT_SORT || year !== null || minRating !== null
  );

  const mediaLabel = mediaType === 'tv' ? 'TV' : 'movies';

  return (
    <section className="media-page movie-store">
      <header className="movie-store__intro">
        <p className="t-eyebrow">THE LATE-NIGHT SCREENING ROOM</p>
        <h1 className="t-h1">
          Movie Store
          <br />
          <em>browse, preview, save.</em>
        </h1>
        <p className="t-body">
          Trending screenings, instant trailers, and a watchlist that stays with you.
        </p>
      </header>

      <MovieToolbar
        query={query}
        onCommitQuery={(value) => updateParams({ q: value || null, genre: null, year: null, rating: null })}
        mediaType={mediaType}
        onMediaType={(type) => updateParams({ type: type === 'movie' ? null : type, genre: null })}
        genres={genres}
        activeGenre={genre}
        onGenre={(id) => updateParams({ genre: id === null ? null : String(id), q: null })}
        sort={sort}
        onSort={(value) => updateParams({ sort: value === DEFAULT_SORT ? null : value, q: null })}
        filters={{ year, minRating }}
        onFilters={(next) => updateParams({
          year: next.year === null ? null : String(next.year),
          rating: next.minRating === null ? null : String(next.minRating),
          q: null,
        })}
        recents={recents}
        onAddRecent={addRecent}
        onRemoveRecent={removeRecent}
        onClearRecents={clearRecents}
      />

      {query ? (
        <section className="movie-results" aria-labelledby="movie-results-heading">
          <div className="movie-row__head">
            <h2 className="t-h2" id="movie-results-heading">Results for “{query}”</h2>
            <button type="button" className="movie-row__seeall" onClick={() => updateParams({ q: null })}>
              Clear search
            </button>
          </div>
          <SearchResults
            query={query}
            mediaType={mediaType}
            savedIds={savedIds}
            savingIds={savingIds}
            onSave={handleSave}
          />
        </section>
      ) : browsing ? (
        <section className="movie-results" aria-labelledby="movie-results-heading">
          <div className="movie-row__head">
            <h2 className="t-h2" id="movie-results-heading">Browse {mediaLabel}</h2>
            <button
              type="button"
              className="movie-row__seeall"
              onClick={() => updateParams({ genre: null, sort: null, year: null, rating: null })}
            >
              Reset filters
            </button>
          </div>
          <BrowseResults
            key={`${mediaType}-${genre ?? 'all'}-${sort}-${year ?? 'any'}-${minRating ?? 'any'}`}
            mediaType={mediaType}
            genre={genre}
            sort={sort}
            year={year}
            minRating={minRating}
            savedIds={savedIds}
            savingIds={savingIds}
            onSave={handleSave}
          />
        </section>
      ) : (
        <>
          {trendingLoading ? (
            <div className="hero-carousel hero-carousel--skeleton" aria-hidden="true">
              <div className="hero-carousel__scrim" />
              <div className="hero-carousel__content">
                <span className="skeleton skeleton--line" style={{ width: 160, height: 12 }} />
                <span className="skeleton skeleton--line" style={{ width: '58%', height: 44 }} />
                <span className="skeleton skeleton--line" style={{ width: '42%', height: 12 }} />
              </div>
            </div>
          ) : trending.length ? (
            <HeroCarousel
              movies={trending.slice(0, 5)}
              genreMap={genres}
              savedIds={savedIds}
              onSave={handleSave}
            />
          ) : null}

          {mediaType === 'movie' ? (
            <>
              <MovieRow
                title="Now playing"
                fetcher={nowPlayingFetcher}
                savedIds={savedIds}
                onSave={handleSave}
                emptyText="Nothing is playing in theatres right now."
              />
              <MovieRow
                title="Coming soon"
                fetcher={upcomingFetcher}
                savedIds={savedIds}
                onSave={handleSave}
                emptyText="Upcoming releases are unavailable."
                variant="upcoming"
              />
            </>
          ) : null}

          <MovieRow
            title={mediaType === 'tv' ? 'Top rated series' : 'Top rated films'}
            fetcher={topRatedFetcher}
            savedIds={savedIds}
            onSave={handleSave}
            emptyText="Top rated titles are unavailable."
          />

          {genreRows.map((row) => (
            <GenreMovieRow
              key={`${mediaType}-${row.id}`}
              genreId={row.id}
              genreName={row.name}
              mediaType={mediaType}
              savedIds={savedIds}
              onSave={handleSave}
            />
          ))}
        </>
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

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

export function MovieDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [movie, setMovie] = useState<MovieDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [mediaLibraryId, setMediaLibraryId] = useState<string | null>(null);
  const [showInlineTrailer, setShowInlineTrailer] = useState(searchParams.get('trailer') === '1');
  const { playExternalMedia } = useWorkspacePlayer();
  const toast = useToast();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setShowInlineTrailer(searchParams.get('trailer') === '1');
    void fetchMovieDetails(id).then((res) => {
      if (active) setMovie(res);
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load this movie.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    void fetchMediaLibrary().then((items) => {
      if (!active) return;
      setSavedIds(new Set(
        items
          .filter((item) => item.provider === 'tmdb')
          .map((item) => item.externalId),
      ));
      const savedMovie = items.find((item) => item.provider === 'tmdb' && item.externalId === id);
      if (savedMovie?.id) setMediaLibraryId(savedMovie.id);
    }).catch((loadError: unknown) => console.warn('Could not check saved movie status:', loadError));
    return () => { active = false; };
  }, [id, searchParams]);

  const saved = savedIds.has(id);

  const similarFetcher = useCallback(
    () => fetchSimilarMovies(id),
    [id],
  );

  const handleSaveMovie = useCallback(async (item: MovieSummary) => {
    const key = String(item.tmdb_id);
    if (savedIds.has(key)) {
      toast.push(`“${item.title}” is already in your library`);
      return;
    }
    try {
      await saveMovie(item.tmdb_id, item.media_type ?? 'movie');
      setSavedIds((current) => new Set(current).add(key));
      toast.push(`Saved “${item.title}” to your library`);
    } catch {
      toast.push('Could not save that title. Try again.');
    }
  }, [savedIds, toast]);

  async function keepMovie() {
    if (!movie || saved) return;
    setSaving(true);
    setError('');
    try {
      const libraryId = await saveMovie(movie.tmdb_id, 'movie');
      setMediaLibraryId(libraryId);
      setSavedIds((current) => new Set(current).add(String(movie.tmdb_id)));
      toast.push(`Saved “${movie.title}” to your library`);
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

  if (loading) {
    return (
      <section className="media-page movie-detail-page">
        <div className="movie-detail-loading" role="status">Opening the screening room…</div>
      </section>
    );
  }
  if (error && !movie) {
    return (
      <section className="media-page movie-detail-page">
        <div className="music-error" role="alert">{error}</div>
        <button type="button" className="btn btn--ghost" onClick={() => navigate('/movies')}>Back to movies</button>
      </section>
    );
  }
  if (!movie) return null;

  const embedUrl = movie.trailer_url ? getYouTubeEmbedUrl(movie.trailer_url) : null;
  const directors = movie.crew?.filter((person) => person.job === 'Director') ?? [];
  const writers = movie.crew?.filter((person) => person.job === 'Writer' || person.job === 'Screenplay') ?? [];

  return (
    <section className="media-page movie-detail-page">
      <div className="movie-detail-hero">
        {movie.backdrop_url || movie.poster_url ? (
          <SmartImage
            className="movie-detail-hero__bg"
            src={tmdbSized(movie.backdrop_url ?? movie.poster_url, 1280) ?? ''}
            alt=""
            loading="eager"
          />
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
          {movie.poster_url ? (
            <SmartImage
              className="movie-detail__poster"
              src={tmdbSized(movie.poster_url, 500) ?? movie.poster_url}
              alt={`Poster for ${movie.title}`}
            />
          ) : null}
          <div className="movie-detail__facts">
            <div><span className="t-small t-mute">Release</span><strong>{movie.year ?? '—'}</strong></div>
            <div><span className="t-small t-mute">Rating</span><strong>{movie.rating !== null ? `★ ${movie.rating.toFixed(1)}` : '—'}</strong></div>
            <div><span className="t-small t-mute">Runtime</span><strong>{movie.runtime ? `${movie.runtime} min` : '—'}</strong></div>
            {movie.vote_count ? (
              <div><span className="t-small t-mute">Votes</span><strong>{movie.vote_count.toLocaleString()}</strong></div>
            ) : null}
          </div>
        </div>

        <div className="movie-detail__copy">
          <section className="movie-detail__section">
            <h2 className="t-h2">Overview</h2>
            <p className="t-body">{movie.overview || 'No overview is available yet.'}</p>
          </section>

          {directors.length || writers.length ? (
            <section className="movie-detail__section">
              <h2 className="t-h2">Credits</h2>
              <div className="movie-credits">
                {directors.length ? (
                  <p className="movie-credits__line">
                    <span className="t-small t-mute">Directed by</span>{' '}
                    {directors.map((person) => person.name).join(', ')}
                  </p>
                ) : null}
                {writers.length ? (
                  <p className="movie-credits__line">
                    <span className="t-small t-mute">Written by</span>{' '}
                    {writers.map((person) => person.name).join(', ')}
                  </p>
                ) : null}
              </div>
            </section>
          ) : null}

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

          {movie.cast?.length ? (
            <section className="movie-detail__section movie-cast">
              <h2 className="t-h2">Cast</h2>
              <div className="movie-cast-grid">
                {movie.cast.slice(0, 8).map((person) => (
                  <div className="movie-cast-card" key={`${person.id}-${person.name}`}>
                    <span className="movie-cast-card__avatar" aria-hidden="true">
                      {person.profile_url
                        ? <SmartImage src={tmdbSized(person.profile_url, 185) ?? person.profile_url} alt="" loading="lazy" />
                        : initials(person.name)}
                    </span>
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

      <MovieRow
        title="More like this"
        fetcher={similarFetcher}
        savedIds={savedIds}
        onSave={handleSaveMovie}
        emptyText="No similar titles found."
      />
    </section>
  );
}
