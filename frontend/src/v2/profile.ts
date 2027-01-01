/**
 * The sentences that differ between the two V2 builds: the local V2 Preview, which runs on
 * one machine behind local switches, and the public V2 demo, which an anonymous visitor
 * opens on the internet. Everything else the V2 pages say is the same in both.
 *
 * ``COPY`` is the build's own set, chosen by ``V2_PUBLIC`` (``flag``), which Vite writes into
 * the bundle: each build holds its own sentences only, and their translations likewise
 * (``profileMessages``). The local set is the preview's wording as it always was; the
 * public set says what is true of the public demo, and nothing that is true only of a
 * local preview (a local server, a switch, a file on this machine).
 */
import { releaseOpen } from '../app/releases';
import { V25_HISTORY } from '../app/words';
import { V2_PUBLIC } from './flag';

/** A title and the sentence after it. */
interface Note {
  readonly title: string;
  readonly body: string;
}

export interface ProfileCopy {
  // --- the workspace, its navigation and its home page ----------------------------------
  readonly homeLabel: string;
  readonly homeDescription: string;
  readonly workflowGroup: string;
  readonly pill: string;
  readonly footTitle: string;
  readonly footBody: string;
  readonly footLink: string;
  readonly notFoundTitle: string;
  readonly notFoundBody: string;
  readonly homeEyebrow: string;
  readonly homeTitle: string;
  readonly previewNote: Note;
  readonly boundary: Note;
  readonly notSaved: Note;
  readonly synthetic: Note;
  // --- the Data Hub ------------------------------------------------------------------------
  readonly tooLarge: string;
  readonly unavailableLabel: string;
  readonly unavailable: string;
  /** How to turn the Data Hub on: a local deployment only, so ``null`` in the public demo. */
  readonly unavailableHow: string | null;
  readonly busy: string;
  readonly unreachable: string;
  readonly uploadSent: string;
  readonly uploadLimits: string;
  // --- the Workbench -----------------------------------------------------------------------
  readonly summaryFailed: string;
  readonly accountsFailed: string;
  readonly accountFailed: string;
  // --- the workflow pages -----------------------------------------------------------------
  readonly workflowTag: string;
  /** V2.5, release 1: whose workspace it is; {0} the fictional person who acts. */
  readonly actingAs: string;
  /** V2.5, release 1, once the date has moved: {0} the date of the data, {1} its age in days. */
  readonly dataStays: string;
  readonly workspace: Note;
  readonly simulatedDate: Note;
  /** The way back from expired evidence: {0} the command (local), or the start date (public). */
  readonly expiredRecover: string;
  /** What a kept copy holds: the local preview's backup only, ``null`` in the public demo. */
  readonly expiredKept: string | null;
  /** A workspace migrated from version 1: the local file only, ``null`` in the public demo. */
  readonly expiredCarried: string | null;
  readonly manualFacts: Note;
  readonly unreachableWorkflow: string;
  readonly actionsEyebrow: string;
  readonly measureEyebrow: string;
  readonly accountTasksSubtitle: string;
}

