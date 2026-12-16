import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  useOptimistic,
  useTransition,
  type ReactNode,
} from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import type FilePlayerInstance from 'react-player/file';
import type SoundCloudPlayerInstance from 'react-player/soundcloud';
import type YouTubePlayerInstance from 'react-player/youtube';
import type { OnProgressProps } from 'react-player/base';
import { useAuth } from '../auth/AuthContext';
import { usePlayHistory } from '../lib/usePlayHistory';
import { CoverArt } from './CoverArt';
import { AddToPlaylistButton } from './AddToPlaylistButton';
import { SmartImage } from './SmartImage';
import { Icon, type IconName } from './Icon';
import type { Mix, Track } from '../data/types';
import { formatClock } from '../lib/hooks';
import { saveMedia } from '../lib/mediaApi';
import { useCommandPalette } from '../lib/useCommandPalette';
import { useFocusTrap } from '../lib/useFocusTrap';
import { NotificationBell } from './NotificationBell';
import { UserMenu } from './UserMenu';
import { OfflineBanner } from './OfflineBanner';
import { useQueue } from '../lib/useQueue';
import { useSleepTimer } from '../lib/useSleepTimer';
import { usePlaybackModes } from '../lib/usePlaybackModes';
import { IdleRecommendations } from './player/IdleRecommendations';
import { StableContent } from './player/StableContent';
import { QueueButton } from './player/QueueButton';
import { WaveformPlaceholder } from './player/WaveformPlaceholder';
import '../styles/top-bar.css';
import '../styles/player-dock.css';
import {
  fetchMixes,
  fetchNowPlaying,
  updateNowPlaying,
  type NowPlaying,
} from '../lib/musicApi';
import { PlayerContext, useWorkspacePlayer, type ExternalMedia, type WorkspacePlayer } from '../lib/workspaceHooks';

export { useOptionalWorkspacePlayer, useWorkspacePlayer } from '../lib/workspaceHooks';
const YouTubePlayer = lazy(() => import('react-player/youtube'));
const SoundCloudPlayer = lazy(() => import('react-player/soundcloud'));
const FilePlayer = lazy(() => import('react-player/file'));
const CommandPalette = lazy(() => import('./command-palette/CommandPalette'));
const SleepTimer = lazy(() => import('./player/SleepTimer').then((m) => ({ default: m.SleepTimer })));

const DEMO_AUDIO_URL = 'https://discoveryprovider.audius.co/v1/tracks/95wro/stream?app_name=Nocturne';

type NavigationItem = {
  label: string;
  to: string;
  icon: IconName;
  end?: boolean;
  queryTab?: 'mine' | 'discover';
  /** Hash links need their own active check because NavLink ignores the fragment. */
  hash?: string;
};

const NAV_GROUPS: { label: string; items: NavigationItem[] }[] = [
  {
    label: 'Discover',
    items: [
      { label: 'Home', to: '/tapes', icon: 'home', end: true },
      { label: 'Search', to: '/search', icon: 'search' },
      { label: 'Trending', to: '/trending', icon: 'trend-up' },
      { label: 'Movies', to: '/movies', icon: 'play-circle' },
    ],
  },
  {
    label: 'Library',
    items: [
      { label: 'Music Library', to: '/library', icon: 'library' },
      { label: 'Playlists', to: '/playlists', icon: 'list', end: true, queryTab: 'mine' },
      { label: 'Discover Playlists', to: '/playlists?tab=discover', icon: 'compass', end: true, queryTab: 'discover' },
      { label: 'Podcasts', to: '/static/shows', icon: 'mic' },
      { label: 'Watch Later', to: '/static/saved', icon: 'bookmark' },
    ],
  },
  {
    label: 'Personal',
    items: [
      { label: 'Song Diary', to: '/diary', icon: 'edit', end: true },
      { label: 'Listening Stats', to: '/diary/stats', icon: 'gauge' },
      { label: 'Mood Check-in', to: '/diary#check-in', icon: 'sparkle', hash: '#check-in' },
    ],
  },
  {
    label: 'Social',
    items: [
      { label: 'Matches', to: '/lowlight/matches', icon: 'users' },
      { label: 'Chat', to: '/chat', icon: 'message' },
      { label: 'Community Feed', to: '/community', icon: 'users-round' },
    ],
  },
  {
    label: 'System',
    items: [
      { label: 'Settings', to: '/settings', icon: 'settings' },
      { label: 'Appearance', to: '/settings/appearance', icon: 'palette' },
      { label: 'About', to: '/about', icon: 'info' },
    ],
  },
];

