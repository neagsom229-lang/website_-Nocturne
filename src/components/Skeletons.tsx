/** Loading states for every list in the pack — rows, rails and detail plates. */

export function SkeletonRow() {
  return (
    <div className="skeleton-stack" aria-hidden="true">
      <span className="skeleton skeleton--thumb" />
      <span className="stack--sm skeleton-stack__lines">
        <span className="skeleton skeleton--line skeleton--w68" />
        <span className="skeleton skeleton--line skeleton--w42 skeleton--h10" />
      </span>
    </div>
  );
}

export function SkeletonList({ rows = 4 }: { rows?: number }) {
  return (
    <div className="list" role="status" aria-label="Loading">
      <span className="sr-only">Loading…</span>
      {Array.from({ length: rows }, (_, index) => (
        <SkeletonRow key={index} />
      ))}
    </div>
  );
}

export function SkeletonRail({ cards = 3 }: { cards?: number }) {
  return (
    <div className="reel" role="status" aria-label="Loading">
      <span className="sr-only">Loading…</span>
      {Array.from({ length: cards }, (_, index) => (
        <div key={index} className="skeleton-rail-card" aria-hidden="true">
          <span className="skeleton skeleton--art" />
          <span className="skeleton skeleton--line skeleton--w72" />
          <span className="skeleton skeleton--line skeleton--w46 skeleton--h10" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonPlate({ lines = 3 }: { lines?: number }) {
  return (
    <div className="plate stack--sm skeleton-plate" role="status" aria-label="Loading">
      {Array.from({ length: lines }, (_, index) => (
        <span
          key={index}
          className="skeleton skeleton--line"
          style={{ width: `${92 - index * 14}%` }}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}
