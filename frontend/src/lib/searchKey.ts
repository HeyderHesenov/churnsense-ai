/** "/" anywhere on a page puts the cursor in its search box. */
import { useEffect, type RefObject } from 'react';

/** Whether a key pressed in ``target`` is someone typing: "/" is then a character, not a shortcut. */
function typingIn(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

/** Gives the input in ``box`` the key "/"; with Ctrl, Cmd or Alt the key stays the browser's. */
export function useSearchKey(box: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const input = box.current?.querySelector('input');
    if (!input) return;
    input.setAttribute('aria-keyshortcuts', '/');
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.defaultPrevented || typingIn(event.target)) return;
      event.preventDefault();
      input.focus();
      input.select();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [box]);
}
