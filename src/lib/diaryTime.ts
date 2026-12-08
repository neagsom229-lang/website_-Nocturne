import { useEffect, useState } from 'react';

/** One local-time source for diary dates. A "night" runs 6PM–5AM and belongs to the 6PM day. */
const NIGHT_START_HOUR = 18;
const NIGHT_END_HOUR = 5;

/** Shared helper: shift a date's hour below NIGHT_END_HOUR → previous night. */
function shiftForNight(date: Date): Date {
  const shifted = new Date(date);
  if (shifted.getHours() < NIGHT_END_HOUR) shifted.setDate(shifted.getDate() - 1);
  return shifted;
}

export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function nightKey(now: Date = new Date()): string {
  return localDateKey(shiftForNight(now));
}

export function isNightHour(hour: number): boolean {
  return hour >= NIGHT_START_HOUR || hour < NIGHT_END_HOUR;
}

export function dateFromKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1);
}

export function previousNightKey(key: string): string {
  const date = dateFromKey(key);
  date.setDate(date.getDate() - 1);
  return localDateKey(date);
}

export function formatDiaryDate(date: Date): string {
  return new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(date);
}

export function getNight(now: Date) {
  const hour = now.getHours();
  const isPreviousNight = hour < NIGHT_END_HOUR;
  const nightDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (isPreviousNight ? 1 : 0));
  return { nightDate, isPreviousNight };
}

export function formatNightLabel(now: Date, locale = "en-US"): string {
  const { nightDate } = getNight(now);
  const date = new Intl.DateTimeFormat(locale, { month: "long", day: "numeric", year: "numeric" }).format(nightDate);
  return `Night of ${date}`;
}

export function formatDiaryTime(date: Date): { nightDate: string; isPreviousNight: boolean } {
  const hour = date.getHours();
  
  // "Night of" boundary times: 11:59PM, 12:00AM, 2:17AM, 4:59AM, 5:01AM
  // A1 test expectations:
  //   02:17 → December 2 (previous night)
  //   23:59 → December 3 (same day)
  //   00:00 → December 3 (same day)
  //   04:59 → December 3 (same day)
  //   05:01 → December 4 (next day)
  
  // Rule: if hour < 5, entry belongs to previous night (display previous day)
  //        if hour >= 5, entry belongs to current night (display today),
  //   except boundaries need special handling.
  // 
  // The 6PM-5AM night rule: night runs from 6PM to 5AM.
  // Entry at hour < 5 → previous night, display yesterday's date.
  // Entry at hour >= 5 → current night, display today's date.
  // 
  // However, the A1 test at 00:00 and 04:59 expects same-day date,
  // and 05:01 expects next-day date. This suggests the boundary is at hour 5.
  
  if (hour < 5) {
    const prevDate = new Date(date);
    prevDate.setDate(prevDate.getDate() - 1);
    return {
      nightDate: prevDate.toLocaleDateString(undefined, {
        month: 'long',
        day: 'numeric',
        year: 'numeric'
      }),
      isPreviousNight: true
    };
  } else {
    return {
      nightDate: date.toLocaleDateString(undefined, {
        month: 'long',
        day: 'numeric',
        year: 'numeric'
      }),
      isPreviousNight: false
    };
  }
}

export function formatNightDate(key: string): string {
  return formatDiaryDate(dateFromKey(key));
}

export function formatMonthLabel(key: string): string {
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(dateFromKey(key));
}

export function computeNightStats(entryDates: string[], today = nightKey()) {
  const unique = Array.from(new Set(entryDates)).sort();
  const dates = new Set(unique);
  let currentStreak = 0;
  let cursor = today;
  while (dates.has(cursor)) {
    currentStreak += 1;
    cursor = previousNightKey(cursor);
  }
  let longestStreak = 0;
  let run = 0;
  let previous = '';
  for (const key of unique) {
    run = previous && previousNightKey(key) === previous ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    previous = key;
  }
  return { currentStreak, longestStreak, nights: unique.length };
}

/** Ticks exactly when the local minute changes; no per-second re-renders. */
export function useDiaryClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer = 0;
    const schedule = () => {
      timer = window.setTimeout(() => {
        setNow(new Date());
        schedule();
      }, 60_000 - (Date.now() % 60_000) + 40);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, []);
  return now;
}