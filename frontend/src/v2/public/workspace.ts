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
 *   shared copy, and is refused.
 * - **Starting again opens nothing either** (``startOver``), and only the visitor asks for it: the
 *   workspace is ended, with its cookie, the mark goes, and the page shows the shared copy. The
 *   next change opens a new workspace, as a first one does; so no place is needed to go on.
 * - **Another tab may open the workspace.** While this one still shows something else, its
 *   changes are not sent (``workspace_opened``, as the server answers one that is); the page
 *   reads again and can then change. Tabs tell each other, and open one at a time.
 * - **The date in the demo is moved for every tab** (``movesTheDay``): the others are told, read
 *   again and show the new day. They still show the visitor's own workspace, so they can be
 *   changed meanwhile. No other change is told.
 * - **A read refused as busy is asked for again**, a few times, each about a second later
 *   (``retryBusy``). One tab keeps under what the server lets wait (``session.MAX_IN_FLIGHT``);
 *   two that read at once do not, on any page and at any moment. What the pages read is asked
 *   for again by React Query (``Scope``), the workspace's own questions here (``patiently``).
 *   A change is never sent again: whether to press again is the visitor's to say.
 */
import { ApiError, request, requestEmpty, type RequestOptions } from '../../api/client';
import { forgetPreference, readPreference, writePreference } from '../../lib/preferences';
import { releaseOpen } from '../../app/releases';
import { WORKFLOW_ROOT } from '../workflow/api';
import { forgetForms } from '../workflow/form/unsaved';
import { inTurn, isSessionError, SESSION_PATH, type PublicSession } from './session';

const SHARED = { 'X-ChurnSense-Workspace': 'shared' };
/** The workflow's one answer that says whose workspace it is of. */
const isStatus = (path: string) => path.endsWith('/status');
/** The one change that every page of the workflow shows: the date in the demo. */
const movesTheDay = (path: string) => path === `${WORKFLOW_ROOT}/clock/advance`;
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
/** How often the visitor started again: an answer to what was asked before says nothing of now. */
let life = 0;

function hadWorkspace(): boolean {
  marked ||= readPreference('workspace') === 'opened';
  return marked;
}

function remember(): void {
  // Known already: writing it again could bring back what another tab has just forgotten.
  if (marked) return;
  marked = true;
  writePreference('workspace', 'opened');
}

/** There is no workspace, and none that ended: the visitor is as new. */
function forget(): void {
  life += 1;
  marked = false;
  lost = false;
  shows = 'other';
  forgetPreference('workspace');
  forgetForms();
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

/**
 * Read everything again; and only then let this page change the visitor's own workspace, if
 * there is one.
 */
function showAgain(anew = false): void {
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
      if (shows === 'other' && hadWorkspace() && read.every(Boolean)) shows = 'own';
    });
  }, 0);
}

// --- the tabs of one visitor ----------------------------------------------------------------

let channel: BroadcastChannel | null = null;

function joinTabs(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  const joined = new BroadcastChannel(TABS);
  joined.addEventListener('message', ({ data }: MessageEvent<Told>) => {
    const page = shows;
    if (data === 'moved' && page !== 'other') {
      for (const reread of rereads) void reread(true);
      return;
    }
    if (data === 'ended') forget();
    else marked = true;
    if (page === null) shows = null;
    else showAgain(true);
  });
  return joined;
}

/**
 * A workspace is the visitor's now, or none is any more, or its date has moved: every other tab
 * reads again.
 */
type Told = 'opened' | 'ended' | 'moved';
const tellTabs = (what: Told) => channel?.postMessage(what);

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

/**
 * A refusal for want of a session means that there was one, and that it is gone; unless the
 * visitor started again since it was ``sent``.
 */
function ended(error: unknown, sent = life): never {
  if (isSessionError(error) && sent === life) {
    remember();
    shows = 'other';
  }
  throw error;
}

/** How often a read is asked for again while the workspace is busy with other requests. */
const BUSY_TRIES = 4;

export const isBusy = (error: unknown) =>
  error instanceof ApiError && error.status === 409 && error.code === 'workspace_busy';

