/**
 * The public demo's own words about its sessions and their refusals (English source;
 * shown through ``t``, translated in ``profileMessages``). Each refusal says what happened
 * and what was not saved, and never more than the server's code says.
 */

/** The refusals of the public demo's session layer, by status and stable ``error`` code. */
export const PUBLIC_REFUSALS = {
  session_required: 401,
  session_invalid: 401,
  session_expired: 401,
  workspace_busy: 409,
  rate_limited: 429,
  session_capacity_exceeded: 503,
  db_capacity_exceeded: 503,
  storage_unavailable: 503,
  workspace_full: 507,
} as const;

export type PublicRefusal = keyof typeof PUBLIC_REFUSALS;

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
};

export const SESSION_COPY = {
  newSession: 'Start a new demo session',
  starting: 'Starting a new demo session…',
  confirm:
    'Start a new demo session? This workspace’s tasks, outcomes and experiments are discarded, and a new, empty workspace starts on the scenario’s first date.',
  confirmYes: 'Discard and start again',
  confirmNo: 'Keep this workspace',
  failed: 'A new demo session could not be started. Try again in a moment.',
  tryAgain: 'Try again',
  wait: 'You can try again in {0} {0|second|seconds}.',
  tasksTitle: 'Retention tasks',
  tasksBody:
    'This account’s retention tasks are kept in the workspace of your anonymous demo session. Showing them starts a session, if none is open yet.',
  tasksShow: 'Show retention tasks',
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
