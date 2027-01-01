/**
 * Whether this build says the words of V2.5, release 1, in Azerbaijani and Russian
 * ("Набор" for enrollment, and not "Включение"). A dictionary holds both words side by
 * side until the release has proved itself.
 *
 * ``vite.config.ts`` writes the answer into a build as ``true`` or ``false``, so the
 * bundler drops the other wording: a build holds one of the two. The dev server and the
 * tests, which have no such constant, read the switch itself.
 */
import { releaseOpen } from './releases';

export const V25_WORDS: boolean =
  (import.meta.env.V25_WORDS as boolean | undefined) ?? releaseOpen(1);

/**
 * Whether this build speaks of the generated history of V2.5, release 2: weekly averages,
 * trials that ended, accounts that pay monthly. Written into a build the same way.
 */
export const V25_HISTORY: boolean =
  (import.meta.env.V25_HISTORY as boolean | undefined) ?? releaseOpen(2);
