/**
 * The V2 Preview's pages. The sidebar groups them by where their data comes
 * from - your own file, or the synthetic demo - so the two are never read as
 * one experience. The M1 Data Hub and the M2 Workbench read nothing stored; the
 * local workflow's pages (M3 Actions, M4 Measure) read and change the workflow's
 * local SQLite file through ``/api/v2/workflow``, which the API serves only with
 * its workflow switch on as well.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { icons } from '../components/icons';
import { releaseOpen, type Release } from '../app/releases';
import { V25_HISTORY } from '../app/words';
import { COPY } from './profile';

export const V2_GROUPS = ['Start', 'Your file', 'Synthetic demo', COPY.workflowGroup] as const;

export interface V2Route {
  path: string;
  label: string;
  description: string;
  group: (typeof V2_GROUPS)[number];
  icon: keyof typeof icons;
  page: LazyExoticComponent<ComponentType>;
  /** A page reached from another (an account from the list): the link it lights up. */
  under?: string;
  /** The V2.5 release that brings the page: while it is closed the address has no page. */
  release?: Release;
}

export const V2_ROUTES: readonly V2Route[] = [
  {
    path: '/v2',
    label: COPY.homeLabel,
    description: COPY.homeDescription,
    group: 'Start',
    icon: 'overview',
    page: lazy(() => import('./pages/HomePage')),
  },
  {
    path: '/v2/about',
    label: COPY.footLink,
    description: COPY.homeDescription,
    group: 'Start',
    icon: 'overview',
    page: lazy(() => import('./pages/HomePage')),
  },
  {
    path: '/v2/data-hub',
    label: 'Data Hub',
    description: 'Check an account file',
    group: 'Your file',
    icon: 'upload',
    page: lazy<ComponentType>(() =>
      V25_HISTORY ? import('./pages/dataFiles/DataFilesPage') : import('./pages/DataHubPage'),
    ),
  },
  {
    path: '/v2/portfolio',
    label: 'Portfolio',
    description: 'Signals and MRR by currency',
    group: 'Synthetic demo',
    icon: 'performance',
    page: lazy(() =>
      releaseOpen(1)
        ? import('./pages/portfolio/PortfolioRulesPage')
        : import('./pages/PortfolioPage'),
    ),
  },
  {
    path: '/v2/accounts',
    label: 'Accounts',
    description: 'Prioritised by the rules',
    group: 'Synthetic demo',
    icon: 'explorer',
    page: lazy(() =>
      releaseOpen(1)
        ? import('./pages/accounts/AccountsRulesPage')
        : import('./pages/AccountsPage'),
    ),
  },
  {
    path: '/v2/account',
    label: 'Account',
    description: 'One account’s evidence',
    group: 'Synthetic demo',
    icon: 'customer',
    page: lazy(() =>
      releaseOpen(1) ? import('./pages/account/AccountRulesPage') : import('./pages/AccountPage'),
    ),
    under: '/v2/accounts',
  },
  // Dropped from a build of another release, with its page (``app/words``).
  ...(V25_HISTORY
    ? [
        {
          path: '/v2/cohorts',
          label: 'Cohorts',
          description: 'How long customers stay',
          group: 'Synthetic demo',
          icon: 'performance',
          page: lazy(() => import('./pages/cohorts/CohortsPage')),
          release: 2,
        } as const,
      ]
    : []),
  {
    path: '/v2/actions',
    label: 'Actions',
    description: 'Retention tasks, approved by a person',
    group: COPY.workflowGroup,
    icon: 'check',
    page: lazy(() =>
      releaseOpen(1) ? import('./pages/ActionsRulesPage') : import('./pages/ActionsPage'),
    ),
  },
  {
    path: '/v2/actions/task',
    label: 'Task',
    description: 'Retention tasks, approved by a person',
    group: COPY.workflowGroup,
    icon: 'check',
    page: lazy(() => import('./pages/TaskPage')),
    under: '/v2/actions',
    release: 1,
  },
  {
    path: '/v2/measure',
    label: 'Measure',
    description: 'Outcomes, retention and experiments',
    group: COPY.workflowGroup,
    icon: 'performance',
    page: lazy(() =>
      releaseOpen(1) ? import('./pages/MeasureRulesPage') : import('./pages/MeasurePage'),
    ),
  },
];

export function v2RouteFor(pathname: string): V2Route | undefined {
  return V2_ROUTES.find(
    ({ path, release }) => path === pathname && (release === undefined || releaseOpen(release)),
  );
}