function PlayerDock() {
  const { user } = useAuth();
  const {
    nowPlaying,
    externalMedia,
    externalQueue,
    externalQueueIndex,
    externalPlaying,
    ensureExternalMediaSaved,
    buffering,
    progress,
    duration,
    error,
    volume,
    shuffle,
    repeat,
    toggleShuffle,
    cycleRepeat,
    queue,
    removeFromQueue,
    clearQueue,
    timerMode,
    timeLeftMinutes,
    setTimer,
    toggle,
    skip,
    seek,
    persistSeek,
    setVolume,
    playExternalMedia,
    setError,
  } = useWorkspacePlayer();

  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState(0);
  const [playerExpanded, setPlayerExpanded] = useState(false);

  const track = externalMedia ? {
    id: externalMedia.externalId,
    title: externalMedia.title,
    artist: externalMedia.artist ?? externalMedia.provider,
    seconds: duration,
    cover: externalMedia.thumbnailUrl ?? 'moonlit-sill',
  } : nowPlaying?.track;
  const isVideo = externalMedia?.type === 'video' || externalMedia?.mediaType === 'video_podcast';

  const [liked, setLiked] = useState(false);
  const [optimisticLiked, setOptimisticLiked] = useOptimistic(
    liked,
    (_, newLiked: boolean) => newLiked
  );

  const isPlaying = Boolean(externalMedia ? externalPlaying : nowPlaying?.isPlaying);
  const [optimisticPlaying, setOptimisticPlaying] = useOptimistic(
    isPlaying,
    (_, nextPlaying: boolean) => nextPlaying
  );

  const [, startTransition] = useTransition();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        !target || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(target.tagName) ||
        target.isContentEditable || target.closest('[role="dialog"], [role="menu"]')
      ) return;
      if (e.code === 'Space') {
        e.preventDefault();
        startTransition(() => {
          setOptimisticPlaying(!optimisticPlaying);
          void toggle();
        });
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        seek(Math.max(0, progress - 5));
        void persistSeek();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        seek(Math.min(track?.seconds ?? 100, progress + 5));
        void persistSeek();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        if (volume > 0) {
          (window as unknown as Record<string, unknown>).__prevVolume = volume;
          setVolume(0);
        } else {
          setVolume(((window as unknown as Record<string, unknown>).__prevVolume as number) ?? 0.7);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggle, seek, persistSeek, progress, track?.seconds, volume, setVolume, optimisticPlaying, setOptimisticPlaying]);

  return (
    <>
      <style>{`
        .workspace-player .iconbtn:hover,
        .workspace-player .playback-mode-btn:hover,
        .workspace-player__toggle:hover {
          transform: scale(1.05);
          background: var(--tp-surf-2);
        }
        .workspace-player button:focus-visible,
        .workspace-player input[type="range"]:focus-visible {
          outline: 2px solid var(--tp-acc);
          outline-offset: 2px;
        }
        .workspace-player__seek::-webkit-slider-thumb:hover {
          transform: scale(1.2);
        }
      `}</style>
      <footer className={`workspace-player${isVideo ? ' workspace-player--video' : ''}${playerExpanded ? ' workspace-player--expanded' : ''}`} aria-label="Global audio player">
        <button
          type="button"
          className="workspace-player__expand"
          aria-label={playerExpanded ? 'Collapse player' : 'Expand player'}
          aria-expanded={playerExpanded}
          title={playerExpanded ? 'Collapse player' : 'Expand player'}
          onClick={() => setPlayerExpanded((value) => !value)}
        >
          <Icon name={playerExpanded ? 'chevron-down' : 'chevron-up'} size={18} />
        </button>
        <div className="workspace-player__track">
          {track ? (
            <span className="workspace-player__art">
              {externalMedia?.thumbnailUrl
                ? <SmartImage src={externalMedia.thumbnailUrl} alt="" loading="lazy" />
                : <CoverArt seed={track.cover} ratio="square" />}
            </span>
          ) : (
            <span className="workspace-player__art workspace-player__art--empty">
              <Icon name="headphones" size={19} />
            </span>
          )}
          <span className="workspace-player__copy">
            <strong className="workspace-player__title">
              {track?.title ?? 'Nothing playing yet'}
              {!track && <WaveformPlaceholder />}
            </strong>
            <span className="workspace-player__artist">{track?.artist ?? 'Choose something from your listening room'}</span>
          </span>
          {!track && (
            <IdleRecommendations
              isIdle={!track}
              onPlay={(item) => playExternalMedia(item)}
            />
          )}
          {user ? (
            <div className="workspace-player__inline">
              <button
                type="button"
                className={`iconbtn ${optimisticLiked ? 'is-liked' : ''}`}
                aria-label={optimisticLiked ? 'Unlike current track' : 'Like current track'}
                aria-pressed={optimisticLiked}
                disabled={!track}
                onClick={() => {
                  startTransition(() => {
                    setOptimisticLiked(!optimisticLiked);
                    setLiked(!liked);
                  });
                }}
              >
                <Icon name={optimisticLiked ? 'heart-filled' : 'heart'} size={17} />
              </button>
              {externalMedia ? (
                <AddToPlaylistButton
                  mediaLibraryId={externalMedia.id}
                  ensureMediaSaved={ensureExternalMediaSaved}
                  label="Add current media to playlist"
                />
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="workspace-player__controls">
          <button
            type="button"
            className="iconbtn"
            aria-label="Previous track"
            title="Previous track"
            disabled={!track || (Boolean(externalMedia) && (!externalQueue.length || externalQueueIndex <= 0))}
            onClick={() => void skip(-1)}
          >
            <Icon name="skip-back" size={19} />
          </button>
          <button
            type="button"
            className="workspace-player__toggle"
            aria-label={optimisticPlaying ? 'Pause' : 'Play'}
            title={optimisticPlaying ? 'Pause' : 'Play'}
            disabled={!track}
            onClick={() => {
              startTransition(() => {
                setOptimisticPlaying(!optimisticPlaying);
                void toggle();
              });
            }}
          >
            <Icon name={optimisticPlaying ? 'pause' : 'play'} size={18} />
          </button>
          <button
            type="button"
            className="iconbtn"
            aria-label="Next track"
            title="Next track"
            disabled={!track || (Boolean(externalMedia) && externalQueueIndex >= externalQueue.length - 1)}
            onClick={() => void skip(1)}
          >
            <Icon name="skip-forward" size={19} />
          </button>

          <button
            type="button"
            className={`playback-mode-btn ${shuffle ? 'is-active' : ''}`}
            aria-label="Shuffle"
            aria-pressed={shuffle}
            title={shuffle ? 'Shuffle on' : 'Shuffle off'}
            onClick={toggleShuffle}
          >
            <Icon name="shuffle" size={16} />
          </button>

          <button
            type="button"
            className={`playback-mode-btn ${repeat !== 'off' ? 'is-active' : ''}`}
            aria-label={`Repeat: ${repeat}`}
            title={`Repeat: ${repeat}`}
            onClick={cycleRepeat}
          >
            <Icon name="refresh" size={16} />
            {repeat === 'one' && <span className="repeat-one-badge">1</span>}
          </button>

          <div className="workspace-player__seek-wrap">
            <label className="sr-only" htmlFor="workspace-player-progress">Track progress</label>
            <input
              id="workspace-player-progress"
              className="workspace-player__seek"
              type="range"
              min="0"
              max={track?.seconds ?? 1}
              value={track?.seconds ? Math.min(progress, track.seconds) : 0}
              disabled={!track || !track.seconds}
              onChange={(event) => {
                const seconds = Number(event.target.value);
                seek(seconds);
              }}
              onPointerUp={() => void persistSeek()}
              onKeyUp={() => void persistSeek()}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const pct = Math.max(0, Math.min(1, x / rect.width));
                setHoverTime(pct * (track?.seconds ?? 0));
                setTooltipPos(x);
              }}
              onMouseLeave={() => setHoverTime(null)}
            />
            {hoverTime !== null && (
              <div className="workspace-player__seek-tooltip" style={{ left: tooltipPos }}>
                {formatClock(hoverTime)}
              </div>
            )}
          </div>
          <span className="workspace-player__time t-mono">
            {formatClock(progress)} / {track?.seconds && Number.isFinite(track.seconds) && track.seconds > 0 ? formatClock(track.seconds) : '--:--'}
          </span>
        </div>
        <div className="workspace-player__volume">
          <QueueButton
            queue={queue}
            currentIndex={externalQueueIndex >= 0 ? externalQueueIndex : 0}
            onClear={clearQueue}
            onRemove={removeFromQueue}
            onSelectIndex={() => {}}
          />
          <Suspense fallback={null}>
            <SleepTimer
              timerMode={timerMode}
              timeLeftMinutes={timeLeftMinutes}
              setTimer={setTimer}
            />
          </Suspense>
          <Icon name={volume === 0 ? 'volume-off' : 'volume'} size={17} />
          <label className="sr-only" htmlFor="workspace-player-volume">Volume</label>
          <input
            id="workspace-player-volume"
            type="range"
            title="Volume"
            min="0"
            max="1"
            step="0.01"
            value={volume}
            onChange={(event) => setVolume(Number(event.target.value))}
          />
        </div>
        {buffering ? <span className="workspace-player__buffering" role="status"><i /> Loading media…</span> : null}
        {error ? (
          <span className="workspace-player__error" role="alert">
            {error}{' '}
            <button type="button" className="workspace-player__retry" onClick={() => { setError(''); void toggle(); }}>Retry</button>
          </span>
        ) : null}
      </footer>
    </>
  );
}

export function WorkspaceShell({ children }: { children?: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  const movieContext = location.pathname.startsWith('/movies') || location.pathname.startsWith('/tv');

  useEffect(() => {
    const cinema = location.pathname.startsWith('/movies') || location.pathname.startsWith('/tv');
    document.documentElement.dataset.theme = cinema ? 'nocturne-cinema' : 'bedroom-pop';
    return () => {
      document.documentElement.dataset.theme = 'bedroom-pop';
    };
  }, [location.pathname]);

  const audioRef = useRef<FilePlayerInstance>(null);
  const videoRef = useRef<YouTubePlayerInstance>(null);
  const soundcloudRef = useRef<SoundCloudPlayerInstance>(null);
  const videoWindowRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const [externalMedia, setExternalMedia] = useState<ExternalMedia | null>(null);
  const [externalQueue, setExternalQueue] = useState<ExternalMedia[]>([]);
  const [externalQueueIndex, setExternalQueueIndex] = useState(-1);
  const [externalPlaying, setExternalPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [duration, setDuration] = useState(0);
  const [mixes, setMixes] = useState<Mix[]>([]);
  const [nowPlaying, setNowPlaying] = useState<NowPlaying | null>(null);
  const [progress, setProgress] = useState(0);
  const [volume, setVolumeState] = useState(0.72);
  const [error, setError] = useState('');
  const [playerReady, setPlayerReady] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('nocturne.sidebar.collapsed') === 'true');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('nocturne.sidebar.groups') || '{}') as Record<string, boolean>;
    } catch {
      return {};
    }
  });
  useFocusTrap(sidebarRef, mobileMenuOpen);
  const { recentlyPlayed, recordPlay } = usePlayHistory();

  const sidebarBodyRef = useRef<HTMLDivElement>(null);
  const lastUserScrollRef = useRef(0);

  useEffect(() => {
    try { localStorage.setItem('nocturne.sidebar.groups', JSON.stringify(collapsedGroups)); } catch { /* storage may be unavailable */ }
  }, [collapsedGroups]);

  useEffect(() => {
    try { localStorage.setItem('nocturne.sidebar.collapsed', String(collapsed)); } catch { /* storage may be unavailable */ }
  }, [collapsed]);

  useEffect(() => {
    const active = NAV_GROUPS.find((group) => group.items.some((item) =>
      item.hash ? location.pathname === item.to.split('#')[0] : location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
    ));
    if (active) {
      setCollapsedGroups((current) => current[active.label] ? { ...current, [active.label]: false } : current);
    }
  }, [location.pathname]);

  useEffect(() => {
    const now = Date.now();
    if (sidebarBodyRef.current && now - lastUserScrollRef.current > 5000) {
      sidebarBodyRef.current.scrollTop = 0;
    }
  }, [location.pathname, location.search]);

  const { queue, addToQueue, removeFromQueue, clearQueue, reorderQueue } = useQueue(externalQueue);
  const { shuffle, repeat, toggleShuffle, cycleRepeat } = usePlaybackModes();
  const [sleepToast, setSleepToast] = useState('');
  const [routeAnnouncement, setRouteAnnouncement] = useState('');
  const { timerMode, timeLeftMinutes, setTimer } = useSleepTimer(() => {
    if (externalPlaying || nowPlaying?.isPlaying) {
      void toggle();
    }
    setSleepToast('Sleep timer complete. Good night.');
    window.setTimeout(() => setSleepToast(''), 5000);
  });

  useEffect(() => {
    if (!shuffle) {
      setExternalQueue((prev) => [...prev].sort((a: ExternalMedia & { _originalIndex?: number }, b: ExternalMedia & { _originalIndex?: number }) => (a._originalIndex ?? 0) - (b._originalIndex ?? 0)));
    }
  }, [shuffle]);

  const { isOpen: isPaletteOpen, open: openPalette, close: closePalette } = useCommandPalette();
  const [isMac, setIsMac] = useState(true);
  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(
      (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || navigator.platform || ''
    ));
  }, []);

  function toggleGroup(groupLabel: string) {
    setCollapsedGroups((prev) => ({ ...prev, [groupLabel]: !prev[groupLabel] }));
  }

  useEffect(() => {
    let active = true;
    async function loadPlayer() {
      if (!user) {
        setPlayerReady(true);
        return;
      }
      try {
        const [loadedMixes, loadedState] = await Promise.all([fetchMixes(), fetchNowPlaying()]);
        if (!loadedState) {
          // A fresh account can have no saved playback state yet.
          if (active) { setMixes(loadedMixes); setNowPlaying(null); }
          return;
        }
        let safeState = loadedState;
        if (loadedState.isPlaying) {
          const loadedMix = loadedMixes.find((mix) => mix.id === loadedState.mix.id);
          if (!loadedMix) throw new Error('Saved playback references a mix that is no longer available.');
          safeState = await updateNowPlaying(
            loadedMix,
            loadedState.track,
            false,
            loadedState.progressSeconds,
          );
        }
        if (!active) return;
        setMixes(loadedMixes);
        setNowPlaying(safeState);
        setProgress(safeState.progressSeconds);
        progressRef.current = safeState.progressSeconds;
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load the player.');
      } finally {
        if (active) setPlayerReady(true);
      }
    }
    void loadPlayer();
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    const currentTrack = nowPlaying?.track;
    if (!externalMedia && nowPlaying && currentTrack) {
      progressRef.current = nowPlaying.progressSeconds;
      setProgress(nowPlaying.progressSeconds);
      audioRef.current?.seekTo(nowPlaying.progressSeconds, 'seconds');
      recordPlay({ id: currentTrack.id, title: currentTrack.title, artist: currentTrack.artist });
    }
  }, [nowPlaying?.track?.id, playerReady, externalMedia, nowPlaying, recordPlay]);

  const routeChangeRef = useRef(false);
  useEffect(() => {
    const titles: Array<[RegExp, string]> = [
      [/^\/tapes\/?$/, 'Tapes - Nocturne'],
      [/^\/tapes\/discover/, 'Discover Mixes - Nocturne'],
      [/^\/tapes\/now-playing/, 'Now Playing - Nocturne'],
      [/^\/search/, 'Search - Nocturne'],
      [/^\/trending/, 'Trending - Nocturne'],
      [/^\/movies\/.+/, 'Movie - Nocturne'],
      [/^\/movies\/?$/, 'Movies - Nocturne'],
      [/^\/library/, 'My Library - Nocturne'],
      [/^\/playlists\/.+/, 'Playlist - Nocturne'],
      [/^\/playlists/, 'Playlists - Nocturne'],
      [/^\/diary\/stats/, 'My Year - Nocturne'],
      [/^\/diary|^\/mood/, 'Diary - Nocturne'],
      [/^\/settings\/security/, 'Security - Nocturne'],
      [/^\/settings/, 'Settings - Nocturne'],
      [/^\/u\//, 'Profile - Nocturne'],
      [/^\/static\/shows\/.+/, 'Show - Nocturne'],
      [/^\/static\/episode\//, 'Episode - Nocturne'],
      [/^\/static\/player/, 'Player - Nocturne'],
      [/^\/static\/saved/, 'Listen Later - Nocturne'],
      [/^\/static\/shows/, 'Shows - Nocturne'],
      [/^\/static/, 'Podcasts - Nocturne'],
      [/^\/lowlight/, 'Lowlight - Nocturne'],
      [/^\/notifications/, 'Notifications - Nocturne'],
      [/^\//, 'Nocturne'],
    ];
    const nextTitle = (titles.find(([re]) => re.test(location.pathname))?.[1]) ?? 'Nocturne';
    document.title = nextTitle;
    setMobileMenuOpen(false);
    if (routeChangeRef.current) {
      const main = document.getElementById('main-content');
      main?.focus({ preventScroll: true });
      const timer = window.setTimeout(() => {
        setRouteAnnouncement(`Navigated to ${nextTitle.replace(/ - Nocturne$/, '')}`);
      }, 150);
      return () => window.clearTimeout(timer);
    }
    routeChangeRef.current = true;
    return undefined;
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        (document.querySelector('.workspace-topbar__menu') as HTMLElement | null)?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  async function selectTrack(mix: Mix, track: Track) {
    setError('');
    setExternalMedia(null);
    setExternalPlaying(false);
    setDuration(track.seconds);
    audioRef.current?.seekTo(0, 'seconds');
    recordPlay({ id: track.id, title: track.title, artist: track.artist });
    try {
      const updated = await updateNowPlaying(mix, track, false, 0);
      setNowPlaying(updated);
      setProgress(0);
      progressRef.current = 0;
    } catch (playError) {
      setError(playError instanceof Error ? playError.message : 'Could not select that track.');
      throw playError;
    }
  }

  function playExternalMedia(media: ExternalMedia) {
    setError('');
    setBuffering(true);
    setNowPlaying(null);
    setExternalMedia(media);
    setExternalQueue([{ ...media, _originalIndex: 0 }]);
    setExternalQueueIndex(0);
    setProgress(0);
    progressRef.current = 0;
    setDuration(0);
    recordPlay({ id: media.externalId, title: media.title, artist: media.artist || undefined });
    if (media.type === 'video') {
      setExternalPlaying(true);
    } else {
      setExternalPlaying(true);
    }
    setBuffering(true);
  }

  function playExternalQueue(queueList: ExternalMedia[]) {
    if (!queueList.length) return;
    const tagged = queueList.map((item, idx) => ({ ...item, _originalIndex: (item as ExternalMedia & { _originalIndex?: number })._originalIndex ?? idx }));
    setExternalQueue(tagged);
    setExternalQueueIndex(0);
    playExternalMedia(tagged[0]);
  }

  async function ensureExternalMediaSaved() {
    if (!externalMedia) throw new Error('There is no external media playing.');
    if (externalMedia.id) return externalMedia.id;
    if (externalMedia.provider === 'soundcloud') {
      throw new Error('SoundCloud media cannot be added to playlists yet.');
    }
    const result = await saveMedia({
      type: externalMedia.type,
      provider: externalMedia.provider,
      externalId: externalMedia.externalId,
      title: externalMedia.title,
      artist: externalMedia.artist,
      thumbnailUrl: externalMedia.thumbnailUrl,
      streamUrl: externalMedia.streamUrl,
      externalUrl: externalMedia.externalUrl,
      mediaType: externalMedia.mediaType,
    });
    if (!result.item.id) throw new Error('The item was saved, but its library ID was not returned.');
    setExternalMedia((current) => current ? { ...current, id: result.item.id } : current);
    return result.item.id;
  }

  async function persistPlayback(mix: Mix, track: Track, playing: boolean, seconds: number) {
    const updated = await updateNowPlaying(mix, track, playing, Math.floor(seconds));
    setNowPlaying(updated);
    setProgress(seconds);
    progressRef.current = Math.floor(seconds);
  }

  async function toggle() {
    if (externalMedia) {
      setError('');
      if (externalMedia.type === 'video' || externalMedia.provider === 'soundcloud') {
        setExternalPlaying(!externalPlaying);
      } else if (!audioRef.current) {
        setError('Audio playback is not available.');
      } else if (externalPlaying) {
        setExternalPlaying(false);
      } else {
        setExternalPlaying(true);
      }
      return;
    }
    if (!nowPlaying?.mix || !nowPlaying.track) return;
    const mix = mixes.find((item) => item.id === nowPlaying.mix!.id);
    if (!mix) {
      setError('The current mix is no longer available.');
      return;
    }
    setError('');
    if (nowPlaying.isPlaying) {
      try {
        await persistPlayback(mix, nowPlaying.track!, false, progressRef.current);
      } catch (playError) {
        setError(playError instanceof Error ? playError.message : 'Could not pause playback.');
      }
      return;
    }
    try {
      await persistPlayback(mix, nowPlaying.track!, true, progressRef.current);
    } catch (playError) {
      setError(playError instanceof Error ? playError.message : 'Audio playback could not start.');
    }
  }

  async function skip(direction: -1 | 1) {
    if (externalMedia) {
      let nextIndex = externalQueueIndex + direction;
      if (shuffle && direction === 1 && externalQueue.length > 1) {
        const unplayed = externalQueue
          .map((_, i) => i)
          .filter((i) => i > externalQueueIndex);
        if (unplayed.length > 0) {
          nextIndex = unplayed[Math.floor(Math.random() * unplayed.length)]!;
        } else {
          nextIndex = Math.floor(Math.random() * externalQueue.length);
        }
      }
      const nextMedia = externalQueue[nextIndex];
      if (!nextMedia) {
        if (repeat === 'all' && externalQueue.length > 0) {
          nextIndex = shuffle ? Math.floor(Math.random() * externalQueue.length) : 0;
          const firstMedia = externalQueue[nextIndex];
          setExternalQueueIndex(nextIndex);
          setExternalMedia(firstMedia);
          setExternalPlaying(true);
          setProgress(0);
          progressRef.current = 0;
          setDuration(0);
          setBuffering(true);
          return;
        }
        setExternalPlaying(false);
        return;
      }
      setExternalQueueIndex(nextIndex);
      setExternalMedia(nextMedia);
      setExternalPlaying(true);
      setProgress(0);
      progressRef.current = 0;
      setDuration(0);
      setBuffering(true);
      recordPlay({ id: nextMedia.externalId, title: nextMedia.title, artist: nextMedia.artist || undefined });
      return;
    }
    if (!nowPlaying?.track || mixes.length === 0) return;
    const queueList = mixes.flatMap((mix) => mix.tracks.map((track) => ({ mix, track })));
    const currentIndex = queueList.findIndex(({ track }) => track.id === nowPlaying.track!.id);
    if (currentIndex < 0 || queueList.length === 0) return;
    let nextIndex = (currentIndex + direction + queueList.length) % queueList.length;
    if (shuffle && direction === 1 && queueList.length > 1) {
      nextIndex = Math.floor(Math.random() * queueList.length);
    }
    const next = queueList[nextIndex];
    if (!next) return;
    const wasPlaying = nowPlaying.isPlaying;
    try {
      await selectTrack(next.mix, next.track);
    } catch {
      return;
    }
    if (wasPlaying) {
      try {
        await persistPlayback(next.mix, next.track, true, 0);
      } catch (playError) {
        setError(playError instanceof Error ? playError.message : 'Audio playback could not start.');
      }
    }
  }

  function seek(seconds: number) {
    progressRef.current = seconds;
    setProgress(seconds);
    if (externalMedia?.provider === 'soundcloud' && soundcloudRef.current) {
      soundcloudRef.current.seekTo(seconds, 'seconds');
    } else if (externalMedia?.mediaType === 'video_podcast' && audioRef.current) {
      audioRef.current.seekTo(seconds, 'seconds');
    } else if (externalMedia?.type === 'video' && videoRef.current) {
      videoRef.current.seekTo(seconds, 'seconds');
    } else if (audioRef.current) {
      audioRef.current.seekTo(seconds, 'seconds');
    }
  }

  async function togglePictureInPicture() {
    if (!document.pictureInPictureEnabled) return;
    const playerInst = audioRef.current?.getInternalPlayer();
    if (!(playerInst instanceof HTMLVideoElement) || !playerInst.requestPictureInPicture) {
      setError('Picture-in-Picture is not available for this video.');
      return;
    }
    try {
      if (document.pictureInPictureElement === playerInst) await document.exitPictureInPicture();
      else await playerInst.requestPictureInPicture();
    } catch (pipError) {
      setError(pipError instanceof Error ? pipError.message : 'Could not open Picture-in-Picture.');
    }
  }

  async function enterVideoFullscreen() {
    if (!videoWindowRef.current?.requestFullscreen) return;
    try {
      await videoWindowRef.current.requestFullscreen();
    } catch (fullscreenError) {
      setError(fullscreenError instanceof Error ? fullscreenError.message : 'Could not open fullscreen video.');
    }
  }

  async function persistSeek() {
    if (!nowPlaying?.mix || !nowPlaying.track) return;
    const mix = mixes.find((item) => item.id === nowPlaying.mix!.id);
    if (!mix) return;
    try {
      await persistPlayback(mix, nowPlaying.track!, nowPlaying.isPlaying, progressRef.current);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save playback progress.');
    }
  }

  function updateProgress(seconds: number) {
    if (!Number.isFinite(seconds)) return;
    progressRef.current = Math.floor(seconds);
    setProgress(seconds);
    setBuffering(false);
  }

  const player: WorkspacePlayer = {
    mixes,
    nowPlaying,
    externalMedia,
    externalQueue,
    externalQueueIndex,
    externalPlaying,
    buffering,
    progress,
    duration,
    error,
    volume,
    shuffle,
    repeat,
    toggleShuffle,
    cycleRepeat,
    queue,
    addToQueue,
    removeFromQueue,
    clearQueue,
    reorderQueue,
    timerMode,
    timeLeftMinutes,
    setTimer,
    setDuration,
    setExternalPlaying,
    setError,
    updateProgress,
    selectTrack,
    playExternalMedia,
    playExternalQueue,
    ensureExternalMediaSaved,
    toggle,
    skip,
    seek,
    persistSeek,
    setVolume: setVolumeState,
  };

  return (
    <PlayerContext.Provider value={player}>
      <OfflineBanner />
      <div className={`workspace${collapsed ? ' workspace--collapsed' : ''}${mobileMenuOpen ? ' workspace--menu-open' : ''}${user ? '' : ' workspace--anonymous'}`}>
        {user ? <aside ref={sidebarRef} className="workspace-sidebar" aria-label="Main navigation">
          <div className="workspace-sidebar__brand">
            <Link to="/tapes" className="workspace-brand">
              <span className="workspace-brand__mark"><Icon name="vinyl" size={18} /></span>
              <span className="workspace-brand__text">NOCTURNE</span>
            </Link>
            <button
              type="button"
              className="workspace-sidebar__collapse"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              onClick={() => setCollapsed((value) => !value)}
            >
              <Icon name={collapsed ? 'chevron-right' : 'chevron-left'} size={18} />
            </button>
            <button
              type="button"
              className="workspace-sidebar__close"
              aria-label="Close navigation"
              onClick={() => { setMobileMenuOpen(false); (document.querySelector('.workspace-topbar__menu') as HTMLElement | null)?.focus(); }}
            >
              <Icon name="close" size={19} />
            </button>
          </div>
          <div className="workspace-sidebar__body">
            {NAV_GROUPS.filter((group) => group.items.length > 0).map((group, groupIdx) => {
              const isGroupCollapsed = Boolean(collapsedGroups[group.label]);
              return (
                <div key={group.label}>
                  <section className="workspace-nav-group" aria-label={group.label}>
                    <button
                      type="button"
                      className="workspace-sidebar__eyebrow-btn"
                      aria-expanded={!isGroupCollapsed}
                      onClick={() => toggleGroup(group.label)}
                    >
                      <span className="workspace-sidebar__eyebrow">{group.label}</span>
                      <span className={`workspace-sidebar__eyebrow-chevron${isGroupCollapsed ? ' is-collapsed' : ''}`}>
                        <Icon name="chevron-down" size={14} />
                      </span>
                    </button>
                    {!isGroupCollapsed && (
                      <nav>
                        {group.items.map((item) => (
                          <NavLink
                            key={item.label}
                            to={item.to}
                            end={item.end}
                            title={collapsed ? item.label : undefined}
                            aria-label={collapsed ? item.label : undefined}
                            onClick={() => { if (item.hash) setMobileMenuOpen(false); }}
                            className={({ isActive }) => {
                              const active = item.hash
                                ? isActive && location.hash === item.hash
                                : item.queryTab
                                  ? isActive && (new URLSearchParams(location.search).get('tab') ?? 'mine') === item.queryTab
                                  : item.label === 'Song Diary'
                                    ? isActive && location.hash !== '#check-in'
                                    : isActive;
                              return `workspace-nav-link${active ? ' is-active' : ''}`;
                            }}
                          >
                            <Icon name={item.icon} size={18} />
                            <span>{item.label}</span>
                          </NavLink>
                        ))}
                      </nav>
                    )}
                  </section>
                  {groupIdx === 0 && recentlyPlayed.length > 0 && !isGroupCollapsed && (
                    <section className="workspace-nav-group workspace-recent-group" aria-label="Recently played">
                      <p className="workspace-sidebar__eyebrow workspace-recent-group__label">Recently played</p>
                      <nav className="workspace-recent-list">
                        {recentlyPlayed.slice(0, 3).map((item) => (
                          <div key={item.id} className="workspace-nav-link workspace-recent-item">
                            <Icon name={item.kind === 'movie' ? 'film' : item.kind === 'episode' ? 'mic' : 'headphones'} size={14} />
                            <span className="workspace-recent-item__title">{item.title}</span>
                          </div>
                        ))}
                      </nav>
                    </section>
                  )}
                </div>
              );
            })}
          </div>
          <div className="workspace-sidebar__footer">
            <span className="dot dot--live" aria-hidden="true" />
            <span className="workspace-sidebar__footer-label">A quiet place for the night</span>
          </div>
        </aside> : null}

        {user && mobileMenuOpen ? (
          <button
            className="workspace-backdrop"
            type="button"
            aria-label="Close navigation"
            onClick={() => { setMobileMenuOpen(false); (document.querySelector('.workspace-topbar__menu') as HTMLElement | null)?.focus(); }}
          />
        ) : null}

        <div className="workspace-main">
          <a className="skip-link" href="#main-content">Skip to content</a>
          {user ? <header className="workspace-topbar">
            <button
              type="button"
              className="workspace-topbar__menu"
              aria-label="Open navigation"
              title="Open navigation"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
            >
              <Icon name="menu" size={21} />
            </button>
            <div className="workspace-search-container">
              <button
                type="button"
                className="workspace-search"
                onClick={() => openPalette()}
                aria-label={movieContext ? 'Search movies, TV, people (Ctrl+K)' : 'Search songs, stories, people (Ctrl+K)'}
                title="Search (Ctrl+K)"
              >
                <Icon name="search" size={19} />
                <span className="workspace-search__placeholder" aria-hidden="true">{movieContext ? 'Search movies, TV, people…' : 'Search songs, stories, people…'}</span>
                <kbd>{isMac ? '⌘K' : 'Ctrl+K'}</kbd>
              </button>
            </div>
            <NotificationBell />
            <UserMenu />
          </header> : null}

          <main id="main-content" className="workspace-content route-outlet" key={location.pathname} tabIndex={-1}>
            <StableContent>{children ?? <Outlet />}</StableContent>
          </main>
        </div>

        <Suspense fallback={null}>
          <CommandPalette isOpen={isPaletteOpen} onClose={closePalette} />
        </Suspense>

        {externalMedia?.type === 'video' || externalMedia?.provider === 'soundcloud' ? (
          <div
            className={`workspace-video-window${externalMedia.mediaType === 'video_podcast' ? ' workspace-video-window--podcast' : ''}`}
            aria-label={`Video player: ${externalMedia.title}`}
            ref={videoWindowRef}
          >
            <Suspense fallback={<span className="workspace-video-loading" role="status">Opening the video player…</span>}>
              {externalMedia.mediaType === 'video_podcast' && externalPlaying ? (
                <FilePlayer
                  key={externalMedia.externalId}
                  ref={audioRef}
                  url={externalMedia.streamUrl}
                  playing={externalPlaying}
                  controls
                  playsinline
                  volume={volume}
                  width="100%"
                  height="100%"
                  progressInterval={500}
                  onProgress={(state: OnProgressProps) => updateProgress(state.playedSeconds)}
                  onDuration={setDuration}
                  onBuffer={() => setBuffering(true)}
                  onBufferEnd={() => setBuffering(false)}
                  onReady={() => setBuffering(false)}
                  onEnded={() => {
                    if (repeat === 'one') {
                      seek(0);
                      setExternalPlaying(true);
                    } else if (externalQueueIndex < externalQueue.length - 1) {
                      let nextIdx = externalQueueIndex + 1;
                      if (shuffle) {
                        const unplayed = externalQueue
                          .map((_, i) => i)
                          .filter((i) => i > externalQueueIndex);
                        if (unplayed.length > 0) {
                          nextIdx = unplayed[Math.floor(Math.random() * unplayed.length)]!;
                        }
                      }
                      setExternalQueueIndex(nextIdx);
                      setExternalMedia(externalQueue[nextIdx]);
                      setExternalPlaying(true);
                    } else if (repeat === 'all' && externalQueue.length > 0) {
                      const nextIdx = shuffle ? Math.floor(Math.random() * externalQueue.length) : 0;
                      setExternalQueueIndex(nextIdx);
                      setExternalMedia(externalQueue[nextIdx]);
                      setExternalPlaying(true);
                    } else {
                      setExternalPlaying(false);
                    }
                  }}
                  onError={() => {
                    setBuffering(false);
                    setError('This video podcast episode could not be played.');
                  }}
                  config={{ file: { forceVideo: true, forceDisableHls: true } }}
                />
              ) : externalMedia.provider === 'soundcloud' ? (
                <SoundCloudPlayer
                  key={externalMedia.externalId}
                  ref={soundcloudRef}
                  url={externalMedia.externalUrl ?? externalMedia.streamUrl}
                  playing={externalPlaying}
                  controls
                  volume={volume}
                  width="100%"
                  height="100%"
                  onProgress={(state: OnProgressProps) => updateProgress(state.playedSeconds)}
                  onDuration={setDuration}
                  onBuffer={() => setBuffering(true)}
                  onBufferEnd={() => setBuffering(false)}
                  onReady={() => setBuffering(false)}
                  onEnded={() => {
                    if (repeat === 'one') {
                      seek(0);
                      setExternalPlaying(true);
                    } else if (externalQueueIndex < externalQueue.length - 1) {
                      let nextIdx = externalQueueIndex + 1;
                      if (shuffle) {
                        const unplayed = externalQueue
                          .map((_, i) => i)
                          .filter((i) => i > externalQueueIndex);
                        if (unplayed.length > 0) {
                          nextIdx = unplayed[Math.floor(Math.random() * unplayed.length)]!;
                        }
                      }
                      setExternalQueueIndex(nextIdx);
                      setExternalMedia(externalQueue[nextIdx]);
                      setExternalPlaying(true);
                    } else if (repeat === 'all' && externalQueue.length > 0) {
                      const nextIdx = shuffle ? Math.floor(Math.random() * externalQueue.length) : 0;
                      setExternalQueueIndex(nextIdx);
                      setExternalMedia(externalQueue[nextIdx]);
                      setExternalPlaying(true);
                    } else {
                      setExternalPlaying(false);
                    }
                  }}
                  onError={() => {
                    setBuffering(false);
                    setError('This SoundCloud item could not be played.');
                  }}
                />
              ) : (
                <YouTubePlayer
                  key={externalMedia.externalId}
                  ref={videoRef}
                  url={externalMedia.externalUrl ?? externalMedia.streamUrl}
                  playing={externalPlaying}
                  controls
                  volume={volume}
                  width="100%"
                  height="100%"
                  onProgress={(state: OnProgressProps) => updateProgress(state.playedSeconds)}
                  onDuration={setDuration}
                  onBuffer={() => setBuffering(true)}
                  onBufferEnd={() => setBuffering(false)}
                  onReady={() => setBuffering(false)}
                  onEnded={() => {
                    if (repeat === 'one') {
                      seek(0);
                      setExternalPlaying(true);
                    } else if (externalQueueIndex < externalQueue.length - 1) {
                      let nextIdx = externalQueueIndex + 1;
                      if (shuffle) {
                        const unplayed = externalQueue
                          .map((_, i) => i)
                          .filter((i) => i > externalQueueIndex);
                        if (unplayed.length > 0) {
                          nextIdx = unplayed[Math.floor(Math.random() * unplayed.length)]!;
                        }
                      }
                      setExternalQueueIndex(nextIdx);
                      setExternalMedia(externalQueue[nextIdx]);
                      setExternalPlaying(true);
                    } else if (repeat === 'all' && externalQueue.length > 0) {
                      const nextIdx = shuffle ? Math.floor(Math.random() * externalQueue.length) : 0;
                      setExternalQueueIndex(nextIdx);
                      setExternalMedia(externalQueue[nextIdx]);
                      setExternalPlaying(true);
                    } else {
                      setExternalPlaying(false);
                    }
                  }}
                  onError={() => {
                    setBuffering(false);
                    setError('This video could not be played. The provider may have disabled embedding.');
                  }}
                  playsinline
                />
              )}
            </Suspense>
            {externalMedia.mediaType === 'video_podcast' ? (
              <div className="workspace-video-window__actions">
                {document.pictureInPictureEnabled ? (
                  <button type="button" className="iconbtn" onClick={() => void togglePictureInPicture()} aria-label="Toggle Picture-in-Picture">
                    <Icon name="picture-in-picture" size={17} />
                  </button>
                ) : null}
                {document.fullscreenEnabled ? (
                  <button type="button" className="iconbtn" onClick={() => void enterVideoFullscreen()} aria-label="Enter fullscreen">
                    <Icon name="fullscreen" size={17} />
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        {externalMedia?.mediaType !== 'video_podcast' ? (
        <Suspense fallback={<span className="sr-only" role="status">Loading audio player…</span>}>
          <FilePlayer
          className="workspace-file-player"
          ref={audioRef}
          key={externalMedia?.type === 'audio' || externalMedia?.type === 'podcast'
            ? externalMedia.externalId
            : 'nocturne-audio'}
          url={externalMedia?.type === 'audio' || externalMedia?.type === 'podcast'
            ? externalMedia.streamUrl
            : DEMO_AUDIO_URL}
          playing={externalMedia?.type === 'audio' || externalMedia?.type === 'podcast'
            ? externalPlaying
            : Boolean(nowPlaying?.isPlaying)}
          volume={volume}
          width="1px"
          height="1px"
          progressInterval={500}
          onReady={() => setBuffering(false)}
          onBuffer={() => setBuffering(true)}
          onBufferEnd={() => setBuffering(false)}
          onProgress={(state: OnProgressProps) => updateProgress(state.playedSeconds)}
          onDuration={setDuration}
          onEnded={() => {
            if (repeat === 'one') {
              seek(0);
              if (externalMedia) setExternalPlaying(true);
            } else if (externalMedia) {
              if (externalQueueIndex < externalQueue.length - 1) {
                let nextIdx = externalQueueIndex + 1;
                if (shuffle) {
                  const unplayed = externalQueue
                    .map((_, i) => i)
                    .filter((i) => i > externalQueueIndex);
                  if (unplayed.length > 0) {
                    nextIdx = unplayed[Math.floor(Math.random() * unplayed.length)]!;
                  }
                }
                setExternalQueueIndex(nextIdx);
                setExternalMedia(externalQueue[nextIdx]);
                setExternalPlaying(true);
              } else if (repeat === 'all' && externalQueue.length > 0) {
                const nextIdx = shuffle ? Math.floor(Math.random() * externalQueue.length) : 0;
                setExternalQueueIndex(nextIdx);
                setExternalMedia(externalQueue[nextIdx]);
                setExternalPlaying(true);
              } else {
                setExternalPlaying(false);
              }
            } else {
              void skip(1);
            }
          }}
          onError={() => {
            setBuffering(false);
            setError('This audio could not be loaded. Check your connection or try another preview.');
          }}
          config={{ file: { forceAudio: true, forceDisableHls: true, forceDASH: false } }}
          />
        </Suspense>
        ) : null}
        {sleepToast && <div role="status" aria-live="polite" className="sr-only">{sleepToast}</div>}
        <div className="sr-only" aria-live="polite" aria-atomic="true" data-testid="route-announcer">{routeAnnouncement}</div>
        <PlayerDock />
      </div>
    </PlayerContext.Provider>
  );
}
