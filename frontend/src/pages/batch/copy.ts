/**
 * The batch page's words. Every number in them is the API's or the file's
 * own size; the fixed sentences are the artboard's, made true of a page that
 * sends the file to the API (the artboard scored it in the browser).
 *
 * Constants stay English source and are drawn through ``t`` where they are
 * shown; the functions answer in the reader's language (``messages.ts``).
 * What the API wrote (problems, notes, reasons) is never rewritten here.
 */
import { createElement, type ReactNode } from 'react';
import type { BatchScore, ModelInfo } from '../../api/queries';
import { serverText } from '../../components/ui/ServerText';
import { cut, decimal, int } from '../../lib/format';
import type { Show, Stage } from './batch';
import { BATCH_SERVER, t } from './messages';

export { t };

type Summary = BatchScore['summary'];
type Contract = NonNullable<ModelInfo['upload_contract']>;
type Bounds = ModelInfo['numeric_bounds'];
type Limits = NonNullable<ModelInfo['limits']>;

/**
 * Endpoints and paths are written into the sentences as they are (``{=0}``),
 * never translated: each sentence below is the template, filled for English.
 */
export const LEDE_TEMPLATE =
  'Checked against the same contract as {=0}, then every row is scored by the served model. One refused value and nothing is scored; the file is not stored. The service has no authentication: never upload real or personally identifiable customer data.';
export const LEDE_ENDPOINT = 'POST /predict/batch';
export const LEDE = LEDE_TEMPLATE.replace('{=0}', LEDE_ENDPOINT);

/** Said beside the upload: the file leaves the browser for this app's API. */
export const SENT_TO_SERVER = {
  title: 'Scoring sends the file to this app’s server.',
  body: 'Score file uploads it to the API ({=0}), which checks every row against the served contract and scores it there; the file is not stored. The limits above are checked again by the server, which has the last word.',
  endpoint: 'POST /api/batch/score',
} as const;

/** What a scored file gives back, before one is scored: no figure, only what comes. */
export const WHAT_YOU_GET = {
  title: 'What you get back',
  items: [
    'Each row’s served churn probability, risk band and flag at the served threshold.',
    'Summary figures for the whole file, computed by the API.',
    'A scored CSV built by the server: every row in the file’s order with its position, never a label.',
    'Precision and recall on the file’s own labels, only when it has enough of them.',
  ],
  note: 'No attribution per row: the batch answer carries none, so this page shows none.',
} as const;

export const DEMO_NOTE_TEMPLATE = 'Synthetic customers from {=0}, labels included.';
export const DEMO_FOLDER = 'tests/fixtures';
export const DEMO_NOTE = DEMO_NOTE_TEMPLATE.replace('{=0}', DEMO_FOLDER);

export const ROWS_NOTE =
  'Every row is scored, duplicates included, and keeps its 0-based position among the file’s data rows: a refusal’s data row 1 is row 0 here.';

/** An endpoint, path or file name inside a sentence: written as it is, and marked as such. */
export function asWritten(text: string): ReactNode {
  return createElement('span', { lang: 'en' }, text);
}

/** "16.9 KB", "5 MB": a size as the limit is written. */
export function fileSize(bytes: number): string {
  if (bytes < 1024) return t('{0} B', bytes);
  if (bytes < 1_048_576) return t('{0} KB', decimal(bytes / 1024, 1));
  const mb = bytes / 1_048_576;
  return t('{0} MB', Number.isInteger(mb) ? int(mb) : decimal(mb, 1));
}

export function uploadLimits(limits: Limits): string {
  return t(
    'Up to {0} rows, {1} columns and {2}. Columns outside the contract are ignored.',
    limits.max_batch_rows,
    limits.max_upload_columns,
    fileSize(limits.max_upload_bytes),
  );
}

/** A sentence the API wrote: translated when it is one of its fixed ones, else as sent. */
export function apiText(text: string): string {
  return serverText(text, BATCH_SERVER).text;
}

/**
 * What a column may hold: its categories (values a file writes as they are, so
 * never translated), or its range and whether it is whole.
 */
export function columnRule(column: string, contract: Contract, bounds: Bounds | undefined): string {
  const values = contract.categories[column];
  if (values) return values.join(' · ');
  const range = bounds?.[column as keyof NonNullable<Bounds>];
  if (!range) return t('number');
  return contract.integer_columns.includes(column)
    ? t('{0}–{1}, whole', range.min, range.max)
    : t('{0}–{1}', range.min, range.max);
}

export interface Step {
  /** English source, drawn through ``t``; also the step's key. */
  label: string;
  mark: 'todo' | 'done' | 'refused';
  current: boolean;
}

/**
 * Choose, validate, score: a file that was read, or found over the served
 * limit, has been chosen; the API does the rest at once.
 */
export function steps(stage: Stage): Step[] {
  const chosen = 'file' in stage || stage.kind === 'tooLarge';
  const accepted = stage.kind === 'accepted';
  const refused = stage.kind === 'refused' || stage.kind === 'tooLarge';
  const current = accepted ? 2 : chosen ? 1 : 0;
  return [
    { label: 'Choose a file', mark: chosen ? 'done' : 'todo', current: current === 0 },
    {
      label: 'Validate against the contract',
      mark: accepted ? 'done' : refused ? 'refused' : 'todo',
      current: current === 1,
    },
    { label: 'Score', mark: accepted ? 'done' : 'todo', current: current === 2 },
  ];
}

export interface Served {
  model: string;
  threshold: number;
  maxBytes: number;
}

export interface Panel {
  /** The status the API answered with, or what stands for one. */
  code: string;
  tone: 'neutral' | 'ok' | 'bad';
  title: string;
  body: string;
}

