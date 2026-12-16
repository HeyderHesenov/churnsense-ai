import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link, useLocation } from '../../app/router';
import { NAV_GROUPS, ROUTES, type Route } from '../../app/routes';
import { t } from '../../i18n/shared';
import { int } from '../../lib/format';
import { readPreference, writePreference } from '../../lib/preferences';
import { V2EntryLink, V2SidebarFoot } from '../../v2/EntryLink';
import { isV2Path, V2_ON, V2_PUBLIC } from '../../v2/flag';
import { icons } from '../icons';
import { useDataSource } from '../ui/DataSourceNote';
import styles from './Shell.module.css';

export interface SidebarProps {
  /** Labels and the guide are shown. */
  expanded: boolean;
  /** The narrow icon column of a wide screen. */
  collapsed: boolean;
  /** At 860 px and below the sidebar is an off-canvas drawer. */
  drawer: boolean;
  open: boolean;
  onClose: () => void;
}

const FOCUSABLE = 'a[href], button:not([disabled])';

/**
 * The dashboard's pages the sidebar lists. In the public V2 demo's build ``/`` opens the
 * demo (``app/App``), so the overview is no destination there and is not listed; the other
 * pages stay, secondary to the demo.
 */
const LISTED = V2_PUBLIC ? ROUTES.filter((route) => route.path !== '/') : ROUTES;

/**
 * The getting-started guide: three pages, in the order a newcomer needs them. Its first is
 * the overview, so the public V2 demo's build, which lists no overview, shows no guide.
 */
const GUIDE = [
  { path: '/', title: 'See where risk sits', note: 'Overview, 1 minute' },
  { path: '/performance', title: 'Check you can trust it', note: 'Performance and explanations' },
  { path: '/simulator', title: 'Plan a campaign', note: 'Pick a cut-off, compare scenarios' },
] as const;

/**
 * While the drawer is open it is modal: focus starts on its close button, Esc
 * closes it, and Tab cycles within ``aside``. Every sidebar's drawer behaves so.
 */
