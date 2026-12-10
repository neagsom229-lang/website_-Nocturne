import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { AppShell } from '../../components/AppShell';
import { CoverArt } from '../../components/CoverArt';
import { EmptyState } from '../../components/EmptyState';
import { Icon } from '../../components/Icon';
import { TabBar } from '../../components/TabBar';
import { useToast } from '../../components/Toast';
import { MOOD_FACES } from '../../data/journal';
import type { Mood } from '../../data/types';
import {
  computeNightStats,
  formatMonthLabel,
  formatNightDate,
  formatNightLabel,
  nightKey,
  useDiaryClock,
} from '../../lib/diaryTime';
import {
  createJournalEntry,
  deleteJournalEntry,
  fetchJournalEntries,
  fetchJournalStats,
  updateJournalEntry,
  type JournalStats,
  type SavedJournalEntry,
} from '../../lib/journalApi';
import { searchSuggest, type SuggestionItem } from '../../lib/mediaApi';
import { useOptionalWorkspacePlayer, type ExternalMedia } from '../../lib/workspaceHooks';
import { useOptionalAuth } from '../../auth/AuthContext';

const MOODS: Mood[] = ['tender', 'restless', 'quiet', 'hopeful', 'wrecked'];
const NOTE_LIMIT = 800;
const SCROLL_KEY = 'nocturne.diary.scroll';
const PAGE_SIZE = 5;

const DIARY_TABS = [
  { to: '/diary', label: 'Tonight', icon: 'home' as const, end: true },
  { to: '/diary/stats', label: 'My year', icon: 'dial' as const },
];

type Draft = { mood: Mood; song: string; artist: string; note: string; rating: number };
const EMPTY_DRAFT: Draft = { mood: 'tender', song: '', artist: '', note: '', rating: 5 };

function readDraft(key: string): Draft {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || '{}') as Partial<Draft>;
    return {
      ...EMPTY_DRAFT,
      ...raw,
      mood: MOODS.includes(raw.mood as Mood) ? (raw.mood as Mood) : 'tender',
    };
  } catch {
    return { ...EMPTY_DRAFT };
  }
}

function entryToDraft(entry: SavedJournalEntry): Draft {
  return { mood: entry.mood, song: entry.song, artist: entry.artist, note: entry.note, rating: entry.rating };
}

function DiaryFrame({ children }: { children: ReactNode }) {
  return (
    <AppShell
      nav={<TabBar items={DIARY_TABS} fab={{ to: '/diary#check-in', label: "Write tonight's entry", icon: 'edit' }} />}
    >
      <div className="diary-content">{children}</div>
    </AppShell>
  );
}

function DiaryError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="music-error diary-error" role="alert">
      <span>{message}</span>
      <button type="button" className="btn btn--ghost btn--sm" onClick={onRetry}>Retry</button>
    </div>
  );
}

