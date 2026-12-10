import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MediaCard } from '../components/MediaCard';
import { Icon } from '../components/Icon';
import { getTrending, type TrendingFeed } from '../lib/discoverApi';
import { fetchMovieDetails } from '../lib/moviesApi';
import { useOptionalWorkspacePlayer } from '../components/WorkspaceShell';
import type { DiscoveryMedia } from '../types';

type TrendTab = 'all' | 'music' | 'podcast' | 'movie';

const empty: TrendingFeed = { movies: [], podcasts: [], music: [] };

function SkeletonGrid() {
  return (
    <div className="search-results__grid search-results__grid--grid" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="media-skeleton">
          <div className="media-skeleton__art skeleton" />
          <div className="media-skeleton__body">
            <div className="media-skeleton__line skeleton" />
            <div className="media-skeleton__line skeleton" style={{ width: '55%' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TrendingPage() {
  const player = useOptionalWorkspacePlayer();
  const [feed, setFeed] = useState<TrendingFeed>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<TrendTab>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setFeed(await getTrending());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load trending right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const items = useMemo(() => {
    const music = feed.music.map((m) => ({ ...m, _k: 'music' as const }));
    const podcasts = feed.podcasts.map((m) => ({ ...m, _k: 'podcast' as const }));
    const movies = feed.movies.map((m) => ({ ...m, _k: 'movie' as const }));
    const all = [...music, ...podcasts, ...movies];
    if (tab === 'all') return all;
    if (tab === 'music') return music;
    if (tab === 'podcast') return podcasts;
    return movies;
  }, [feed, tab]);

  const counts = {
    all: feed.music.length + feed.podcasts.length + feed.movies.length,
    music: feed.music.length,
    podcast: feed.podcasts.length,
    movie: feed.movies.length,
  };

  async function play(media: DiscoveryMedia) {
    if (media.media_type === 'movie') {
      try {
        const details = await fetchMovieDetails(media.id);
        const trailer = details.trailer_url;
        if (trailer) {
          player?.playExternalMedia({
            type: 'video', provider: 'tmdb', mediaType: 'movie',
            externalId: media.id, title: media.title, artist: null,
            thumbnailUrl: media.thumbnail_url, streamUrl: trailer, externalUrl: trailer,
          });
          return;
        }
      } catch { /* fall through to detail page via card link */ }
      window.location.assign(`/movies/${encodeURIComponent(media.id)}`);
      return;
    }
    if (!media.stream_url) return;
    player?.playExternalMedia({
      type: media.media_type === 'podcast' ? 'podcast' : 'audio',
      provider: media.source,
      mediaType: media.media_type === 'video' ? 'video_podcast' : media.media_type,
      externalId: media.id,
      title: media.title,
      artist: media.artist ?? media.channel ?? null,
      thumbnailUrl: media.thumbnail_url,
      streamUrl: media.stream_url,
      externalUrl: media.external_url ?? null,
    });
  }

  return (
    <section className="workspace-main">
      <div className="search-results-page trending-page">
        <header className="search-results__header trending-page__header">
          <div className="trending-page__title-row">
            <div>
              <p className="t-eyebrow">What’s moving tonight</p>
              <h1 className="t-h1">Trending now</h1>
              <p className="t-body t-mute">Fresh picks across music, podcasts, and movies — updated live from your sources.</p>
            </div>
            <div className="trending-page__actions">
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => void load()} disabled={loading}>
                <Icon name='refresh' size={15} /> {loading ? 'Refreshing' : 'Refresh'}
              </button>
              <Link to="/search" className="btn btn--secondary btn--sm"><Icon name="search" size={15} /> Search all</Link>
            </div>
          </div>

          <div className="media-tabs" role="tablist" aria-label="Trending categories">
            {([
              { key: 'all', label: 'All', icon: 'sparkle' },
              { key: 'music', label: 'Music', icon: 'headphones' },
              { key: 'podcast', label: 'Podcasts', icon: 'mic' },
              { key: 'movie', label: 'Movies', icon: 'film' },
            ] as const).map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                className={`media-tab ${tab === t.key ? 'media-tab--active' : ''}`}
                onClick={() => setTab(t.key)}
              >
                <Icon name={t.icon} size={14} /> {t.label}
                <span className="trending-page__tab-count">{counts[t.key]}</span>
              </button>
            ))}
          </div>
        </header>

        {error ? (
          <div className="search-results__notice" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => void load()}>Try again</button>
          </div>
        ) : null}

        {loading && !counts.all ? <SkeletonGrid /> : null}

        {!loading && !error && items.length === 0 ? (
          <div className="empty-state">
            <Icon name="trend-up" size={48} />
            <h2>Nothing trending here yet</h2>
            <p>Check back soon, or jump into search to find something specific.</p>
            <div className="search-results__suggestions">
              <Link className="btn btn--secondary btn--sm" to="/search?type=music">Explore music</Link>
              <Link className="btn btn--secondary btn--sm" to="/search?type=podcast">Find podcasts</Link>
              <Link className="btn btn--secondary btn--sm" to="/movies">Browse movies</Link>
            </div>
          </div>
        ) : null}

        {items.length > 0 ? (
          <>
            <div className="trending-page__meta t-small t-mute">
              Showing {items.length} trending {tab === 'all' ? 'picks' : tab === 'movie' ? 'movies' : tab === 'music' ? 'tracks' : 'episodes'}.
            </div>
            <div className="search-results__grid search-results__grid--grid">
              {items.map((item) => (
                <div key={`${item.source}-${item.media_type}-${item.id}`} className="search-result-item-wrap">
                  <MediaCard media={item} onPlay={(m) => void play(m)} />
                </div>
              ))}
            </div>
          </>
        ) : null}

        <footer className="search-results__footer">
          <p>Trending is powered by TMDB, iTunes, and Audius. Pick anything to play or open details.</p>
        </footer>
      </div>
    </section>
  );
}
