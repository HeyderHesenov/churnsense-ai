/**
 * Which V2.5 releases this build opens. Vite writes the value into the bundle, so a
 * release is opened, and taken back, by a build. A page of a closed release is the page
 * that was there before it.
 */
import { parseReleases, type Release } from './releaseList';

export type { Release };

const value: unknown = import.meta.env.VITE_CHURNSENSE_V25_RELEASES;
const OPEN = parseReleases(typeof value === 'string' ? value : undefined);

export function releaseOpen(release: Release): boolean {
  return OPEN.has(release);
}
