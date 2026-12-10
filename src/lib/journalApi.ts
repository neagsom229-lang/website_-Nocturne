import type { JournalEntry, Mood } from '../data/types';
import { apiUrl, apiCredentials } from './apiBase';

export type SavedJournalEntry = JournalEntry & { entryDate: string };

/** Backend historically stored some dates as full ISO timestamps; diary helpers expect YYYY-MM-DD. */
function normalizeEntryDate(value: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : value;
}

function normalizeEntry<T extends SavedJournalEntry>(entry: T): T {
  return { ...entry, entryDate: normalizeEntryDate(entry.entryDate) };
}

export type JournalStats = {
  entries: number;
  songs: number;
  averageRating: number;
  streakDays: number;
  moodCounts: Array<{ mood: Mood; count: number }>;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(path), {
    credentials: apiCredentials(),
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  const payload: unknown = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    const message =
      typeof payload === 'object' && payload !== null && 'error' in payload && typeof payload.error === 'string'
        ? payload.error
        : `Request failed (${response.status})`;
    throw new Error(message);
  }
  return payload as T;
}

export async function fetchJournalEntries(mood?: Mood | 'all'): Promise<SavedJournalEntry[]> {
  const query = mood && mood !== 'all' ? `?mood=${encodeURIComponent(mood)}` : '';
  const payload = await request<{ entries: SavedJournalEntry[] }>(`/api/journal/entries${query}`);
  return payload.entries.map(normalizeEntry);
}

export async function createJournalEntry(entry: Omit<SavedJournalEntry, 'id' | 'date' | 'entryDate'> & {
  entryDate: string;
}): Promise<SavedJournalEntry> {
  const payload = await request<{ entry: SavedJournalEntry }>('/api/journal/entries', {
    method: 'POST',
    body: JSON.stringify(entry),
  });
  return normalizeEntry(payload.entry);
}

type RawJournalStats = {
  entries?: number;
  songs?: number;
  averageRating?: number;
  streakDays?: number;
  moodCounts?: Array<{ mood?: Mood; count?: number }>;
};

export async function fetchJournalStats(): Promise<JournalStats> {
  const raw = await request<RawJournalStats>('/api/journal/stats');
  return {
    entries: Number(raw?.entries ?? 0),
    songs: Number(raw?.songs ?? 0),
    averageRating: Number(raw?.averageRating ?? 0),
    streakDays: Number(raw?.streakDays ?? 0),
    moodCounts: Array.isArray(raw?.moodCounts)
      ? raw.moodCounts.map((m) => ({ mood: m.mood as Mood, count: Number(m.count ?? 0) }))
      : [],
  };
}

/** POST is an upsert on (user, entryDate), so editing an existing night reuses it. */
export async function updateJournalEntry(entry: Omit<SavedJournalEntry, 'id' | 'date' | 'entryDate'> & {
  entryDate: string;
}): Promise<SavedJournalEntry> {
  return createJournalEntry(entry);
}

export async function deleteJournalEntry(entryId: string): Promise<void> {
  await request<void>(`/api/journal/entries/${encodeURIComponent(entryId)}`, { method: 'DELETE' });
}

