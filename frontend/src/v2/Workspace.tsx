/**
 * The V2 Preview workspace: the dashboard's own frame and sidebar (where the
 * V2 Prototype group lights up), or with V2.5 release 1 open a frame of its own
 * (``menu/Menu``), and the page the address names. Loaded only from a build made with the
 * preview on (``flag``); a page that fails to render is contained, as in the dashboard.
 */
import { Suspense } from 'react';
import { PageBoundary, Redirect } from '../app/App';
import { releaseOpen } from '../app/releases';
import { useLocation } from '../app/router';
import { Header } from '../components/shell/Header';
import { Shell } from '../components/shell/Shell';
import { ButtonLink } from '../components/ui/Button';
import { Page } from '../components/ui/Page';
import { PageHeader } from '../components/ui/PageHeader';
import { Skeleton } from '../components/ui/States';
import v2 from './V2.module.css';
import { SECTION } from './copy';
import { V2_HOME, V2_PUBLIC, V2_ROOT } from './flag';
import { Menu, MenuBar } from './menu/Menu';
import { COPY } from './profile';
import { PUBLIC_PARTS } from './public/parts';
import { t } from './messages';
import { v2RouteFor } from './routes';

export default function Workspace() {
  // The public demo's workflow reads, on the visitor's session (``public/Scope``).
  return PUBLIC_PARTS ? (
    <PUBLIC_PARTS.SessionScope>
      <Pages />
    </PUBLIC_PARTS.SessionScope>
  ) : (
    <Pages />
  );
}

/** Every page of the workspace belongs to release 1, so its look comes with that release. */
const LOOK = releaseOpen(1) ? 'v25' : undefined;
/** So does its frame: the workspace's own menu instead of the dashboard's sidebar and headers. */
const FRAME = releaseOpen(1) ? { menu: Menu, bar: MenuBar } : undefined;

function Pages() {
  const { pathname } = useLocation();
  // The public demo opens on its Portfolio: /v2 leads there (its About page is /v2/about).
  if (V2_PUBLIC && pathname === V2_ROOT) return <Redirect to={V2_HOME} />;
  const route = v2RouteFor(pathname);
  return (
    <Shell look={LOOK} frame={FRAME}>
      {/* V2's own adjustments of shared controls apply inside this box only (V2.module.css). */}
      <div className={v2.scope}>
        {route ? (
          <PageBoundary key={route.path} section={t(SECTION)} page={t(route.label)}>
            <Suspense
              fallback={
                <Page>
                  <Skeleton label={t('Loading the page')} rows={4} rowHeight={120} />
                </Page>
              }
            >
              <route.page />
            </Suspense>
          </PageBoundary>
        ) : (
          <>
            <Header section={t(SECTION)} page={t('Not found')} />
            <Page>
              <PageHeader eyebrow={t('Not found')} title={t(COPY.notFoundTitle)}>
                {t(COPY.notFoundBody)}
              </PageHeader>
              <ButtonLink to={V2_HOME} variant="secondary">
                {V2_PUBLIC ? t('Portfolio') : t(COPY.homeLabel)}
              </ButtonLink>
            </Page>
          </>
        )}
      </div>
    </Shell>
  );
}
