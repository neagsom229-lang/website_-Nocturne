import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../Icon';

/**
 * Horizontal scroll-snap carousel. Arrow buttons on desktop, native swipe on touch.
 * Keyboard: when the track is focused, ←/→ scroll one page.
 */
export function RowCarousel({
  label,
  children,
  className = '',
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateArrows = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    updateArrows();
    el.addEventListener('scroll', updateArrows, { passive: true });
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateArrows) : null;
    observer?.observe(el);
    return () => {
      el.removeEventListener('scroll', updateArrows);
      observer?.disconnect();
    };
  }, [updateArrows, children]);

  const scrollByPage = useCallback((direction: 1 | -1) => {
    const el = trackRef.current;
    if (!el) return;
    const amount = Math.max(el.clientWidth * 0.85, 240);
    el.scrollBy({ left: amount * direction, behavior: 'smooth' });
  }, []);

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      scrollByPage(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      scrollByPage(-1);
    }
  }

  return (
    <div className={`row-carousel ${className}`.trim()}>
      <div
        ref={trackRef}
        className="row-carousel__track"
        role="group"
        aria-roledescription="carousel"
        aria-label={label}
        tabIndex={0}
        onKeyDown={onKeyDown}
      >
        {children}
      </div>
      <button
        type="button"
        className="row-carousel__arrow row-carousel__arrow--left"
        aria-label={`Scroll ${label} left`}
        onClick={() => scrollByPage(-1)}
        disabled={!canLeft}
        tabIndex={-1}
      >
        <Icon name="chevron-left" size={22} />
      </button>
      <button
        type="button"
        className="row-carousel__arrow row-carousel__arrow--right"
        aria-label={`Scroll ${label} right`}
        onClick={() => scrollByPage(1)}
        disabled={!canRight}
        tabIndex={-1}
      >
        <Icon name="chevron-right" size={22} />
      </button>
    </div>
  );
}
