/**
 * V2.5, release 1: the workflow read without a workspace, and changed in the visitor's own
 * (``workspace``). The server here answers as the public API does: a request with the header
 * and no session from the shared copy, a change with the header never made, and everything
 * else on the session, or 401.
 */
import { http, HttpResponse } from 'msw/http';
import { ApiError } from '../../api/client';
import { server } from '../../test/server';
import {
  forgetWorkspaceForTests,
  onWorkspaceChanged,
  openingRefusal,
  startNewWorkspace,
  workspaceRequest,
} from './workspace';

const W = '/api/v2/workflow';
const SESSION = '/api/v2/session';
const HEADER = 'X-ChurnSense-Workspace';
const MARK = 'churnsense:workspace';
const PLAN = { method: 'POST', json: { n: 1 } } as const;

type Session = 'none' | 'live' | 'expired';

/** The public API with one visitor: whether they have a session, and every request it saw. */
class Demo {
  calls: string[] = [];
  saved = 0;
  /** Answers given in place of the next openings. */
  refusals: (() => Response)[] = [];

  constructor(public session: Session = 'none') {
    server.use(
      http.post(SESSION, ({ request }) => {
        const first = request.headers.get(HEADER) === 'shared';
        this.calls.push(first ? 'open, first' : 'open');
        const refused = this.refusals.shift();
        if (refused) return refused();
        if (first && this.session === 'expired') return refusal(401, 'session_expired');
        const created = this.session !== 'live';
        this.session = 'live';
        return HttpResponse.json({ created }, { status: created ? 201 : 200 });
      }),
      http.delete(SESSION, () => {
        this.calls.push('end');
        this.session = 'none';
        return new HttpResponse(null, { status: 204 });
      }),
      http.get(`${W}/status`, ({ request }) => this.answer(request, 'read')),
      http.post(`${W}/tasks`, ({ request }) => this.answer(request, 'change')),
    );
  }

  private answer(request: Request, kind: 'read' | 'change'): Response {
    const shared = request.headers.get(HEADER) === 'shared';
    this.calls.push(shared ? `${kind}, shared` : kind);
    if (this.session === 'expired') return refusal(401, 'session_expired');
    if (this.session === 'none') {
      return shared && kind === 'read'
        ? HttpResponse.json({ workspace: 'shared' })
        : refusal(401, 'session_required');
    }
    if (kind === 'read') return HttpResponse.json({ workspace: 'own' });
    if (shared) return refusal(409, 'workspace_opened');
    this.saved += 1;
    return HttpResponse.json({ saved: this.saved });
  }

  /** What was asked since the last look. */
  since(): string[] {
    return this.calls.splice(0);
  }
}

function refusal(status: number, error: string) {
  return HttpResponse.json({ error, detail: 'Refused by a test.', problems: [] }, { status });
}

const read = () => workspaceRequest<{ workspace: string }>('/v2/workflow/status');
const plan = () => workspaceRequest<{ saved: number }>('/v2/workflow/tasks', PLAN);
const code = (error: unknown) => (error instanceof ApiError ? error.code : String(error));
const refused = (asked: Promise<unknown>) => asked.then(() => 'answered', code);

/** The page: it reads again when it is told that the workspace is another. */
function page(answer = true) {
  const reread = vi.fn(async (anew: boolean) => {
    await read().catch(() => undefined);
    return answer || !anew;
  });
  onWorkspaceChanged(reread);
  return reread;
}

beforeEach(() => forgetWorkspaceForTests());
afterEach(() => forgetWorkspaceForTests());

describe('a visitor who has never had a workspace', () => {
  it('reads the shared copy, and opens nothing', async () => {
    const demo = new Demo();
    expect(await read()).toEqual({ workspace: 'shared' });
    await read();
    expect(demo.since()).toEqual(['read, shared', 'read, shared']);
    expect(window.localStorage.getItem(MARK)).toBeNull();
  });

  it('opens a workspace with the first change, which is made in it, once', async () => {
    const demo = new Demo();
    await read();
    demo.since();
    expect(await plan()).toEqual({ saved: 1 });
    expect(demo.since()).toEqual(['open, first', 'change']);
    expect(await read()).toEqual({ workspace: 'own' });
    await plan();
    expect(demo.since()).toEqual(['read', 'change']);
    // One word, that there was one: nothing of what is in it.
    expect(Object.keys(window.localStorage)).toEqual([MARK]);
    expect(window.localStorage.getItem(MARK)).toBe('opened');
  });

  it('opens one workspace for two changes asked for together', async () => {
    const demo = new Demo();
    await read();
    await Promise.all([plan(), plan()]);
    expect(demo.calls.filter((call) => call.startsWith('open'))).toHaveLength(1);
    expect(demo.saved).toBe(2);
  });

  it.each([
    [503, 'session_capacity_exceeded'],
    [429, 'rate_limited'],
    [503, 'storage_unavailable'],
  ])('is told when there is no room (%s %s), and still reads', async (status, error) => {
    const demo = new Demo();
    await read();
    demo.refusals = [() => refusal(status, error)];
    const failed = await plan().catch((e: unknown) => e);
    expect(code(failed)).toBe(error);
    expect(openingRefusal()).toBe(failed);
    expect(demo.saved).toBe(0);
    expect(await read()).toEqual({ workspace: 'shared' });
    // The next change asks anew, and what the page was told goes with it.
    expect(await plan()).toEqual({ saved: 1 });
    expect(openingRefusal()).toBeNull();
  });

  it('writes the change once when the answer to the opening is lost', async () => {
    const demo = new Demo();
    await read();
    demo.refusals = [
      () => {
        demo.session = 'live'; // opened, its cookie kept, and nobody told
        return HttpResponse.error();
      },
    ];
    expect(await refused(plan())).toBe('network_error');
    expect(demo.saved).toBe(0);
    expect(await plan()).toEqual({ saved: 1 });
    expect(demo.saved).toBe(1);
  });
});

