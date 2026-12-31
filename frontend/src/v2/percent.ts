/**
 * The percentages a V2.5 page works out itself, by the rule the API's follow
 * (docs/V2_RETENTION_WORKBENCH.md): cut to one decimal place and never rounded up, so that
 * one share is one number wherever it stands, and none looks larger than it is.
 */
import { percentText } from './pages/workbench/signals';

/** An exact amount ("507.75") in its smallest unit: a whole number, as ``cutPercent`` takes. */
export const cents = (amount: string): number => Math.round(Number(amount) * 100);

/**
 * ``part`` of ``whole`` in percent, both whole numbers and ``whole`` above zero. The thousand
 * comes before the division: 57 of 100 are 570 tenths, where 0.57 * 1000 is 569.99….
 */
export function cutPercent(part: number, whole: number): string {
  const tenths = Math.floor((part * 1000) / whole);
  return percentText(`${String(Math.floor(tenths / 10))}.${String(tenths % 10)}`);
}