/** The validation panel for ``stage``: its title is also what the status line says. */
export function validation(stage: Stage, served: Served): Panel {
  const NOT_SENT = t('Not sent');
  const panel = (code: string, tone: Panel['tone'], title: string, body = ''): Panel => ({
    code,
    tone,
    title,
    body,
  });
  switch (stage.kind) {
    case 'idle':
      return panel(
        '—',
        'neutral',
        t('Waiting for a file'),
        t(
          'Choose a CSV or use the demo file. Every problem in its values is listed at once, so a file can be fixed in one pass.',
        ),
      );
    case 'several':
      return panel(
        NOT_SENT,
        'bad',
        t('{0} files were dropped', stage.count),
        t('Choose or drop one file at a time.'),
      );
    case 'reading':
      return panel('…', 'neutral', t('Reading {=0}…', stage.name));
    case 'unreadable':
      return panel(
        NOT_SENT,
        'bad',
        stage.demo ? t('The demo file could not be loaded') : t('The file could not be read'),
        stage.demo
          ? t('Try the demo file again, or choose a file.')
          : t('It may have changed or moved since it was chosen. Choose it again.'),
      );
    case 'tooLarge':
      return panel(
        stage.sent ? '413' : NOT_SENT,
        'bad',
        t('Too large: {0}', fileSize(stage.size)),
        stage.sent
          ? t(
              'The limit is {0}. The API refused it: split the file and score each part.',
              fileSize(served.maxBytes),
            )
          : t(
              'The limit is {0}. Nothing was sent: split the file and score each part.',
              fileSize(served.maxBytes),
            ),
      );
    case 'staged':
      return panel(
        '—',
        'neutral',
        t('Ready to score {=0}', stage.name),
        t(
          '{=0} at threshold {1} scores every row, or none if any value is refused. The file is not stored.',
          served.model,
          cut(served.threshold),
        ),
      );
    case 'pending':
      return panel(
        '…',
        'neutral',
        t('Scoring {=0}…', stage.name),
        t('Every value is checked, then every row is scored.'),
      );
    case 'accepted':
      return panel(
        '200',
        'ok',
        t('Accepted: {0} rows, {1} columns', stage.result.summary.rows, stage.result.columns),
        t('Every row passed the contract and was scored by the served model.'),
      );
    case 'refused':
      return panel(
        '422',
        'bad',
        t('Refused: nothing was scored'),
        t('Fix every item below and choose the file again.'),
      );
    case 'rateLimited':
      // Once the wait is over the title changes, so the status line says so.
      if (stage.wait === null) {
        return panel(
          '429',
          'bad',
          t('Too many files in a short time'),
          t('Try again in a moment.'),
        );
      }
      return stage.ready
        ? panel(
            '429',
            'neutral',
            t('Ready to send {=0} again', stage.name),
            t('The {0} s wait the API asked for is over.', stage.wait),
          )
        : panel(
            '429',
            'bad',
            t('Too many files in a short time'),
            t('Try again in {0} s.', stage.wait),
          );
    case 'unavailable':
      return panel(
        '503',
        'bad',
        t('No model is being served'),
        t('Nothing can be scored until the API serves a model.'),
      );
    case 'failed':
      return panel(
        stage.status === 0
          ? t('No response')
          : stage.status === null
            ? t('Error')
            : String(stage.status),
        'bad',
        t('The file could not be scored'),
        stage.status === 0
          ? t('The API did not answer.')
          : t('The API could not score it this time.'),
      );
    case 'denied':
      return panel(
        String(stage.status),
        'bad',
        t('The API refused the request'),
        t(
          'It refused the request itself, not a value in the file: any file would get the same answer.',
        ),
      );
  }
}

/** The refusal's problems beyond those listed. */
export function moreProblems(omitted: number): string {
  return t('and {0} more', omitted);
}

/** The label check's tile, or ``null`` when the file had no labels to compare. */
export function labelTile({
  labels,
  labels_reason: notCompared,
}: Summary): { value: string; sub: string } | null {
  if (notCompared !== null) return { value: t('Not compared'), sub: apiText(notCompared) };
  if (labels === null) return null;
  const excluded = labels.excluded_test;
  const counted = excluded
    ? t(
        '{0} labelled {0|row|rows}, {1} held-out test {1|customer|customers} left out.',
        labels.labelled,
        excluded,
      )
    : t('{0} labelled {0|row|rows}.', labels.labelled);
  // The API says why a rate is missing whenever one is.
  const said = labels.reason === null ? counted : `${counted} ${apiText(labels.reason)}`;
  if (labels.precision === null && labels.recall === null) return { value: '—', sub: said };
  const rate = (value: number | null) => (value === null ? '—' : decimal(value, 3));
  return {
    value: t('P {0} · R {1}', rate(labels.precision), rate(labels.recall)),
    sub: `${said} ${t('Not a performance estimate.')}`,
  };
}

/** "Showing 13–16 of 16 flagged": places in the list, as the explorer words them, not row numbers. */
export function pageNote(first: number, shown: number, total: number, show: Show): string {
  if (total === 0) return t('No rows');
  return show === 'flagged'
    ? t('Showing {0}–{1} of {2} flagged', first, first + shown - 1, total)
    : t('Showing {0}–{1} of {2}', first, first + shown - 1, total);
}

/** "crm.csv · 16.9 KB · scored at 16:59:48", the time on this machine's clock. */
export function scoredMeta(name: string, size: number, at: number): string {
  const time = new Date(at).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return t('{=0} · {1} · scored at {=2}', name, fileSize(size), time);
}
