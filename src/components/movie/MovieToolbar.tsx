import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../Icon';
import { Segmented } from '../Segmented';
import { Sheet } from '../Sheet';
import { useDebouncedValue } from '../../lib/useDebouncedValue';
import { searchMovies, type GenreMap, type MovieSummary } from '../../lib/moviesApi';

export type MovieFilters = {
  year: number | null;
  minRating: number | null;
};

export type SortOption = {
  value: string;
  label: string;
};

export const SORT_OPTIONS: SortOption[] = [
  { value: 'popularity.desc', label: 'Most popular' },
  { value: 'vote_average.desc', label: 'Highest rated' },
  { value: 'release_date.desc', label: 'Newest' },
  { value: 'release_date.asc', label: 'Oldest' },
];

export function MovieToolbar({
  query,
  onCommitQuery,
  mediaType,
  onMediaType,
  genres,
  activeGenre,
  onGenre,
  sort,
  onSort,
  filters,
  onFilters,
  recents,
  onAddRecent,
  onRemoveRecent,
  onClearRecents,
}: {
  query: string;
  onCommitQuery: (query: string) => void;
  mediaType: 'movie' | 'tv';
  onMediaType: (type: 'movie' | 'tv') => void;
  genres: GenreMap;
  activeGenre: number | null;
  onGenre: (id: number | null) => void;
  sort: string;
  onSort: (sort: string) => void;
  filters: MovieFilters;
  onFilters: (filters: MovieFilters) => void;
  recents: string[];
  onAddRecent: (query: string) => void;
  onRemoveRecent: (query: string) => void;
  onClearRecents: () => void;
}) {
  const navigate = useNavigate();
  const [input, setInput] = useState(query);
  const [focused, setFocused] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [yearDraft, setYearDraft] = useState(filters.year ? String(filters.year) : '');
  const [ratingDraft, setRatingDraft] = useState(filters.minRating ? String(filters.minRating) : '');
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounced = useDebouncedValue(input.trim(), 280);
  const [suggestions, setSuggestions] = useState<MovieSummary[]>([]);

  useEffect(() => setInput(query), [query]);

  useEffect(() => {
    if (!debounced || debounced.length < 2) {
      setSuggestions([]);
      return;
    }
    let active = true;
    const controller = new AbortController();
    searchMovies(debounced, controller.signal, mediaType)
      .then((results) => { if (active) setSuggestions(results.slice(0, 6)); })
      .catch(() => { if (active) setSuggestions([]); });
    return () => { active = false; controller.abort(); };
  }, [debounced, mediaType]);

  useEffect(() => setActiveSuggestion(-1), [debounced]);

  const genreEntries = useMemo(
    () => Object.entries(genres).map(([id, name]) => ({ id: Number(id), name })),
    [genres],
  );

  const showRecents = focused && !input.trim() && recents.length > 0;
  const showSuggestions = focused && input.trim().length >= 2 && suggestions.length > 0;
  const dropdownOpen = showRecents || showSuggestions;

  function commit(value: string) {
    const next = value.trim();
    if (next) onAddRecent(next);
    onCommitQuery(next);
    setFocused(false);
    inputRef.current?.blur();
  }

  function openTitle(movie: MovieSummary) {
    onAddRecent(movie.title);
    navigate(movie.media_type === 'tv' ? `/tv/${movie.tmdb_id}` : `/movies/${movie.tmdb_id}`);
    setFocused(false);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    const list = showSuggestions ? suggestions : [];
    if (event.key === 'ArrowDown' && list.length) {
      event.preventDefault();
      setActiveSuggestion((i) => Math.min(i + 1, list.length - 1));
    } else if (event.key === 'ArrowUp' && list.length) {
      event.preventDefault();
      setActiveSuggestion((i) => Math.max(i - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const picked = activeSuggestion >= 0 ? list[activeSuggestion] : null;
      if (picked) {
        openTitle(picked);
      } else {
        commit(input);
      }
    } else if (event.key === 'Escape') {
      setFocused(false);
    }
  }

  function applyFilters() {
    const year = yearDraft ? Number(yearDraft) : null;
    const minRating = ratingDraft ? Number(ratingDraft) : null;
    onFilters({
      year: Number.isFinite(year) && year ? year : null,
      minRating: Number.isFinite(minRating) && minRating ? minRating : null,
    });
    setSheetOpen(false);
  }

  const hasFilters = filters.year !== null || filters.minRating !== null;

  return (
    <div className="movie-toolbar">
      <div className="movie-toolbar__row">
        <div className="movie-toolbar__search" role="search">
          <Icon name="search" size={18} />
          <label className="sr-only" htmlFor="movie-toolbar-search">Search movies</label>
          <input
            id="movie-toolbar-search"
            ref={inputRef}
            type="search"
            value={input}
            placeholder="Search titles, people, moods…"
            maxLength={200}
            autoComplete="off"
            onChange={(event) => { setInput(event.target.value); setFocused(true); }}
            onFocus={() => setFocused(true)}
            onBlur={() => window.setTimeout(() => setFocused(false), 120)}
            onKeyDown={onKeyDown}
          />
          {input ? (
            <button type="button" className="iconbtn" aria-label="Clear search" onClick={() => { setInput(''); onCommitQuery(''); }}>
              <Icon name="close" size={16} />
            </button>
          ) : null}

          {dropdownOpen ? (
            <div className="movie-suggest" role="listbox" aria-label="Search suggestions">
              {showRecents ? (
                <>
                  <div className="movie-suggest__head">
                    <span>Recent searches</span>
                    <button type="button" onClick={onClearRecents}>Clear</button>
                  </div>
                  {recents.map((item) => (
                    <div key={item} className="movie-suggest__row">
                      <button type="button" className="movie-suggest__recent" onMouseDown={(e) => e.preventDefault()} onClick={() => commit(item)}>
                        <Icon name="clock" size={14} /> {item}
                      </button>
                      <button type="button" className="movie-suggest__remove" aria-label={`Remove ${item}`} onMouseDown={(e) => e.preventDefault()} onClick={() => onRemoveRecent(item)}>
                        <Icon name="close" size={12} />
                      </button>
                    </div>
                  ))}
                </>
              ) : null}
              {showSuggestions ? suggestions.map((movie, i) => (
                <button
                  key={movie.tmdb_id}
                  type="button"
                  role="option"
                  aria-selected={i === activeSuggestion}
                  className={`movie-suggest__option${i === activeSuggestion ? ' is-active' : ''}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => openTitle(movie)}
                >
                  <span className="movie-suggest__title">{movie.title}</span>
                  <span className="movie-suggest__year">{movie.year ?? ''}</span>
                </button>
              )) : null}
            </div>
          ) : null}
        </div>

        <Segmented
          label="Media type"
          value={mediaType}
          onChange={(value) => onMediaType(value)}
          options={[{ value: 'movie', label: 'Movies' }, { value: 'tv', label: 'TV' }] as const}
        />

        <div className="movie-toolbar__controls">
          <label className="movie-toolbar__sort">
            <span className="sr-only">Sort by</span>
            <Icon name="list" size={16} />
            <select value={sort} onChange={(event) => onSort(event.target.value)}>
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className={`btn btn--ghost btn--sm${hasFilters ? ' is-active' : ''}`}
            onClick={() => setSheetOpen(true)}
          >
            <Icon name="filter" size={15} /> Filters{hasFilters ? ' •' : ''}
          </button>
        </div>
      </div>

      <div className="movie-toolbar__genres" role="group" aria-label="Filter by genre">
        <button
          type="button"
          className={`chip${activeGenre === null ? ' is-active' : ''}`}
          aria-pressed={activeGenre === null}
          onClick={() => onGenre(null)}
        >
          All
        </button>
        {genreEntries.map((genre) => (
          <button
            key={genre.id}
            type="button"
            className={`chip${activeGenre === genre.id ? ' is-active' : ''}`}
            aria-pressed={activeGenre === genre.id}
            onClick={() => onGenre(genre.id)}
          >
            {genre.name}
          </button>
        ))}
      </div>

      <Sheet open={sheetOpen} title="Filters" onClose={() => setSheetOpen(false)}>
        <div className="movie-filters">
          <label className="movie-filters__field">
            <span>Release year</span>
            <input
              type="number"
              inputMode="numeric"
              placeholder="e.g. 2024"
              min={1900}
              max={2100}
              value={yearDraft}
              onChange={(event) => setYearDraft(event.target.value)}
            />
          </label>
          <label className="movie-filters__field">
            <span>Minimum rating: {ratingDraft || '0'}</span>
            <input
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={ratingDraft || '0'}
              onChange={(event) => setRatingDraft(event.target.value)}
            />
          </label>
          <div className="movie-filters__actions">
            <button type="button" className="btn btn--ghost" onClick={() => { setYearDraft(''); setRatingDraft(''); onFilters({ year: null, minRating: null }); setSheetOpen(false); }}>
              Reset
            </button>
            <button type="button" className="btn btn--primary" onClick={applyFilters}>Apply</button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
