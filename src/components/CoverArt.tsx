import { useState, type CSSProperties } from 'react';
import { SmartImage } from './SmartImage';

const COVER_PHOTOS: Record<string, string> = {
  lamp: '/images/covers/lamp.svg',
  rain: '/images/covers/rain.svg',
  'rain-on-window': '/images/covers/rain.svg',
  window: '/images/covers/window.svg',
  'moonlit-sill': '/images/covers/window.svg',
  guitar: '/images/covers/guitar.svg',
  'guitar-on-bed': '/images/covers/guitar.svg',
  tape: '/images/covers/tape.svg',
  'cassette-desk': '/images/covers/tape.svg',
  polaroid: '/images/covers/polaroid.svg',
  'polaroid-wall': '/images/covers/polaroid.svg',
};

const OPTIMIZED_PHOTOS: Record<string, { avif: string; webp: string; jpg: string; width: number; height: number; alt: string }> = {
  lamp: {
    avif: '/images/cover-lamp-1024.avif 1024w, /images/cover-lamp-768.avif 768w, /images/cover-lamp-512.avif 512w',
    webp: '/images/cover-lamp-1024.webp 1024w, /images/cover-lamp-768.webp 768w, /images/cover-lamp-512.webp 512w',
    jpg: '/images/cover-lamp-1024.jpg',
    width: 1024,
    height: 1024,
    alt: '',
  },
};

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0);
}

function coverGlyph(seed: string): string {
  const s = seed.toLowerCase();
  if (s.includes('movie') || s.includes('film') || s.includes('trailer')) return '▶';
  if (s.includes('podcast') || s.includes('episode') || s.includes('mic')) return '◉';
  if (s.includes('radio') || s.includes('signal')) return '◎';
  const chars = '◈◐◑◒◓✦';
  return chars[hashSeed(seed) % chars.length];
}

export function CoverArt({
  seed,
  ratio = 'square',
  label,
  sublabel,
  sticker,
  className,
  priority = false,
}: {
  seed: string;
  ratio?: 'square' | 'portrait' | 'card' | 'wide' | 'tall' | 'fill';
  label?: string;
  sublabel?: string;
  sticker?: string;
  className?: string;
  priority?: boolean;
}) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const key = seed?.trim().toLowerCase() ?? '';
  const optimized = OPTIMIZED_PHOTOS[key];
  const photo =
    COVER_PHOTOS[key] ??
    (seed && (seed.startsWith('http://') || seed.startsWith('https://') || seed.startsWith('/')) ? seed : undefined);
  const usesPhoto = Boolean(photo) && !photoFailed;
  const h = hashSeed(seed || 'default');
  const hue = h % 360;
  const hue2 = (hue + 38 + (h % 40)) % 360;

  const modifier = ratio === 'portrait' ? '' : ` cover--${ratio}`;
  const style: CSSProperties | undefined = usesPhoto
    ? undefined
    : ({
        '--cover-h': `${hue}`,
        '--cover-h2': `${hue2}`,
      } as CSSProperties);

  return (
    <div
      className={`cover${modifier}${!usesPhoto ? ' cover--generated' : ''}${className ? ` ${className}` : ''}`}
      style={style}
      aria-hidden={label ? undefined : true}
    >
      {optimized && !photoFailed ? (
        <picture>
          <source type="image/avif" srcSet={optimized.avif} sizes="(max-width: 900px) 100vw, 1200px" />
          <source type="image/webp" srcSet={optimized.webp} sizes="(max-width: 900px) 100vw, 1200px" />
          <img
            src={optimized.jpg}
            alt={optimized.alt}
            width={optimized.width}
            height={optimized.height}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding="async"
            onError={() => setPhotoFailed(true)}
          />
        </picture>
      ) : usesPhoto ? (
        <SmartImage src={photo} alt="" onError={() => setPhotoFailed(true)} decoding="async" loading="lazy" width={512} height={512} />
      ) : (
        <span className="cover__generated" aria-hidden="true">
          <span className="cover__generated-glow" />
          <span className="cover__generated-glyph">{coverGlyph(seed || 'default')}</span>
        </span>
      )}
      <span className="cover__overlay" aria-hidden="true" />
      {label ? <span className="cover__scrim" aria-hidden="true" /> : null}
      {sticker && !usesPhoto ? <span className="cover__sticker">{sticker}</span> : null}
      {label ? <span className="cover__label">{label}</span> : null}
      {sublabel ? <span className="cover__sub">{sublabel}</span> : null}
    </div>
  );
}
