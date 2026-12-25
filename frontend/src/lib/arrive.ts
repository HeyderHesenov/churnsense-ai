/**
 * Where a page opens: at its top when it is new, and where the reader left it when they come
 * back to it. The place is kept in the history's own entry (``app/router``); the browser
 * restores it too, but before the app has drawn the page the reader returns to.
 */
import { placeLeft } from '../app/router';

/** A list still loading makes the page too short to return to its place; it gets this long. */
const WAIT_MS = 5000;
/** What a reader does to move the page: from then on it is theirs. */
const TAKES_OVER = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** Scroll to the entry's place, with focus on ``page``; the returned function gives up on it. */
export function arrive(page: HTMLElement | null): () => void {
  const y = placeLeft();
  page?.focus({ preventScroll: true });
  const there = () => {
    window.scrollTo(0, y);
    return Math.abs(window.scrollY - y) < 2;
  };
  if (there() || typeof ResizeObserver === 'undefined') return () => undefined;
  const grows = new ResizeObserver(() => {
    if (there()) stop();
  });
  const timer = window.setTimeout(stop, WAIT_MS);
  function stop() {
    grows.disconnect();
    window.clearTimeout(timer);
    for (const type of TAKES_OVER) window.removeEventListener(type, stop);
  }
  for (const type of TAKES_OVER) window.addEventListener(type, stop, { passive: true });
  grows.observe(document.body);
  return stop;
}
