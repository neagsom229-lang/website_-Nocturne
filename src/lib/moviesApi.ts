import { apiUrl } from './apiBase';
export type MovieSummary = {
  title: string;
  year: string | null;
  poster_url: string | null;
  tmdb_id: number;
  rating: number | null;
  overview: string;
  backdrop_url?: string | null;
  genre_ids?: number[];
  vote_count?: number;
  popularity?: number;
  media_type?: 'movie' | 'tv';
};

export type MovieCast = {
  id: number;
  name: string;
  character: string;
  profile_url?: string | null;
};

export type MovieCrew = {
  id: number;
  name: string;
  job: string;
  profile_url?: string | null;
};

export type MovieGenre = {
  id: number;
  name: string;
};

export type MovieVideo = {
  key: string;
  name: string;
  type: string;
  official: boolean;
};

export type MovieDetails = MovieSummary & {
  backdrop_url: string | null;
  runtime: number | null;
  tagline?: string | null;
  genres: string[];
  genre_details?: MovieGenre[];
  cast: MovieCast[];
  crew?: MovieCrew[];
  trailer_url: string | null;
  videos?: MovieVideo[];
};

export type MediaKind = 'movie' | 'tv';

export type MovieListResponse = {
  results: MovieSummary[];
  page?: number;
  total_pages?: number;
  degraded?: boolean;
  reason?: string | null;
};

export type GenreMap = Record<number, string>;

type CachedEntry<T> = { value: T; expiresAt: number };

const DEFAULT_TTL_MS = 5 * 60 * 1000;
const MOVIE_DETAIL_CACHE_MS = 5 * 60 * 1000;

