/**
 * "What a file looks like": the first rows of the bundled demo file, as text,
 * before anything is chosen. The same lazily loaded file "Use the demo file"
 * sends; nothing is scored, checked or sent here, and no figure is made: the
 * cells are the file's own text. If the file cannot be loaded, the card is
 * simply not shown (choosing the demo says so then).
 */
import { useEffect, useState } from 'react';
import { Card, CardHeader } from '../../components/ui/Surface';
import { asWritten } from './copy';
import { t } from './messages';
import styles from './Batch.module.css';

/** The columns the preview shows, as the file names them. */
const SHOWN = ['customerID', 'tenure', 'Contract', 'InternetService', 'MonthlyCharges', 'Churn'];
const ROWS = 6;
const NAME = 'demo_customers.csv';

interface Preview {
  columns: number;
  header: string[];
  rows: string[][];
}

/** The first rows of ``text`` at ``SHOWN``: the demo file has no quoted fields. */
export function previewOf(text: string): Preview | null {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '');
  const [first, ...rest] = lines;
  if (!first) return null;
  const names = first.split(',');
  const at = SHOWN.map((name) => names.indexOf(name));
  if (at.some((index) => index === -1)) return null;
  return {
    columns: names.length,
    header: SHOWN,
    rows: rest.slice(0, ROWS).map((line) => {
      const cells = line.split(',');
      return at.map((index) => cells[index] ?? '');
    }),
  };
}

export function DemoPreview() {
  const [preview, setPreview] = useState<Preview | null>(null);
  useEffect(() => {
    let live = true;
    import('../../../../tests/fixtures/demo_customers.csv?raw').then(
      ({ default: text }) => {
        if (live) setPreview(previewOf(text));
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);
  if (!preview) return null;
  return (
    <Card titleId="demo-preview" variant="dense" className={styles.preview}>
      <CardHeader
        id="demo-preview"
        title={t('What a file looks like')}
        subtitle={t.rich(
          'First rows of {=0}, {1} of its {2} columns.',
          asWritten(NAME),
          preview.header.length,
          preview.columns,
        )}
      />
      {/* Focusable, so a keyboard can scroll it on a phone, where it is wider than the screen. */}
      <div
        role="region"
        aria-label={t('Demo file preview')}
        // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex
        tabIndex={0}
        className={styles.previewWrap}
      >
        <table className={styles.previewTable}>
          <caption className="sr">{t('Demo file, first six rows')}</caption>
          {/* Column names and the file's values: data, kept as the file writes them. */}
          <thead lang="en">
            <tr>
              {preview.header.map((name) => (
                <th key={name} scope="col">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody lang="en">
            {preview.rows.map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) => (
                  <td key={j}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
