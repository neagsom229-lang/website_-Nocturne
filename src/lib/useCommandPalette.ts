import { useState, useEffect, useCallback, useRef } from 'react';

export function useCommandPalette() {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLElement | null>(null);
  const previousFocusedRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);

  const open = useCallback((trigger?: HTMLElement | null) => {
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (trigger) {
      triggerRef.current = trigger;
    } else if (active && active !== document.body && active !== document.documentElement) {
      triggerRef.current = active;
    } else {
      triggerRef.current = document.querySelector<HTMLElement>('[aria-label="Open command palette"]');
    }
    // Store the element that had focus when the palette opens
    previousFocusedRef.current = active;
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  useEffect(() => {
    if (wasOpenRef.current && !isOpen) {
      const prev = previousFocusedRef.current;
      const target = (prev && prev !== document.body && prev !== document.documentElement)
        ? prev
        : triggerRef.current;
      previousFocusedRef.current = null;
      triggerRef.current = null;
      if (target && typeof target.focus === 'function') {
        requestAnimationFrame(() => {
          const active = document.activeElement;
          if (active === document.body || active === document.documentElement || active == null) {
            target.focus();
          }
          requestAnimationFrame(() => {
            const active2 = document.activeElement;
            if (active2 !== target && (active2 === document.body || active2 === document.documentElement || active2 == null)) {
              target.focus();
            }
          });
        });
      }
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const isMac = /Mac|iPhone|iPad/.test(
        (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || navigator.platform || ''
      );
      const cmdKey = isMac ? e.metaKey : e.ctrlKey;
      const target = document.activeElement as HTMLElement;
      const isEditing = target instanceof HTMLInputElement
        || target instanceof HTMLTextAreaElement
        || target?.isContentEditable;

      if ((cmdKey && e.key.toLowerCase() === 'k') || (e.key === '/' && !isEditing)) {
        e.preventDefault();
        if (isOpen) close();
        else open();
      } else if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        close();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, open, close]);

  return { isOpen, open, close };
}