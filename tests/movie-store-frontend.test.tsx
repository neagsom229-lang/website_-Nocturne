import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  fetchTrendingMovies: vi.fn(),
  fetchNowPlayingMovies: vi.fn(),
  fetchUpcomingMovies: vi.fn(),
  fetchTopRatedMovies: vi.fn(),
  fetchDiscoverMovies: vi.fn(),
  fetchSimilarMovies: vi.fn(),
  fetchMovieDetails: vi.fn(),
  saveMovie: vi.fn(),
  searchMovies: vi.fn(),
  searchTvShows: vi.fn(),
  fetchGenres: vi.fn(),
  prefetchMovieDetails: vi.fn(),
  fetchMediaLibrary: vi.fn(),
  playExternalMedia: vi.fn(),
}));

vi.mock('../src/lib/moviesApi', () => ({
  fetchTrendingMovies: mocks.fetchTrendingMovies,
  fetchNowPlayingMovies: mocks.fetchNowPlayingMovies,
  fetchUpcomingMovies: mocks.fetchUpcomingMovies,
  fetchTopRatedMovies: mocks.fetchTopRatedMovies,
  fetchDiscoverMovies: mocks.fetchDiscoverMovies,
  fetchSimilarMovies: mocks.fetchSimilarMovies,
  fetchMovieDetails: mocks.fetchMovieDetails,
  saveMovie: mocks.saveMovie,
  searchMovies: mocks.searchMovies,
  searchTvShows: mocks.searchTvShows,
  prefetchMovieDetails: mocks.prefetchMovieDetails,
  fetchGenres: mocks.fetchGenres,
}));

vi.mock('../src/lib/mediaApi', () => ({
  fetchMediaLibrary: mocks.fetchMediaLibrary,
}));

vi.mock('../src/components/WorkspaceShell', () => ({
  WorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  useOptionalWorkspacePlayer: () => ({ playExternalMedia: mocks.playExternalMedia }),
}));

import { MoviesPage } from '../src/routes/Movies';
import { HeroCarousel } from '../src/components/movie/HeroCarousel';

const trendingPage = {
  results: [
    { tmdb_id: 603, title: 'Avengers: Doomsday', year: '2026', poster_url: 'https://image.tmdb.org/t/p/w500/avengers.jpg', rating: 8.2, overview: 'The late-night screening event.', backdrop_url: 'https://image.tmdb.org/t/p/w1280/avengers.jpg', media_type: 'movie', genre_ids: [28] },
    { tmdb_id: 604, title: 'Midnight Diner', year: '2025', poster_url: 'https://image.tmdb.org/t/p/w500/midnight.jpg', rating: 7.4, overview: 'Late plates, late films.', backdrop_url: 'https://image.tmdb.org/t/p/w1280/midnight.jpg', media_type: 'movie', genre_ids: [35] },
    { tmdb_id: 605, title: 'Static Bloom', year: '2024', poster_url: 'https://image.tmdb.org/t/p/w500/static.jpg', rating: 6.9, overview: 'A quiet horror.', backdrop_url: 'https://image.tmdb.org/t/p/w1280/static.jpg', media_type: 'movie', genre_ids: [27] },
    { tmdb_id: 606, title: 'Night Frequency', year: '2023', poster_url: 'https://image.tmdb.org/t/p/w500/frequency.jpg', rating: 7.8, overview: 'Jazz and vinyl.', backdrop_url: 'https://image.tmdb.org/t/p/w1280/frequency.jpg', media_type: 'movie', genre_ids: [19] },
    { tmdb_id: 607, title: 'Paper Moons', year: '2022', poster_url: 'https://image.tmdb.org/t/p/w500/paper.jpg', rating: 7.1, overview: 'A romantic orbit.', backdrop_url: 'https://image.tmdb.org/t/p/w1280/paper.jpg', media_type: 'movie', genre_ids: [16] },
  ],
  page: 1,
  total_pages: 10,
  degraded: false,
  reason: null,
};

const topRatedPage = {
  results: [
    { tmdb_id: 603, title: 'Avengers: Doomsday', year: '2026', poster_url: 'https://image.tmdb.org/t/p/w500/avengers.jpg', rating: 8.2, overview: 'The late-night screening event.', backdrop_url: 'https://image.tmdb.org/t/p/w1280/avengers.jpg', media_type: 'movie', genre_ids: [28] },
  ],
  page: 1,
  total_pages: 5,
  degraded: false,
  reason: null,
};

function jsonResponse(payload: unknown) {
  // The fetch hooks consume the parsed JSON payload directly (like moviesApi.request does).
  return Promise.resolve(payload);
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({})));
  mocks.fetchTrendingMovies.mockImplementation(() => jsonResponse(trendingPage));  mocks.fetchNowPlayingMovies.mockImplementation(() => jsonResponse({ results: [], degraded: false, reason: null }));
  mocks.fetchUpcomingMovies.mockImplementation(() => jsonResponse({ results: [], degraded: false, reason: null }));
  mocks.fetchTopRatedMovies.mockImplementation(() => jsonResponse(topRatedPage));
  mocks.fetchDiscoverMovies.mockImplementation(() => jsonResponse({ results: [], degraded: false, reason: null }));
  mocks.fetchSimilarMovies.mockImplementation(() => jsonResponse({ results: [], degraded: false, reason: null }));
  mocks.fetchMovieDetails.mockImplementation(() => jsonResponse({ movie: null, degraded: true, reason: 'movie_unavailable' }));
  mocks.saveMovie.mockResolvedValue({ saved: true, item: null });
  mocks.searchMovies.mockResolvedValue({ results: [], degraded: false, reason: null });
  mocks.searchTvShows.mockResolvedValue({ results: [], degraded: false, reason: null });
  mocks.fetchGenres.mockResolvedValue({ 28: 'Action', 35: 'Comedy' });
  mocks.fetchMediaLibrary.mockResolvedValue([]);
  mocks.prefetchMovieDetails.mockResolvedValue({});
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('movie store home', () => {
  it('renders the hero carousel, catalog rows and genre rails', async () => {
    render(
      <MemoryRouter initialEntries={['/movies']}>
        <MoviesPage />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: /movie store/i })).toBeTruthy();
    expect(screen.getAllByText('Avengers: Doomsday').length).toBeGreaterThan(0);
    expect(screen.getByRole('region', { name: 'Featured screenings' })).toBeTruthy();

    expect(await screen.findByRole('heading', { name: 'Top rated films' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Now playing' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Coming soon' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Action' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Comedy' })).toBeTruthy();
  });

  it('advances the hero feature every eight seconds', async () => {
    vi.useFakeTimers();

    render(
      <MemoryRouter>
        <HeroCarousel movies={trendingPage.results} genreMap={{ 28: 'Action' }} savedIds={new Set()} onSave={vi.fn()} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Avengers: Doomsday')).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000);
    });
    expect(screen.getByText('Midnight Diner')).toBeTruthy();
  });

  it('does not auto-advance the hero when reduced motion is preferred', async () => {
    vi.useFakeTimers();
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn().mockReturnValue({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    });

    render(
      <MemoryRouter>
        <HeroCarousel movies={trendingPage.results} genreMap={{ 28: 'Action' }} savedIds={new Set()} onSave={vi.fn()} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Avengers: Doomsday')).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000);
    });
    expect(screen.getByText('Avengers: Doomsday')).toBeTruthy();
  });
});
