import type { StateStorage } from 'zustand/middleware';

const WRITE_EVERY_MS = 1000;

/**
 * localStorage that writes at most once a second, because the game state changes many times a second.
 * Anything still waiting is written when the tab is hidden or closed.
 */
export function createThrottledStorage(): StateStorage & { flush: () => void } {
  const waiting = new Map<string, string>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    for (const [key, value] of waiting) {
      try {
        localStorage.setItem(key, value);
      } catch (error) {
        console.warn('BlockZero could not save. Browser storage is full or blocked.', error);
      }
    }
    waiting.clear();
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
    });
  }

  return {
    getItem: (key) => waiting.get(key) ?? localStorage.getItem(key),
    setItem: (key, value) => {
      waiting.set(key, value);
      timer ??= setTimeout(flush, WRITE_EVERY_MS);
    },
    removeItem: (key) => {
      waiting.delete(key);
      localStorage.removeItem(key);
    },
    flush,
  };
}
