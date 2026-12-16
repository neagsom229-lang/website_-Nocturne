import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ActionBar } from '../components/movie/ActionBar';
import { CommentThread } from '../components/CommentThread';
import { EmptyState } from '../components/EmptyState';
import { GenreChips } from '../components/movie/GenreChips';
import { Icon } from '../components/Icon';
import { ExpandableText } from '../components/movie/ExpandableText';
import { MetaRow } from '../components/movie/MetaRow';
import { SmartImage } from '../components/SmartImage';
import { useToast } from '../components/Toast';
import { HeroCarousel } from '../components/movie/HeroCarousel';
import { GenreMovieRow, MovieRow, PosterGrid } from '../components/movie/MovieRow';
import { MovieToolbar } from '../components/movie/MovieToolbar';
import { tmdbSized } from '../components/movie/tmdbImage';
import { TrailerModal } from '../components/movies/TrailerModal';
import { fetchMediaLibrary } from '../lib/mediaApi';
import { recordPlay } from '../lib/usePlayHistory';
import { useAuth } from '../auth/AuthContext';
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
            <span className="skeleton skeleton--line skeleton--w72" />
            <span className="skeleton skeleton--line skeleton--w40 skeleton--h10" />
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
        <p className="t-eyebrow">The late-night screening room</p>
        <h1 className="t-h1">
          Movie Store <br /><em>browse, preview, save.</em>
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
        <section className="movie-results" aria-labelledby="movie-results-heading-search">
          <div className="movie-row__head">
            <h2 className="t-h2" id="movie-results-heading-search">Browse {mediaLabel}</h2>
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
                <span className="skeleton skeleton--line skeleton--w160 skeleton--h12" />
                <span className="skeleton skeleton--line skeleton--w58 skeleton--h44" />
                <span className="skeleton skeleton--line skeleton--w42 skeleton--h12" />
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
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [movie, setMovie] = useState<MovieDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [mediaLibraryId, setMediaLibraryId] = useState<string | null>(null);
  const [trailerOpen, setTrailerOpen] = useState(searchParams.get('trailer') === '1');
  const [showMiniHeader, setShowMiniHeader] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const heroRef = useRef<HTMLElement | null>(null);
  const toast = useToast();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setTrailerOpen(searchParams.get('trailer') === '1');
    void fetchMovieDetails(id).then((res) => {
      if (active) {
        setMovie(res);
        recordPlay({ id: `movie-${res.tmdb_id}`, title: res.title, artist: res.year ? String(res.year) : undefined });
      }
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
  }, [id, retryKey, searchParams]);

  const saved = savedIds.has(id);

  const genreChips = useMemo(() => {
    const details = movie?.genre_details ?? [];
    const chips = details.length
      ? details.filter((genre) => genre && genre.id > 0 && typeof genre.name === 'string').map((genre) => ({ id: genre.id, name: genre.name }))
      : (movie?.genres ?? []).map((genre: unknown, index: number) => {
          if (typeof genre === 'string') return { id: -1 - index, name: genre };
          if (genre && typeof genre === 'object' && 'name' in genre && typeof (genre as { name?: unknown }).name === 'string') {
            const g = genre as { id?: unknown; name: string };
            return { id: typeof g.id === 'number' ? g.id : -1 - index, name: g.name };
          }
          return null;
        }).filter((g): g is { id: number; name: string } => Boolean(g));
    return chips;
  }, [movie]);


  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;
    const obs = new IntersectionObserver(([entry]) => setShowMiniHeader(!entry.isIntersecting), { threshold: 0.15 });
    obs.observe(hero);
    return () => obs.disconnect();
  }, [movie?.tmdb_id]);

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

  function goBackToPrevious() {
    const idx = (window.history.state as { idx?: number } | null)?.idx;
    if (typeof idx === 'number' && idx > 0) navigate(-1);
    else navigate('/movies');
  }

  async function handleToggleSave() {
    if (!movie) return;
    const key = String(movie.tmdb_id);
    if (savedIds.has(key)) {
      toast.push(`“${movie.title}” is already in your library`);
      return;
    }
    if (!user) {
      navigate(`/auth/login?redirect=${encodeURIComponent(`/movies/${movie.tmdb_id}`)}`);
      return;
    }
    setSaving(true);
    setSavedIds((current) => new Set(current).add(key));
    try {
      const libraryId = await saveMovie(movie.tmdb_id, 'movie');
      setMediaLibraryId(libraryId);
      setSavedIds((current) => new Set(current).add(key));
      toast.push(`Saved “${movie.title}” to your library`);
    } catch {
      setSavedIds((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
      toast.push('Could not save that title. Try again.');
    } finally {
      setSaving(false);
    }
  }

  function playTrailer() {
    if (!movie?.trailer_url && !(movie?.videos?.length)) return;
    setTrailerOpen(true);
  }

  if (loading) {
    return (
      <section className="media-page movie-detail-page movie-detail-page--cinema">
        <div className="movie-detail-skeleton" aria-hidden="true">
          <div className="movie-detail-skeleton__hero" />
          <div className="movie-detail-skeleton__body">
            <div className="movie-detail-skeleton__poster" />
            <div className="movie-detail-skeleton__lines">
              <div /><div /><div />
            </div>
          </div>
        </div>
      </section>
    );
  }
  if (error && !movie) {
    return (
      <section className="media-page movie-detail-page movie-detail-page--cinema">
        <div className="movie-detail-error" role="alert">{error}</div>
        <button type="button" className="btn btn--ghost" onClick={() => setRetryKey((key) => key + 1)}>Try again</button>
      </section>
    );
  }
  if (!movie) return null;

  const directors = (movie.crew ?? []).filter((person): person is { id: number; name: string; job: string } => Boolean(person) && typeof (person as any).name === 'string' && (person as any).job === 'Director');
  const writers = (movie.crew ?? []).filter((person): person is { id: number; name: string; job: string } => Boolean(person) && typeof (person as any).name === 'string' && ((person as any).job === 'Writer' || (person as any).job === 'Screenplay'));
  const videos = movie.videos?.length ? movie.videos : (movie.trailer_url ? [{ key: (movie.trailer_url.match(/[?&]v=([^&]+)/)?.[1] ?? ''), name: 'Official Trailer', type: 'Trailer', official: true }] : []);
  const hasTrailer = videos.length > 0;
  const backdrop = tmdbSized(movie.backdrop_url ?? movie.poster_url, 1280) ?? movie.backdrop_url ?? movie.poster_url ?? '';

  async function shareMovie() {
    if (!movie) return;
    const url = window.location.href;
    if (navigator.share) {
      try { await navigator.share({ title: movie.title, url }); return; } catch { /* cancelled */ }
    }
    try { await navigator.clipboard.writeText(url); toast.push('Link copied'); } catch { toast.push(url); }
  }

  return (
    <section className="media-page movie-detail-page movie-detail-page--cinema">
      {showMiniHeader ? (
        <div className="movie-mini-header" aria-label="Movie quick bar">
          <div className="movie-mini-header__inner">
            <strong className="movie-mini-header__title">{movie.title}</strong>
            <div className="movie-mini-header__actions">
              {hasTrailer ? (
                <button className="btn btn--primary btn--sm" type="button" onClick={playTrailer}>
                  <Icon name="play" size={14} /> Trailer
                </button>
              ) : (
                <button className="btn btn--primary btn--sm" type="button" disabled aria-disabled="true">
                  <Icon name="play" size={14} /> Trailer
                </button>
              )}
              <button className="btn btn--ghost btn--sm" type="button" onClick={() => void handleToggleSave()} disabled={saving || saved}>
                <Icon name={saved ? 'check' : 'bookmark'} size={14} /> {saved ? 'Saved' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <header className="movie-cinema-hero" ref={heroRef}>
        {backdrop ? <SmartImage className="movie-cinema-hero__bg" src={backdrop} alt="" loading="eager" /> : <div className="movie-cinema-hero__bg movie-cinema-hero__bg--empty" />}
        <div className="movie-cinema-hero__scrim movie-cinema-hero__scrim--side" />
        <div className="movie-cinema-hero__scrim movie-cinema-hero__scrim--bottom" />
        <div className="movie-cinema-hero__content">
          <button type="button" className="movie-back" onClick={goBackToPrevious}>
            <Icon name="arrow-left" size={16} /> Back to movies
          </button>
          <p className="movie-cinema-hero__eyebrow">Movie</p>
          <h1 className="movie-cinema-hero__title">{movie.title}</h1>
          <MetaRow
            year={movie.year ? String(movie.year) : null}
            runtime={movie.runtime}
            rating={movie.rating}
            voteCount={movie.vote_count}
          />
          <GenreChips genres={genreChips} />
          {movie.tagline ? <p className="movie-cinema-hero__tagline">{movie.tagline}</p> : null}
          <ExpandableText text={movie.overview ?? ''} className="movie-cinema-hero__overview" />
          {hasTrailer ? null : <p className="movie-cinema-hero__trailer-unavailable">Trailer not available.</p>}
          <ActionBar
            hasTrailer={hasTrailer}
            saved={saved}
            saving={saving}
            onWatchTrailer={playTrailer}
            onToggleSave={() => void handleToggleSave()}
            onShare={() => void shareMovie()}
            ensureMediaSaved={() => saveMovie(movie.tmdb_id)}
          />
        </div>
      </header>

      {error ? <div className="music-error movie-error" role="alert">{error}</div> : null}

      <div className="movie-cinema-body">
        <aside className="movie-cinema-poster-col">
          {movie.poster_url ? (
            <SmartImage className="movie-cinema-poster" src={tmdbSized(movie.poster_url, 500) ?? movie.poster_url} alt={`Poster for ${movie.title}`} loading="lazy" />
          ) : null}
          <div className="movie-facts-card">
            <div className="movie-facts-card__row"><span>Release</span><strong>{movie.year ?? '—'}</strong></div>
            <div className="movie-facts-card__row"><span>Rating</span><strong>{movie.rating !== null ? `★ ${movie.rating.toFixed(1)}` : '—'}</strong></div>
            <div className="movie-facts-card__row"><span>Runtime</span><strong>{movie.runtime ? `${movie.runtime} min` : '—'}</strong></div>
            {movie.vote_count ? <div className="movie-facts-card__row"><span>Votes</span><strong>{movie.vote_count.toLocaleString()}</strong></div> : null}
          </div>
        </aside>

        <div className="movie-cinema-main">
          {hasTrailer ? (
            <section className="movie-detail__section" aria-labelledby="movie-detail-trailer-heading">
              <h2 className="t-h2" id="movie-detail-trailer-heading">Trailer</h2>
              <div className="movie-videos-list">
                {videos.map((v) => (
                  <button key={v.key} type="button" className="movie-video-card" onClick={() => { setTrailerOpen(true); }}>
                    <span className="movie-video-card__thumb">
                      <img src={`https://i.ytimg.com/vi/${encodeURIComponent(v.key)}/hqdefault.jpg`} alt={v.name} loading="lazy" width="480" height="270" />
                      <span className="movie-video-card__play"><Icon name="play" size={20} /></span>
                    </span>
                    <span className="movie-video-card__meta">
                      <strong>{v.name}</strong>
                      <span>{v.type}{v.official ? ' · Official' : ''}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <section className="movie-detail__section" aria-labelledby="movie-detail-trailer-heading">
              <h2 className="t-h2" id="movie-detail-trailer-heading-more">Trailer</h2>
              <EmptyState
                icon="play-circle"
                title="Trailer not available"
                body="No trailer was found for this title."
              />
            </section>
          )}

          <section className="movie-detail__section" aria-labelledby="movie-detail-cast-heading">
            <h2 className="t-h2" id="movie-detail-cast-heading">Cast & Crew</h2>
            {movie.cast?.length ? (
              <div className="movie-cast-grid">
                {movie.cast.slice(0, 12).map((person) => (
                  <div className="movie-cast-card" key={`${person.id}-${person.name}`}>
                    <span className="movie-cast-card__avatar" aria-hidden="true">
                      {person.profile_url
                        ? <SmartImage src={tmdbSized(person.profile_url, 185) ?? person.profile_url} alt="" loading="lazy" />
                        : initials(person.name)}
                    </span>
                    <strong>{typeof (person as any).name === 'string' ? (person as any).name : 'Unknown'}</strong>
                    <span>{typeof (person as any).character === 'string' && (person as any).character ? (person as any).character : 'Cast'}</span>
                  </div>
                ))}
              </div>
            ) : <p className="t-mute">No cast information available.</p>}
            {directors.length || writers.length ? (
              <dl className="movie-credits-dl movie-credits-dl--margin-top">
                {directors.length ? <div><dt>Director</dt><dd>{directors.map((p) => p.name).join(', ')}</dd></div> : null}
                {writers.length ? <div><dt>Writers</dt><dd>{writers.map((p) => p.name).join(', ')}</dd></div> : null}
              </dl>
            ) : null}
          </section>

          <section className="movie-detail__section" aria-labelledby="movie-detail-similar-heading">
            <h2 className="t-h2" id="movie-detail-similar-heading">More like this</h2>
            <MovieRow
              title=""
              fetcher={similarFetcher}
              savedIds={savedIds}
              onSave={handleSaveMovie}
              emptyText="No similar titles found."
            />
          </section>

          <section className="movie-detail__section movie-detail__comments">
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

      <TrailerModal
        open={trailerOpen}
        title={movie.title}
        year={movie.year}
        videos={videos}
        posterUrl={movie.backdrop_url ?? movie.poster_url}
        onClose={() => setTrailerOpen(false)}
      />
    </section>
  );
}
