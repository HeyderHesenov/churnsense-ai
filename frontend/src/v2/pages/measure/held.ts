/**
 * What a part of Measure shows while a new answer is on its way: the last whole one. ``value``
 * is everything the part draws, read for one day, window and version, or ``null`` while any of
 * it is still awaited. So nothing folds when the date moves, and an earlier figure always
 * stands beside its own date.
 */
import { useState } from 'react';

export function useHeld<T>(value: T | null): { shown: T | null; waiting: boolean } {
  const [held, setHeld] = useState(value);
  if (value !== null && value !== held) setHeld(value);
  return { shown: value ?? held, waiting: value === null };
}
