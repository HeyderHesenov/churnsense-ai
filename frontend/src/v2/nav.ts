/**
 * The V2 Prototype group of the sidebar: its pages, without their code. Kept
 * apart from ``routes`` (which loads each page lazily) so the sidebar's entry
 * point imports no page: a default build leaves all of this out.
 */
import { releaseOpen } from '../app/releases';
import type { icons } from '../components/icons';

export interface V2NavItem {
  path: string;
  /** English source; shown through ``t``. */
  label: string;
  description: string;
  icon: keyof typeof icons;
}

/** The pages listed in the sidebar, in the design's order. Preview home is reached from its footer. */
export const V2_NAV: readonly V2NavItem[] = [
  {
    path: '/v2/data-hub',
    label: 'Data Hub',
    description: 'Check an account file',
    icon: 'dataHub',
  },
  {
    path: '/v2/portfolio',
    label: 'Portfolio',
    description: 'Signals and MRR by currency',
    icon: 'portfolio',
  },
  {
    path: '/v2/accounts',
    label: 'Accounts',
    description: 'Prioritised by the rules',
    icon: 'accounts',
  },
  {
    path: '/v2/actions',
    label: 'Actions',
    description: 'Retention tasks, approved by a person',
    icon: 'check',
  },
  {
    path: '/v2/measure',
    label: 'Measure',
    description: 'Outcomes, retention and experiments',
    icon: 'performance',
  },
];

/** The page a menu lights up: an account or a task lights up the list it came from. */
export function litPath(pathname: string): string {
  if (pathname === '/v2/actions/task' && releaseOpen(1)) return '/v2/actions';
  return pathname === '/v2/account' ? '/v2/accounts' : pathname;
}