/** Generic TTL cache with in-flight dedupe, keyed per namespace. */
function createRequestCache<T>(ttlMs = DEFAULT_TTL_MS) {
  const cache = new Map<string, CachedEntry<T>>();
  const inflight = new Map<string, Promise<T>>();

  function get(key: string): T | null {
    const entry = cache.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      cache.delete(key);
      return null;
    }
    return entry.value;
  }

  function set(key: string, value: T): void {
    cache.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  function run(key: string, loader: () => Promise<T>): Promise<T> {
    const cached = get(key);
    if (cached !== null) return Promise.resolve(cached);
    const active = inflight.get(key);
    if (active) return active;
    const promise = loader()
      .then((value) => {
        set(key, value);
        return value;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, promise);
    return promise;
  }

  return { get, set, run };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(path), {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message = typeof payload === 'object' && payload !== null
      && 'error' in payload && typeof payload.error === 'string'
      ? payload.error
      : `Request failed (${response.status})`;
    throw new Error(message);
  }
  return payload as T;
}

const movieDetailsCache = new Map<string, CachedEntry<MovieDetails>>();
const movieDetailsRequests = new Map<string, Promise<MovieDetails>>();
const prefetchQueue: { id: string; resolve: (value: MovieDetails) => void; reject: (error: unknown) => void }[] = [];
const queuedPrefetches = new Map<string, Promise<MovieDetails>>();
let activePrefetches = 0;

function cachedMovieDetails(id: string) {
  const cached = movieDetailsCache.get(id);
  if (!cached) return null;
  if (cached.expiresAt <= Date.now()) {
    movieDetailsCache.delete(id);
    return null;
  }
  return cached.value;
}

function loadMovieDetails(id: string): Promise<MovieDetails> {
  const cached = cachedMovieDetails(id);
  if (cached) return Promise.resolve(cached);
  const existing = movieDetailsRequests.get(id);
  if (existing) return existing;
  const requestPromise = request<{ movie: MovieDetails }>(`/api/movies/${encodeURIComponent(id)}`)
    .then(({ movie }) => {
      movieDetailsCache.set(id, { value: movie, expiresAt: Date.now() + MOVIE_DETAIL_CACHE_MS });
      return movie;
    })
    .finally(() => movieDetailsRequests.delete(id));
  movieDetailsRequests.set(id, requestPromise);
  return requestPromise;
}

function drainPrefetchQueue() {
  while (activePrefetches < 3 && prefetchQueue.length) {
    const task = prefetchQueue.shift();
    if (!task) continue;
    activePrefetches += 1;
    void loadMovieDetails(task.id).then(task.resolve, task.reject).finally(() => {
      activePrefetches -= 1;
      queuedPrefetches.delete(task.id);
      drainPrefetchQueue();
    });
  }
}

export function prefetchMovieDetails(id: string): Promise<MovieDetails> {
  const cached = cachedMovieDetails(id);
  if (cached) return Promise.resolve(cached);
  const activeRequest = movieDetailsRequests.get(id);
  if (activeRequest) return activeRequest;
  const queued = queuedPrefetches.get(id);
  if (queued) return queued;
  const promise = new Promise<MovieDetails>((resolve, reject) => {
    prefetchQueue.push({ id, resolve, reject });
  });
  queuedPrefetches.set(id, promise);
  drainPrefetchQueue();
  return promise;
}

/* ---- List caches (per-endpoint TTL + dedupe) ---- */
const trendingCache = createRequestCache<MovieSummary[]>();
const upcomingCache = createRequestCache<MovieSummary[]>();
const nowPlayingCache = createRequestCache<MovieSummary[]>();
const topRatedCache = createRequestCache<MovieSummary[]>();
const genreCache = createRequestCache<GenreMap>(10 * 60 * 1000);

async function fetchList(path: string, signal?: AbortSignal): Promise<MovieListResponse> {
  return request<MovieListResponse>(path, signal ? { signal } : undefined);
}

export async function searchMovies(
  query: string,
  signal?: AbortSignal,
  mediaType: MediaKind = 'movie',
): Promise<MovieSummary[]> {
  const params = new URLSearchParams({ q: query });
  if (mediaType === 'tv') params.set('type', 'tv');
  const response = await fetchList(`/api/movies/search?${params}`, signal);
  return response.results;
}

export async function fetchTrendingMovies(
  signal?: AbortSignal,
  mediaType: MediaKind = 'movie',
): Promise<MovieSummary[]> {
  return trendingCache.run(`trending:${mediaType}`, async () => {
    const response = await fetchList(`/api/movies/trending${mediaType === 'tv' ? '?type=tv' : ''}`, signal);
    return response.results;
  });
}

export async function fetchUpcomingMovies(signal?: AbortSignal): Promise<MovieSummary[]> {
  return upcomingCache.run('upcoming', async () => {
    const response = await fetchList('/api/movies/upcoming', signal);
    return response.results;
  });
}

export async function fetchNowPlayingMovies(signal?: AbortSignal): Promise<MovieSummary[]> {
  return nowPlayingCache.run('now-playing', async () => {
    const response = await fetchList('/api/movies/now-playing', signal);
    return response.results;
  });
}

export type DiscoverParams = {
  genre?: number;
  year?: number;
  sort?: string;
  page?: number;
  minRating?: number;
  mediaType?: MediaKind;
};

export async function fetchDiscoverMovies(
  params: DiscoverParams = {},
  signal?: AbortSignal,
): Promise<MovieListResponse> {
  const search = new URLSearchParams();
  if (params.genre) search.set('genre', String(params.genre));
  if (params.year) search.set('year', String(params.year));
  if (params.sort) search.set('sort', params.sort);
  if (params.page && params.page > 1) search.set('page', String(params.page));
  if (params.minRating !== undefined) search.set('min_rating', String(params.minRating));
  if (params.mediaType === 'tv') search.set('type', 'tv');
  const query = search.toString();
  return fetchList(`/api/movies/discover${query ? `?${query}` : ''}`, signal);
}

export async function fetchTopRatedMovies(
  page = 1,
  signal?: AbortSignal,
  mediaType: MediaKind = 'movie',
): Promise<MovieListResponse> {
  const key = `top-rated:${mediaType}:${page}`;
  const results = await topRatedCache.run(key, async () => {
    const params = new URLSearchParams({ page: String(page) });
    if (mediaType === 'tv') params.set('type', 'tv');
    const response = await fetchList(`/api/movies/top-rated?${params}`, signal);
    return response.results;
  });
  return { results };
}

export async function fetchSimilarMovies(
  id: string,
  signal?: AbortSignal,
  mediaType: MediaKind = 'movie',
): Promise<MovieSummary[]> {
  const suffix = mediaType === 'tv' ? '?type=tv' : '';
  const response = await fetchList(`/api/movies/${encodeURIComponent(id)}/similar${suffix}`, signal);
  return response.results;
}

export async function fetchGenres(
  signal?: AbortSignal,
  mediaType: MediaKind = 'movie',
): Promise<GenreMap> {
  return genreCache.run(`genres:${mediaType}`, async () => {
    const suffix = mediaType === 'tv' ? '?type=tv' : '';
    const response = await request<{ genres: GenreMap }>(`/api/movies/genres${suffix}`, signal ? { signal } : undefined);
    return response.genres ?? {};
  });
}

export async function fetchMovieDetails(id: string): Promise<MovieDetails> {
  return loadMovieDetails(id);
}

export async function saveMovie(tmdbId: number, mediaType: MediaKind = 'movie'): Promise<string> {
  const result = await request<{ item: { id: string } }>('/api/movies/save', {
    method: 'POST',
    body: JSON.stringify({ tmdb_id: tmdbId, media_type: mediaType }),
  });
  return result.item.id;
}
