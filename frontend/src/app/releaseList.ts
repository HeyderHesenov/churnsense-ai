/**
 * The V2.5 releases a build opens, read from ``VITE_CHURNSENSE_V25_RELEASES``: empty for
 * none, then ``1``, ``1,2`` and so on. Apart from ``releases`` because the build itself
 * (``vite.config.ts``) reads the same value, where ``import.meta.env`` does not exist.
 */

/** What each release brings is listed in the V2.5 plan; the pages ask by number. */
export const RELEASES = [1, 2, 3, 4, 5, 6] as const;
export type Release = (typeof RELEASES)[number];

export const RELEASES_SWITCH = 'VITE_CHURNSENSE_V25_RELEASES';

/**
 * The releases ``value`` opens. Anything but a list of known releases is refused, so a
 * slip in a deployment's value stops the build instead of quietly opening nothing.
 */
export function parseReleases(value: string | undefined): ReadonlySet<Release> {
  const text = (value ?? '').trim();
  if (text === '') return new Set();
  return new Set(
    text.split(',').map((part) => {
      const release = RELEASES.find((known) => String(known) === part.trim());
      if (release === undefined) {
        throw new Error(
          `${RELEASES_SWITCH}=${text} is not a list of releases: use numbers from 1 to 6, such as "1,2".`,
        );
      }
      return release;
    }),
  );
}
