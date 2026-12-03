import { describe, expect, it } from 'vitest';
import {
  computeNightStats,
  formatMonthLabel,
  formatNightDate,
  nightKey,
  previousNightKey,
} from '../src/lib/diaryTime';

describe('diary local night logic', () => {
  it('assigns late-night hours to the 6PM day, including the 5AM rollover', () => {
    expect(nightKey(new Date(2026, 11, 3, 1, 40))).toBe('2026-12-02');
    expect(nightKey(new Date(2026, 11, 3, 4, 59))).toBe('2026-12-02');
    expect(nightKey(new Date(2026, 11, 3, 5, 0))).toBe('2026-12-03');
    expect(nightKey(new Date(2026, 11, 3, 17, 59))).toBe('2026-12-03');
    expect(nightKey(new Date(2026, 11, 3, 18, 0))).toBe('2026-12-03');
  });

  it('walks back across month and year boundaries in local time', () => {
    expect(previousNightKey('2026-01-01')).toBe('2025-12-31');
    expect(previousNightKey('2026-03-01')).toBe('2026-02-28');
  });

  it('computes current and longest streaks from night keys', () => {
    expect(computeNightStats(['2026-11-30', '2026-12-01', '2026-12-02'], '2026-12-02'))
      .toEqual({ currentStreak: 3, longestStreak: 3, nights: 3 });
    expect(computeNightStats(['2026-11-28', '2026-11-29', '2026-12-02'], '2026-12-03'))
      .toEqual({ currentStreak: 0, longestStreak: 2, nights: 3 });
  });

  it('formats dates and months through Intl in the local timezone', () => {
    expect(formatNightDate('2026-12-03')).toMatch(/December 3/);
    expect(formatMonthLabel('2026-12-01')).toBe('December 2026');
  });
});
