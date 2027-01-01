/**
 * The public demo's own words about its sessions and their refusals (English source;
 * shown through ``t``, translated in ``profileMessages``). Each refusal says what happened
 * and what was not saved, and never more than the server's code says.
 */

import { releaseOpen } from '../../app/releases';
import { V25_HISTORY } from '../../app/words';

/** The refusals of the public demo's session layer, by status and stable ``error`` code. */
export const PUBLIC_REFUSALS = {
  session_required: 401,
  session_invalid: 401,
  session_expired: 401,
  workspace_busy: 409,
  workspace_opened: 409,
  rate_limited: 429,
  session_capacity_exceeded: 503,
  db_capacity_exceeded: 503,
  storage_unavailable: 503,
  workspace_full: 507,
} as const;

export type PublicRefusal = keyof typeof PUBLIC_REFUSALS;

/** V2.5, release 1: a workspace that is gone, however it went. A new one is the visitor's to start. */
const ENDED = {
  title: 'Your demo session has expired.',
  body: 'What you planned and wrote in it is gone and cannot be restored.',
};

export const PROBLEM: Readonly<Record<PublicRefusal, { title: string; body: string }>> = {
  session_required: {
    title: 'Your demo session is not available.',
    body: 'A demo session could not be started just now. Try again in a moment.',
  },
  session_invalid: {
    title: 'Your demo session is not available.',
    body: 'A demo session could not be started just now. Try again in a moment.',
  },
  session_expired: {
    title: 'Your demo session has expired.',
    body: 'A new one could not be started just now. Try again in a moment; the expired workspace cannot be restored.',
  },
  workspace_busy: {
    title: 'Your workspace is busy.',
    body: 'Another request is using this workspace right now. Wait a moment, then try again.',
  },
  workspace_opened: {
    title: 'Your demo workspace is already open.',
    body: 'It was opened in another tab, and this page now shows it. Nothing was changed: look again, then try again.',
  },
  rate_limited: {
    title: 'Too many requests.',
    body: 'You have made too many requests in a short time. Wait before trying again.',
  },
  session_capacity_exceeded: {
    title: 'The demo is at capacity.',
    body: 'Too many demo sessions are open right now, so no workspace was created and nothing was saved. Try again later.',
  },
  db_capacity_exceeded: {
    title: 'The demo is at capacity.',
    body: 'Too many workspaces are in use right now, so nothing was changed or saved. Try again in a moment.',
  },
  storage_unavailable: {
    title: 'Demo workspaces are unavailable.',
    body: 'The service cannot hold workspaces right now, so nothing was saved. Try again later.',
  },
  workspace_full: {
    title: 'Your demo workspace is full.',
    body: 'This temporary workspace has reached its size limit, so the change was not saved. Start a new demo session to begin again with an empty workspace.',
  },
  ...(releaseOpen(1) && {
    session_required: ENDED,
    session_invalid: ENDED,
    session_expired: ENDED,
  }),
};

export const SESSION_COPY = {
  newSession: 'Start a new demo session',
  starting: 'Starting a new demo session…',
  // With release 1 nothing new starts until the next change (``startOver``).
  confirm: releaseOpen(1)
    ? 'Start a new demo session? The tasks, notes, outcomes and experiments you made here are deleted, and the demo goes back to its first day, with the example tasks only.'
    : 'Start a new demo session? This workspace’s tasks, outcomes and experiments are discarded, and a new, empty workspace starts on the scenario’s first date.',
  confirmYes: 'Discard and start again',
  confirmNo: 'Keep this workspace',
  failed: 'A new demo session could not be started. Try again in a moment.',
  tryAgain: 'Try again',
  wait: 'You can try again in {0} {0|second|seconds}.',
  tasksTitle: 'Retention tasks',
  tasksBody:
    'This account’s retention tasks are kept in the workspace of your anonymous demo session. Showing them starts a session, if none is open yet.',
  tasksShow: 'Show retention tasks',
  /** V2.5, release 1 (``Workspace``): reading opens no workspace, the first change does. */
  tasksReading:
    'This account’s retention tasks. Looking at them opens nothing: the first change opens a demo workspace of your own.',
  firstPlan: 'The first plan opens a demo workspace of your own.',
  toldAbove: 'Nothing was saved. The notice at the top of the page says why.',
  reviewer: 'Demo reviewer',
} as const;

/**
 * What the public demo says about itself on its home page, point by point: what is
 * synthetic, what the Data Hub keeps (nothing), and what a session's workspace is.
 */
export const PUBLIC_ABOUT = {
  title: 'How this demo works',
  points: [
    'The portfolio and its accounts are generated synthetic data, not real customer records.',
    'The Data Hub only validates: a file you upload is checked and discarded, never imported or stored. Use synthetic or test CSV files only.',
    'The Data Hub and the portfolio demo (Portfolio, Accounts) are separate: a file you check never becomes the portfolio’s data.',
    'Actions and Measure use an anonymous session, with a separate workspace for each session.',
    'That workspace is a temporary SQLite database on memory-backed storage, removed when the session ends or the service restarts.',
    'There is no sign-in, account, organization or tenant.',
  ],
} as const;

/**
 * When the server erases a workspace nobody uses, in minutes, and the "four hours" of the
 * sentence below: the server's own limits (``workspace.public_sessions.Limits``), held to them
 * by ``tests/test_public_v2_frontend_build.py``. The page starts no session to ask for them.
 */
export const IDLE_MINUTES = 30;

/** About this demo, V2.5 release 1 (``About``). */
export const ABOUT = {
  title: 'A working demo with made-up customers',
  lede: 'ChurnSense shows a SaaS team which accounts need a call, and why. No company here is real: every account is synthetic data.',
  call: 'See whom to call',
  file: V25_HISTORY
    ? 'If you upload files, they are checked and then deleted.'
    : 'If you upload a file, it is checked and then deleted.',
  fileOnly: V25_HISTORY
    ? 'Use synthetic or test files only.'
    : 'Use a synthetic or test file only.',
  fileNote: '{0} The demo cannot tell whether a file holds real customers.',
  openDataHub: 'Open Data Hub',
  steps: V25_HISTORY
    ? ([
        {
          drawn: 'chosen',
          title: 'You choose CSV files',
          body: 'One, or up to seven that link by account ID. They are read in memory, not saved.',
        },
        {
          drawn: 'checked',
          title: 'Data Hub checks them',
          body: 'You see what is missing or wrong, and what the files can support.',
        },
        {
          drawn: 'deleted',
          title: 'The files are deleted',
          body: 'They never become part of Portfolio or any other page.',
        },
      ] as const)
    : ([
        {
          drawn: 'chosen',
          title: 'You choose a CSV file',
          body: 'Its rows are read in memory, not saved.',
        },
        {
          drawn: 'checked',
          title: 'Data Hub checks it',
          body: 'You see what is missing or wrong.',
        },
        {
          drawn: 'deleted',
          title: 'The file is deleted',
          body: 'It never becomes part of Portfolio or any other page.',
        },
      ] as const),
  signIn: { title: 'No sign-in', body: 'There is no account to create.' },
  space: {
    title: 'A temporary space of your own',
    body: 'What you do in Actions and Measure is kept apart from other visitors. It is erased after {0} minutes without use, after four hours at most, or if the service restarts.',
  },
  telecom: {
    title: 'Telecom sample is separate',
    body: 'It is another example. Its numbers never mix with the SaaS ones.',
  },
  openTelecom: 'Open Telecom sample',
} as const;