function MoodPicker({ value, onChange }: { value: Mood; onChange: (mood: Mood) => void }) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);

  function handleKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % MOODS.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index - 1 + MOODS.length) % MOODS.length;
    else return;
    event.preventDefault();
    onChange(MOODS[next]);
    buttons.current[next]?.focus();
  }

  return (
    <fieldset className="diary-mood-field">
      <legend className="t-small">How did tonight feel?</legend>
      <div className="diary-mood-options" role="radiogroup" aria-label="How did tonight feel?">
        {MOODS.map((option, index) => {
          const item = MOOD_FACES[option];
          const selected = value === option;
          return (
            <button
              key={option}
              ref={(element) => { buttons.current[index] = element; }}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`diary-mood-option${selected ? ' is-selected' : ''}`}
              title={item.note}
              onClick={() => onChange(option)}
              onKeyDown={(event) => handleKey(event, index)}
            >
              <span className="diary-mood-option__icon" aria-hidden="true">
                <Icon name={item.icon} size={20} />
                {selected ? <Icon name="check" size={12} className="diary-mood-option__check" /> : null}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function StatsRibbon({ stats }: { stats: JournalStats }) {
  const empty = stats.entries === 0;
  return (
    <section className="diary-stats-ribbon" aria-label="Your listening journal at a glance">
      <div className="diary-stat" title="Consecutive nights with an entry. A night runs 6PM–5AM.">
        <strong className="diary-stat__number">{stats.streakDays}</strong>
        <span className="diary-stat__label">night streak</span>
      </div>
      <span className="diary-stats-ribbon__line" aria-hidden="true" />
      <div className="diary-stat" title="Every small truth you have kept in this diary.">
        <strong className="diary-stat__number">{stats.entries}</strong>
        <span className="diary-stat__label">little entries</span>
      </div>
      <span className="diary-stats-ribbon__line" aria-hidden="true" />
      {empty ? (
        <span className="diary-stats-ribbon__preview" aria-disabled="true" title="Write an entry to unlock your year">
          See your year <Icon name="lock" size={14} />
        </span>
      ) : (
        <Link
          to="/diary/stats"
          className="diary-stats-ribbon__link"
          onClick={() => {
            try { sessionStorage.setItem(SCROLL_KEY, String(document.querySelector<HTMLElement>('.workspace-content')?.scrollTop ?? 0)); } catch { /* best-effort */ }
          }}
        >
          See your year <Icon name="arrow-right" size={14} />
        </Link>
      )}
    </section>
  );
}

function EntriesSkeleton() {
  return (
    <div className="media-skeleton diary-entry-skeleton" role="status" aria-label="Loading diary entries">
      <div className="media-skeleton__art" />
      <div className="media-skeleton__line media-skeleton__line--title" />
      <div className="media-skeleton__line" />
    </div>
  );
}

function EntryCard({
  entry,
  expanded,
  onToggle,
  onPlay,
}: {
  entry: SavedJournalEntry;
  expanded: boolean;
  onToggle: () => void;
  onPlay: () => void;
}) {
  const mood = MOOD_FACES[entry.mood];
  return (
    <article className={`diary-entry${expanded ? ' is-expanded' : ''}`}>
      <button type="button" className="diary-entry__summary" onClick={onToggle} aria-expanded={expanded}>
        <span className="diary-entry__top">
          <span className="diary-mood"><Icon name={mood.icon} size={14} /> {mood.label}</span>
          <time className="t-mono" dateTime={entry.entryDate}>{formatNightDate(entry.entryDate)}</time>
        </span>
        <span className="diary-entry__song">
          <span className="diary-entry__art"><CoverArt seed={entry.photo ?? `${entry.song}-${entry.artist}`} ratio="fill" /></span>
          <span><strong>{entry.song}</strong><small>{entry.artist}</small></span>
          <span className="diary-entry__rating" aria-label={`${entry.rating} out of 5 stars`}>{'✳'.repeat(entry.rating)}</span>
        </span>
        <span className="diary-entry__note-preview">{entry.note || 'No small truth written for this one.'}</span>
      </button>
      {expanded ? (
        <div className="diary-entry__details">
          <p>{entry.note || 'No small truth written for this one.'}</p>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onPlay}>
            <Icon name="play" size={14} /> Play this song
          </button>
        </div>
      ) : null}
    </article>
  );
}

export function DiaryHome() {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const player = useOptionalWorkspacePlayer();
  const now = useDiaryClock();
  const todayKey = useMemo(() => nightKey(now), [now]);
  const auth = useOptionalAuth();
  const draftKey = `nocturne.diary.draft:${auth?.user?.id ?? 'anonymous'}`;

  const [draft, setDraft] = useState<Draft>(() => readDraft(draftKey));
  const loadedDraftKeyRef = useRef(draftKey);
  const [entries, setEntries] = useState<SavedJournalEntry[]>([]);
  const [stats, setStats] = useState<JournalStats | null>(null);
  const [filter, setFilter] = useState<Mood | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMessage, setSavedMessage] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loadingMore, setLoadingMore] = useState(false);
  const [deletedEntry, setDeletedEntry] = useState<SavedJournalEntry | null>(null);
  const [songPickerOpen, setSongPickerOpen] = useState(false);
  const [songQuery, setSongQuery] = useState('');
  const [songResults, setSongResults] = useState<SuggestionItem[]>([]);
  const [searchingSongs, setSearchingSongs] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);

  const currentTrackTitle = player?.externalMedia?.title ?? player?.nowPlaying?.track.title ?? '';
  const currentTrackArtist = player?.externalMedia?.artist ?? player?.nowPlaying?.track.artist ?? '';

  useEffect(() => {
    if (loadedDraftKeyRef.current === draftKey) return;
    loadedDraftKeyRef.current = draftKey;
    setDraft(readDraft(draftKey));
  }, [draftKey]);

  useEffect(() => {
    if (loadedDraftKeyRef.current !== draftKey) return;
    const pristine = !draft.song && !draft.artist && !draft.note;
    try {
      if (pristine) localStorage.removeItem(draftKey);
      else localStorage.setItem(draftKey, JSON.stringify({ mood: draft.mood, song: draft.song, artist: draft.artist, note: draft.note, rating: draft.rating }));
    } catch { /* best-effort */ }
  }, [draft, draftKey]);

  useEffect(() => {
    if (!draft.song && currentTrackTitle) {
      setDraft((current) => ({ ...current, song: currentTrackTitle, artist: currentTrackArtist ?? '' }));
    }
  }, [currentTrackTitle, currentTrackArtist, draft.song]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [loadedEntries, loadedStats] = await Promise.all([fetchJournalEntries(filter), fetchJournalStats()]);
      setEntries(loadedEntries);
      setStats(loadedStats);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load your song diary.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (location.pathname === '/mood') {
      navigate('/diary', { replace: true });
      return;
    }
    if (location.pathname === '/diary') {
      if (location.hash === '#check-in') {
        requestAnimationFrame(() => {
          const el = document.getElementById('check-in');
          if (el) { el.focus(); }
        });
      } else {
        // Remove tabIndex when navigating away from #check-in
        const el = document.getElementById('check-in');
        if (el) { el.tabIndex = -1; }
      }
    }
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (loading) return;
    const saved = sessionStorage.getItem(SCROLL_KEY);
    if (saved == null) return;
    const target = Number(saved);
    const el = document.querySelector<HTMLElement>('.workspace-content');
    if (!el) return;
    const apply = () => {
      if (el.scrollHeight - el.clientHeight >= target) {
        el.scrollTop = target;
        sessionStorage.removeItem(SCROLL_KEY);
        ro.disconnect();
        return true;
      }
      return false;
    };
    const ro = new ResizeObserver(() => { apply(); });
    if (!apply()) {
      ro.observe(el);
      for (const c of Array.from(el.children)) ro.observe(c);
    }
    const stop = window.setTimeout(() => {
      ro.disconnect();
      sessionStorage.removeItem(SCROLL_KEY);
    }, 3000);
    return () => {
      ro.disconnect();
      window.clearTimeout(stop);
    };
  }, [loading]);

  useEffect(() => {
    const query = songQuery.trim();
    if (!songPickerOpen || query.length < 2) {
      setSongResults([]);
      setSearchingSongs(false);
      return;
    }
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearchingSongs(true);
      searchSuggest(query, { signal: controller.signal })
        .then((items) => { if (active) setSongResults(items.filter((item) => item.media_type === 'music').slice(0, 5)); })
        .catch(() => { if (active) setSongResults([]); })
        .finally(() => { if (active) setSearchingSongs(false); });
    }, 220);
    return () => { active = false; window.clearTimeout(timer); controller.abort(); };
  }, [songQuery, songPickerOpen]);

  const tonightEntry = entries.find((entry) => entry.entryDate === todayKey) ?? null;

  const filteredEntries = useMemo(
    () => (filter === 'all' ? entries : entries.filter((entry) => entry.mood === filter)),
    [entries, filter],
  );

  const monthGroups = useMemo(() => {
    const grouped = new Map<string, SavedJournalEntry[]>();
    for (const entry of filteredEntries) {
      const month = entry.entryDate.slice(0, 7);
      grouped.set(month, [...(grouped.get(month) ?? []), entry]);
    }
    return Array.from(grouped.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([month, items]) => ({ key: month, label: formatMonthLabel(`${month}-01`), items }));
  }, [filteredEntries]);

  async function saveEntry(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!draft.song.trim() || !draft.artist.trim()) {
      setError('Add a song and an artist before saving.');
      return;
    }
    const wasEditing = Boolean(editingId);
    const previousEntries = entries;
    const previousStats = stats;
    const draftSnapshot = draft;
    try { localStorage.removeItem(draftKey); } catch { /* best-effort */ }
    const payload = {
      entryDate: todayKey,
      mood: draft.mood,
      song: draft.song.trim(),
      artist: draft.artist.trim(),
      note: draft.note.trim(),
      rating: draft.rating,
    };
    const optimistic: SavedJournalEntry = {
      ...payload,
      id: editingId ?? `j-${todayKey}`,
      date: formatNightDate(todayKey),
    };
    setSaving(true);
    setError('');
    setSavedMessage('');
    setEntries((current) => [optimistic, ...current.filter((entry) => entry.entryDate !== todayKey && entry.id !== editingId)]);
    setStats((current) => current ? { ...current, entries: current.entries + (wasEditing ? 0 : 1) } : current);
    try {
      const saved = wasEditing ? await updateJournalEntry(payload) : await createJournalEntry(payload);
      setEntries((current) => [saved, ...current.filter((entry) => entry.entryDate !== todayKey && entry.id !== saved.id)]);
      setEditingId(null);
      setSavedMessage('It’s here whenever you need it.');
      try { localStorage.removeItem(draftKey); } catch { /* best-effort */ }
      setDraft({ ...EMPTY_DRAFT });
      try { setStats(await fetchJournalStats()); } catch { /* stats refresh is non-blocking */ }
      toast.push(wasEditing ? 'Entry updated' : 'Tonight’s entry saved');
    } catch (saveError) {
      setEntries(previousEntries);
      setStats(previousStats);
      try { localStorage.setItem(draftKey, JSON.stringify({ mood: draftSnapshot.mood, song: draftSnapshot.song, artist: draftSnapshot.artist, note: draftSnapshot.note, rating: draftSnapshot.rating })); } catch { /* best-effort */ }
      const message = saveError instanceof Error ? saveError.message : 'Could not save tonight’s entry.';
      setError(message);
      toast.push(`Could not save: ${message} — try again`);
    } finally {
      setSaving(false);
    }
  }

  function handleFormKeys(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void saveEntry();
    }
  }

  async function deleteEntry(entry: SavedJournalEntry) {
    const previous = entries;
    setEntries((current) => current.filter((item) => item.id !== entry.id));
    setDeletedEntry(entry);
    try {
      await deleteJournalEntry(entry.id);
      setStats(await fetchJournalStats());
      toast.push('Entry removed — you can still undo.');
    } catch (deleteError) {
      setEntries(previous);
      setDeletedEntry(null);
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete that entry.');
    }
  }

  async function undoDelete() {
    if (!deletedEntry) return;
    const entry = deletedEntry;
    try {
      const restored = await createJournalEntry({
        entryDate: entry.entryDate,
        mood: entry.mood,
        song: entry.song,
        artist: entry.artist,
        note: entry.note,
        rating: entry.rating,
      });
      setEntries((current) => [restored, ...current.filter((item) => item.id !== restored.id)]);
      setDeletedEntry(null);
      setStats(await fetchJournalStats());
      toast.push('Entry restored');
    } catch {
      setError('Could not restore that entry. Try again.');
    }
  }

  function editEntry(entry: SavedJournalEntry) {
    setDraft(entryToDraft(entry));
    setEditingId(entry.id);
    requestAnimationFrame(() => {
      document.getElementById('check-in')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      document.querySelector<HTMLInputElement>('#check-in .diary-form input:not([type="range"])')?.focus();
    });
  }

  async function playEntrySong(entry: SavedJournalEntry) {
    if (!player) {
      toast.push('The player is getting ready. Try again in a moment.');
      return;
    }
    try {
      const results = await searchSuggest(`${entry.song} ${entry.artist}`);
      const match = results.find((item) => item.media_type === 'music' && item.stream_url);
      if (!match?.stream_url) {
        toast.push('That song is not available to play right now.');
        return;
      }
      const allowed = ['youtube', 'itunes', 'soundcloud', 'audius', 'deezer', 'librivox'] as const;
      const provider: ExternalMedia['provider'] = allowed.includes(match.source as (typeof allowed)[number])
        ? match.source as ExternalMedia['provider']
        : 'audius';
      player.playExternalMedia({
        type: 'audio',
        provider,
        externalId: match.id,
        title: match.title,
        artist: entry.artist,
        thumbnailUrl: match.thumbnail_url,
        streamUrl: match.stream_url,
        externalUrl: match.external_url ?? null,
      });
      toast.push(`Playing “${match.title}”`);
    } catch {
      toast.push('Could not find that song right now.');
    }
  }

  function showMore() {
    setLoadingMore(true);
    window.setTimeout(() => {
      setVisibleCount((count) => count + PAGE_SIZE);
      setLoadingMore(false);
    }, 250);
  }

  function jumpToCheckIn() {
    document.getElementById('check-in')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <DiaryFrame>
      {!online ? (
        <div className="diary-offline" role="status"><Icon name="wifi-off" size={16} /> You’re offline — drafts stay on this device.</div>
      ) : null}

      <header className="diary-intro">
        <p className="t-eyebrow">Bedroom pop · a place to keep it</p>
        <p className="diary-intro__date">
          <Icon name="calendar" size={14} />
          <time dateTime={todayKey}>{formatNightLabel(now)}</time>
        </p>
        <h1 className="t-h1">Some nights deserve <em>a little record.</em></h1>
        <p className="t-body">No need to make sense of the whole day. Just leave a song and a small truth.</p>
      </header>

      {stats ? <StatsRibbon stats={stats} /> : (
        <div className="media-skeleton diary-stats-skeleton" role="status" aria-label="Loading diary stats">
          <div className="media-skeleton__line media-skeleton__line--title" />
        </div>
      )}

      {error ? <DiaryError message={error} onRetry={() => void load()} /> : null}

      <section className="diary-checkin" id="check-in" aria-labelledby="diary-checkin-heading" tabIndex={-1}>
        <div className="diary-section-head">
          <div>
            <p className="t-eyebrow">A daily check-in</p>
            <h2 className="t-h2" id="diary-checkin-heading">{editingId ? 'Edit tonight’s entry' : 'What stayed with you?'}</h2>
          </div>
          <p className="diary-checkin__date">
            <Icon name="calendar" size={14} />
            <time dateTime={todayKey}>{formatNightLabel(now)}</time>
          </p>
        </div>

        {tonightEntry && !editingId ? (
          <div className="diary-tonight">
            <span className="diary-mood"><Icon name={MOOD_FACES[tonightEntry.mood].icon} size={14} /> {MOOD_FACES[tonightEntry.mood].label}</span>
            <strong className="diary-tonight__song">{tonightEntry.song} <span>· {tonightEntry.artist}</span></strong>
            {tonightEntry.note ? <p>{tonightEntry.note}</p> : null}
            <div className="diary-tonight__actions">
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => editEntry(tonightEntry)}><Icon name="edit" size={14} /> Edit</button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => void deleteEntry(tonightEntry)}><Icon name="trash" size={14} /> Delete</button>
            </div>
            <p className="t-small t-mute">One entry per night. Yours is already here — edit it whenever you like.</p>
          </div>
        ) : (
          <form className="diary-form" onSubmit={(event) => void saveEntry(event)} onKeyDown={handleFormKeys}>
            <MoodPicker value={draft.mood} onChange={(mood) => setDraft((current) => ({ ...current, mood }))} />

            <div className="diary-form__pair">
              <label className="diary-field">
                <span>Song <small>· from what’s playing</small></span>
                <input
                  required
                  maxLength={140}
                  value={draft.song}
                  onChange={(event) => setDraft((current) => ({ ...current, song: event.target.value }))}
                  placeholder="the one on repeat"
                />
              </label>
              <label className="diary-field">
                <span>Artist</span>
                <input
                  required
                  maxLength={140}
                  value={draft.artist}
                  onChange={(event) => setDraft((current) => ({ ...current, artist: event.target.value }))}
                  placeholder="who made it"
                />
              </label>
            </div>

            <div className="diary-song-picker">
              <button type="button" className="btn btn--ghost btn--sm" aria-expanded={songPickerOpen} onClick={() => setSongPickerOpen((open) => !open)}>
                <Icon name="search" size={14} /> {songPickerOpen ? 'Close song search' : 'Change song'}
              </button>
              {songPickerOpen ? (
                <div className="diary-song-picker__panel">
                  <label className="sr-only" htmlFor="diary-song-search">Search for a song</label>
                  <input
                    id="diary-song-search"
                    value={songQuery}
                    onChange={(event) => setSongQuery(event.target.value)}
                    placeholder="Search a song and artist…"
                  />
                  {searchingSongs ? <p className="t-small t-mute" role="status">Looking for songs…</p> : null}
                  {songResults.map((result) => (
                    <button
                      key={`${result.source}-${result.id}`}
                      type="button"
                      className="diary-song-picker__result"
                      onClick={() => {
                        setDraft((current) => ({ ...current, song: result.title, artist: result.subtitle ?? '' }));
                        setSongPickerOpen(false);
                        setSongQuery('');
                      }}
                    >
                      <Icon name="vinyl" size={15} /> {result.title} <small>{result.subtitle ?? result.source}</small>
                    </button>
                  ))}
                  {!searchingSongs && songQuery.trim().length >= 2 && songResults.length === 0 ? (
                    <p className="t-small t-mute">No song found — you can type the title above.</p>
                  ) : null}
                </div>
              ) : null}
            </div>

            <label className="diary-field">
              <span>A note to yourself <small>(optional)</small></span>
              <textarea
                maxLength={NOTE_LIMIT}
                rows={3}
                value={draft.note}
                onChange={(event) => setDraft((current) => ({ ...current, note: event.target.value }))}
                placeholder="Where were you? What do you want to remember?"
              />
            </label>
            <p className="diary-counter" aria-live="polite">{draft.note.length}/{NOTE_LIMIT} characters</p>

            <div className="diary-form__bottom">
              <label className="diary-rating-field">
                <span>How much did it mean?</span>
                <select value={draft.rating} onChange={(event) => setDraft((current) => ({ ...current, rating: Number(event.target.value) }))}>
                  {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{'✳'.repeat(value)} · {value} of 5</option>)}
                </select>
              </label>
              <button className="btn btn--primary" type="submit" disabled={saving || !draft.song.trim() || !draft.artist.trim()}>
                <Icon name={saving ? 'clock' : 'edit'} size={16} />
                {saving ? 'Saving…' : editingId ? 'Update this night' : 'Save this night'}
              </button>
            </div>
            <p className="t-small t-mute diary-form__hint">Tip: press Ctrl+Enter to save · arrow keys move between moods</p>
            {savedMessage ? <p className="diary-saved-message" role="status"><Icon name="check-circle" size={16} /> {savedMessage}</p> : null}
          </form>
        )}

        {deletedEntry ? (
          <div className="diary-undo" role="status">
            Entry removed. <button type="button" onClick={() => void undoDelete()}>Undo</button>
          </div>
        ) : null}
      </section>

      <section className="diary-entries" aria-labelledby="diary-entries-heading">
        <div className="diary-section-head">
          <div><p className="t-eyebrow">Nothing has to be forgotten</p><h2 className="t-h2" id="diary-entries-heading">Your song diary</h2></div>
        </div>
        <div className="diary-filter" role="group" aria-label="Filter entries by mood">
          {(['all', ...MOODS] as const).map((item) => (
            <button
              type="button"
              key={item}
              className={filter === item ? 'is-active' : ''}
              aria-pressed={filter === item}
              onClick={() => { setFilter(item); setVisibleCount(PAGE_SIZE); }}
            >
              {item === 'all' ? 'All' : MOOD_FACES[item].label}
            </button>
          ))}
        </div>
        <div className="diary-entry-list">
          {loading ? <EntriesSkeleton /> : null}
          {loadingMore ? <EntriesSkeleton /> : null}
          {!loading && monthGroups.map((group) => (
            <div className="diary-month" key={group.key}>
              <h3 className="diary-month__label">{group.label}</h3>
              {group.items.slice(0, visibleCount).map((entry) => (
                <EntryCard
                  key={entry.id}
                  entry={entry}
                  expanded={expandedId === entry.id}
                  onToggle={() => setExpandedId((current) => current === entry.id ? null : entry.id)}
                  onPlay={() => void playEntrySong(entry)}
                />
              ))}
            </div>
          ))}
          {!loading && !filteredEntries.length && !error ? (
            <EmptyState
              icon="book"
              title="Your diary is still a blank page."
              body="Save a song and a small truth to begin keeping the nights that matter."
              action={<button type="button" className="btn btn--primary btn--sm" onClick={jumpToCheckIn}><Icon name="edit" size={15} /> Leave tonight’s song</button>}
            />
          ) : null}
          {!loading && filteredEntries.length > visibleCount ? (
            <button type="button" className="btn btn--ghost diary-show-more" disabled={loadingMore} onClick={showMore}>
              {loadingMore ? 'Loading more…' : 'Show more entries'}
            </button>
          ) : null}
        </div>
      </section>

      <aside className="diary-quote">
        <span aria-hidden="true">“</span>
        <p className="t-serif-italic">You’re allowed to keep a record of the things that kept you here.</p>
        <small>From the listening room</small>
      </aside>
    </DiaryFrame>
  );
}

