import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDiaryClock } from '../src/lib/diaryTime';

describe('useDiaryClock / tapes time labels', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('updates once per minute (not per second)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-16T02:17:30Z'));

    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return useDiaryClock();
    });

    const initial = result.current;
    expect(renders).toBe(1);

    // 10 seconds pass - no minute boundary tick expected
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(renders).toBe(1);
    expect(result.current).toBe(initial);

    // advance to next minute boundary (+30s to hit :18:00, plus small buffer)
    act(() => {
      vi.advanceTimersByTime(30_100);
    });
    expect(renders).toBe(2);
    expect(result.current.getTime()).toBeGreaterThan(initial.getTime());
  });

  it('formats a date label with explicit en-US locale', () => {
    const label = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(
      new Date('2026-09-30T12:00:00Z'),
    );
    expect(label).toBe('Wednesday, September 30');
  });
});
