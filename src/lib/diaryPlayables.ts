import type { ExternalMedia } from './workspaceHooks';

export type DiaryPlayable = Pick<
  ExternalMedia,
  'type' | 'provider' | 'externalId' | 'title' | 'artist' | 'thumbnailUrl' | 'streamUrl' | 'externalUrl'
>;

const STORAGE_KEY = 'nocturne.diary.playables';

function read(): Record<string, DiaryPlayable> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Record<string, DiaryPlayable>;
  } catch {
    return {};
  }
}

/** Keep the exact playable track alongside the entry on this device. */
export function rememberPlayable(entryId: string, media: DiaryPlayable) {
  try {
    const current = read();
    current[entryId] = media;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // storage can be unavailable; search fallback still works
  }
}

export function getPlayable(entryId: string): DiaryPlayable | null {
  return read()[entryId] ?? null;
}
