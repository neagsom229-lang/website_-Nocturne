import { useEffect, useState } from 'react';

export const NIGHT_END_HOUR = 5;

function pad(value: number) {
  return String(value).padStart(2, '0');
}

export function toLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dateFromKey(key: string): Date {
  return new Date(`${key}T12:00:00`);
}

/** Local-calendar "today"; YYYY-MM-DD. Use this (not toISOString) for UI state. */
export function localDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Night-date key for a moment; entries before NIGHT_END_HOUR belong to the previous night. */
export function nightKey(now = new Date(), endHour = NIGHT_END_HOUR): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (now.getHours() < endHour) d.setDate(d.getDate() - 1);
  return localDateKey(d);
}

export function isNight(date = new Date(), endHour = NIGHT_END_HOUR): boolean {
  const hour = date.getHours();
  return hour >= 18 || hour < endHour;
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
  }
  return {
    nightDate: date.toLocaleDateString(undefined, {
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    }),
    isPreviousNight: false
  };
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
