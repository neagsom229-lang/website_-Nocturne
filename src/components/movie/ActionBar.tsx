import { AddToPlaylistButton } from '../AddToPlaylistButton';
import { Icon } from '../Icon';

type ActionBarProps = {
  hasTrailer: boolean;
  saved: boolean;
  saving: boolean;
  onWatchTrailer: () => void;
  onToggleSave: () => void;
  onShare: () => void;
  ensureMediaSaved?: () => Promise<string>;
};

/**
 * Single, clearly grouped primary/secondary action row for the movie hero:
 * watch trailer (primary), save to my list (secondary toggle), add to playlist,
 * share. Every control carries a tooltip + accessible label.
 */
export function ActionBar({
  hasTrailer,
  saved,
  saving,
  onWatchTrailer,
  onToggleSave,
  onShare,
  ensureMediaSaved,
}: ActionBarProps) {
  return (
    <div className="movie-cinema-hero__actions">
      {hasTrailer ? (
        <button className="btn btn--primary" type="button" onClick={onWatchTrailer}>
          <Icon name="play" size={16} /> Watch trailer
        </button>
      ) : (
        <button className="btn btn--primary" type="button" disabled aria-disabled="true">
          <Icon name="play" size={16} /> Watch trailer
        </button>
      )}
      <button
        className={`btn btn--ghost${saved ? ' is-saved' : ''}`}
        type="button"
        onClick={onToggleSave}
        disabled={saving || saved}
        aria-pressed={saved}
        title={saved ? 'Saved to your list' : 'Save to your list'}
      >
        <Icon name={saved ? 'check' : 'bookmark'} size={16} /> {saved ? 'Saved to My List' : saving ? 'Saving…' : 'Save to My List'}
      </button>
      <AddToPlaylistButton label="Add to playlist" ensureMediaSaved={ensureMediaSaved} />
      <button className="btn btn--ghost movie-icon-action" type="button" onClick={onShare} aria-label="Share movie" title="Share movie">
        <Icon name="share" size={16} /> Share
      </button>
    </div>
  );
}
