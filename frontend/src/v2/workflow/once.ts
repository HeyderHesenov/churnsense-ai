/**
 * One press, one request: the second click of a double press comes before the page is drawn
 * again, when the first is not yet known to be on its way.
 */
import { useCallback, useRef } from 'react';

/** ``send`` gets a function to call once its request has been answered. */
export function useOnce(): (send: (done: () => void) => void) => void {
  const busy = useRef(false);
  return useCallback((send) => {
    if (busy.current) return;
    busy.current = true;
    send(() => {
      busy.current = false;
    });
  }, []);
}
