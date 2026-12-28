/**
 * V2.5, release 1: the public demo's workflow, read without a workspace and changed in the
 * visitor's own. In place of ``session.sessionRequest``, which opens a session to read.
 *
 * - **A read opens nothing.** It says, by a header, that this page knows the shared copy of
 *   the starting scenario, and the server answers a visitor without a session from it. The
 *   workflow's status says whose workspace was read (``workspace``: ``shared`` or ``own``).
 * - **The first change opens the workspace, and is made in it**, once. The new workspace starts
 *   as the shared copy, with the same IDs, so nothing on the page is of another task. The
 *   session is asked for with the same header, so one that has ended is told, not replaced.
 * - **A workspace that ended is told as ended**, on a read and on a change alike. The browser
 *   keeps one mark, that this visitor has had a workspace (``preferences``: no task, no date),
 *   because the cookie goes with its four hours: with the mark a read no longer asks for the
 *   shared copy, and is refused. A new workspace is opened only when the visitor asks.
 * - **Another tab may open the workspace.** While this one still shows something else, its
 *   changes are not sent (``workspace_opened``, as the server answers one that is); the page
 *   reads again and can then change. Tabs tell each other, and open one at a time.
 */
import { ApiError, request, requestEmpty, type RequestOptions } from '../../api/client';
import { readPreference, writePreference } from '../../lib/preferences';
import { WORKFLOW_ROOT } from '../workflow/api';
import { inTurn, isSessionError, SESSION_PATH, type PublicSession } from './session';

const SHARED = { 'X-ChurnSense-Workspace': 'shared' };
/** The workflow's one answer that says whose workspace it is of. */
const isStatus = (path: string) => path.endsWith('/status');
/** The name the tabs of one visitor share: of the lock they open under and of their channel. */
const TABS = 'churnsense:workspace';

/**
 * What this page shows: the visitor's ``own`` workspace; something ``other`` than what a change
 * would now be made in - the shared copy, or a workspace that was ended or replaced; or nothing
 * yet (``null``). Only ``own`` is changed.
 */
let shows: 'own' | 'other' | null = null;
/** The mark, for a browser that keeps none. */
let marked = false;
/** This page asked for a workspace and the answer was lost: one it finds may be that one. */
let lost = false;

function hadWorkspace(): boolean {
  marked ||= readPreference('workspace') === 'opened';
  return marked;
}

function remember(): void {
  marked = true;
  writePreference('workspace', 'opened');
}

// --- what the page is told ------------------------------------------------------------------

/** The last refusal to open a workspace: the page tells it at its top (``Notice``). */
let refusal: unknown = null;
const refusalListeners = new Set<() => void>();

export function tellRefusal(error: unknown): void {
  if (refusal === error) return;
  refusal = error;
  for (const listener of refusalListeners) listener();
}

export const openingRefusal = (): unknown => refusal;

export function onOpeningRefusal(listener: () => void): () => void {
  refusalListeners.add(listener);
  return () => refusalListeners.delete(listener);
}

/**
 * Reads everything the page shows again; ``anew`` also what is being read just now. Answers
 * whether all of it was answered.
 */
type Reread = (anew: boolean) => Promise<boolean>;
const rereads = new Set<Reread>();

/**
 * Be asked to read again when the page shows another workspace than the visitor's, told by the
 * server or by another tab; returns the way to stop.
 */
export function onWorkspaceChanged(reread: Reread): () => void {
  rereads.add(reread);
  channel ??= joinTabs();
  return () => {
    rereads.delete(reread);
    if (rereads.size > 0) return;
    channel?.close();
    channel = null;
  };
}

/** The reading under way, if any: only the last one asked for says what the page shows. */
let rereading: symbol | null = null;

/** Read the visitor's own workspace, and only then let this page change it. */
function showOwn(anew = false): void {
  // Another workspace may have come since the reading under way began: begin again.
  if (rereading && !anew) return;
  const mine = Symbol();
  rereading = mine;
  shows = 'other';
  // After the request that found it out is over: a change's own refresh comes first.
  setTimeout(() => {
    void Promise.all([...rereads].map((reread) => reread(anew))).then((read) => {
      if (rereading !== mine) return;
      rereading = null;
      if (shows === 'other' && read.every(Boolean)) shows = 'own';
    });
  }, 0);
}

