/**
 * The app: the shell around the page the address names. Each page is loaded
 * on first visit, and a page that fails to render is contained - the shell
 * and the other pages keep working, and the failed one can be tried again.
 */
import { Component, lazy, Suspense, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { Header } from '../components/shell/Header';
import { Shell } from '../components/shell/Shell';
import { ButtonLink } from '../components/ui/Button';
import { Page } from '../components/ui/Page';
import { PageHeader } from '../components/ui/PageHeader';
import { ErrorState, Skeleton } from '../components/ui/States';
import { useLanguage } from '../i18n/lang';
import { t } from '../i18n/shared';
import { isV2Path } from '../v2/flag';
import { useLocation } from './router';
import { routeFor } from './routes';

/**
 * The V2 workspace, in a build made with the local preview or the public demo on;
 * otherwise ``null``, and the workspace's code is left out of the build (``v2/flag``).
 * Both switches are read here, in this module, so the bundler sees the condition and
 * drops the import from a default build.
 */
const V2Workspace =
  import.meta.env.VITE_CHURNSENSE_V2_PREVIEW === '1' ||
  import.meta.env.VITE_CHURNSENSE_V2_PUBLIC === '1'
    ? lazy(() => import('../v2/Workspace'))
    : null;

export function App() {
  const { pathname } = useLocation();
  // Read here so a change of language renders the whole app again, in place:
  // the page, its address, its loaded data and anything held in memory stay.
  const lang = useLanguage();
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  if (V2Workspace && isV2Path(pathname)) {
    return (
      <Suspense fallback={<PageLoading />}>
        <V2Workspace />
      </Suspense>
    );
  }
  const route = routeFor(pathname);
  return (
    <Shell>
      {route ? (
        // Keyed by page, so a failure on one page is forgotten on the next.
        <PageBoundary key={route.path} section={t(route.group)} page={t(route.label)}>
          <Suspense fallback={<PageLoading />}>
            <route.page />
          </Suspense>
        </PageBoundary>
      ) : (
        <NotFound />
      )}
    </Shell>
  );
}

function PageLoading() {
  return (
    <Page>
      <Skeleton label={t('Loading the page')} rows={4} rowHeight={120} />
    </Page>
  );
}

function NotFound() {
  return (
    <>
      <Header section="ChurnSense AI" page={t('Not found')} />
      <Page>
        <PageHeader eyebrow={t('Not found')} title={t('There is no page here')}>
          {t('The address does not match any page of the dashboard.')}
        </PageHeader>
        <ButtonLink to="/" variant="secondary" aria-label={t('Go to the executive overview')}>
          {t('Executive overview')}
        </ButtonLink>
      </Page>
    </>
  );
}

interface BoundaryProps {
  section: string;
  page: string;
  children: ReactNode;
}

/** This address without its fragment: following a link to the same fragment only scrolls. */
function reloadAddress(): string {
  const { origin, pathname, search } = window.location;
  return `${origin}${pathname}${search}`;
}

/**
 * Contains a page that throws while rendering; its message is never shown.
 * The way back is a full load of the same address: a page whose code failed
 * to download stays failed in this load (``lazy`` keeps the error), and after
 * a rebuild only a fresh load knows the new file names.
 */
export class PageBoundary extends Component<BoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    // For whoever runs the dashboard: the console of their own browser.
    console.error('A page failed to render', error, info.componentStack);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <>
        <Header section={this.props.section} page={this.props.page} />
        <Page>
          <ErrorState
            action={<ButtonLink href={reloadAddress()}>{t('Reload the page')}</ButtonLink>}
          >
            {t('This page could not be shown.')}
          </ErrorState>
        </Page>
      </>
    );
  }
}
