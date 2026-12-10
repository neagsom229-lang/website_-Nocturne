import { Icon } from '../Icon';

export type MetaRowProps = {
  year?: string | null;
  runtime?: number | null;
  rating?: number | null;
  voteCount?: number | null;
};

/** Compact, icon-annotated metadata row used on cinema heroes and detail headers. */
export function MetaRow({ year, runtime, rating, voteCount }: MetaRowProps) {
  return (
    <div className="movie-cinema-hero__meta">
      {year ? <span><Icon name="calendar" size={14} /> {year}</span> : null}
      {runtime ? <span><Icon name="clock" size={14} /> {runtime} min</span> : null}
      {rating != null ? (
        <span className="movie-cinema-hero__rating">
          <Icon name="star" size={14} /> {Number(rating).toFixed(1)}
        </span>
      ) : null}
      {voteCount ? <span><Icon name="trend-up" size={14} /> {Number(voteCount).toLocaleString()} votes</span> : null}
    </div>
  );
}