// --- the tabs of one visitor ----------------------------------------------------------------

let channel: BroadcastChannel | null = null;

function joinTabs(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  const joined = new BroadcastChannel(TABS);
  joined.addEventListener('message', () => {
    marked = true;
    if (shows !== null) showOwn(true);
  });
  return joined;
}

/** Another workspace is the visitor's now: every other tab reads it. */
const tellTabs = () => channel?.postMessage('opened');

let turn: Promise<void> = Promise.resolve();

/** ``work`` alone, in this tab and, where the browser can hold a lock, among all of them. */
function alone(work: () => Promise<void>): Promise<void> {
  const mine = turn.then(async () => {
    await ('locks' in navigator ? navigator.locks.request(TABS, work) : work());
  });
  turn = mine.catch(() => undefined);
  return mine;
}

// --- requests -------------------------------------------------------------------------------

/** A refusal for want of a session means that there was one, and that it is gone. */
function ended(error: unknown): never {
  if (isSessionError(error)) {
    remember();
    shows = 'other';
  }
  throw error;
}

function read<T>(path: string, options: RequestOptions): Promise<T> {
  const send = () => request<T>(path, hadWorkspace() ? options : { ...options, headers: SHARED });
  return inTurn(send, options.signal).then((answer) => {
    if (isStatus(path)) saw((answer as { workspace?: string }).workspace);
    return answer;
  }, ended);
}

function saw(workspace: string | undefined): void {
  if (workspace === 'own') {
    remember();
    if (shows === 'other') showOwn();
    else shows = 'own';
  } else if (!hadWorkspace()) shows = 'other';
}

/** Ask for a session; with ``headers``, only if there never was one. */
async function open(headers = {}): Promise<PublicSession> {
  try {
    const session = await request<PublicSession>(SESSION_PATH, { method: 'POST', headers });
    remember();
    return session;
  } catch (error) {
    lost ||= error instanceof ApiError && error.status === 0;
    if (!isSessionError(error)) tellRefusal(error);
    throw error;
  }
}

/** Open the visitor's workspace for a change, or say why the change cannot be made. */
async function openFirst(): Promise<void> {
  if (shows === 'own') return; // the change before this one opened it
  const had = hadWorkspace();
  // There was one, here or in another tab: read whether there still is.
  if (had) await read(`${WORKFLOW_ROOT}/status`, {});
  const mayBeOurs = lost && !had;
  if (had || !((await open(SHARED).catch(ended)).created || mayBeOurs)) {
    showOwn();
    throw new ApiError(409, 'workspace_opened');
  }
  lost = false;
  shows = 'own';
}

async function change<T>(path: string, options: RequestOptions): Promise<T> {
  tellRefusal(null);
  const first = shows !== 'own';
  if (first) await alone(openFirst);
  try {
    return await inTurn(() => request<T>(path, options), options.signal);
  } catch (error) {
    return ended(error);
  } finally {
    if (first) tellTabs();
  }
}

/** A workflow request, with ``request``'s own signature. */
export function workspaceRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return (options.method ?? 'GET') === 'GET' ? read<T>(path, options) : change<T>(path, options);
}

/**
 * A new workspace, only ever because the visitor asked: the one this page shows is ended
 * first. One that has already ended is not: the visitor may have a new one in another tab,
 * which is then shown and not taken for a new one.
 */
export async function startNewWorkspace(): Promise<void> {
  tellRefusal(null);
  await alone(async () => {
    if (shows === 'own') {
      await requestEmpty(SESSION_PATH, { method: 'DELETE' });
      shows = 'other';
    }
    const { created } = await open();
    if (!created && !lost) {
      showOwn(true);
      throw new ApiError(409, 'workspace_opened');
    }
    lost = false;
    shows = 'own';
  });
  tellTabs();
}

/** For tests: forget everything, as a new page load in a new browser would. */
export function forgetWorkspaceForTests(): void {
  shows = null;
  marked = false;
  lost = false;
  rereading = null;
  turn = Promise.resolve();
  refusal = null;
  refusalListeners.clear();
  rereads.clear();
}
