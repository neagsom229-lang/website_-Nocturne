import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatNightDate, nightKey } from '../src/lib/diaryTime';

const ORIGINAL_TZ = process.env.TZ;

afterEach(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
  vi.useRealTimers();
});

function local(isoLocal: string) {
  // Construct in the process timezone so the test exercises local-time behavior.
  const [date, time] = isoLocal.split('T');
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  return new Date(year, month - 1, day, hour, minute);
}

describe('clock boundary evidence', () => {
  for (const timezone of ['UTC', 'Asia/Phnom_Penh', 'America/Los_Angeles']) {
    it(`uses the previous night at 2:17AM in ${timezone}`, () => {
      process.env.TZ = timezone;
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(local('2026-12-03T02:17'));
      expect(nightKey()).toBe('2026-12-02');
      expect(formatNightDate(nightKey())).toMatch(/December 2/);
    });

    it(`rolls over correctly at 11:59PM / 12:00AM / 4:59AM / 5:01AM in ${timezone}`, () => {
      process.env.TZ = timezone;
      const cases: Array<[string, string]> = [
        ['2026-12-03T23:59', '2026-12-03'],
        ['2026-12-04T00:00', '2026-12-03'],
        ['2026-12-04T04:59', '2026-12-03'],
        ['2026-12-04T05:01', '2026-12-04'],
      ];
      for (const [input, expected] of cases) expect(nightKey(local(input))).toBe(expected);
    });
  }
});
