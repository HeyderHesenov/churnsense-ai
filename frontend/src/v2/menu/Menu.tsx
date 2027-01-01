/**
 * The SaaS workspace's frame, V2.5 release 1: its menu, and on a phone the bar that opens it.
 *
 * The menu lists only pages that exist. At its foot stand the language, the menu's width, the
 * way to the other workspace and the page about the demo, so the pages below need no bar of
 * their own (``Header`` keeps only the browser's title there).
 */
import { useRef } from 'react';
import { OVERVIEW_PATH } from '../../app/routes';
import { Link, useLocation } from '../../app/router';
import { V25_HISTORY } from '../../app/words';
import { useModalDrawer, type SidebarProps } from '../../components/shell/Sidebar';
import { useShell } from '../../components/shell/Shell';
import { LANGUAGES, setLanguage, useLanguage } from '../../i18n/lang';
import { cx } from '../../lib/style';
import { V2_ABOUT } from '../flag';
import { t } from '../messages';
import { litPath } from '../nav';
import { COPY } from '../profile';
import { menuIcons } from './icons';
import styles from './Menu.module.css';

/** The pages in the order of the work, in the design's groups. */
export const MENU = [
  [
    { path: '/v2/portfolio', label: 'Portfolio', icon: 'portfolio' },
    { path: '/v2/accounts', label: 'Accounts', icon: 'accounts' },
    ...(V25_HISTORY ? [{ path: '/v2/cohorts', label: 'Cohorts', icon: 'cohorts' } as const] : []),
  ],
  [
    { path: '/v2/actions', label: 'Actions', icon: 'actions' },
    { path: '/v2/measure', label: 'Measure', icon: 'measure' },
  ],
  [{ path: '/v2/data-hub', label: 'Data Hub', icon: 'dataHub' }],
] as const;

export function Menu({ expanded, collapsed, drawer, open, onClose }: SidebarProps) {
  const { pathname } = useLocation();
  const { toggleSidebar } = useShell();
  const aside = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useModalDrawer(aside, closeButton, { drawer, open, onClose });
  const lit = litPath(pathname);
  /** In an open drawer: close it, even for the page already shown. */
  const onFollow = drawer && open ? onClose : undefined;

  /** A link's words, or in the narrow menu its icon with the words as its name and hint. */
  const link = (to: string, icon: keyof typeof menuIcons, label: string, name = label) => ({
    to,
    'aria-label': name,
    title: expanded ? undefined : label,
    onClick: onFollow,
    children: (
      <>
        {menuIcons[icon]}
        {expanded && <span>{label}</span>}
      </>
    ),
  });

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
      <div className={styles.inner}>
        {expanded && (
          <div className={styles.head}>
            <span className={styles.names}>
              <Logo />
              <span className={styles.space}>{t('SaaS workspace')}</span>
            </span>
            {drawer && (
              <button
                ref={closeButton}
                type="button"
                className={styles.close}
                onClick={onClose}
                aria-label={t('Close menu')}
              >
                {menuIcons.close}
              </button>
            )}
          </div>
        )}
        <nav aria-label={t('Pages')} className={styles.pages}>
          {MENU.map((group) => (
            <div key={group[0].path} className={styles.group}>
              {group.map(({ path, label, icon }) => (
                <Link
                  key={path}
                  className={styles.item}
                  aria-current={path === lit ? 'page' : undefined}
                  {...link(path, icon, t(label))}
                />
              ))}
            </div>
          ))}
        </nav>
        <div className={styles.foot}>
          <Languages />
          {!drawer && (
            <button
              type="button"
              className={styles.item}
              onClick={toggleSidebar}
              aria-expanded={expanded}
              aria-label={expanded ? t('Collapse the menu') : t('Expand the menu')}
              title={expanded ? undefined : t('Expand the menu')}
            >
              {menuIcons.collapse}
              {expanded && <span>{t('Collapse')}</span>}
            </button>
          )}
          <Link
            className={styles.item}
            {...link(OVERVIEW_PATH, 'swap', t('Telecom sample'), t('Go to Telecom sample'))}
          />
          <Link
            className={cx(styles.item, styles.about)}
            aria-current={pathname === V2_ABOUT ? 'page' : undefined}
            {...link(V2_ABOUT, 'about', t(COPY.footLink))}
          />
        </div>
      </div>
    </aside>
  );
}

/** The three languages, each a press away. Only words and formats change (``i18n/lang``). */
function Languages() {
  const lang = useLanguage();
  return (
    <div role="group" aria-label={t('Language')} translate="no" className={styles.languages}>
      {LANGUAGES.map(({ code, name, short }) => (
        <button
          key={code}
          type="button"
          lang={code}
          title={name}
          // The name holds what the button shows (WCAG 2.5.3).
          aria-label={`${short}, ${name}`}
          aria-pressed={code === lang}
          className={styles.language}
          onClick={() => setLanguage(code)}
        >
          {short}
        </button>
      ))}
    </div>
  );
}

/** On a phone: the menu's button and the product's name, above every page. */
export function MenuBar() {
  const { drawerOpen, openDrawer, menuButton } = useShell();
  return (
    <header className={styles.bar} inert={drawerOpen}>
      <button
        ref={menuButton}
        type="button"
        className={styles.openMenu}
        onClick={openDrawer}
        aria-label={t('Open menu')}
        aria-expanded={drawerOpen}
        aria-controls="navigation"
      >
        {menuIcons.open}
      </button>
      <Logo />
    </header>
  );
}

function Logo() {
  return (
    <span className={styles.logo} translate="no">
      ChurnSense
    </span>
  );
}
