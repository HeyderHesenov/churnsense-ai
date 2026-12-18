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
import { isV2Path, V2_HOME } from '../v2/flag';
import { navigate, useLocation } from './router';
import { OVERVIEW_PATH, routeFor } from './routes';

/**
 * The public V2 demo's build (``npm run build:public-v2``): there the V2 workspace is the
 * home. ``/`` is replaced by the workspace's home (``V2_HOME``, the Portfolio), and an address
 * no page has gets the workspace's own Not found page. The dashboard's pages stay at their
 * addresses, secondary, the overview at ``/overview`` (``routes``). Read here, like the
 * switches below.
 */
const PUBLIC_V2 = import.meta.env.VITE_CHURNSENSE_V2_PUBLIC === '1';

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
  if (PUBLIC_V2 && pathname === '/') return <Redirect to={V2_HOME} />;
  const route = routeFor(pathname);
  if (V2Workspace && (isV2Path(pathname) || (PUBLIC_V2 && !route))) {
    return (
      <Suspense fallback={<PageLoading />}>
        <V2Workspace />
      </Suspense>
    );
  }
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

/**
 * An address that only leads elsewhere (``/`` in the public V2 demo's build): the same entry
 * of the history becomes ``to``, keeping the query (a language, say) and the fragment. Back
 * does not return to the old address, so it never bounces.
 */
export function Redirect({ to }: { to: string }) {
  useEffect(() => {
    const { search, hash } = window.location;
    navigate(`${to}${search}${hash}`, { replace: true });
  }, [to]);
  return <PageLoading />;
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
        <ButtonLink
          to={OVERVIEW_PATH}
          variant="secondary"
          aria-label={t('Go to the executive overview')}
        >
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