describe('a workspace that is gone', () => {
  it.each(['none', 'expired'] as const)(
    'is told on a read, also in a new page (cookie: %s), and none is opened',
    async (session) => {
      window.localStorage.setItem(MARK, 'opened');
      const demo = new Demo(session);
      const error = session === 'none' ? 'session_required' : 'session_expired';
      expect(await refused(read())).toBe(error);
      expect(await refused(read())).toBe(error);
      expect(demo.since()).toEqual(['read', 'read']);
    },
  );

  it.each(['none', 'expired'] as const)(
    'is told on a change (cookie: %s), which is not saved, and none is opened',
    async (session) => {
      const demo = new Demo();
      await read();
      await plan();
      demo.session = session;
      demo.since();
      const error = session === 'none' ? 'session_required' : 'session_expired';
      expect(await refused(plan())).toBe(error);
      expect(await refused(plan())).toBe(error);
      expect(await refused(read())).toBe(error);
      expect(demo.since()).toEqual(['change', 'read', 'read']);
      expect(demo.saved).toBe(1);
    },
  );

  it('is told where the browser keeps nothing: by the cookie, and for as long as the page is open', async () => {
    const demo = new Demo('expired');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(await refused(read())).toBe('session_expired');
    demo.session = 'none';
    expect(await refused(read())).toBe('session_required');
    vi.restoreAllMocks();
  });

  it('is told on a first change too, when only the cookie knows of it', async () => {
    const demo = new Demo();
    await read();
    demo.session = 'expired'; // had in another tab, in a browser that keeps no mark
    expect(await refused(plan())).toBe('session_expired');
    expect(demo.saved).toBe(0);
    expect(openingRefusal()).toBeNull();
    expect(await refused(read())).toBe('session_expired');
  });

  it('is followed by a new one only when asked, and one opened elsewhere is not ended', async () => {
    window.localStorage.setItem(MARK, 'opened');
    const demo = new Demo('expired');
    await refused(read());
    demo.since();
    await startNewWorkspace();
    expect(demo.since()).toEqual(['open']);
    expect(await plan()).toEqual({ saved: 1 });
    // From one that is still there: that one is ended first, as the visitor confirmed.
    demo.since();
    await startNewWorkspace();
    expect(demo.since()).toEqual(['end', 'open']);
  });

  it('is the new one when only the answer to its opening was lost', async () => {
    window.localStorage.setItem(MARK, 'opened');
    const demo = new Demo('expired');
    await refused(read());
    demo.refusals = [
      () => {
        demo.session = 'live';
        return HttpResponse.error();
      },
    ];
    expect(await refused(startNewWorkspace())).toBe('network_error');
    await startNewWorkspace();
    expect(await plan()).toEqual({ saved: 1 });
  });

  it('stays told when no new one can be opened', async () => {
    const demo = new Demo();
    await read();
    await plan();
    demo.refusals = [() => refusal(503, 'session_capacity_exceeded')];
    expect(await refused(startNewWorkspace())).toBe('session_capacity_exceeded');
    expect(code(openingRefusal())).toBe('session_capacity_exceeded');
    expect(await refused(read())).toBe('session_required');
  });
});

describe('two tabs', () => {
  it('a change on what another tab has left behind is not made until the page has read again', async () => {
    const demo = new Demo();
    const reread = page();
    await read();
    demo.session = 'live'; // the other tab opened it
    demo.since();
    expect(await refused(plan())).toBe('workspace_opened');
    expect(demo.saved).toBe(0);
    await vi.waitFor(() => expect(reread).toHaveBeenCalledTimes(1));
    await vi.waitFor(async () => expect(await plan()).toEqual({ saved: 1 }));
    // Asked once whether there is a session, never for another.
    expect(demo.calls.filter((call) => call.startsWith('open'))).toEqual(['open, first']);
  });

  it('a page whose reads fail goes on asking the server before it changes anything', async () => {
    const demo = new Demo();
    const reread = vi.fn(() => Promise.resolve(false));
    onWorkspaceChanged(reread);
    await read();
    demo.session = 'live';
    expect(await refused(plan())).toBe('workspace_opened');
    await vi.waitFor(() => expect(reread).toHaveBeenCalledTimes(1));
    expect(await refused(plan())).toBe('workspace_opened');
    expect(demo.saved).toBe(0);
  });

  it('the first change tells the other tabs, and the next one has nothing to tell', async () => {
    new Demo();
    page();
    await read();
    const other = new BroadcastChannel(MARK);
    const told = vi.fn();
    other.addEventListener('message', told);
    await plan();
    await vi.waitFor(() => expect(told).toHaveBeenCalledTimes(1));
    await plan();
    await startNewWorkspace();
    // The second message is of the new workspace: the change before it sent none.
    await vi.waitFor(() => expect(told).toHaveBeenCalledTimes(2));
    other.close();
  });

  it('a tab told of a new workspace reads all of it again, and what is under way too', async () => {
    const demo = new Demo();
    const reread = page();
    await read();
    demo.session = 'live';
    const other = new BroadcastChannel(MARK);
    other.postMessage('opened');
    await vi.waitFor(() => expect(reread).toHaveBeenCalledWith(true));
    other.close();
  });
});
