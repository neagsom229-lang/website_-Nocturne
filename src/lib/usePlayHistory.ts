import { useEffect, useState } from 'react';

export type PlayHistoryItem = {
  id: string;
  title: string;
  artist?: string;
  kind: 'track' | 'movie' | 'episode';
};

const STORAGE_KEY = 'nocturne_play_history';
const UPDATE_EVENT = 'nocturne:play-history-update';

function normalize(raw: Array<Record<string, unknown>>): PlayHistoryItem[] {
  return raw.slice(0, 3).map((item) => ({
    id: String(item.id ?? ''),
    title: String(item.title ?? ''),
    artist: typeof item.artist === 'string' ? item.artist : undefined,
    kind: item.kind === 'movie' || item.kind === 'episode' ? item.kind : 'track',
  }));
}

function readHistory(): PlayHistoryItem[] {
  try {
    return normalize(JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') as Array<Record<string, unknown>>);
  } catch {
    return [];
  }
}

function toKind(id: string): PlayHistoryItem['kind'] {
  if (id.startsWith('movie-')) return 'movie';
  if (id.startsWith('episode-')) return 'episode';
  return 'track';
}

function commit(next: PlayHistoryItem[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // storage can be unavailable (private mode); history stays best-effort
  }
  window.dispatchEvent(new CustomEvent<PlayHistoryItem[]>(UPDATE_EVENT, { detail: next }));
}

/** Record a play/open anywhere in the app; the sidebar and any other listeners stay in sync. */
export function recordPlay(item: { id: string; title: string; artist?: string }) {
  const entry: PlayHistoryItem = { ...item, kind: toKind(item.id) };
  const next = [entry, ...readHistory().filter((i) => i.id !== item.id)].slice(0, 3);
  commit(next);
}

export function usePlayHistory() {
  const [recentlyPlayed, setRecentlyPlayed] = useState<PlayHistoryItem[]>(readHistory);

  useEffect(() => {
    const sync = (event: Event) => setRecentlyPlayed((event as CustomEvent<PlayHistoryItem[]>).detail);
    window.addEventListener(UPDATE_EVENT, sync);
    return () => window.removeEventListener(UPDATE_EVENT, sync);
  }, []);

  const removeRecent = (id: string) => {
    commit(recentlyPlayed.filter((item) => item.id !== id));
  };

  const clearRecents = () => commit([]);

  return { recentlyPlayed, recordPlay, removeRecent, clearRecents };
}
