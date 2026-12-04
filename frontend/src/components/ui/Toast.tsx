/**
 * A short confirmation at the bottom right ("Copied DEMO-0042", "Downloaded
 * scores.csv"): one at a time, read out politely, gone after 2.6 seconds. It
 * confirms what the reader just did and never carries a figure of its own.
 */
import { useEffect, useSyncExternalStore } from 'react';
import styles from './Toast.module.css';

const SHOWN_MS = 2600;

interface ToastState {
  /** Increases with every toast, so the same words twice still restart the timer. */
  id: number;
  text: string;
}

let current: ToastState | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function announce(): void {
  for (const listener of [...listeners]) listener();
}

/** Show ``text`` (already in the reader's language) as the toast, replacing any other. */
export function showToast(text: string): void {
  current = { id: nextId++, text };
  announce();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** For tests: no toast. */
export function clearToast(): void {
  current = null;
  announce();
}

/** Where toasts appear: rendered once, by the shell. The region stays so it is announced. */
export function Toaster() {
  const toast = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      if (current?.id === toast.id) clearToast();
    }, SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);
  return (
    // A live region without the status role: a page's own status line stays the one "status".
    <div aria-live="polite" aria-atomic="true" className={styles.region} data-toaster="">
      {toast && (
        <p key={toast.id} className={styles.toast}>
          {toast.text}
        </p>
      )}
    </div>
  );
}
