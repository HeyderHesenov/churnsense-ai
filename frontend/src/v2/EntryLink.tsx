/**
 * The dashboard's way into the V2 Prototype: a group of its own at the foot of
 * the shared sidebar, after a rule and with a "local" pill, and the footer the
 * sidebar shows on a V2 page. Shown only in a build made with the preview on
 * (``flag``); the sidebar imports nothing else of V2, and nothing here loads a
 * page (``nav``), so a default build leaves all of it out.
 *
 * With V2.5 release 1 open the workspace has a menu of its own (``menu/Menu``), so the
 * dashboard's sidebar lists none of its pages: it keeps the way back and the page about the demo.
 */
import { releaseOpen } from '../app/releases';
import { Link } from '../app/router';
import { icons } from '../components/icons';
import styles from '../components/shell/Shell.module.css';
import { V2_ABOUT, V2_START } from './flag';
import { COPY } from './profile';
import { t } from './messages';
import { litPath, V2_NAV } from './nav';

export function V2EntryLink({
  expanded,
  pathname,
  onFollow,
}: {
  expanded: boolean;
  pathname: string;
  onFollow: (() => void) | undefined;
}) {
  if (releaseOpen(1)) return <WaysOut expanded={expanded} onFollow={onFollow} />;
  const lit = litPath(pathname);
  return (
    <div role="group" aria-label={t('V2 Prototype')} className={styles.navGroup}>
      <div role="separator" aria-hidden="true" className={styles.v2Rule} />
      {expanded && (
        <span className={styles.v2Head} aria-hidden="true">
          <span className={styles.group}>{t('V2 Prototype')}</span>
          <span className={styles.pill}>{t(COPY.pill)}</span>
        </span>
      )}
      {V2_NAV.map((item) => {
        const Icon = icons[item.icon];
        const label = t(item.label);
        const note = t(item.description);
        return (
          <Link
            key={item.path}
            to={item.path}
            className={styles.navLink}
            aria-label={t('{0}: {1}', label, note)}
            aria-current={item.path === lit ? 'page' : undefined}
            onClick={onFollow}
          >
            <Icon />
            {expanded && (
              <span className={styles.navText}>
                <span className={styles.navLabel}>{label}</span>{' '}
                <span className={`${styles.navNote} ${styles.v2Note}`}>{note}</span>
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}

function WaysOut({
  expanded,
  onFollow,
}: {
  expanded: boolean;
  onFollow: (() => void) | undefined;
}) {
  // In here, not beside the function: a default build keeps what a module reads as it loads.
  const ways = [
    { path: V2_START, label: 'Back to SaaS workspace', icon: 'arrowLeft' },
    { path: V2_ABOUT, label: COPY.footLink, icon: 'info' },
  ] as const;
  return (
    <div role="group" aria-label={t('SaaS workspace')} className={styles.navGroup}>
      <div role="separator" aria-hidden="true" className={styles.v2Rule} />
      {ways.map(({ path, label, icon }) => {
        const Icon = icons[icon];
        return (
          <Link
            key={path}
            to={path}
            className={styles.navLink}
            aria-label={t(label)}
            onClick={onFollow}
          >
            <Icon />
            {expanded && (
              <span className={styles.navText}>
                <span className={styles.navLabel}>{t(label)}</span>
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}

/** The sidebar's footer on a V2 page: where the preview runs, and what a level is. */
export function V2SidebarFoot({ onFollow }: { onFollow: (() => void) | undefined }) {
  return (
    <>
      <section className={styles.previewCard} aria-label={t(COPY.footTitle)}>
        <span className={styles.previewBadge}>{t(COPY.footTitle)}</span>
        <p className={styles.previewText}>{t(COPY.footBody)}</p>
        <Link to={V2_ABOUT} className={styles.previewLink} onClick={onFollow}>
          {t(COPY.footLink)}
          <icons.chevronRight size={13} />
        </Link>
      </section>
      <p className={styles.disclaimer}>
        {t('Rules, not a model: a level says what was observed, not why an account may leave.')}
      </p>
    </>
  );
}
