/**
 * The public V2 demo's anonymous session, as the browser takes part in it: it asks for
 * one, and the server does everything else.
 *
 * ``POST /api/v2/session`` keeps the visitor's usable session (200) or starts a new one
 * with its own workspace (201), and sets its cookie: ``__Host-churnsense-v2``, ``Secure``,
 * ``HttpOnly``, ``SameSite=Strict``. The token never reaches this code - the response does
 * not carry it, and the cookie cannot be read by script - so nothing here stores, logs or
 * forwards it: the browser sends the cookie with every same-origin request by itself
 * (``api/client``'s ``credentials: 'same-origin'``). ``DELETE /api/v2/session`` ends it.
 *
 * Only the workflow (``/api/v2/workflow/*``: Actions, Measure, an account's tasks) needs a
 * session; the Data Hub check and the Workbench's reads never ask for one.
 *
 * - **Before the first workflow request** of a page load, a session is asked for once,
 *   and every workflow request waits for it: requests made together share one ``POST``.
 * - **A request refused for its session** (401 ``session_required``, ``session_invalid``,
 *   ``session_expired``) asks for a session again and is sent again, exactly once. A second
 *   refusal is the caller's to show; an aborted request is never sent again; a 401 of any
 *   other code, or from any other path, is not taken for a session's.
 * - **A new session** is started only when the visitor asks (``startNewSession``): the
 *   server ends the old one and its workspace, and a new one begins.
 * - **At most ``MAX_IN_FLIGHT`` workflow requests** are open at a time; the rest wait here.
 *   The server works one request at a time per workspace and lets only a few more wait
 *   (``public_sessions.Limits``: ``max_waiters_per_workspace``); past them it answers 409
 *   ``workspace_busy`` at once. A page reads several things together (Measure does), so
 *   without this queue it would be refused by its own reads. Waiting here costs nothing the
 *   server would not have made it wait anyway; an aborted request leaves the queue unsent.
 *   Two tabs that read at once can still be refused: the queue is each tab's own. With V2.5
 *   release 1 such a read is asked for again (``workspace.retryBusy``), from a new place here.
 */
import { ApiError, request, requestEmpty, type RequestOptions } from '../../api/client';

export const SESSION_PATH = '/v2/session';

/** The server's answer: that a session is active and how long it has. Nothing that names it. */
export interface PublicSession {
  status: 'active';
  created: boolean;
  idle_seconds_left: number;
  seconds_left: number;
}

/** The refusals that mean the request had no usable session. */
export const SESSION_CODES: ReadonlySet<string> = new Set([
  'session_required',
  'session_invalid',
  'session_expired',
]);

/** Whether ``error`` is a refusal for want of a usable session. */
export function isSessionError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === 401 && SESSION_CODES.has(error.code);
}

/**
 * Workflow requests open at once: under the server's waiters per workspace (4) plus the one
 * it is working on, with one to spare for another tab of the same visitor.
 */
export const MAX_IN_FLIGHT = 4;
let inFlight = 0;
/** The requests waiting for one of those places, in the order they asked. */
const queued: (() => void)[] = [];

/** A place among the requests in flight, once one is free; ``release`` gives it back. */
function place(signal: AbortSignal | undefined): Promise<() => void> {
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    inFlight -= 1;
    queued.shift()?.();
  };
  if (signal?.aborted) return Promise.reject(abortReason(signal));
  if (inFlight < MAX_IN_FLIGHT) {
    inFlight += 1;
    return Promise.resolve(release);
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      const at = queued.indexOf(go);
      if (at >= 0) queued.splice(at, 1);
      reject(abortReason(signal as AbortSignal));
    };
    const go = () => {
      signal?.removeEventListener('abort', onAbort);
      inFlight += 1;
      resolve(release);
    };
    queued.push(go);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** ``send`` once a place is free, the place held until its answer is in. */
export async function inTurn<T>(
  send: () => Promise<T>,
  signal: AbortSignal | undefined,
): Promise<T> {
  const release = await place(signal);
  try {
    return await send();
  } finally {
    release();
  }
}

/** A session was opened in this page load, and no request has been refused for it since. */
let ready = false;
/** The ``POST`` in flight, shared by every request that waits for it. */
let opening: Promise<Opened> | null = null;
/** How many sessions this page load has opened or kept: a request knows which one it used. */
let generation = 0;
/** Told when a session was replaced by a new one, so what was read from the old one goes. */
const replacedListeners = new Set<() => void>();

/** A session as asked for: whether it replaced one this page load had (a new workspace). */
interface Opened {
  session: PublicSession;
  replaced: boolean;
}

/** Ask for a session (one ``POST`` however many ask together). */
function open(): Promise<Opened> {
  if (opening) return opening;
  const hadOne = generation > 0;
  const asked = request<PublicSession>(SESSION_PATH, { method: 'POST' }).then((session) => {
    ready = true;
    generation += 1;
    return { session, replaced: hadOne && session.created };
  });
  opening = asked;
  const done = () => {
    if (opening === asked) opening = null;
  };
  asked.then(done, done);
  return asked;
}

/**
 * Tell the listeners that the workspace was replaced, once the request that replaced it is
 * over: a change's own refresh (``workflow/api``'s ``useChange``) comes first, and theirs
 * then finds its reads already under way instead of sending each one again.
 */
function announceReplaced(): void {
  setTimeout(() => {
    for (const listener of replacedListeners) listener();
  }, 0);
}

/** ``promise``, or the abort of ``signal`` if that comes first; the promise itself runs on. */
function untilAborted<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortReason(signal));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortReason(signal));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

function abortReason(signal: AbortSignal): Error {
  return signal.reason instanceof Error
    ? signal.reason
    : new DOMException('The request was aborted.', 'AbortError');
}

/**
 * ``send`` on the visitor's session: the session first, when this page load has none yet;
 * then the request; and, refused for its session, a session again and the request once more.
 */
export async function withSession<T>(
  send: () => Promise<T>,
  signal: AbortSignal | undefined,
): Promise<T> {
  if (!ready) await untilAborted(open(), signal);
  const used = generation;
  try {
    return await send();
  } catch (error) {
    if (!isSessionError(error) || signal?.aborted) throw error;
    // Unless another request has already replaced the session meanwhile, replace it.
    let replaced = false;
    if (generation === used) {
      ready = false;
      replaced = (await untilAborted(open(), signal)).replaced;
    }
    if (signal?.aborted) throw abortReason(signal);
    try {
      return await send();
    } finally {
      if (replaced) announceReplaced();
    }
  }
}

/** A workflow request on the visitor's session, with ``request``'s own signature. */
export function sessionRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { signal } = options;
  return withSession(() => inTurn(() => request<T>(path, options), signal), signal);
}

/**
 * End the visitor's session and start a new one, with a new, empty workspace: only ever
 * because the visitor asked. Whoever calls it drops what was read from the old workspace.
 */
export async function startNewSession(): Promise<void> {
  if (opening) await opening.catch(() => undefined);
  ready = false;
  await requestEmpty(SESSION_PATH, { method: 'DELETE' });
  await open();
}

/** Be told when a refused session was replaced by a new one; returns the way to stop. */
export function onSessionReplaced(listener: () => void): () => void {
  replacedListeners.add(listener);
  return () => replacedListeners.delete(listener);
}

/** For tests: forget this page load's session, as a new page load would. */
export function forgetSessionForTests(): void {
  ready = false;
  opening = null;
  generation = 0;
  replacedListeners.clear();
  inFlight = 0;
  queued.length = 0;
}
