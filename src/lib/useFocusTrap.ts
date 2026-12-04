import { useEffect } from 'react';

export function useFocusTrap(ref: React.RefObject<HTMLElement | null>, isOpen: boolean, options?: { restore?: boolean }) {
  useEffect(() => {
    if (!isOpen || !ref.current) return;
    const container = ref.current;
    const focusable = container.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    const previous = document.activeElement as HTMLElement | null;
    const frame = window.requestAnimationFrame(() => first.focus());
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Tab') return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault(); first.focus();
      }
    }
    container.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      container.removeEventListener('keydown', handleKeyDown);
      if (options?.restore === false) return;
      previous?.focus({ preventScroll: true });
    };
  }, [ref, isOpen, options?.restore]);
}
