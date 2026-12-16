import type { Page, Route } from '@playwright/test';

const fakeUser = {
  id: 'user-1',
  email: 'listener@example.com',
  displayName: 'Night Listener',
  avatarUrl: null,
  bio: 'testing nocturne',
  isPublic: true,
  emailVerified: true,
};

const mixes = [
  {
    id: 'mix-1',
    title: 'Midnight FM',
    note: 'soft static for late hours',
    cover: 'https://images.unsplash.com/photo-1511379938547-c1f69419868d?w=600&h=600&fit=crop',
    tags: ['ambient', 'late night'],
    tracks: [
      { id: 't1', title: 'Window Rain', artist: 'June Vale', seconds: 214, cover: 'moonlit-sill' },
      { id: 't2', title: 'Tape Hiss', artist: 'June Vale', seconds: 198, cover: 'cassette-desk' },
    ],
  },
  {
    id: 'mix-2',
    title: 'Bedroom Glow',
    note: 'warm songs for the small hours',
    cover: 'https://images.unsplash.com/photo-1516280440614-37939bbacd81?w=600&h=600&fit=crop',
    tags: ['indie', 'warm'],
    tracks: [
      { id: 't3', title: 'Soft Lamp', artist: 'Aster', seconds: 203, cover: 'lamp' },
    ],
  },
];

const nowPlaying = {
  mix: { id: mixes[0].id, title: mixes[0].title, note: mixes[0].note, cover: mixes[0].cover },
  track: mixes[0].tracks[0],
  isPlaying: false,
  progressSeconds: 0,
};

const podcastShows = [
  { id: 'show-1', title: 'Night Static', host: 'Ivy Lorne', blurb: 'quiet talks after dark', art: 'https://images.unsplash.com/photo-1478737270239-2f02b77fc618?w=600&h=600&fit=crop', cadence: 'Weekly', episodeCount: 3 },
  { id: 'show-2', title: 'Small Hours', host: 'Milo Park', blurb: 'soft stories for late listeners', art: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&h=600&fit=crop', cadence: 'Biweekly', episodeCount: 2 },
];

const podcastEpisodes = [
  { id: 'ep-1', showId: 'show-1', title: 'The window stayed open', summary: 'A late call and a song.', seconds: 1800, published: '2026-06-01', season: 1, number: 1, audioUrl: 'https://example.com/ep1.mp3', showTitle: 'Night Static', showHost: 'Ivy Lorne', showArt: podcastShows[0].art, isSaved: false },
  { id: 'ep-2', showId: 'show-1', title: 'Tape hiss', summary: 'A room full of memory.', seconds: 1600, published: '2026-06-08', season: 1, number: 2, audioUrl: 'https://example.com/ep2.mp3', showTitle: 'Night Static', showHost: 'Ivy Lorne', showArt: podcastShows[0].art, isSaved: false },
];

const movie = {
  tmdb_id: 100,
  title: 'After Hours',
  overview: 'A quiet city story.',
  poster_url: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=400&h=600&fit=crop',
  backdrop_url: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=1200&h=675&fit=crop',
  release_date: '2026-01-01',
  year: 2026,
  vote_average: 7.8,
  rating: 7.8,
  genres: ['Drama'],
  genre_details: [{ id: 18, name: 'Drama' }],
  runtime: 102,
  media_type: 'movie',
};

const playlists = [
  { id: 'p1', name: 'Night Drive', description: 'for empty roads', isPublic: false, itemCount: 2, coverUrl: null, ownerDisplayName: fakeUser.displayName, createdAt: '2026-01-01T00:00:00Z' },
];

const diaryEntries = [
  { id: 'd1', entryDate: '2026-06-10', date: 'June 10, 2026', mood: 'calm', song: 'Window Rain', artist: 'June Vale', note: 'quiet night', photo: null, rating: 4 },
];

function json(route: Route, body: unknown, status = 200) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

export async function mockApi(page: Page) {
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();

    // Auth
    if (path === '/api/auth/me') return json(route, { user: fakeUser });
    if (path.startsWith('/api/auth/')) return json(route, { ok: true, user: fakeUser });

    // Music
    if (path === '/api/music/mixes') return json(route, { mixes });
    if (/^\/api\/music\/mixes\/[^/]+$/.test(path)) return json(route, { mix: mixes[0] });
    if (path === '/api/music/now-playing') {
      if (method === 'GET') return json(route, { nowPlaying });
      return json(route, { nowPlaying });
    }
    if (path === '/api/music/swipes') return json(route, { swipes: [] });

    // Podcasts
    if (path === '/api/podcasts/shows') return json(route, { shows: podcastShows });
    if (/^\/api\/podcasts\/shows\/[^/]+$/.test(path)) return json(route, { show: podcastShows[0], episodes: podcastEpisodes });
    if (path === '/api/podcasts/episodes') return json(route, { episodes: podcastEpisodes });
    if (/^\/api\/podcasts\/episodes\/[^/]+$/.test(path)) return json(route, { episode: { ...podcastEpisodes[0], isSaved: false } });
    if (path === '/api/podcasts/listen-later') return json(route, { episodes: [] });
    if (path === '/api/podcasts/now-playing') return json(route, { error: 'Podcast player state not found' }, 404);

    // Movies / discover
    if (path === '/api/movies' || path === '/api/movies/trending') return json(route, { results: [movie], movies: [movie], page: 1, total_pages: 1, total_results: 1 });
    if (/^\/api\/movies\/\d+$/.test(path)) return json(route, { movie: { ...movie, credits: [], videos: [], similar: [movie] } });
    if (path === '/api/discover/trending') return json(route, { movies: [movie], podcasts: [], music: [] });
    if (path === '/api/discover/new-releases') return json(route, { movies: [movie], podcasts: [], music: [] });
    if (path === '/api/discover/for-you') return json(route, { movies: [movie], podcasts: [], music: [] });
    if (path === '/api/discover/public-playlists') return json(route, { playlists: [] });

    // Search / trending
    if (path === '/api/search/unified' || path === '/api/search') return json(route, { movies: [movie], podcasts: [], music: [], results: [] });
    if (path === '/api/search/suggest') return json(route, { suggestions: [] });

    // Playlists / library
    if (path === '/api/playlists') return json(route, { playlists });
    if (/^\/api\/playlists\/[^/]+$/.test(path)) return json(route, { playlist: playlists[0], items: [] });
    if (path === '/api/library') return json(route, { items: [] });
    if (path === '/api/library/save') return json(route, { item: { id: 'lib-1' } }, 201);

    // Social / users
    if (path.startsWith('/api/users/')) return json(route, { user: fakeUser, playlists: [], followers: [], following: [], liked: [] });
    if (path.startsWith('/api/social/')) return json(route, { activities: [], hasMore: false, items: [] });

    // Diary
    if (path.startsWith('/api/journal/entries')) return json(route, { entries: diaryEntries, entry: diaryEntries[0] });
    if (path.startsWith('/api/journal/stats')) return json(route, { entries: 1, songs: 1, averageRating: 4, streakDays: 1, moodCounts: [] });

    // Dating
    if (path.startsWith('/api/dating/')) return json(route, { profiles: [], matches: [], messages: [], profile: null, answers: {}, completed: false });

    // Music search etc
    if (path.startsWith('/api/music/')) return json(route, { items: [], tracks: [], mixes, results: [] });

    // Fallback
    return json(route, {});
  });
}
