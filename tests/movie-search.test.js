import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getTrendingMovies,
  getTrendingTv,
  searchMovies,
  getNowPlayingMovies,
  MovieSearchError,
  normalizeMovie,
  normalizeMovieDetails,
} from '../backend/services/movieSearch.js';

test('movie normalization returns the search-card metadata shape', () => {
  assert.deepEqual(normalizeMovie({
    id: 42,
    title: 'After the Rain',
    release_date: '2025-03-12',
    poster_path: '/poster.jpg',
    vote_average: 8.2,
    overview: 'A story about starting again.',
  }), {
    title: 'After the Rain',
    year: '2025',
    poster_url: 'https://image.tmdb.org/t/p/w500/poster.jpg',
    tmdb_id: 42,
    rating: 8.2,
    overview: 'A story about starting again.',
    backdrop_url: null,
    vote_count: 0,
    popularity: 0,
    media_type: 'movie',
    genre_ids: [],
  });
});

test('movie details select a YouTube trailer and include credits', () => {
  const details = normalizeMovieDetails({
    id: 43,
    name: 'Quiet City',
    first_air_date: '2024-08-09',
    vote_average: 7.6,
    episode_run_time: [45],
    genres: [{ id: 18, name: 'Drama' }],
    credits: { cast: [{ id: 1, name: 'A. Actor', character: 'The Listener' }] },
  }, [
    { site: 'Vimeo', type: 'Trailer', key: 'ignore' },
    { site: 'YouTube', type: 'Teaser', key: 'teaser', name: 'Teaser', official: false },
    { site: 'YouTube', type: 'Trailer', key: 'trailer-1', name: 'Trailer 1', official: false },
    { site: 'YouTube', type: 'Trailer', key: 'official-trailer', name: 'Official Trailer', official: true },
  ]);
  assert.equal(details.title, 'Quiet City');
  assert.equal(details.year, '2024');
  assert.deepEqual(details.genre_details, [{ id: 18, name: 'Drama' }]);
  assert.deepEqual(details.genre_ids, [18]);
  assert.equal(details.runtime, 45);
  assert.deepEqual(details.genres, ['Drama']);
  assert.deepEqual(details.cast, [{ id: 1, name: 'A. Actor', character: 'The Listener', profile_url: null }]);
  assert.equal(details.trailer_url, 'https://www.youtube.com/watch?v=official-trailer');
  assert.deepEqual(details.videos, [
    { key: 'teaser', name: 'Teaser', type: 'Teaser', official: false },
    { key: 'trailer-1', name: 'Trailer 1', type: 'Trailer', official: false },
    { key: 'official-trailer', name: 'Official Trailer', type: 'Trailer', official: true },
  ]);
});

test('trending movie window only accepts supported windows', () => {
  assert.throws(() => getTrendingMovies('month'), MovieSearchError);
});

test('trending tv windows only accept the supported windows', () => {
  assert.throws(() => getTrendingTv('month'), MovieSearchError);
});

test('tv normalization returns the series metadata shape', () => {
  const show = normalizeMovie({
    id: 77,
    name: 'Midnight Diner',
    first_air_date: '2025-09-20',
    poster_path: '/poster.jpg',
    vote_average: 8.4,
    overview: 'Late plates, late nights.',
    genre_ids: [35],
  });
  assert.equal(show.title, 'Midnight Diner');
  assert.equal(show.year, '2025');
  assert.equal(show.poster_url, 'https://image.tmdb.org/t/p/w500/poster.jpg');
  assert.equal(show.tmdb_id, 77);
  assert.equal(show.rating, 8.4);
  assert.equal(show.media_type, 'tv');
  assert.deepEqual(show.genre_ids, [35]);
});

test('movie normalization falls back to raw genre ids when genres are absent', () => {
  const movie = normalizeMovie({
    id: 88,
    title: 'After the Rain',
    release_date: '2025-03-12',
    vote_average: 8.2,
    genre_ids: [18, 14],
  });
  assert.deepEqual(movie.genre_ids, [18, 14]);
});

test('tv details normalize cast profile urls and director credits', () => {
  const details = normalizeMovieDetails({
    id: 99,
    name: 'Quiet City',
    first_air_date: '2024-08-09',
    vote_average: 7.6,
    episode_run_time: [45],
    genres: [{ id: 18, name: 'Drama' }],
    credits: {
      cast: [{ id: 1, name: 'A. Actor', character: 'The Listener', profile_path: '/cast.jpg' }],
      crew: [
        { id: 2, name: 'R. Director', job: 'Director' },
        { id: 3, name: 'W. Writer', job: 'Writer' },
        { id: 4, name: 'S. Producer', job: 'Producer' },
      ],
    },
  }, [
    { site: 'YouTube', type: 'Trailer', key: 'official-trailer' },
  ]);
  assert.equal(details.title, 'Quiet City');
  assert.equal(details.year, '2024');
  assert.equal(details.runtime, 45);
  assert.deepEqual(details.genres, ['Drama']);
  assert.equal(details.media_type, 'tv');
  assert.deepEqual(details.cast, [{ id: 1, name: 'A. Actor', character: 'The Listener', profile_url: 'https://image.tmdb.org/t/p/w185/cast.jpg' }]);
  assert.deepEqual(details.crew, [
    { id: 2, name: 'R. Director', job: 'Director', profile_url: null },
    { id: 3, name: 'W. Writer', job: 'Writer', profile_url: null },
  ]);
});

test('searchMovies returns degraded true when provider fails and cache is empty', async () => {
  const originalKey = process.env.TMDB_API_KEY;
  process.env.TMDB_API_KEY = 'test-key';
  const originalFetch = global.fetch;
  global.fetch = async () => { throw new Error('Network failure'); };

  const res = await searchMovies('nonexistent');
  assert.equal(res.degraded, true);
  assert.deepEqual(res.results, []);

  global.fetch = originalFetch;
  process.env.TMDB_API_KEY = originalKey;
});

test('getNowPlayingMovies returns results or degraded state safely', async () => {
  const originalKey = process.env.TMDB_API_KEY;
  process.env.TMDB_API_KEY = 'test-key';
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({ results: [{ id: 101, title: 'Now Playing Movie' }] }),
  });

  const res = await getNowPlayingMovies();
  assert.equal(res.degraded, false);
  assert.equal(res.results.length, 1);

  global.fetch = originalFetch;
  process.env.TMDB_API_KEY = originalKey;
});
