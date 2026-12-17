/**
 * When entrance animations may run (DESIGN_PROMPT §6.1, "No replayed animations").
 *
 * Cards rise and bars grow only for a short while after a page opens (``PAGE_MS``) or a
 * page tab changes (``TAB_MS``). After that the main column is marked
 * ``data-anim="off"`` and ``styles/base.css`` stops every entrance animation inside it, so
 * nothing that mounts later - a hover read-out, a refetch, a filter's result - flashes in
 * again. Only the attribute changes; what a page shows is never touched. A reader who asked
 * for less motion sees none either way (``base.css``, ``prefers-reduced-motion``).
 */

export const PAGE_MS = 1700;
export const TAB_MS = 1100;

/** The main column carries the attribute; the shell renders it (``components/shell/Shell``). */
const MAIN = 'main[data-anim]';

let timer: ReturnType<typeof setTimeout> | undefined;

/** Let entrance animations run in the main column for ``ms``, then stop them. */
export function allowEntrance(ms: number): void {
  const main = document.querySelector<HTMLElement>(MAIN);
  if (!main) return;
  main.dataset['anim'] = 'on';
  clearTimeout(timer);
  timer = setTimeout(() => {
    main.dataset['anim'] = 'off';
  }, ms);
}
