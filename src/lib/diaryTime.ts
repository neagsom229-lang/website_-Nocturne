import { useEffect, useState } from 'react';

/** One local-time source for diary dates. A "night" runs 6PM–5AM and belongs to the 6PM day. */
const NIGHT_START_HOUR = 18;
const NIGHT_END_HOUR = 5;

export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function nightKey(now: Date = new Date()): string {
  const shifted = new Date(now);
  if (shifted.getHours() < NIGHT_END_HOUR) shifted.setDate(shifted.getDate() - 1);
  return localDateKey(shifted);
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

export function formatDiaryTime(date: Date): string {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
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
