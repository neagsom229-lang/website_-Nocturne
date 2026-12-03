import { useState } from 'react';

const OVERVIEW_LIMIT = 320;

type ExpandableTextProps = {
  text: string;
  className?: string;
};

/** Truncating overview text with a "Read more / Show less" affordance. */
export function ExpandableText({ text, className = 'movie-cinema-hero__overview' }: ExpandableTextProps) {
  const [expanded, setExpanded] = useState(false);
  const trimmed = text.trim();
  const long = trimmed.length > OVERVIEW_LIMIT;
  const content = !long || expanded ? trimmed : `${trimmed.slice(0, OVERVIEW_LIMIT).trimEnd()}…`;

  return (
    <>
      <p className={`${className}${expanded && long ? ' is-expanded' : ''}`}>{content || 'No overview is available yet.'}</p>
      {long ? (
        <div className="movie-cinema-hero__overview-actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setExpanded((value) => !value)}>
            {expanded ? 'Show less' : 'Read more'}
          </button>
        </div>
      ) : null}
    </>
  );
}
