import { useEffect, useLayoutEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../Icon';
import { useDebouncedValue } from '../../lib/useDebouncedValue';
import { useRecentSearches } from '../../lib/useRecentSearches';
import type { DiscoveryMedia } from '../../types';
import { searchSuggest, type SuggestionItem } from '../../lib/mediaApi';
import { useWorkspacePlayer } from '../../lib/workspaceHooks';
import { QuickActions } from './QuickActions';
import { RecentSearches } from './RecentSearches';
import { CommandPaletteRow } from './CommandPaletteRow';
import { useFocusTrap } from '../../lib/useFocusTrap';
import '../../styles/command-palette.css';
import { apiUrl } from '../../lib/apiBase';

export default function CommandPalette({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { playExternalMedia } = useWorkspacePlayer();
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 200);
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [slowSearch, setSlowSearch] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    if (!loading) { setSlowSearch(false); return; }
    const timer = window.setTimeout(() => setSlowSearch(true), 1200);
    return () => window.clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const { recents, addRecent, removeRecent, clearRecents } = useRecentSearches();
  const inputRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!isOpen) return;
    inputRef.current?.focus();
    setQuery('');
    setSelectedIndex(0);
  }, [isOpen]);

  useEffect(() => {
    const q = debouncedQuery.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    const controller = new AbortController();

    searchSuggest(q, { signal: controller.signal })
      .then((items) => {
        if (!active) return;
        setSuggestions(items);
      })
      .catch((err) => {
        if (active && err?.name !== 'AbortError') setSuggestions([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [debouncedQuery]);

  const groupedSuggestions = useMemo(() => [
    { label: 'Songs', items: suggestions.filter((item) => item.media_type === 'music') },
    { label: 'Stories', items: suggestions.filter((item) => ['podcast', 'audiobook', 'video_podcast'].includes(item.media_type)) },
    { label: 'People', items: suggestions.filter((item) => ['person', 'people'].includes(String(item.media_type))) },
    { label: 'Movies & TV', items: suggestions.filter((item) => item.media_type === 'movie' || item.media_type === 'tv') },
  ].filter((group) => group.items.length > 0), [suggestions]);
  const orderedSuggestions = useMemo(() => groupedSuggestions.flatMap((group) => group.items), [groupedSuggestions]);

  const hasQuery = query.trim().length >= 2;
  const totalItems = hasQuery ? orderedSuggestions.length : recents.length + 4;

  const handleSelect = useCallback(async (type: 'action' | 'recent' | 'suggestion', value: unknown) => {
    if (type === 'action') {
      if (value === 'movies') navigate('/movies');
      else if (value === 'library') navigate('/library');
      else if (value === 'playlists') navigate('/playlists');
      else if (value === 'random') {
        try {
          const res = await fetch(apiUrl('/api/music/random-audius'));
          const data = await res.json();
          const track = data?.track || data;
          if (track?.stream_url || track?.streamUrl) {
            playExternalMedia({
              type: 'audio',
              provider: 'audius',
              externalId: track.id,
              title: track.title,
              artist: track.artist,
              thumbnailUrl: track.thumbnail_url || track.artwork || null,
              streamUrl: track.stream_url || track.streamUrl,
              externalUrl: track.external_url || track.externalUrl || null,
            });
            onClose();
          }
        } catch {}
        return;
      }
    } else if (type === 'recent') {
      const q = value as string;
      addRecent(q);
      navigate(`/search?q=${encodeURIComponent(q)}`);
    } else if (type === 'suggestion') {
      const item = value as DiscoveryMedia;
      addRecent(item.title);
      switch (item.media_type) {
        case 'music':
          playExternalMedia({
            type: 'audio',
            provider: item.source || 'audius',
            externalId: item.id,
            title: item.title,
            artist: item.artist || null,
            thumbnailUrl: item.thumbnail_url,
            streamUrl: item.stream_url || '',
            externalUrl: item.external_url || null,
          });
          break;
        case 'movie':         navigate(`/movies/${encodeURIComponent(item.id)}`); break;
        case 'tv':            navigate(`/tv/${encodeURIComponent(item.id)}`); break;
        case 'podcast':       navigate(`/podcasts/${encodeURIComponent(item.id)}`); break;
        case 'audiobook':     navigate(`/audiobooks/${encodeURIComponent(item.id)}`); break;
        case 'video_podcast': navigate(`/video-podcasts/${encodeURIComponent(item.id)}`); break;
        default:
          navigate(`/search?q=${encodeURIComponent(item.title)}`);
      }
    }
    onClose();
  }, [navigate, addRecent, onClose, playExternalMedia]);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (totalItems > 0 ? (prev + 1) % totalItems : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (totalItems > 0 ? (prev - 1 + totalItems) % totalItems : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!hasQuery) {
        if (selectedIndex < recents.length) {
          handleSelect('recent', recents[selectedIndex]);
        } else {
          const actionIndex = selectedIndex - recents.length;
          const actions = ['movies', 'random', 'library', 'playlists'];
          if (actions[actionIndex]) handleSelect('action', actions[actionIndex]);
        }
      } else {
        if (orderedSuggestions[selectedIndex]) {
          handleSelect('suggestion', orderedSuggestions[selectedIndex]);
        }
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  }

  // Focus trap
  useFocusTrap(modalRef, isOpen, { restore: false, autoFocus: false });

  if (!isOpen) return null;

  return (
    <div className="command-palette-backdrop" onClick={onClose} role="presentation">
      <div
        className="command-palette-modal"
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="command-palette-title"
        onKeyDown={handleKeyDown}
      >
        <div className="command-palette-input-wrapper">
          <Icon name="search" size={18} />
          <input
            id="command-palette-title"
            ref={inputRef}
            type="text"
            aria-label="Search"
            placeholder="Search songs, stories, people…"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelectedIndex(0); }}
          />
          <kbd style={{ fontSize: '10px', padding: '2px 6px', border: '1px solid var(--tp-line)', borderRadius: '6px', color: 'var(--tp-mute)' }}>Esc</kbd>
        </div>
        <div className="command-palette-content" role="listbox">
          {!online ? <p className="command-palette-offline" role="status">You’re offline — recent searches still work.</p> : null}
          <div role="status" aria-live="polite" className="sr-only">
            {hasQuery ? `${orderedSuggestions.length} results for '${query}'` : 'Recent searches and quick actions'}
          </div>
          {hasQuery ? (
            loading ? (
              <div role="status">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="media-skeleton" style={{ height: 44, marginBottom: 8 }} />
                ))}
                {slowSearch ? <p className="t-small t-mute">Still looking — slow connection?</p> : null}
              </div>
            ) : orderedSuggestions.length > 0 ? (
              <div>
                {groupedSuggestions.map((group, groupIndex) => {
                  const start = groupedSuggestions
                    .slice(0, groupIndex)
                    .reduce((total, previous) => total + previous.items.length, 0);
                  return (
                    <div key={group.label}>
                      <div className="command-palette-section-title">{group.label}</div>
                      {group.items.map((item, index) => (
                        <CommandPaletteRow
                          key={`${item.source}-${item.id}`}
                          thumb={item.thumbnail_url}
                          title={item.title}
                          subtitle={`${item.media_type} (${item.source})`}
                          hint="Enter"
                          isSelected={selectedIndex === start + index}
                          onClick={() => handleSelect('suggestion', item)}
                        />
                      ))}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="command-palette-empty">
                <p>No results for &ldquo;{query}&rdquo;. Try a different word.</p>
                <div className="command-palette-empty__ideas">
                  {['quiet', 'night', 'love'].map((idea) => (
                    <button key={idea} type="button" onClick={() => { setQuery(idea); setSelectedIndex(0); }}>{idea}</button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      addRecent(query.trim());
                      navigate(`/search?q=${encodeURIComponent(query.trim())}`);
                      onClose();
                    }}
                  >
                    Search everywhere <Icon name="arrow-right" size={13} />
                  </button>
                </div>
              </div>
            )
          ) : (
            <>
              <RecentSearches
                recents={recents}
                selectedIndex={selectedIndex}
                onSelect={(q) => handleSelect('recent', q)}
                onRemove={removeRecent}
                onClear={clearRecents}
              />
              <QuickActions
                selectedIndex={selectedIndex}
                startIndex={recents.length}
                onSelect={(actionId) => handleSelect('action', actionId)}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
