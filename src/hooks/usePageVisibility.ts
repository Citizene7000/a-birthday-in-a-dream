import { useEffect } from 'react';

/** Flags <html> while the tab is hidden so CSS can pause the decorative animations. */
export function usePageVisibility(): void {
  useEffect(() => {
    const root = document.documentElement;
    const update = () => root.toggleAttribute('data-page-hidden', document.hidden);
    update();
    document.addEventListener('visibilitychange', update);
    return () => {
      document.removeEventListener('visibilitychange', update);
      root.removeAttribute('data-page-hidden');
    };
  }, []);
}
