import { useState, useEffect, useCallback, useRef } from 'react';

export function useCommandPalette() {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);

  const open = useCallback((trigger?: HTMLElement | null) => {
    const a = document.activeElement;
    openerRef.current = a instanceof HTMLElement && a !== document.body && a !== document.documentElement ? a : null;
    triggerRef.current = (trigger as HTMLButtonElement) ?? null;
    setIsOpen(true);
  }, []);

  const close = useCallback(() => setIsOpen(false), []);

  useEffect(() => {
    const was = wasOpen.current;
    wasOpen.current = isOpen;
    if (!was || isOpen) return;
    const opener = openerRef.current;
    const target = opener?.isConnected ? opener
      : triggerRef.current?.isConnected ? triggerRef.current
      : document.querySelector<HTMLElement>('[aria-label="Open command palette"]');
    openerRef.current = null;
    target?.focus();   // runs after commit, so the modal is already unmounted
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