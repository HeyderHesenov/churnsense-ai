/** What the server wrote beside its figures, in the reader's language where it is known. */
import { Disclosure } from '../../../components/ui/Disclosure';
import { serverText } from '../../../components/ui/ServerText';
import { cx } from '../../../lib/style';
import { language } from '../../../i18n/lang';
import type { FilesCheck } from '../../api';
import { DATAHUB_SERVER } from '../dataHub/messages';
import styles from './DataFiles.module.css';
import { DATA_FILES_SERVER, t } from './messages';

const SERVER = { ...DATAHUB_SERVER, ...DATA_FILES_SERVER };

/** The notes that carry a value, and the page's sentence for each. */
const VALUED: readonly (readonly [RegExp, (value: string) => string])[] = [
  [
    /^Rows were not checked: map the required field\(s\) (.+)\.$/,
    (fields) => t('Rows were not checked: map the required field(s) {=0}.', fields),
  ],
  [
    /^(\d[\d,]*) status value\(s\) written in another case were read\.$/,
    (n) => t('{0} status value(s) written in another case were read.', whole(n)),
  ],
  [
    /^(\d[\d,]*) status value\(s\) were translated by the mapping sent\.$/,
    (n) => t('{0} status value(s) were translated by the mapping sent.', whole(n)),
  ],
];
const whole = (text: string) => Number(text.replaceAll(',', ''));

function said(text: string): { text: string; lang: 'en' | undefined } {
  if (language() !== 'en') {
    for (const [pattern, words] of VALUED) {
      const value = pattern.exec(text)?.[1];
      if (value !== undefined) return { text: words(value), lang: undefined };
    }
  }
  return serverText(text, SERVER);
}

export function ServerNotes({ notes, label }: { notes: readonly string[]; label: string }) {
  if (notes.length === 0) return null;
  return (
    <ul aria-label={label} className={styles.notes}>
      {notes.map((note) => {
        const shown = said(note);
        return (
          <li key={note} lang={shown.lang}>
            {shown.text}
          </li>
        );
      })}
    </ul>
  );
}

/** What each definition is of; one the page does not know stays out. */
const DEFINED: readonly (readonly [key: string, name: string])[] = [
  ['last_day', 'Last day of the data'],
  ['weeks', 'Weeks of history'],
  ['paying', 'Paying accounts'],
  ['coverage', 'Weekly usage coverage'],
  ['impossible_value', 'More active users than any seat count allows'],
  ['cohorts', 'Cohorts'],
  ['reasons', 'Reasons for leaving'],
  ['calls', 'Effect of customer calls'],
];

export function Definitions({ answer }: { answer: FilesCheck }) {
  return (
    <div className={cx(styles.card, styles.worked)}>
      <Disclosure summary={t('How these figures are worked out')}>
        <dl className={styles.definitions}>
          {DEFINED.map(([key, name]) => {
            const text = answer.definitions[key];
            if (text === undefined) return null;
            const shown = said(text);
            return (
              <div key={key}>
                <dt>{t(name)}</dt>
                <dd lang={shown.lang}>{shown.text}</dd>
              </div>
            );
          })}
        </dl>
        <ServerNotes notes={answer.notes} label={t('Notes from the server')} />
      </Disclosure>
    </div>
  );
}
