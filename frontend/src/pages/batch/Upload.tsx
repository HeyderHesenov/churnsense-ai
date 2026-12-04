/**
 * Where a file comes in: the drop zone (a label around the file input, which
 * covers it, so a click, a key or a drop reaches the input), the demo file,
 * and the served contract a file must meet. Without the contract nothing can
 * be chosen: the page would not know what it promises.
 */
import type { UseQueryResult } from '@tanstack/react-query';
import type { RefObject } from 'react';
import type { ModelInfo } from '../../api/queries';
import { icons } from '../../components/icons';
import { MAIN_ID } from '../../components/shell/Shell';
import { Button } from '../../components/ui/Button';
import { Disclosure } from '../../components/ui/Disclosure';
import { InfoNote } from '../../components/ui/InfoNote';
import { ErrorState, Skeleton } from '../../components/ui/States';
import { language } from '../../i18n/lang';
import {
  apiText,
  asWritten,
  columnRule,
  DEMO_FOLDER,
  DEMO_NOTE_TEMPLATE,
  SENT_TO_SERVER,
  t,
  uploadLimits,
} from './copy';
import styles from './Batch.module.css';

interface UploadProps {
  info: UseQueryResult<ModelInfo>;
  picker: RefObject<HTMLInputElement | null>;
  onChoose: (file: File) => void;
  onDrop: (files: FileList) => void;
  onDemo: () => void;
}

export function Upload({ info, picker, onChoose, onDrop, onDemo }: UploadProps) {
  const data = info.data;
  const contract = data?.upload_contract;
  const limits = data?.limits;
  return (
    <section aria-label={t('Upload')} className={styles.panel}>
      {info.isPending ? (
        <Skeleton label={t('Loading the served contract…')} rows={3} />
      ) : !data || !contract || !limits ? (
        <ErrorState onRetry={() => void info.refetch()} focusTo={MAIN_ID}>
          {t('The served model’s contract could not be loaded. Nothing can be scored without it.')}
        </ErrorState>
      ) : (
        <>
          <label className={styles.drop}>
            <icons.upload size={28} className={styles.dropIcon} />
            <span className={styles.dropTitle}>{t('Choose a CSV file')}</span>
            <span className={styles.note}>{uploadLimits(limits)}</span>
            {/* Over the whole box: a click or a drop anywhere on it reaches the input. */}
            <input
              ref={picker}
              type="file"
              accept=".csv,text/csv"
              aria-label={t('Choose a CSV file to score')}
              className={styles.input}
              onChange={(event) => {
                const [file] = event.target.files ?? [];
                // Emptied, so choosing the same file again is a choice too.
                event.target.value = '';
                if (file) onChoose(file);
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                onDrop(event.dataTransfer.files);
              }}
            />
          </label>
          <div className={styles.demo}>
            <Button variant="primary" onClick={onDemo}>
              {t('Use the demo file')}
            </Button>
            <span className={styles.note}>
              {t.rich(DEMO_NOTE_TEMPLATE, asWritten(DEMO_FOLDER))}
            </span>
          </div>
          <InfoNote title={t(SENT_TO_SERVER.title)}>
            {t.rich(SENT_TO_SERVER.body, asWritten(SENT_TO_SERVER.endpoint))}
          </InfoNote>
          <Disclosure summary={t('Required columns ({0})', data.feature_columns.length)}>
            <div className={styles.contract}>
              <ul aria-label={t('Required columns')} className={styles.columns}>
                {data.feature_columns.map((column) => (
                  <li key={column}>
                    {/* The column's name and its categories are what a file writes: kept as they are. */}
                    <span className={styles.column} lang="en">
                      {column}
                    </span>{' '}
                    <span
                      className={styles.rule}
                      lang={column in contract.categories ? 'en' : undefined}
                    >
                      {columnRule(column, contract, data.numeric_bounds)}
                    </span>
                  </li>
                ))}
              </ul>
              <ul aria-label={t('Rules')} className={styles.rules}>
                {contract.rules.map((rule) => {
                  const shown = apiText(rule);
                  // A rule the page has no translation for stays as the API wrote it.
                  return (
                    <li key={rule} lang={shown === rule && language() !== 'en' ? 'en' : undefined}>
                      {shown}
                    </li>
                  );
                })}
              </ul>
            </div>
          </Disclosure>
        </>
      )}
    </section>
  );
}
