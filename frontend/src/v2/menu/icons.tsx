/** The menu's own icons, as the design draws them: 24 units, one line of 1.75, decorative. */
import type { ReactNode } from 'react';

function drawn(paths: ReactNode, size = 20) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths}
    </svg>
  );
}

export const menuIcons = {
  portfolio: drawn(
    <>
      <path d="M12 4a8 8 0 1 0 8 8h-8z" />
      <path d="M15 3.6A8 8 0 0 1 20.4 9H15z" />
    </>,
  ),
  accounts: drawn(<path d="M5 20V6l7-3v17M12 9h7v11M3 20h18M8 9h1M8 13h1M15 13h1" />),
  cohorts: drawn(<path d="M4 4h5v5H4zM4 11.5h5v5H4zM11.5 4h5v5h-5z" />),
  actions: drawn(
    <path d="M10 6h10M10 12h10M10 18h10M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17" />,
  ),
  measure: drawn(<path d="M4 20V13M10 20V8M16 20V4M21 20H3" />),
  dataHub: drawn(
    <>
      <ellipse cx="12" cy="6" rx="7" ry="3" />
      <path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" />
    </>,
  ),
  collapse: drawn(
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <path d="M9 4.5v15" />
    </>,
  ),
  swap: drawn(<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" />),
  about: drawn(
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11.5v4.5M12 8h0" />
    </>,
    16,
  ),
  open: drawn(<path d="M4 7h16M4 12h16M4 17h10" />, 22),
  close: drawn(<path d="M6 6l12 12M18 6L6 18" />, 18),
};
