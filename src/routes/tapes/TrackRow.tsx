import { useOptimistic, startTransition } from 'react';
import { CoverArt } from '../../components/CoverArt';
import { Icon } from '../../components/Icon';
import { formatClock } from '../../lib/hooks';
import type { Track } from '../../data/types';

type TrackRowProps = {
  track: Track;
  onPlay: () => void | Promise<void>;
  liked: boolean;
  onToggleLike: () => void | Promise<void>;
  active?: boolean;
  playing?: boolean;
};

export function TrackRow({ track, onPlay, liked, onToggleLike, active = false, playing = false }: TrackRowProps) {
  const [optimisticLiked, setOptimisticLiked] = useOptimistic(
    liked,
    (_, update: boolean) => update
  );

  const [optimisticPlaying, setOptimisticPlaying] = useOptimistic(
    playing,
    (_, update: boolean) => update
  );

  const handleToggleLike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    startTransition(async () => {
      setOptimisticLiked(!optimisticLiked);
      await onToggleLike();
    });
  };

  const handlePlay = (e: React.MouseEvent) => {
    e.preventDefault();
    startTransition(async () => {
      setOptimisticPlaying(true);
      await onPlay();
    });
  };

  return (
          <div className={`list-row track-row-item${active ? ' list-row--on track-row-item--active' : ''}`}>
        <button
          type="button"
          className="list-row__main track-row-main"
          onClick={handlePlay}
          aria-label={`Play ${track.title} by ${track.artist}`}
          aria-pressed={active && optimisticPlaying}
        >
          <span className="list-row__art track-row__art">
            <CoverArt seed={track.cover} ratio="fill" />
            {active && optimisticPlaying ? (
              <span className="list-row__eq" aria-hidden="true">
                <i className="track-row__eq-bar" />
                <i className="track-row__eq-bar" />
                <i className="track-row__eq-bar" />
              </span>
            ) : null}
          </span>
          <span className="list-row__body">
            <span className="list-row__title t-clamp-1">{track.title}</span>
            <span className="list-row__meta t-clamp-1">{track.artist}</span>
          </span>
        </button>

        <span className="t-mono t-mute">
          {formatClock(track.seconds)}
        </span>

        <button
          type="button"
          className={`iconbtn track-row-like${optimisticLiked ? ' track-row-like--on' : ''}`}
          onClick={handleToggleLike}
          aria-pressed={optimisticLiked}
          aria-label={optimisticLiked ? `Remove ${track.title} from liked songs` : `Like ${track.title}`}
        >
          <Icon name={optimisticLiked ? 'heart-filled' : 'heart'} size={17} />
        </button>
      </div>
  );
}
