import { useEffect, type ReactNode } from 'react';
import { t } from '../../i18n/shared';
import { icons, Logo } from '../icons';
import { LanguageSelector } from './LanguageSelector';
import { useShell } from './Shell';
import styles from './Shell.module.css';

interface HeaderProps {
  /**
   * The breadcrumb: a shared English name ("Book", "Executive overview") is
   * put in the reader's language here; anything else is shown as given, so a
   * page passes its own words already translated.
   */
  section: string;
  page: string;
  /** ``page`` is data (an account's name): shown as given and marked never translated. */
  pageAsWritten?: boolean;
  /** The page's own controls, right-aligned. */
  children?: ReactNode;
  /** A search box between the breadcrumb and the actions (the overview's). */
  search?: ReactNode;
  /** The overview names the product in its header on small screens. */
  brandOnSmall?: boolean;
}

export function Header({
  section,
  page,
  pageAsWritten = false,
  children,
  search,
  brandOnSmall = false,
}: HeaderProps) {
  const { expanded, toggleSidebar, drawerOpen, openDrawer, menuButton, framed } = useShell();
  const title = t.known(page);
  // The tab names the page, in the reader's language.
  useEffect(() => {
    document.title = `ChurnSense AI — ${title}`;
  }, [title]);
  // The frame of an open V2.5 release has no bar: the menu holds the language, the menu's
  // width and the way about, and a page shows its own controls itself.
  if (framed) return null;
  return (
    <header className={styles.header}>
      <button
        ref={menuButton}
        type="button"
        className={`${styles.menuButton} ${styles.showSm}`}
        onClick={openDrawer}
        aria-label={t('Open navigation menu')}
        aria-expanded={drawerOpen}
        aria-controls="navigation"
      >
        <icons.menu size={18} />
      </button>
      {brandOnSmall && (
        <span className={`${styles.headerBrand} ${styles.showSm}`}>
          <Logo size={22} />
          ChurnSense AI
        </span>
      )}
      <button
        type="button"
        className={`${styles.iconButton} ${styles.hideSm}`}
        onClick={toggleSidebar}
        aria-label={expanded ? t('Collapse sidebar') : t('Expand sidebar')}
        aria-expanded={expanded}
      >
        <icons.sidebar />
      </button>
      <nav
        aria-label={t('Breadcrumb')}
        className={`${styles.crumbs} ${brandOnSmall ? styles.hideSm : ''}`}
      >
        <span>{t.known(section)}</span>
        <span aria-hidden="true">/</span>
        <span
          className={styles.crumbCurrent}
          aria-current="page"
          translate={pageAsWritten ? 'no' : undefined}
        >
          {title}
        </span>
      </nav>
      {search && <div className={styles.search}>{search}</div>}
      <div className={styles.actions}>
        {children}
        <LanguageSelector />
      </div>
    </header>
  );
}
