/**
 * The only thing this app keeps in the browser: UI preferences, and one mark of the public
 * demo's. Never a customer, a task, a filter or a figure. Storage may be unavailable (private mode,
 * blocked site data), so every access falls back silently.
 */
const PREFIX = 'churnsense:';

/**
 * Every preference there is: the sidebar's width ("collapsed" or "expanded"),
 * whether the getting-started guide was dismissed ("hidden") and the interface
 * language ("en", "az" or "ru"). And ``workspace`` ("opened"): this visitor has had a demo
 * workspace, so its end is told and not taken for a first visit (``v2/public/workspace``).
 */
export type PreferenceKey = 'sidebar' | 'guide' | 'language' | 'workspace';

export function readPreference(key: PreferenceKey): string | null {
  try {
    return window.localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

export function writePreference(key: PreferenceKey, value: string): void {
  try {
    window.localStorage.setItem(PREFIX + key, value);
  } catch {
    // A preference that cannot be saved is simply not remembered.
  }
}

export function forgetPreference(key: PreferenceKey): void {
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {
    // Nothing is kept where nothing can be.
  }
}
