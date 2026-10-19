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
    <>
      <style>{`
        .track-row-item {
          transition: transform var(--tp-dur) var(--tp-ease), background var(--tp-dur) var(--tp-ease), box-shadow var(--tp-dur) var(--tp-ease), border-color var(--tp-dur) var(--tp-ease);
        }
        .track-row-item:hover {
          transform: scale(1.01);
          box-shadow: 0 6px 20px color-mix(in srgb, var(--tp-acc) 12%, transparent);
          background: var(--tp-surf-2);
        }
        .track-row-main:focus-visible,
        .track-row-like:focus-visible {
          outline: 2px solid var(--tp-acc);
          outline-offset: 2px;
        }
        .track-row-like:hover {
          transform: scale(1.1);
        }
      `}</style>
      <div
        className={`list-row track-row-item${active ? ' list-row--on' : ''}`}
        style={{
          background: active ? 'color-mix(in srgb, var(--tp-acc) 15%, var(--tp-surf))' : 'var(--tp-surf)',
          borderColor: active ? 'var(--tp-acc)' : 'transparent',
        }}
      >
        <button
          type="button"
          className="list-row__main track-row-main"
          onClick={handlePlay}
          aria-label={`Play ${track.title} by ${track.artist}`}
          aria-pressed={active && optimisticPlaying}
          style={{
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            textAlign: 'left',
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: 0,
            color: 'inherit',
          }}
        >
          <span className="list-row__art" style={{ background: 'var(--tp-grad)' }}>
            <CoverArt seed={track.cover} ratio="fill" />
            {active && optimisticPlaying ? (
              <span className="list-row__eq" aria-hidden="true">
                <i style={{ background: 'var(--tp-acc)' }} />
                <i style={{ background: 'var(--tp-acc)' }} />
                <i style={{ background: 'var(--tp-acc)' }} />
              </span>
            ) : null}
          </span>
          <span className="list-row__body">
            <span className="list-row__title t-clamp-1" style={{ color: 'var(--tp-ink, inherit)' }}>{track.title}</span>
            <span className="list-row__meta t-clamp-1" style={{ color: 'var(--tp-mute)' }}>{track.artist}</span>
          </span>
        </button>

        <span className="t-mono t-mute" style={{ color: 'var(--tp-mute)' }}>
          {formatClock(track.seconds)}
        </span>

        <button
          type="button"
          className="iconbtn track-row-like"
          onClick={handleToggleLike}
          aria-pressed={optimisticLiked}
          aria-label={optimisticLiked ? `Remove ${track.title} from liked songs` : `Like ${track.title}`}
          style={{
            width: 40,
            height: 40,
            borderRadius: '50%',
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            display: 'grid',
            placeItems: 'center',
            color: optimisticLiked ? 'var(--tp-acc)' : 'var(--tp-mute)',
            transition: 'transform var(--tp-dur) var(--tp-ease), color var(--tp-dur) var(--tp-ease)',
          }}
        >
          <Icon name={optimisticLiked ? 'heart-filled' : 'heart'} size={17} />
        </button>
      </div>
    </>
  );
}
