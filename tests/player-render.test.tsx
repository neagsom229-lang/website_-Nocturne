import { cleanup, render } from '@testing-library/react';
import { useMemo, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { StableContent } from '../src/components/player/StableContent';

let routeRenders = 0;
function RouteBody() {
  routeRenders += 1;
  return <div>route body</div>;
}

function Harness() {
  // Simulates the player's frequent progress state updates in the parent shell.
  const [tick, setTick] = useState(0);
  const stable = useMemo(() => <RouteBody />, []);
  return (
    <div>
      <button type="button" onClick={() => setTick((value) => value + 1)}>tick {tick}</button>
      <StableContent>{stable}</StableContent>
    </div>
  );
}

afterEach(cleanup);

describe('player progress tick isolation', () => {
  it('does not re-render route content when the parent ticks', async () => {
    routeRenders = 0;
    const { getByRole } = render(<Harness />);
    expect(routeRenders).toBe(1);
    for (let i = 0; i < 10; i += 1) getByRole('button', { name: /tick/i }).click();
    expect(routeRenders).toBe(1);
  });
});
