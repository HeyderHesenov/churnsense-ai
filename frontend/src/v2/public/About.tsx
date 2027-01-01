/**
 * About this demo, V2.5 release 1 (``/v2/about`` of the public demo): what is made up, what
 * happens to a file, and where a visitor's own work is kept. The line at the foot says which
 * data the workspace shows; it is the only thing asked of the API, and needs no session.
 */
import { OVERVIEW_PATH } from '../../app/routes';
import { V25_HISTORY } from '../../app/words';
import { Link } from '../../app/router';
import { ButtonLink } from '../../components/ui/Button';
import { Page } from '../../components/ui/Page';
import { PageHeader } from '../../components/ui/PageHeader';
import { count, longDate } from '../format';
import { usePortfolioSummary } from '../api';
import { t } from '../messages';
import styles from './About.module.css';
import { ABOUT, IDLE_MINUTES } from './copy';

/** The rows of the drawn file: three columns, four rows; two of them hold a mistake. */
const CELLS = [0, 1, 2, 3].flatMap((row) => [0, 1, 2].map((column) => [column, row] as const));
const WRONG = [
  [1, 1],
  [2, 3],
] as const;
const x = (column: number) => 20 + column * 20;
const y = (row: number) => 40 + row * 17;
const dots = (cells: readonly (readonly [number, number])[]) =>
  cells.map(([column, row]) => `M${String(x(column))} ${String(y(row))}h0`).join('');
const isWrong = ([column, row]: readonly [number, number]) =>
  WRONG.some((cell) => cell[0] === column && cell[1] === row);
const FULL = dots(CELLS);
const RIGHT = dots(CELLS.filter((cell) => !isWrong(cell)));
const CROSSES = WRONG.map(([column, row]) => {
  const [left, top] = [x(column) - 4, y(row) - 4];
  return `M${String(left)} ${String(top)}l8 8M${String(left + 8)} ${String(top)}l-8 8`;
}).join('');

const DRAWN = {
  chosen: <path d={FULL} className={styles.dots} />,
  checked: (
    <>
      <path d={RIGHT} className={styles.dots} />
      <path d={CROSSES} className={styles.wrong} />
    </>
  ),
  deleted: null,
} as const;

export function About() {
  return (
    <Page>
      <div>
        <PageHeader title={t(ABOUT.title)}>{t(ABOUT.lede)}</PageHeader>
        <div className={styles.first}>
          <ButtonLink to="/v2/accounts" variant="primary">
            {t(ABOUT.call)} <span aria-hidden="true">→</span>
          </ButtonLink>
        </div>
      </div>
      <section aria-labelledby="about-file" className={styles.card}>
        <div className={styles.head}>
          <div className={styles.words}>
            <h2 id="about-file" className={styles.title}>
              {t(ABOUT.file)}
            </h2>
            <p className={styles.text}>
              {t.rich(ABOUT.fileNote, <strong key="only">{t(ABOUT.fileOnly)}</strong>)}
            </p>
          </div>
          <ButtonLink to="/v2/data-hub" variant="secondary">
            {t(ABOUT.openDataHub)} <span aria-hidden="true">→</span>
          </ButtonLink>
        </div>
        <ol className={styles.steps}>
          {ABOUT.steps.map(({ drawn, title, body }) => (
            <li key={drawn}>
              <svg
                className={styles.sheet}
                data-sheet={drawn}
                viewBox="0 0 88 108"
                fill="none"
                aria-hidden="true"
              >
                <path d="M12 2h44l22 22v72a10 10 0 0 1-10 10H12A10 10 0 0 1 2 96V12A10 10 0 0 1 12 2z" />
                {DRAWN[drawn]}
              </svg>
              <h3 className={styles.title}>{t(title)}</h3>
              <p className={styles.text}>{t(body)}</p>
            </li>
          ))}
        </ol>
      </section>
      <div className={styles.facts}>
        <section>
          <h2 className={styles.title}>{t(ABOUT.signIn.title)}</h2>
          <p className={styles.text}>{t(ABOUT.signIn.body)}</p>
        </section>
        <section>
          <h2 className={styles.title}>{t(ABOUT.space.title)}</h2>
          <p className={styles.text}>{t(ABOUT.space.body, IDLE_MINUTES)}</p>
        </section>
        <section>
          <h2 className={styles.title}>{t(ABOUT.telecom.title)}</h2>
          <p className={styles.text}>{t(ABOUT.telecom.body)}</p>
          <Link to={OVERVIEW_PATH} className={styles.link}>
            {t(ABOUT.openTelecom)} <span aria-hidden="true">→</span>
          </Link>
        </section>
      </div>
      <DataLine />
    </Page>
  );
}

/** Which data every SaaS page shows, as the API states it: nothing of it before it has. */
function DataLine() {
  const summary = usePortfolioSummary().data;
  const dataset = summary?.dataset;
  return (
    <p role="note" aria-label={t('About this data')} className={styles.data}>
      <span>{t('Synthetic demo data')}</span>
      {dataset && (
        <>
          <span>{t('{0} generated accounts', count(dataset.accounts))}</span>
          {V25_HISTORY && (
            <span>{t('{0} {0|paying account|paying accounts}', summary.eligible_accounts)}</span>
          )}
          <span>{longDate(dataset.as_of_date)}</span>
          <span>
            {/* The generator and its seed are identifiers: never translated (LOCALIZATION §5). */}
            {t.rich(
              '{0} · seed {1} · {2} snapshots, {3} days apart',
              <span key="generator" translate="no">
                {dataset.generator_version}
              </span>,
              <span key="seed" translate="no">
                {String(dataset.seed)}
              </span>,
              dataset.snapshots_per_account,
              dataset.snapshot_interval_days,
            )}
          </span>
        </>
      )}
    </p>
  );
}
