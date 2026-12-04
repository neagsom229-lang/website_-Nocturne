import { useState, useEffect, useCallback, useRef } from 'react';

export function useCommandPalette() {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusedRef = useRef<HTMLElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const open = useCallback((trigger?: HTMLElement | null) => {
    if (trigger) {
      triggerRef.current = trigger as HTMLButtonElement;
      openerRef.current = document.activeElement as HTMLElement | null;
    } else if (document.activeElement instanceof HTMLElement) {
      triggerRef.current = document.activeElement as HTMLButtonElement | null;
      openerRef.current = document.activeElement as HTMLElement | null;
    }
    // Store the element that had focus when the palette opens (for focus restoration on close)
    previousFocusedRef.current = document.activeElement as HTMLElement | null;
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    // Try to restore focus to the opener element (the element focused before the palette opened)
    const opener = openerRef.current;
    if (opener && opener.isConnected) {
      opener.focus();
      openerRef.current = null;
      previousFocusedRef.current = null;
      return;
    }
    // Fall back to the trigger button
    const prev = previousFocusedRef.current;
    if (prev) {
      if (triggerRef.current) {
        triggerRef.current.focus();
        previousFocusedRef.current = null;
        triggerRef.current = null;
        return;
      }
    }
    if (prev) {
      prev.focus();
      previousFocusedRef.current = null;
    }
  }, []);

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