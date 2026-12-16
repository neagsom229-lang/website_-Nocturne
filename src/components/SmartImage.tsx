import { useEffect, useRef, useState } from 'react';

const DEAD_HOSTS = [
  'audius.zeogrid.com',
  'audius-figment-',
  '.zeogrid.com',
  'audius-content-6.figment.io',
  'v.monophonic.digital',
  'open-audio-validator.com',
  'theblueprint.xyz',
];

function isKnownBrokenAudiusArtwork(url: string): boolean {
  try {
    const u = new URL(url);
    // Audius content/validator nodes are frequently unstable (400/timeout) and make cards look broken.
    if (/audius-content-|audius-creator-|creator-\d+\./i.test(u.hostname)) return true;
    if (u.hostname.endsWith('.figment.io') && u.pathname.includes('/content/')) return true;
    // malformed/truncated image URLs seen from providers
    if (/\/480x480\.(j|jp|jpe)?$/i.test(u.pathname)) return true;
  } catch {
    return true;
  }
  return false;
}

function isDeadHost(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return true;
  return DEAD_HOSTS.some((h) => url.includes(h)) || isKnownBrokenAudiusArtwork(url);
}

type SmartImageProps = React.ImgHTMLAttributes<HTMLImageElement> & {
  fallback?: string;
  timeoutMs?: number;
  fetchPriority?: 'high' | 'low' | 'auto';
};

export function SmartImage({
  src,
  alt = '',
  fallback = '/fallback-cover.svg',
  className,
  timeoutMs = 8000,
  onLoad,
  onError,
  fetchPriority,
  ...rest
}: SmartImageProps) {
  const [failed, setFailed] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    setFailed(false);
    if (timer.current) window.clearTimeout(timer.current);
    if (!src || isDeadHost(src)) return;
    timer.current = window.setTimeout(() => {
      setFailed((prev) => (prev ? prev : true));
    }, timeoutMs);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [src, timeoutMs]);

  if (!src || failed || isDeadHost(src)) {
    return (
      <img
        src={fallback}
        alt={alt}
        className={className}
        loading={rest.loading ?? 'lazy'}
        decoding={rest.decoding ?? 'async'}
        fetchPriority={fetchPriority}
        data-fallback="1"
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading={rest.loading ?? 'lazy'}
      decoding={rest.decoding ?? 'async'}
      fetchPriority={fetchPriority}
      referrerPolicy={rest.referrerPolicy ?? 'no-referrer'}
      onLoad={(event) => {
        if (timer.current) window.clearTimeout(timer.current);
        onLoad?.(event);
      }}
      onError={(event) => {
        if (timer.current) window.clearTimeout(timer.current);
        setFailed(true);
        onError?.(event);
      }}
      style={rest.style}
      {...rest}
    />
  );
}
