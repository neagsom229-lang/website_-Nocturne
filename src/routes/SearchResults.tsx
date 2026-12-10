import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MediaCard } from '../components/MediaCard';
import { Icon } from '../components/Icon';
import { searchUnified, type UnifiedSearchResultItem } from '../lib/mediaApi';
import type { DiscoveryMedia } from '../types';

const RECENT_KEY = 'nocturne.recent-searches';

function readRecent(): string[] {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]') as string[]; } catch { return []; }
}
function pushRecent(q: string) {
  const v = q.trim();
  if (!v) return;
  const next = [v, ...readRecent().filter((x) => x.toLowerCase() !== v.toLowerCase())].slice(0, 6);
  localStorage.setItem(RECENT_KEY, JSON.stringify(next));
}

export function SearchResultsPage() {
  const [params, setParams] = useSearchParams();
  const [, startTransition] = useTransition();

  const query = params.get('q') ?? '';
  const type = params.get('type') ?? 'all';
  const sort = params.get('sort') ?? 'relevance';
  const selectedYear = params.get('year') ?? '';
  const selectedRating = params.get('rating') ?? '';
  const selectedDuration = params.get('duration') ?? '';

  const [draft, setDraft] = useState(query);
  const debounceRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    return localStorage.getItem('nocturne_search_view') === 'list' ? 'list' : 'grid';
  });
  const [recent, setRecent] = useState<string[]>(readRecent);

  const [results, setResults] = useState<UnifiedSearchResultItem[]>([]);
  const [sources, setSources] = useState<Record<string, { count: number; error: string | null }>>({});
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [offset, setOffset] = useState(0);
  const limit = 20;

  useEffect(() => { setDraft(query); }, [query]);
  useEffect(() => { localStorage.setItem('nocturne_search_view', viewMode); }, [viewMode]);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]); setTotal(0); setSources({}); setError(''); setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError('');
    searchUnified({ q: query, type, sort, limit, offset: 0 })
      .then((res) => {
        if (!active) return;
        setResults(res.results);
        setTotal(res.total);
        setSources(res.sources);
        setOffset(0);
        pushRecent(query);
        setRecent(readRecent());
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Search could not be completed.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [query, type, sort]);

  function commitQuery(nextQuery: string) {
    const next = new URLSearchParams(params);
    const v = nextQuery.trim();
    if (v) next.set('q', v); else next.delete('q');
    startTransition(() => setParams(next));
  }

  function handleDraftChange(value: string) {
    setDraft(value);
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => commitQuery(value), 350);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    commitQuery(draft);
  }

  function loadMore() {
    const nextOffset = offset + limit;
    if (nextOffset >= total || loading) return;
    setLoading(true);
    searchUnified({ q: query, type, sort, limit, offset: nextOffset })
      .then((res) => { setResults((prev) => [...prev, ...res.results]); setOffset(nextOffset); })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load more results.'))
      .finally(() => setLoading(false));
  }

  function setParam(key: string, value: string, defaultValue = '') {
    const next = new URLSearchParams(params);
    if (!value || value === defaultValue) next.delete(key); else next.set(key, value);
    startTransition(() => setParams(next));
  }

  function clearAll() {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    setDraft('');
    startTransition(() => setParams(new URLSearchParams()));
    inputRef.current?.focus();
  }

  const filteredResults = useMemo(() => results.filter((item) => {
    if (selectedYear) { if (item.release_year !== Number(selectedYear)) return false; }
    if (selectedRating) { if (item.rating === null || item.rating < Number(selectedRating)) return false; }
    if (selectedDuration) {
      const secs = item.duration_seconds ?? 0;
      if (selectedDuration === 'short' && secs >= 900) return false;
      if (selectedDuration === 'medium' && (secs < 900 || secs > 3600)) return false;
      if (selectedDuration === 'long' && secs <= 3600) return false;
    }
    return true;
  }), [results, selectedYear, selectedRating, selectedDuration]);

  function toDiscoveryMedia(item: UnifiedSearchResultItem): DiscoveryMedia {
    return {
      id: item.id,
      title: item.title,
      artist: item.media_type === 'music' ? item.subtitle : null,
      channel: item.media_type !== 'music' ? item.subtitle : null,
      thumbnail_url: item.thumbnail_url,
      stream_url: item.stream_url,
      external_url: item.external_url,
      media_type: item.media_type === 'video_podcast' ? 'video' : item.media_type,
      source: item.source as DiscoveryMedia['source'],
      duration_seconds: item.duration_seconds,
      release_year: item.release_year,
      rating: item.rating,
      description: item.description,
    };
  }

  const sourceSummaryEntries = Object.entries(sources).flatMap(([src, info]) => {
    if (info.error) return [`${src.toUpperCase()} unavailable`];
    if (info.count > 0) return [`${info.count} ${src.toUpperCase()}`];
    return [];
  });
  const sourceErrors = Object.entries(sources).filter(([, info]) => info.error);
  const hasActiveFilters = Boolean(selectedYear || selectedRating || selectedDuration || sort !== 'relevance' || type !== 'all');
  const activeFilterCount = [selectedYear, selectedRating, selectedDuration, sort !== 'relevance' ? sort : ''].filter(Boolean).length;

  const quickPicks = ['lofi beats', 'late night podcast', 'indie sci-fi', 'jazz focus', 'true crime'];

  return (
    <section className="workspace-main">
      <div className="search-results-page">
        <header className="search-results__header">
          <div className="search-results__title-row">
            <div className="search-results__intro-copy">
              <p className="t-eyebrow">Find something for this moment</p>
              <h1 className="t-h1 search-results__title">Search</h1>
              <p className="t-body t-mute">Music, podcasts, movies, and video ? all in one place.</p>
            </div>
            {query.trim() ? (
              <p className="search-results__meta t-small t-mute" aria-live="polite">
                {loading && results.length === 0 ? 'Searching...' : `${filteredResults.length}${filteredResults.length !== total ? ` of ${total}` : ''} result${total === 1 ? '' : 's'}${query.trim() ? ` for “${query.trim()}”` : ''}`}
              </p>
            ) : null}
          </div>

          <form className="search-results__input-row" role="search" onSubmit={handleSubmit}>
            <Icon name="search" size={20} />
            <input
              ref={inputRef}
              type="search"
              aria-label="Search across all sources"
              placeholder="Songs, podcasts, movies, video podcasts..."
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
            />
            {draft ? (
              <button type="button" className="search-results__clear" aria-label="Clear search" onClick={clearAll}>
                <Icon name="close" size={16} />
              </button>
            ) : null}
            <button type="submit" className="btn btn--primary btn--sm search-results__submit">Search</button>
          </form>

          <div className="search-results__controls">
            <div className="media-tabs" role="tablist" aria-label="Search type tabs">
              {[
                { key: 'all', label: 'All' },
                { key: 'music', label: 'Music' },
                { key: 'podcast', label: 'Podcasts' },
                { key: 'movie', label: 'Movies' },
                { key: 'video_podcast', label: 'Video' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={type === tab.key}
                  className={`media-tab ${type === tab.key ? 'media-tab--active' : ''}`}
                  onClick={() => setParam('type', tab.key, 'all')}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="search-results__dropdowns">
              <label className="search-results__sort-label">
                <span className="sr-only">Sort results</span>
                <select aria-label="Sort results" value={sort} onChange={(e) => setParam('sort', e.target.value, 'relevance')}>
                  <option value="relevance">Most relevant</option>
                  <option value="recent">Newest</option>
                  <option value="popular">Most popular</option>
                </select>
              </label>
              <div className="search-results__view-toggle" aria-label="View mode">
                <button type="button" aria-label="Grid view" aria-pressed={viewMode === 'grid'} className={viewMode === 'grid' ? 'active' : ''} onClick={() => setViewMode('grid')}>
                  <Icon name="grid" size={16} />
                </button>
                <button type="button" aria-label="List view" aria-pressed={viewMode === 'list'} className={viewMode === 'list' ? 'active' : ''} onClick={() => setViewMode('list')}>
                  <Icon name="list" size={16} />
                </button>
              </div>
            </div>
          </div>

          <div className="search-results__filter-chips">
            <span className="search-results__filter-label t-small t-mute">
              <Icon name="compass" size={14} /> Filters{activeFilterCount ? ` (${activeFilterCount})` : ''}
            </span>
            {(type === 'movie' || type === 'all') ? (
              <>
                <select aria-label="Filter by year" value={selectedYear} onChange={(e) => setParam('year', e.target.value)}>
                  <option value="">Any year</option>
                  {[2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018].map((yr) => (
                    <option key={yr} value={yr}>{yr}</option>
                  ))}
                </select>
                <select aria-label="Filter by minimum rating" value={selectedRating} onChange={(e) => setParam('rating', e.target.value)}>
                  <option value="">Any rating</option>
                  <option value="7">Rating 7+</option>
                  <option value="8">Rating 8+</option>
                </select>
              </>
            ) : null}
            {(type === 'podcast' || type === 'video_podcast' || type === 'all' || type === 'music') ? (
              <select aria-label="Filter by duration" value={selectedDuration} onChange={(e) => setParam('duration', e.target.value)}>
                <option value="">Any length</option>
                <option value="short">Under 15 min</option>
                <option value="medium">15–60 min</option>
                <option value="long">Over 60 min</option>
              </select>
            ) : null}
            {hasActiveFilters ? (
              <button type="button" className="search-results__reset" onClick={() => {
                const next = new URLSearchParams();
                if (query.trim()) next.set('q', query.trim());
                startTransition(() => setParams(next));
              }}>Reset filters</button>
            ) : null}
          </div>
        </header>

        {error ? (
          <div className="search-results__notice" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => commitQuery(query)}>Try again</button>
          </div>
        ) : null}

        {sourceErrors.map(([src]) => (
          <div key={src} className="search-results__notice search-results__notice--muted" role="status">
            <span>{src.toUpperCase()} is taking a break right now. Showing what we could find.</span>
          </div>
        ))}

        {!query.trim() ? (
          <div className="empty-state search-results__empty">
            <Icon name="search" size={48} />
            <h2>Search the whole night</h2>
            <p>One search across music, podcasts, movies, and video. Start with a mood, a title, or a person.</p>
            <div className="search-results__suggestions">
              {quickPicks.map((suggestion) => (
                <button key={suggestion} type="button" className="btn btn--secondary btn--sm" onClick={() => { setDraft(suggestion); commitQuery(suggestion); }}>
                  {suggestion}
                </button>
              ))}
            </div>
            {recent.length > 0 ? (
              <div className="search-results__recent">
                <div className="search-results__recent-head">
                  <span className="t-eyebrow">Recent searches</span>
                  <button type="button" className="search-results__reset" onClick={() => { localStorage.removeItem(RECENT_KEY); setRecent([]); }}>Clear</button>
                </div>
                <div className="search-results__recent-list">
                  {recent.map((item) => (
                    <button key={item} type="button" className="search-results__recent-item" onClick={() => { setDraft(item); commitQuery(item); }}>
                      <Icon name="clock" size={14} /> <span>{item}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="search-results__quick-links">
              <Link to="/trending" className="search-results__quick-link"><Icon name="trend-up" size={16} /> See what’s trending</Link>
              <Link to="/tapes/discover" className="search-results__quick-link"><Icon name="dial" size={16} /> Find a mix for tonight</Link>
            </div>
          </div>
        ) : loading && results.length === 0 ? (
          <div className="search-results__loading" role="status" aria-live="polite">
            <span className="route-loading__spinner" aria-hidden="true" />
            <p>Gathering results from across sources…</p>
          </div>
        ) : filteredResults.length === 0 ? (
          <div className="empty-state">
            <Icon name="search" size={48} />
            <h2>No matches for “{query}”</h2>
            <p>{type === 'video_podcast' ? 'No video podcasts found for this one. Try All, or search for a show name.' : 'Try a different keyword, broaden filters, or pick a suggestion.'}</p>
            <div className="search-results__suggestions">
              {(type !== 'all' ? ['Try all types'] : quickPicks.slice(0, 3)).map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => {
                    if (suggestion === 'Try all types') { setParam('type', 'all', 'all'); return; }
                    setDraft(suggestion); commitQuery(suggestion);
                  }}
                >
                  {suggestion}
                </button>
              ))}
              {hasActiveFilters ? <button type="button" className="btn btn--ghost btn--sm" onClick={() => { const next = new URLSearchParams(); next.set('q', query); startTransition(() => setParams(next)); }}>Clear filters</button> : null}
            </div>
          </div>
        ) : (
          <>
            <div className={`search-results__grid search-results__grid--${viewMode}`}>
              {filteredResults.map((item) => (
                <div key={`${item.source}-${item.id}`} className="search-result-item-wrap">
                  <MediaCard media={toDiscoveryMedia(item)} />
                </div>
              ))}
            </div>

            {results.length < total ? (
              <div className="search-results__load-more">
                <button type="button" className="btn btn--secondary" onClick={loadMore} disabled={loading}>
                  {loading ? 'Loading more…' : `Load more (${total - results.length} left)`}
                </button>
              </div>
            ) : null}
          </>
        )}

        <footer className="search-results__footer">
          {sourceSummaryEntries.length > 0 ? <p>Sources: {sourceSummaryEntries.join(' · ')}.</p> : <p>Unified search across Audius, Deezer, iTunes, TMDB, YouTube, and more.</p>}
        </footer>
      </div>
    </section>
  );
}
