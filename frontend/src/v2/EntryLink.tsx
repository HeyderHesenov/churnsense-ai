/**
 * The dashboard's way into the V2 Prototype: a group of its own at the foot of
 * the shared sidebar, after a rule and with a "local" pill, and the footer the
 * sidebar shows on a V2 page. Shown only in a build made with the preview on
 * (``flag``); the sidebar imports nothing else of V2, and nothing here loads a
 * page (``nav``), so a default build leaves all of it out.
 */
import { Link } from '../app/router';
import { icons } from '../components/icons';
import styles from '../components/shell/Shell.module.css';
import { V2_ROOT } from './flag';
import { t } from './messages';
import { V2_NAV } from './nav';

/** The V2 page a link lights up: an account lights up the list it came from. */
function litPath(pathname: string): string {
  return pathname === '/v2/account' ? '/v2/accounts' : pathname;
}

export function V2EntryLink({
  expanded,
  pathname,
  onFollow,
}: {
  expanded: boolean;
  pathname: string;
  onFollow: (() => void) | undefined;
}) {
  const lit = litPath(pathname);
  return (
    <div role="group" aria-label={t('V2 Prototype')} className={styles.navGroup}>
      <div role="separator" aria-hidden="true" className={styles.v2Rule} />
      {expanded && (
        <span className={styles.v2Head} aria-hidden="true">
          <span className={styles.group}>{t('V2 Prototype')}</span>
          <span className={styles.pill}>{t('local')}</span>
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

/** The sidebar's footer on a V2 page: where the preview runs, and what a level is. */
export function V2SidebarFoot({ onFollow }: { onFollow: (() => void) | undefined }) {
  return (
    <>
      <section className={styles.previewCard} aria-label={t('Local preview')}>
        <span className={styles.previewBadge}>{t('Local preview')}</span>
        <p className={styles.previewText}>
          {t(
            'This workspace runs only on this machine, behind three local switches: for the pages, the API and the Actions and Measure workflow. Nothing you upload is saved, and the portfolio is synthetic demo data.',
          )}
        </p>
        <Link to={V2_ROOT} className={styles.previewLink} onClick={onFollow}>
          {t('About this preview')}
          <icons.chevronRight size={13} />
        </Link>
      </section>
      <p className={styles.disclaimer}>
        {t('Rules, not a model: a level says what was observed, not why an account may leave.')}
      </p>
    </>
  );
}