export function DiaryStats() {
  const [stats, setStats] = useState<JournalStats | null>(null);
  const [entries, setEntries] = useState<SavedJournalEntry[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [loadedStats, loadedEntries] = await Promise.all([fetchJournalStats(), fetchJournalEntries('all')]);
      setStats(loadedStats);
      setEntries(loadedEntries);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load your journal stats.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const nights = useMemo(() => {
    const dates = new Set(entries.map((entry) => entry.entryDate));
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() - 52 * 7);
    return Array.from({ length: 53 * 7 }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return { key, active: dates.has(key), future: d > now };
    });
  }, [entries]);

  const nightStats = useMemo(() => computeNightStats(entries.map((entry) => entry.entryDate)), [entries]);
  const topSongs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of entries) {
      const key = `${entry.song} · ${entry.artist}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [entries]);

  return (
    <DiaryFrame>
      <header className="diary-intro">
        <p className="t-eyebrow">Your little listening year</p>
        <h1 className="t-h1">A soft kind <em>of showing up.</em></h1>
        <p className="t-body">Not a score. Just proof that you were here for the songs.</p>
      </header>

      {error ? <DiaryError message={error} onRetry={() => void load()} /> : null}
      {loading ? (
        <div className="media-skeleton diary-entry-skeleton" role="status" aria-label="Loading your year">
          <div className="media-skeleton__line media-skeleton__line--title" />
          <div className="media-skeleton__line" />
        </div>
      ) : null}

      {!loading && stats && stats.entries === 0 ? (
        <EmptyState
          icon="dial"
          title="Your year is still unfolding."
          body="Keep a few song diary entries and this quiet little overview will begin to fill in."
          action={<Link to="/diary" className="btn btn--primary btn--sm">Write an entry</Link>}
        />
      ) : null}

      {!loading && stats && stats.entries > 0 ? (
        <>
          <section className="diary-stats-grid" aria-label="Your year in numbers">
            <article><span>Current night streak</span><strong>{nightStats.currentStreak}</strong><small>consecutive nights</small></article>
            <article><span>Longest streak</span><strong>{nightStats.longestStreak}</strong><small>nights in a row</small></article>
            <article><span>Songs remembered</span><strong>{stats.songs}</strong><small>all the ones that held on</small></article>
            <article><span>Little entries</span><strong>{stats.entries}</strong><small>small truths, kept safe</small></article>
          </section>

          <section className="diary-heatmap" aria-labelledby="diary-heatmap-heading">
            <div className="diary-section-head">
              <div><p className="t-eyebrow">53 weeks of nights</p><h2 className="t-h2" id="diary-heatmap-heading">Your nights, softly lit</h2></div>
            </div>
            <div className="diary-heatmap__grid" role="img" aria-label={`${nights.filter((night) => night.active).length} nights recorded in the last 53 weeks`}>
              {nights.map((night) => (
                <span key={night.key} className={`diary-heatmap__cell${night.active ? ' is-active' : ''}`} title={`${formatNightDate(night.key)}${night.active ? ' · entry saved' : ''}`} />
              ))}
            </div>
            <p className="t-small t-mute">Each square is a night. Amber means you left something behind.</p>
          </section>

          <section className="diary-mood-stats" aria-labelledby="diary-mood-stats-heading">
            <div className="diary-section-head">
              <div><p className="t-eyebrow">A weather report of sorts</p><h2 className="t-h2" id="diary-mood-stats-heading">How it’s been feeling</h2></div>
            </div>
            {stats.moodCounts.map(({ mood, count }) => (
              <div className="diary-mood-stat" key={mood}>
                <span>{MOOD_FACES[mood].label}</span>
                <span className="diary-mood-stat__track"><i style={{ width: `${stats.entries ? (count / stats.entries) * 100 : 0}%` }} /></span>
                <span className="t-mono">{count}</span>
              </div>
            ))}
          </section>

          <section className="diary-mood-stats" aria-labelledby="diary-top-songs-heading">
            <div className="diary-section-head">
              <div><p className="t-eyebrow">On repeat</p><h2 className="t-h2" id="diary-top-songs-heading">Songs you kept returning to</h2></div>
            </div>
            {topSongs.map(([song, count], index) => (
              <div className="diary-top-song" key={song}><span className="t-mono">{String(index + 1).padStart(2, '0')}</span><strong>{song}</strong><span>{count}×</span></div>
            ))}
          </section>

          <Link to="/diary" className="btn btn--ghost diary-stats-back"><Icon name="chevron-left" size={16} /> Back to the diary</Link>
        </>
      ) : null}
    </DiaryFrame>
  );
}
