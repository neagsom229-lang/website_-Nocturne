import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Icon } from '../Icon';
import type { MovieVideo } from '../../lib/moviesApi';

type Props = {
  open: boolean;
  title: string;
  year?: string | null;
  videos: MovieVideo[];
  initialKey?: string | null;
  posterUrl?: string | null;
  onClose: () => void;
  onPlay?: () => void;
  onEnded?: () => void;
};

type YTPlayerState = -1 | 0 | 1 | 2 | 3 | 5;
type YTPlayer = {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => YTPlayerState;
  loadVideoById: (videoId: string) => void;
  destroy: () => void;
};
type YTPlayerEvent = { target: YTPlayer; data?: number };
type YTNamespace = {
  Player: new (
    element: HTMLElement | string,
    config: {
      videoId: string;
      playerVars: Record<string, number | string>;
      events: {
        onReady?: (event: YTPlayerEvent) => void;
        onStateChange?: (event: YTPlayerEvent) => void;
        onError?: (event: YTPlayerEvent) => void;
      };
    },
  ) => YTPlayer;
  PlayerState: { ENDED: 0; PLAYING: 1; PAUSED: 2; BUFFERING: 3; CUED: 5 };
};

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
    __ytApiPromise?: Promise<YTNamespace>;
  }
}

function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (window.__ytApiPromise) return window.__ytApiPromise;
  window.__ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      if (window.YT?.Player) resolve(window.YT);
      else reject(new Error('YouTube API unavailable'));
    };
    const existing = document.querySelector<HTMLScriptElement>('script[data-yt-iframe-api="true"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.dataset.ytIframeApi = 'true';
      script.onerror = () => reject(new Error('Could not load YouTube player'));
      document.head.appendChild(script);
    }
    window.setTimeout(() => {
      if (!window.YT?.Player) reject(new Error('YouTube player timed out'));
    }, 10000);
  });
  return window.__ytApiPromise;
}

