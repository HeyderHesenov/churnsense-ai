/**
 * The frame every page sits in: the sidebar (a collapsible column on wide
 * screens, a drawer at 860 px and below) and the main column. Pages render
 * their own header through ``Header``, which reads the controls from here.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { useLocation } from '../../app/router';
import { arrive } from '../../lib/arrive';
import { allowEntrance, PAGE_MS } from '../../lib/motion';
import { readPreference, writePreference } from '../../lib/preferences';
import { SMALL_SCREEN, useMediaQuery } from '../../lib/useMediaQuery';
import { Toaster } from '../ui/Toast';
import { Sidebar, type SidebarProps } from './Sidebar';
import styles from './Shell.module.css';
import { t } from '../../i18n/shared';

/** The page's content: the skip link's target, and where a page-wide retry leaves the reader. */
export const MAIN_ID = 'main';

interface ShellState {
  expanded: boolean;
  toggleSidebar: () => void;
  drawerOpen: boolean;
  openDrawer: () => void;
  menuButton: RefObject<HTMLButtonElement | null>;
}

const ShellContext = createContext<ShellState | null>(null);

export function useShell(): ShellState {
  const state = useContext(ShellContext);
  if (!state) throw new Error('useShell must be used inside <Shell>');
  return state;
}

interface ShellProps {
  children: ReactNode;
  /** The navigation: the dashboard's own, or the V2 Preview workspace's. */
  sidebar?: ComponentType<SidebarProps>;
  /** The look of an open V2.5 release (``styles/v25.css``); without it the page keeps today's. */
  look?: 'v25' | undefined;
}

export function Shell({ children, sidebar: Navigation = Sidebar, look }: ShellProps) {
  const [expanded, setExpanded] = useState(() => readPreference('sidebar') !== 'collapsed');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const small = useMediaQuery(SMALL_SCREEN);
  const menuButton = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const { pathname } = useLocation();

  const toggleSidebar = useCallback(() => {
    writePreference('sidebar', expanded ? 'collapsed' : 'expanded');
    setExpanded(!expanded);
  }, [expanded]);
  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  // Committed at once, so the page is no longer inert when focus returns to it.
  const closeDrawer = useCallback(() => {
    flushSync(() => setDrawerOpen(false));
    menuButton.current?.focus();
  }, []);

  // The drawer closes on a new page, and when the window widens past it (it
  // is no longer a drawer). Adjusted while rendering, not in an effect, so no
  // frame ever shows it open.
  const [seen, setSeen] = useState({ pathname, small });
  if (seen.pathname !== pathname || seen.small !== small) {
    if (seen.pathname !== pathname || !small) setDrawerOpen(false);
    setSeen({ pathname, small });
  }

  // A new page starts at the top, with focus on it so a screen reader
  // announces it. Not on the first load: that page has focus already. In the
  // look of an open release, Back returns to where the page was left.
  const shownPath = useRef(pathname);
  // Each page's cards rise as it opens, then stay still (lib/motion).
  useEffect(() => {
    allowEntrance(main.current, PAGE_MS);
  }, [pathname]);
  useEffect(() => {
    if (shownPath.current === pathname) return undefined;
    shownPath.current = pathname;
    if (look) return arrive(main.current);
    window.scrollTo(0, 0);
    main.current?.focus();
    return undefined;
  }, [pathname, look]);

  const state = useMemo(
    () => ({ expanded, toggleSidebar, drawerOpen, openDrawer, menuButton }),
    [expanded, toggleSidebar, drawerOpen, openDrawer],
  );

  return (
    <ShellContext.Provider value={state}>
      <div className={styles.root} data-look={look}>
        {/* The first stop for a keyboard: past the navigation, straight to the page. */}
        <a
          href={`#${MAIN_ID}`}
          className={styles.skip}
          onClick={(event) => {
            event.preventDefault();
            main.current?.focus();
          }}
        >
          {t('Skip to content')}
        </a>
        <Navigation
          expanded={expanded || small}
          collapsed={!expanded && !small}
          drawer={small}
          open={drawerOpen}
          onClose={closeDrawer}
        />
        {small && drawerOpen && (
          <button
            type="button"
            className={styles.backdrop}
            onClick={closeDrawer}
            aria-label={t('Close navigation menu')}
            tabIndex={-1}
          />
        )}
        <main
          ref={main}
          className={styles.main}
          tabIndex={-1}
          id={MAIN_ID}
          inert={small && drawerOpen}
          // Entrance animations run only while "on" (lib/motion); set from there, not here.
          data-anim="on"
        >
          {children}
        </main>
        <Toaster />
      </div>
    </ShellContext.Provider>
  );
}
