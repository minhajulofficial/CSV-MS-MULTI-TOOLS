import { useEffect } from 'react';

/**
 * Calls `onEscape` when the user presses the Escape key.
 * Intended for closing modals/popovers via keyboard.
 */
export default function useEscapeKey(onEscape) {
  useEffect(() => {
    if (typeof document === 'undefined' || typeof onEscape !== 'function') return undefined;
    function onKey(e) {
      if (e.key === 'Escape') onEscape(e);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onEscape]);
}
