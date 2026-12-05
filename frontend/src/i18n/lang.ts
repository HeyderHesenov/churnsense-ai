/**
 * The interface language: English (the source), Azerbaijani and Russian.
 *
 * One value for the whole app, kept outside React so formatters and copy
 * helpers can read it while they run, and announced to React through
 * ``useLanguage``. The choice is a UI preference (``lib/preferences``); API data
 * never depends on it, so a change re-renders and refetches nothing.
 */
import { useSyncExternalStore } from 'react';
import { readPreference, writePreference } from '../lib/preferences';

export const LANGUAGES = [
  { code: 'en', tag: 'en-US', name: 'English', short: 'EN' },
  { code: 'az', tag: 'az-AZ', name: 'Azərbaycan', short: 'AZ' },
  { code: 'ru', tag: 'ru-RU', name: 'Русский', short: 'RU' },
] as const;

export type Lang = (typeof LANGUAGES)[number]['code'];
export type LocaleTag = (typeof LANGUAGES)[number]['tag'];

export function isLang(value: unknown): value is Lang {
  return LANGUAGES.some((language) => language.code === value);
}

function saved(): Lang {
  const value = readPreference('language');
  return isLang(value) ? value : 'en';
}

let current: Lang = saved();
const listeners = new Set<() => void>();

/** The language now. */
export function language(): Lang {
  return current;
}

/** The ``Intl`` locale tag of ``lang`` (the current language by default). */
export function localeTag(lang: Lang = current): LocaleTag {
  return LANGUAGES.find((language) => language.code === lang)?.tag ?? 'en-US';
}

/** Choose a language: remembered, written to ``<html lang>``, announced. */
export function setLanguage(next: Lang): void {
  if (next === current) return;
  current = next;
  writePreference('language', next);
  document.documentElement.lang = next;
  for (const listener of [...listeners]) listener();
}

export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The language, re-rendering the caller when it changes. */
export function useLanguage(): Lang {
  return useSyncExternalStore(subscribeLanguage, language, () => 'en');
}

/** For tests: back to the saved preference (or English) without announcing it. */
export function resetLanguage(): void {
  current = saved();
  document.documentElement.lang = current;
}
