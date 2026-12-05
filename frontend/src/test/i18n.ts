/**
 * Helpers for testing a page in another language. Every test starts in
 * English (``test/setup``); these switch, and check that nothing the page
 * showed fell back to its English source.
 */
import { act } from '@testing-library/react';
import { expect } from 'vitest';
import { setLanguage, type Lang } from '../i18n/lang';
import { forgetMissingMessages, missingMessages } from '../i18n/translate';

/** Switch to ``lang`` (inside ``act``, so a rendered page follows) and forget earlier misses. */
export function useLanguageInTest(lang: Lang): void {
  forgetMissingMessages();
  act(() => setLanguage(lang));
}

/** Every message asked for since the last switch had a translation. */
export function expectNothingUntranslated(): void {
  expect(missingMessages(), 'English source shown without a translation').toEqual([]);
}

/**
 * Latin-alphabet words in ``text`` that look like untranslated English, for a
 * Russian page: identifiers, codes, units and names the design keeps as they
 * are must be listed in ``allowed``.
 */
export function englishWordsIn(text: string, allowed: readonly (string | RegExp)[] = []): string[] {
  const words = text.match(/[A-Za-z][A-Za-z'’]{2,}/g) ?? [];
  return [
    ...new Set(
      words.filter(
        (word) =>
          !allowed.some((rule) => (typeof rule === 'string' ? rule === word : rule.test(word))),
      ),
    ),
  ];
}