export function useModalDrawer(
  aside: RefObject<HTMLElement | null>,
  closeButton: RefObject<HTMLButtonElement | null>,
  { drawer, open, onClose }: Pick<SidebarProps, 'drawer' | 'open' | 'onClose'>,
): void {
  useEffect(() => {
    if (!drawer || !open) return;
    closeButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !aside.current) return;
      const items = Array.from(aside.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [aside, closeButton, drawer, open, onClose]);
}

export function Sidebar({ expanded, collapsed, drawer, open, onClose }: SidebarProps) {
  const { pathname } = useLocation();
  // The V2 Prototype's pages share this sidebar; their footer is the preview's own,
  // and they ask the dashboard's API for nothing.
  const v2Page = isV2Path(pathname);
  const onV2 = V2_ON && v2Page;
  const aside = useRef<HTMLElement>(null);
  const nav = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [guide, setGuide] = useState(() => readPreference('guide') !== 'hidden');
  /** In an open drawer: close it, even for the page already shown. */
  const onFollow = drawer && open ? onClose : undefined;

  const hideGuide = () => {
    writePreference('guide', 'hidden');
    // The button leaves with the card; focus goes to the page's own link, not to the document.
    const links = nav.current;
    (
      links?.querySelector<HTMLElement>('[aria-current="page"]') ??
      links?.querySelector<HTMLElement>('a[href]')
    )?.focus();
    setGuide(false);
  };

  useModalDrawer(aside, closeButton, { drawer, open, onClose });

  return (
    // A closed drawer is off screen: inert, so focus and screen readers skip it.
    <aside
      ref={aside}
      className={styles.side}
      data-collapsed={collapsed}
      data-open={drawer && open}
      id="navigation"
      aria-label={t('Navigation')}
      inert={drawer && !open}
      {...(drawer && open ? { role: 'dialog', 'aria-modal': true } : {})}
    >
      <div className={styles.brand}>
        {expanded ? (
          <div className={styles.brandText}>
            <span className={styles.brandName} role="img" aria-label="ChurnSense AI">
              <span className={styles.brandInk} aria-hidden="true">
                ChurnSense
              </span>
              <span className={styles.brandAi} aria-hidden="true">
                AI
              </span>
            </span>
            <span className={styles.brandTag}>{t('Retention intelligence')}</span>
          </div>
        ) : (
          <span className={styles.brandTile} role="img" aria-label="ChurnSense AI">
            <span className={styles.brandC} aria-hidden="true">
              C
            </span>
          </span>
        )}
        <button
          ref={closeButton}
          type="button"
          className={`${styles.closeButton} ${styles.showSm}`}
          onClick={onClose}
          aria-label={t('Close navigation menu')}
        >
          <icons.close size={14} />
        </button>
      </div>
      <nav ref={nav} aria-label={t('Sections')} className={styles.nav}>
        {NAV_GROUPS.map((group) => (
          // Named whether or not its label is shown: a collapsed rail still has groups.
          <div key={group} role="group" aria-label={t(group)} className={styles.navGroup}>
            {expanded && (
              <span className={styles.group} aria-hidden="true">
                {t(group)}
              </span>
            )}
            {LISTED.filter((route) => route.navGroup === group).map((route) =>
              // A V2 page asks the dashboard's API for nothing, the book's size included.
              route.path === '/explorer' && !v2Page ? (
                <ExplorerItem
                  key={route.path}
                  route={route}
                  expanded={expanded}
                  current={route.path === pathname}
                  onFollow={onFollow}
                />
              ) : (
                <NavItem
                  key={route.path}
                  route={route}
                  expanded={expanded}
                  current={route.path === pathname}
                  count={undefined}
                  onFollow={onFollow}
                />
              ),
            )}
          </div>
        ))}
        {/* Only in a build made with a V2 profile on: otherwise left out of the bundle. */}
        {V2_ON && <V2EntryLink expanded={expanded} pathname={pathname} onFollow={onFollow} />}
      </nav>
      {expanded && (
        <div className={styles.foot}>
          {onV2 ? (
            <V2SidebarFoot onFollow={onFollow} />
          ) : (
            <>
              {guide && !V2_PUBLIC && (
                <Guide pathname={pathname} onHide={hideGuide} onFollow={onFollow} />
              )}
              <p className={styles.disclaimer}>
                {t(
                  'Decision support, not a decision system. A probability is similarity to past churners, not a causal claim.',
                )}
              </p>
            </>
          )}
        </div>
      )}
    </aside>
  );
}

/** The explorer lists the book: its size, as the service states it, and nothing without it. */
function ExplorerItem(props: Omit<Parameters<typeof NavItem>[0], 'count'>) {
  const bookSize = useDataSource()?.customers;
  return <NavItem {...props} count={bookSize} />;
}

function NavItem({
  route,
  expanded,
  current,
  count,
  onFollow,
}: {
  route: Route;
  expanded: boolean;
  current: boolean;
  /** The customers the page lists, shown as a badge. */
  count: number | undefined;
  onFollow: (() => void) | undefined;
}) {
  const Icon = icons[route.icon];
  const badge = expanded && count !== undefined ? int(count) : null;
  // The name holds every word the link shows, in order (WCAG 2.5.3), and the
  // same words on a collapsed rail, where only the icon shows.
  const label = t(route.label);
  const note = t(route.description);
  const name =
    count === undefined || !expanded
      ? t('{0}: {1}', label, note)
      : t('{0}: {1}, {2} customers', label, note, count);
  return (
    <Link
      to={route.path}
      className={styles.navLink}
      aria-label={name}
      aria-current={current ? 'page' : undefined}
      onClick={onFollow}
    >
      <Icon />
      {expanded && (
        <>
          {/* The spaces render as nothing in a flex box; they keep the words apart in the text. */}
          <span className={styles.navText}>
            <span className={styles.navLabel}>{label}</span>{' '}
            <span className={styles.navNote}>{note}</span>
          </span>
          {badge !== null && (
            <>
              {' '}
              <span className={styles.badge}>{badge}</span>
            </>
          )}
        </>
      )}
    </Link>
  );
}

/** Three steps for a first visit; dismissed once, remembered as a UI preference. */
function Guide({
  pathname,
  onHide,
  onFollow,
}: {
  pathname: string;
  onHide: () => void;
  onFollow: (() => void) | undefined;
}) {
  return (
    <section className={styles.guide} aria-label={t('Getting started')}>
      <div className={styles.guideHead}>
        <span className={styles.guideTitle}>{t('New here? Start with three steps')}</span>
        <button
          type="button"
          className={styles.guideClose}
          onClick={onHide}
          aria-label={t('Hide the getting started guide')}
        >
          <icons.close size={12} strokeWidth={2.4} />
        </button>
      </div>
      <ol className={styles.steps}>
        {GUIDE.map((step, i) => {
          const here = step.path === pathname;
          return (
            <li key={step.path}>
              <Link
                to={step.path}
                className={styles.step}
                aria-current={here ? 'step' : undefined}
                onClick={onFollow}
              >
                <span className={styles.stepNumber} aria-hidden="true">
                  {i + 1}
                </span>
                <span className={styles.stepText}>
                  <span className={styles.stepTitle}>{t(step.title)}</span>
                  <span className={here ? styles.stepHere : styles.stepNote}>
                    {here ? t('you are here') : t(step.note)}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
