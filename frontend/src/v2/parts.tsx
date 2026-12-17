/**
 * Pieces every V2 page shares: the synthetic-data banner, a rule level, the
 * API's notes, and the problems a refusal lists. Each shows what the API
 * returned and computes nothing.
 */
import type { ReactNode } from 'react';
import { ApiError } from '../api/client';
import { serverText } from '../components/ui/ServerText';
import { language } from '../i18n/lang';
import { translator, type Messages } from '../i18n/translate';
import type { DatasetInfo, Level } from './api';
import { LEVEL_LABEL, SYNTHETIC } from './copy';
import { count, longDate } from './format';
import { t, V2_SERVER, V2_SERVER_ARGS } from './messages';
import styles from './V2.module.css';

const server = /* @__PURE__ */ translator(V2_SERVER);

/** A ``V2_SERVER`` key with its identifiers filled in: the English the API sends. */
function englishOf(source: string): string {
  const args = V2_SERVER_ARGS[source] ?? [];
  return source.replace(/\{=(\d+)\}/g, (hole, index: string) => args[Number(index)] ?? hole);
}

let byText: Map<string, string> | undefined;

/** The ``V2_SERVER`` key whose English is exactly ``text``, if any. */
function keyOf(text: string): string | undefined {
  byText ??= new Map(Object.keys(V2_SERVER).map((key) => [englishOf(key), key]));
  return byText.get(text);
}

/**
 * Text the Workbench API wrote, in the reader's language when it is one of
 * the API's fixed sentences (``V2_SERVER``, or ``known``); otherwise exactly
 * as sent, with ``lang: 'en'`` so it can be marked as English.
 */
export function apiText(text: string, known?: Messages): { text: string; lang: 'en' | undefined } {
  const key = keyOf(text);
  if (key === undefined) return known ? serverText(text, known) : serverText(text);
  if (language() === 'en') return { text, lang: undefined };
  return { text: server(key, ...(V2_SERVER_ARGS[key] ?? [])), lang: undefined };
}

/**
 * ``apiText`` as an element: marked ``lang="en"`` when it stays as the API
 * wrote it. In one of the API's fixed sentences, the identifiers it names
 * (``past_due``, ``workbench_rules.v1``) are marked never translated
 * (LOCALIZATION §5), in every language.
 */
export function ApiText({ text, known }: { text: string; known?: Messages | undefined }) {
  const key = keyOf(text);
  const args = key === undefined ? [] : (V2_SERVER_ARGS[key] ?? []);
  if (key !== undefined && args.length > 0) {
    return server.rich(
      key,
      ...args.map((arg, i) => (
        <span key={i} translate="no">
          {arg}
        </span>
      )),
    );
  }
  const shown = apiText(text, known);
  return shown.lang ? <span lang={shown.lang}>{shown.text}</span> : shown.text;
}

/** What the Workbench's pages show: synthetic, as of the dataset's fixed snapshot date. */
export function DatasetBanner({ dataset }: { dataset: DatasetInfo }) {
  return (
    <div role="note" aria-label={t('About this data')} className={styles.banner}>
      <span className={styles.bannerTag}>{t('Synthetic demo data')}</span>
      <span className={styles.bannerFact}>
        {t.rich('Snapshot {0}', <strong key="date">{longDate(dataset.as_of_date)}</strong>)}
      </span>
      <span className={styles.bannerFact}>
        {t.rich('{0} generated accounts', <strong key="n">{count(dataset.accounts)}</strong>)}
      </span>
      <span className={styles.bannerFact}>{t('Not your uploaded file, not real customers')}</span>
      <span className={styles.bannerSource}>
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
    </div>
  );
}

/** A rule level, or "Not assessed" where the API gives none. */
export function LevelBadge({ level }: { level: Level | null }) {
  return (
    <span className={styles.level} data-level={level ?? 'not_assessed'}>
      {t(LEVEL_LABEL[level ?? 'not_assessed'])}
    </span>
  );
}

/**
 * The API's notes about a response: translated when they are its fixed
 * sentences (or in ``known``), else as it wrote them.
 */
export function Notes({
  notes,
  label = 'Notes',
  known,
}: {
  notes: readonly string[];
  /** English source; shown through ``t``. */
  label?: string;
  known?: Messages;
}) {
  if (notes.length === 0) return null;
  return (
    <ul aria-label={t(label)} className={styles.list}>
      {notes.map((note) => (
        <li key={note}>
          <ApiText text={note} known={known} />
        </li>
      ))}
    </ul>
  );
}

/** The synthetic data's own caveat, beside its banner. */
export function SyntheticNote() {
  return (
    <p className={styles.muted}>
      <strong>{t(SYNTHETIC.title)}</strong> {t(SYNTHETIC.body)}
    </p>
  );
}

/**
 * The reasons a 422 lists, which describe the reader's own input (a file, a
 * mapping, a filter): the one server text a page shows, kept as the server
 * wrote it (it names columns and values) and marked as English. Anything
 * else is told in the page's own words (``fallback``).
 */
export function Refusal({ error, fallback }: { error: unknown; fallback: ReactNode }) {
  if (error instanceof ApiError && error.status === 422 && error.problems.length > 0) {
    const lang = language() === 'en' ? undefined : 'en';
    return (
      <div className={styles.stack}>
        <ul aria-label={t('Reasons')} className={styles.list}>
          {error.problems.map((problem, i) => (
            <li key={`${String(i)}-${problem}`} lang={lang}>
              {problem}
            </li>
          ))}
        </ul>
        {error.problemsOmitted > 0 && (
          <p className={styles.muted}>{t('…and {0} more.', error.problemsOmitted)}</p>
        )}
      </div>
    );
  }
  return <>{fallback}</>;
}