/** Whether a read that failed ``failures`` times before is asked for again: only for that. */
export function retryBusy(failures: number, error: Error): boolean {
  return releaseOpen(1) && isBusy(error) && failures < BUSY_TRIES;
}

/**
 * The server's own second, and up to half a second more, another time for each read: two tabs
 * refused together do not come back together.
 */
export const busyDelay = () => 1000 + Math.random() * 500;

/** A question of the workspace's own, which no page reads and React Query so does not repeat. */
async function patiently<T>(ask: () => Promise<T>): Promise<T> {
  for (let failures = 0; ; failures += 1) {
    try {
      return await ask();
    } catch (error) {
      if (!retryBusy(failures, error as Error)) throw error;
      await new Promise((go) => setTimeout(go, busyDelay()));
    }
  }
}

function read<T>(path: string, options: RequestOptions): Promise<T> {
  let sent = life;
  const send = () => {
    sent = life;
    return request<T>(path, hadWorkspace() ? options : { ...options, headers: SHARED });
  };
  return inTurn(send, options.signal).then(
    (answer) => {
      if (isStatus(path) && sent === life) saw((answer as { workspace?: string }).workspace);
      return answer;
    },
    (error: unknown) => ended(error, sent),
  );
}

function saw(workspace: string | undefined): void {
  if (workspace === 'own') {
    remember();
    if (shows === 'other') showAgain();
    else shows = 'own';
  } else if (!hadWorkspace()) shows = 'other';
}

/** Ask for a session: by the header, only if there never was one. */
async function open(): Promise<PublicSession> {
  try {
    const session = await request<PublicSession>(SESSION_PATH, { method: 'POST', headers: SHARED });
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
  if (had) await patiently(() => read(`${WORKFLOW_ROOT}/status`, {}));
  const mayBeOurs = lost && !had;
  if (had || !((await open().catch((error: unknown) => ended(error))).created || mayBeOurs)) {
    showAgain();
    throw new ApiError(409, 'workspace_opened');
  }
  lost = false;
  shows = 'own';
}

async function change<T>(path: string, options: RequestOptions): Promise<T> {
  tellRefusal(null);
  const first = shows !== 'own';
  if (first) await alone(openFirst);
  const sent = life;
  let moved = movesTheDay(path);
  try {
    return await inTurn(() => request<T>(path, options), options.signal);
  } catch (error) {
    // Refused, the date stands. With the answer lost, on the way or behind a proxy's 502 or 504,
    // it may have moved.
    moved &&= !(error instanceof ApiError) || error.status === 0 || error.status >= 500;
    return ended(error, sent);
  } finally {
    if (first) tellTabs('opened');
    else if (moved) tellTabs('moved');
  }
}

/** A workflow request, with ``request``'s own signature. */
export function workspaceRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return (options.method ?? 'GET') === 'GET' ? read<T>(path, options) : change<T>(path, options);
}

/** Whether the visitor has a workspace that can be used: one that ended is refused. */
async function stillThere(): Promise<boolean> {
  try {
    await patiently(() => request(`${WORKFLOW_ROOT}/status`));
    return true;
  } catch (error) {
    if (isSessionError(error)) return false;
    throw error;
  }
}

/**
 * Back to the shared copy, only ever because the visitor asked: the workspace this page shows
 * is ended, and none is opened in its place. What this page shows may have ended already. Then
 * the visitor may have a new one from another tab, which is not ended for that, but shown.
 */
export async function startOver(): Promise<void> {
  tellRefusal(null);
  await alone(async () => {
    if (shows !== 'own' && (await stillThere())) {
      showAgain(true);
      throw new ApiError(409, 'workspace_opened');
    }
    // Also for one that has ended: with it goes the cookie, and with the cookie the refusal.
    await requestEmpty(SESSION_PATH, { method: 'DELETE' });
    forget();
  }).catch((error: unknown) => {
    tellRefusal(error);
    throw error;
  });
  tellTabs('ended');
}

/** For tests: forget everything, as a new page load in a new browser would. */
export function forgetWorkspaceForTests(): void {
  shows = null;
  marked = false;
  lost = false;
  rereading = null;
  life = 0;
  turn = Promise.resolve();
  refusal = null;
  refusalListeners.clear();
  rereads.clear();
}
