import { useEffect, useRef, useState } from 'react';

const DEAD_HOSTS = [
  'audius.zeogrid.com',
  'audius-figment-',
  '.zeogrid.com',
  'audius-content-6.figment.io',
  'v.monophonic.digital',
];

function isDeadHost(url: string): boolean {
  return DEAD_HOSTS.some((h) => url.includes(h));
}

type SmartImageProps = React.ImgHTMLAttributes<HTMLImageElement> & {
  fallback?: string;
  timeoutMs?: number;
};

export function SmartImage({
  src,
  alt = '',
  fallback = '/fallback-cover.svg',
  className,
  timeoutMs = 8000,
  onLoad,
  onError,
  ...rest
}: SmartImageProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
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
        {...rest}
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
      referrerPolicy={rest.referrerPolicy ?? 'no-referrer'}
      onLoad={(event) => {
        setLoaded(true);
        if (timer.current) window.clearTimeout(timer.current);
        onLoad?.(event);
      }}
      onError={(event) => {
        if (timer.current) window.clearTimeout(timer.current);
        setFailed(true);
        onError?.(event);
      }}
      style={{
        ...rest.style,
        opacity: loaded ? (rest.style?.opacity ?? 1) : (rest.style?.opacity ?? 1),
      }}
      {...rest}
    />
  );
}