function fmtTime(total: number): string {
  if (!Number.isFinite(total) || total < 0) return '0:00';
  const s = Math.floor(total);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function pickInitial(videos: MovieVideo[], initialKey?: string | null): MovieVideo | null {
  if (initialKey) {
    const found = videos.find((v) => v.key === initialKey);
    if (found) return found;
  }
  return videos.find((v) => v.type === 'Trailer' && v.official)
    ?? videos.find((v) => v.type === 'Trailer')
    ?? videos[0]
    ?? null;
}

export function TrailerModal({ open, title, year, videos, initialKey, posterUrl, onClose, onPlay, onEnded }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const frameHostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const pollRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);
  const titleId = useId();

  const [active, setActive] = useState<MovieVideo | null>(() => pickInitial(videos, initialKey));
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(80);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState('');
  const [controlsVisible, setControlsVisible] = useState(true);

  useEffect(() => {
    if (open) setActive(pickInitial(videos, initialKey));
  }, [open, videos, initialKey]);

  const storageKey = active ? `nocturne:trailer:${active.key}` : '';

  const clearPoll = useCallback(() => {
    if (pollRef.current != null) { window.clearInterval(pollRef.current); pollRef.current = null; }
  }, []);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current != null) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (playerRef.current?.getPlayerState?.() === 1) setControlsVisible(false);
    }, 2500);
  }, []);

  useEffect(() => {
    if (!open) return;
    lastFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = window.setTimeout(() => closeRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(t);
      document.body.style.overflow = prevOverflow;
      lastFocusRef.current?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open || !active) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    setReady(false);
    setPlaying(false);
    setCurrent(0);
    setDuration(0);

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !frameHostRef.current) return;
        // destroy old
        try { playerRef.current?.destroy(); } catch {}
        playerRef.current = null;
        frameHostRef.current.innerHTML = '';
        const mount = document.createElement('div');
        mount.id = `yt-${active.key}-${Math.random().toString(36).slice(2)}`;
        frameHostRef.current.appendChild(mount);
        playerRef.current = new YT.Player(mount, {
          videoId: active.key,
          playerVars: {
            autoplay: 1, controls: 0, rel: 0, modestbranding: 1, playsinline: 1,
            iv_load_policy: 3, cc_load_policy: 0, fs: 0, disablekb: 1,
          },
          events: {
            onReady: (e) => {
              if (cancelled) return;
              setReady(true);
              setLoading(false);
              const saved = Number(sessionStorage.getItem(storageKey) || '0');
              if (saved > 5) e.target.seekTo(saved, true);
              e.target.setVolume(volume);
              if (muted) e.target.mute(); else e.target.unMute();
              onPlay?.();
              revealControls();
            },
            onStateChange: (e) => {
              if (cancelled) return;
              const state = e.data;
              if (state === 1) { setPlaying(true); revealControls(); onPlay?.(); }
              if (state === 2) { setPlaying(false); setControlsVisible(true); }
              if (state === 0) { setPlaying(false); setControlsVisible(true); onEnded?.(); }
            },
            onError: () => {
              if (cancelled) return;
              setLoading(false);
              setError('This trailer cannot be embedded.');
            },
          },
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setLoading(false);
        setError(err instanceof Error ? err.message : 'Could not load trailer.');
      });

    return () => {
      cancelled = true;
      clearPoll();
      try { playerRef.current?.destroy(); } catch {}
      playerRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, active?.key]);

  useEffect(() => {
    if (!open || !ready) return;
    clearPoll();
    pollRef.current = window.setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      const c = p.getCurrentTime?.() ?? 0;
      const d = p.getDuration?.() ?? 0;
      setCurrent(c);
      setDuration(d);
      if (active && c > 1) sessionStorage.setItem(`nocturne:trailer:${active.key}`, String(Math.floor(c)));
    }, 250);
    return clearPoll;
  }, [open, ready, active, clearPoll]);

  useEffect(() => () => { if (hideTimerRef.current != null) window.clearTimeout(hideTimerRef.current); }, []);

  function togglePlay() {
    const p = playerRef.current; if (!p) return;
    if (p.getPlayerState() === 1) p.pauseVideo(); else p.playVideo();
    revealControls();
  }
  function seekBy(delta: number) {
    const p = playerRef.current; if (!p) return;
    const next = Math.max(0, Math.min(p.getDuration() || 0, (p.getCurrentTime() || 0) + delta));
    p.seekTo(next, true); setCurrent(next); revealControls();
  }
  function onSeek(value: number) {
    const p = playerRef.current; if (!p) return;
    p.seekTo(value, true); setCurrent(value); revealControls();
  }
  function toggleMute() {
    const p = playerRef.current; if (!p) return;
    if (p.isMuted()) { p.unMute(); setMuted(false); } else { p.mute(); setMuted(true); }
    revealControls();
  }
  function onVolume(value: number) {
    const p = playerRef.current; setVolume(value);
    if (p) { p.setVolume(value); if (value === 0) { p.mute(); setMuted(true); } else { p.unMute(); setMuted(false); } }
    revealControls();
  }
  function toggleFullscreen() {
    const el = dialogRef.current?.querySelector<HTMLElement>('.trailer-modal__stage');
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
    revealControls();
  }

  function onDialogKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
    if (e.key === 'Tab') {
      const focusables = dialogRef.current?.querySelectorAll<HTMLElement>('button, [href], input, [tabindex]:not([tabindex="-1"])');
      if (!focusables || focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      return;
    }
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === ' ' || e.key.toLowerCase() === 'k') { e.preventDefault(); togglePlay(); }
    else if (e.key.toLowerCase() === 'm') { e.preventDefault(); toggleMute(); }
    else if (e.key.toLowerCase() === 'f') { e.preventDefault(); toggleFullscreen(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); seekBy(-5); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); seekBy(5); }
    else if (e.key.toLowerCase() === 'j') { e.preventDefault(); seekBy(-10); }
    else if (e.key.toLowerCase() === 'l') { e.preventDefault(); seekBy(10); }
  }

  if (!open) return null;
  const progress = duration > 0 ? (current / duration) * 100 : 0;

  return (
    <div className="trailer-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={dialogRef} onKeyDown={onDialogKeyDown}>
      <button type="button" className="trailer-modal__backdrop" aria-label="Close trailer" onClick={onClose} />
      <div className="trailer-modal__panel">
        <div className="trailer-modal__topbar">
          <div className="trailer-modal__titlewrap">
            <p className="trailer-modal__eyebrow">Trailer</p>
            <h2 id={titleId} className="trailer-modal__title">{title}{year ? <span className="trailer-modal__year"> ({year})</span> : null}</h2>
          </div>
          <button ref={closeRef} type="button" className="trailer-modal__close" onClick={onClose} aria-label="Close trailer">
            <Icon name="close" size={20} />
          </button>
        </div>

        {videos.length > 1 ? (
          <div className="trailer-modal__picker" role="tablist" aria-label="Videos">
            {videos.slice(0, 6).map((v) => (
              <button
                key={v.key}
                type="button"
                role="tab"
                aria-selected={active?.key === v.key}
                className={`trailer-modal__chip${active?.key === v.key ? ' is-active' : ''}`}
                onClick={() => setActive(v)}
              >
                {v.type}{v.official ? ' · Official' : ''}
              </button>
            ))}
          </div>
        ) : null}

        <div className={`trailer-modal__stage${controlsVisible ? ' is-controls-visible' : ''}`} onMouseMove={revealControls} onMouseLeave={() => { if (playing) setControlsVisible(false); }}>
          <div className="trailer-modal__frame">
            <div ref={frameHostRef} className="trailer-modal__yt" aria-label={`${title} trailer`} />
            {loading ? <div className="trailer-modal__overlay trailer-modal__overlay--loading" style={posterUrl ? { backgroundImage: `linear-gradient(rgba(0,0,0,.55), rgba(0,0,0,.55)), url(${posterUrl})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}><div className="trailer-modal__spinner" aria-hidden="true" /><p>Loading trailer…</p></div> : null}
            {error ? (
              <div className="trailer-modal__overlay trailer-modal__overlay--error">
                <p className="trailer-modal__error-title">Trailer unavailable</p>
                <p className="trailer-modal__error-msg">{error}</p>
                {active ? <a className="btn btn--primary" href={`https://www.youtube.com/watch?v=${encodeURIComponent(active.key)}`} target="_blank" rel="noreferrer">Open on YouTube</a> : null}
              </div>
            ) : null}
            {!loading && !error && !playing && ready ? (
              <button type="button" className="trailer-modal__center-play" onClick={togglePlay} aria-label="Play trailer">
                <Icon name="play" size={34} />
              </button>
            ) : null}
          </div>

          <div className="trailer-modal__controls" aria-label="Trailer controls">
            <div className="trailer-modal__scrub-row">
              <input
                className="trailer-modal__scrub"
                type="range"
                min={0}
                max={duration || 0}
                step={0.25}
                value={Math.min(current, duration || 0)}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label="Seek trailer"
                style={{ ['--progress' as string]: `${progress}%` }}
              />
            </div>
            <div className="trailer-modal__controls-row">
              <div className="trailer-modal__controls-left">
                <button type="button" className="trailer-modal__ctrl" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
                  <Icon name={playing ? 'pause' : 'play'} size={20} />
                </button>
                <button type="button" className="trailer-modal__ctrl" onClick={() => seekBy(-10)} aria-label="Back 10 seconds">
                  <span className="trailer-modal__ctrl-text">10</span>
                </button>
                <button type="button" className="trailer-modal__ctrl" onClick={() => seekBy(10)} aria-label="Forward 10 seconds">
                  <span className="trailer-modal__ctrl-text">10+</span>
                </button>
                <button type="button" className="trailer-modal__ctrl" onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'}>
                  <Icon name={muted || volume === 0 ? 'volume-off' : 'volume'} size={18} />
                </button>
                <input className="trailer-modal__volume" type="range" min={0} max={100} step={1} value={muted ? 0 : volume} onChange={(e) => onVolume(Number(e.target.value))} aria-label="Volume" />
                <span className="trailer-modal__time">{fmtTime(current)} / {fmtTime(duration)}</span>
              </div>
              <div className="trailer-modal__controls-right">
                <button type="button" className="trailer-modal__ctrl" onClick={toggleFullscreen} aria-label="Fullscreen">
                  <Icon name="fullscreen" size={18} />
                </button>
              </div>
            </div>
          </div>
        </div>

        <p className="trailer-modal__hint">Space/K play · M mute · F fullscreen · ←/→ 5s · J/L 10s · Esc close</p>
        <p className="sr-only" aria-live="polite">{loading ? 'Loading trailer' : error ? `Trailer error: ${error}` : playing ? 'Trailer playing' : ready ? 'Trailer paused' : ''}</p>
      </div>
    </div>
  );
}