export const LOCAL_COPY: ProfileCopy = {
  homeLabel: 'Preview home',
  homeDescription: 'What this preview holds',
  workflowGroup: 'Local workflow',
  pill: 'local',
  footTitle: 'Local preview',
  footBody:
    'This workspace runs only on this machine, behind three local switches: for the pages, the API and the Actions and Measure workflow. Nothing you upload is saved, and the portfolio is synthetic demo data.',
  footLink: 'About this preview',
  notFoundTitle: 'There is no preview page here',
  notFoundBody: 'The address does not match any page of the V2 Preview.',
  homeEyebrow: 'V2 Prototype · local only',
  homeTitle: 'Retention workspace preview',
  previewNote: {
    title: 'Local preview.',
    body: 'This workspace runs only on this machine, behind three local switches: for the pages, the API and the Actions and Measure workflow. Nothing you upload is saved, and the portfolio is synthetic demo data.',
  },
  boundary: {
    title: 'Two separate tools.',
    body: 'A file you check in the Data Hub is not added to the portfolio demo, and the portfolio demo never reads it. Nothing is stored between requests, so nothing connects them.',
  },
  notSaved: {
    title: 'Checked, not saved.',
    body: 'The file is sent to the local server, checked in memory and discarded with the response. Nothing is imported, stored or added to the portfolio demo.',
  },
  synthetic: {
    title: 'Synthetic demo data.',
    body: 'Generated SaaS accounts for this preview, not your file and not real customers. Levels come from transparent rules, not a model: they say what was observed, not why an account may leave.',
  },
  tooLarge: 'The file is larger than the local server accepts.',
  unavailableLabel: '404 · preview switch off',
  unavailable: 'The local server does not have the Data Hub preview on.',
  unavailableHow: 'Start the API with {=0} in a local deployment, then try again.',
  busy: 'The local server is busy with other checks. Try again in a moment.',
  unreachable: 'The file could not be checked. The local server may be unreachable.',
  uploadSent: 'Sent to the local server',
  uploadLimits:
    'One header row, UTF-8, comma-separated. The local server’s size and row limits apply.',
  summaryFailed:
    'The portfolio summary could not be loaded. The local server may be unreachable, or its V2 preview switch may be off.',
  accountsFailed:
    'The accounts could not be loaded. The local server may be unreachable, or its V2 preview switch may be off.',
  accountFailed:
    'The account could not be loaded. The local server may be unreachable, or its V2 preview switch may be off.',
  workflowTag: 'Local workflow',
  actingAs: 'Local workflow, acting as {0}.',
  dataStays:
    'The data stays as of {0}, {1} {1|day|days} ago. The date does not move back; only a reset starts there again.',
  workspace: {
    title: 'Local workflow preview.',
    body: 'Tasks, outcomes and experiments are kept in a SQLite file on this machine. One fictional reviewer acts, with no sign-in and no organization; the assignees are fictional too. Nothing is sent to a customer, and nothing runs by itself.',
  },
  simulatedDate: {
    title: 'A simulated date.',
    body: 'The demo accounts live on a synthetic timeline, so the workflow keeps its own date in its local file. It starts on October 31, 2026, the date of the newest account snapshot, and moves only forward, only when you move it: never with real time, a reload or a restart.',
  },
  expiredRecover:
    'The date only moves forward and the synthetic snapshot never changes, so recalculating gives the same date: only a reset makes the evidence fresh again. Run {0} and confirm the file path it prints. It first keeps a whole copy of this workspace beside the local file, then erases every record from the file and starts the demo scenario again on {1}.',
  expiredKept:
    'The copy keeps every task with its audit history, every outcome, experiment version and assignment. {0} keeps a copy without resetting; {1} puts a kept copy back, with its own dates.',
  expiredCarried:
    'This workspace was carried over from an earlier preview version, whose date followed the machine’s clock: its date was kept as it stood, never moved back.',
  manualFacts: {
    title: 'Recorded as a manual import.',
    body: 'An outcome you enter is stored with “Manual import” as its source and the local reviewer as its recorder. Enter only demo facts: this preview has no sign-in.',
  },
  unreachableWorkflow:
    'The workflow could not be reached. The local server may be unreachable, or its workflow switch may be off.',
  actionsEyebrow: 'Action Center · local workflow',
  measureEyebrow: 'Outcomes & Experiments · local workflow',
  accountTasksSubtitle: 'Local workflow preview · manual, approved by a person',
};

