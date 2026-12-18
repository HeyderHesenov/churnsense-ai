/**
 * When entrance animations may run (DESIGN_PROMPT §6.1, "No replayed animations").
 *
 * Cards rise and bars grow only for a short while after a page opens (``PAGE_MS``, the
 * whole main column) or a page tab changes (``TAB_MS``, that tab's panel only). Each region
 * carries ``data-anim``: "on" while its window is open, "off" after. Once the main column is
 * "off", ``styles/base.css`` stops every entrance animation in it except inside a region that
 * is "on" itself, so a new tab's cards rise while the cards around the tabs stay still, and
 * nothing that mounts later - a hover read-out, a refetch, a filter's result - flashes in
 * again. Only the attribute changes; what a page shows is never touched. A reader who asked
 * for less motion sees none either way (``base.css``, ``prefers-reduced-motion``).
 */

export const PAGE_MS = 1700;
export const TAB_MS = 1100;

/** Each region's own window: the page's and a tab panel's close independently. */
const timers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

/** Let entrance animations run in ``region`` for ``ms``, then stop them there. */
export function allowEntrance(region: HTMLElement | null, ms: number): void {
  if (!region) return;
  region.dataset['anim'] = 'on';
  clearTimeout(timers.get(region));
  timers.set(
    region,
    setTimeout(() => {
      region.dataset['anim'] = 'off';
    }, ms),
  );
}