export const PUBLIC_COPY: ProfileCopy = {
  // The About page's name: the public demo opens on its Portfolio, not on this page.
  homeLabel: 'About this demo',
  homeDescription: 'What this demo holds',
  workflowGroup: 'Demo workflow',
  pill: 'demo',
  footTitle: 'Public demo',
  footBody:
    'Generated data, with no sign-in. The Data Hub checks a file and discards it; Actions and Measure use a temporary workspace of your anonymous session.',
  footLink: 'About this demo',
  notFoundTitle: 'There is no demo page here',
  notFoundBody: 'The address does not match any page of the V2 demo.',
  homeEyebrow: 'V2 Prototype · public synthetic demo',
  homeTitle: 'Retention workspace demo',
  previewNote: {
    title: 'Public synthetic demo.',
    body: 'Everything here runs on generated data, with no sign-in, account or organization. The Data Hub checks a file and discards it. Actions and Measure use a temporary workspace of your anonymous session, removed when the session ends or the service restarts.',
  },
  boundary: {
    title: 'Two separate tools.',
    body: 'A file you check in the Data Hub is not added to the portfolio demo, and the portfolio demo never reads it. The Data Hub keeps nothing after a check, so nothing connects them.',
  },
  notSaved: {
    title: 'Checked, not saved.',
    body: 'The file is sent to the demo server, checked in memory and discarded with the response. Nothing is imported, stored or added to the portfolio demo. Use synthetic or test files only: the server cannot tell whether a file holds real customer data.',
  },
  synthetic: {
    title: 'Synthetic demo data.',
    body: 'Generated SaaS accounts for this demo, not your file and not real customers. Levels come from transparent rules, not a model: they say what was observed, not why an account may leave.',
  },
  tooLarge: 'The file is larger than the demo server accepts.',
  unavailableLabel: '404 · not available',
  unavailable: 'The Data Hub is not available on this server right now.',
  unavailableHow: null,
  busy: 'The demo server is busy, or too many checks were sent in a short time. Wait a moment, then try again.',
  unreachable: 'The file could not be checked. The demo server may be unreachable.',
  uploadSent: 'Sent to the demo server',
  uploadLimits:
    'One header row, UTF-8, comma-separated. The demo server’s size and row limits apply. Use synthetic or test data only.',
  summaryFailed:
    'The portfolio summary could not be loaded. The demo server may be busy or unreachable.',
  accountsFailed: 'The accounts could not be loaded. The demo server may be busy or unreachable.',
  accountFailed: 'The account could not be loaded. The demo server may be busy or unreachable.',
  workflowTag: 'Demo workspace',
  actingAs: 'Demo workspace, acting as {0}.',
  dataStays:
    'The data stays as of {0}, {1} {1|day|days} ago. The date does not move back; a new session starts there again.',
  workspace: {
    title: 'Your anonymous demo workspace.',
    body: 'Tasks, outcomes and experiments are kept in a temporary SQLite database of this anonymous session alone, on memory-backed storage. It is removed when the session ends or the service restarts, and no other visitor can read or change it. One fictional reviewer acts, with no sign-in, account or organization; the assignees are fictional too. Enter synthetic or test data only. Nothing is sent to a customer, and nothing runs by itself.',
  },
  simulatedDate: {
    title: 'A simulated date.',
    body: V25_HISTORY
      ? 'The demo accounts live on a synthetic timeline, so this workspace keeps its own date. It starts on the date of the newest account snapshot and moves only forward, only when you move it: never with real time or a reload.'
      : 'The demo accounts live on a synthetic timeline, so this session’s workspace keeps its own date. It starts on October 31, 2026, the date of the newest account snapshot, and moves only forward, only when you move it: never with real time or a reload, and never in another visitor’s workspace.',
  },
  // With release 1 a new session opens no workspace: its reader sees the shared example.
  expiredRecover: releaseOpen(1)
    ? 'The date only moves forward and the synthetic snapshot never changes, so only a new demo session makes the evidence fresh again. You then see the shared example with its tasks, as it is on {0}; nothing of this workspace is carried over.'
    : 'The date only moves forward and the synthetic snapshot never changes, so only a new demo session makes the evidence fresh again. It starts a new, empty workspace on {0}; nothing of this one is carried over.',
  expiredKept: null,
  expiredCarried: null,
  manualFacts: {
    title: 'Recorded as a manual import.',
    body: 'An outcome you enter is stored with “Manual import” as its source and the demo reviewer as its recorder, in this session’s workspace only. Enter only synthetic demo facts: this demo has no sign-in.',
  },
  unreachableWorkflow:
    'The workflow could not be reached. The demo server may be busy or unreachable. Try again in a moment.',
  actionsEyebrow: 'Action Center · demo workspace',
  measureEyebrow: 'Outcomes & Experiments · demo workspace',
  accountTasksSubtitle: 'Demo workspace · manual, approved by a person',
};

/** This build's sentences: the public demo's, or the local preview's. */
export const COPY: ProfileCopy = V2_PUBLIC ? PUBLIC_COPY : LOCAL_COPY;
