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
  busyDelay,
  forgetWorkspaceForTests,
  onWorkspaceChanged,
  openingRefusal,
  startOver,
  workspaceRequest,
} from './workspace';

vi.hoisted(() => vi.stubEnv('VITE_CHURNSENSE_V25_RELEASES', '1'));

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

  it.each(['none', 'expired'] as const)(
    'gives way to the shared copy when asked, with none opened (cookie: %s)',
    async (session) => {
      window.localStorage.setItem(MARK, 'opened');
      const demo = new Demo(session);
      // No room for another one: none is needed to read on.
      demo.refusals = [() => refusal(503, 'session_capacity_exceeded')];
      await refused(read());
      demo.since();
      await startOver();
      expect(demo.since()).toEqual(['read', 'end']);
      expect(window.localStorage.getItem(MARK)).toBeNull();
      expect(await read()).toEqual({ workspace: 'shared' });
      expect(demo.since()).toEqual(['read, shared']);
      // The next change opens one, as a first one does, and is refused as that one is.
      expect(await refused(plan())).toBe('session_capacity_exceeded');
      expect(await read()).toEqual({ workspace: 'shared' });
      demo.since();
      expect(await plan()).toEqual({ saved: 1 });
      expect(demo.since()).toEqual(['open, first', 'change']);
      expect(window.localStorage.getItem(MARK)).toBe('opened');
    },
  );

  it('one that is still there is ended first, as the visitor confirmed', async () => {
    const demo = new Demo();
    await read();
    await plan();
    demo.since();
    await startOver();
    expect(demo.since()).toEqual(['end']);
    expect(await read()).toEqual({ workspace: 'shared' });
    expect(window.localStorage.getItem(MARK)).toBeNull();
    // Told again once the next one ends.
    await plan();
    demo.session = 'none';
    expect(await refused(read())).toBe('session_required');
  });

  it('one opened elsewhere meanwhile is not ended, but shown', async () => {
    window.localStorage.setItem(MARK, 'opened');
    const demo = new Demo('expired');
    const reread = page();
    await refused(read());
    demo.session = 'live';
    demo.since();
    expect(await refused(startOver())).toBe('workspace_opened');
    expect(code(openingRefusal())).toBe('workspace_opened');
    expect(demo.calls).not.toContain('end');
    await vi.waitFor(() => expect(reread).toHaveBeenCalledTimes(1));
    await vi.waitFor(async () => expect(await plan()).toEqual({ saved: 1 }));
  });

  it('stays told when it is not known to be over', async () => {
    window.localStorage.setItem(MARK, 'opened');
    const demo = new Demo('expired');
    await refused(read());
    server.use(http.delete(SESSION, () => refusal(429, 'rate_limited'), { once: true }));
    expect(await refused(startOver())).toBe('rate_limited');
    expect(code(openingRefusal())).toBe('rate_limited');
    expect(await refused(read())).toBe('session_expired');
    await startOver();
    expect(demo.session).toBe('none');
    expect(await read()).toEqual({ workspace: 'shared' });
  });

  it('an answer to what was asked before starting again says nothing of now', async () => {
    window.localStorage.setItem(MARK, 'opened');
    const demo = new Demo('live');
    expect(await read()).toEqual({ workspace: 'own' });
    for (const late of [
      () => HttpResponse.json({ workspace: 'own' }),
      () => refusal(401, 'session_required'),
    ]) {
      let answer = () => {};
      const held = new Promise<void>((go) => (answer = go));
      server.use(
        http.get(
          `${W}/status`,
          async () => {
            await held;
            return late();
          },
          { once: true },
        ),
      );
      const asked = read().catch(() => undefined);
      await startOver();
      answer();
      await asked;
      expect(window.localStorage.getItem(MARK)).toBeNull();
      expect(await read()).toEqual({ workspace: 'shared' });
      await plan();
    }
    expect(demo.saved).toBe(2);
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
    await startOver();
    // The second message is of its end: the change before it sent none.
    await vi.waitFor(() => expect(told).toHaveBeenCalledTimes(2));
    await plan();
    await vi.waitFor(() => expect(told).toHaveBeenCalledTimes(3));
    expect(told.mock.calls.map(([event]) => (event as MessageEvent).data as unknown)).toEqual([
      'opened',
      'ended',
      'opened',
    ]);
    other.close();
  });

  it.each([
    ['moved', () => HttpResponse.json({ today: '2026-11-07' }), ['moved', 'ended']],
    ['refused as busy', () => refusal(409, 'workspace_busy'), ['ended']],
    ['perhaps moved, its answer lost', () => HttpResponse.error(), ['moved', 'ended']],
    [
      'perhaps moved, a proxy answered for the API',
      () => new HttpResponse('Gateway Timeout', { status: 504 }),
      ['moved', 'ended'],
    ],
  ] as const)('the date is told to the other tabs when it is %s', async (_, answer, messages) => {
    new Demo('live');
    page();
    await read(); // the workspace is this page's: nothing is told for its opening
    server.use(http.post(`${W}/clock/advance`, answer));
    const other = new BroadcastChannel(MARK);
    const told: unknown[] = [];
    other.addEventListener('message', ({ data }) => told.push(data));
    await workspaceRequest('/v2/workflow/clock/advance', PLAN).catch(() => undefined);
    // Its end is told last, so by then every message before it has come.
    await startOver();
    await vi.waitFor(() => expect(told).toContain('ended'));
    expect(told).toEqual(messages);
    other.close();
  });

  it('a tab told of a new date reads all of it again, and can be changed meanwhile', async () => {
    const demo = new Demo('live');
    let done: (whole: boolean) => void = () => undefined;
    const reread = vi.fn(() => new Promise<boolean>((go) => (done = go)));
    onWorkspaceChanged(reread);
    await read();
    demo.since();
    const other = new BroadcastChannel(MARK);
    other.postMessage('moved');
    await vi.waitFor(() => expect(reread).toHaveBeenCalledWith(true));
    expect(await plan()).toEqual({ saved: 1 });
    expect(demo.since()).toEqual(['change']); // nothing asked first: the workspace is the same
    done(true);
    other.close();
  });

  it('a tab told that the visitor started again reads the shared copy, and can open the next', async () => {
    const demo = new Demo();
    const reread = page();
    await read();
    await plan();
    // The other tab: it ended the session, and took the mark away.
    demo.session = 'none';
    window.localStorage.removeItem(MARK);
    demo.since();
    const other = new BroadcastChannel(MARK);
    other.postMessage('ended');
    await vi.waitFor(() => expect(reread).toHaveBeenCalledWith(true));
    await vi.waitFor(() => expect(demo.since()).toEqual(['read, shared']));
    expect(await plan()).toEqual({ saved: 2 });
    expect(demo.since()).toEqual(['open, first', 'change']);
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

describe('a workspace that is busy with another request', () => {
  /** The server refuses the next ``times`` requests as busy; answers how many it has refused. */
  function busy(times: number) {
    let count = 0;
    const refuse = () => {
      if (count === times) return undefined; // on to the server's own answer
      count += 1;
      return refusal(409, 'workspace_busy');
    };
    server.use(http.get(`${W}/status`, refuse), http.post(`${W}/tasks`, refuse));
    return () => count;
  }

  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => vi.useRealTimers());

  /** ``asked``, with every wait on the way over at once. */
  async function waited<T>(asked: Promise<T>): Promise<T> {
    const way = { over: false };
    void asked.catch(() => undefined).finally(() => (way.over = true));
    while (!way.over) await vi.advanceTimersByTimeAsync(100);
    return asked;
  }

  it('is never asked again for a change', async () => {
    const demo = new Demo('live');
    expect(await read()).toEqual({ workspace: 'own' }); // so the change is sent at once
    const refusals = busy(1);
    expect(await waited(refused(plan()))).toBe('workspace_busy');
    expect(refusals()).toBe(1);
    expect(demo.saved).toBe(0);
  });

  it('a page read is left to React Query: here it is asked once', async () => {
    new Demo('live');
    const refusals = busy(1);
    expect(await waited(refused(read()))).toBe('workspace_busy');
    expect(refusals()).toBe(1);
  });

  it('is asked again before the visitor starts again, and what another tab opened is shown', async () => {
    window.localStorage.setItem(MARK, 'opened');
    const demo = new Demo('expired');
    page();
    await refused(read());
    demo.session = 'live'; // the other tab opened it, and reads it now
    const refusals = busy(4);
    expect(await waited(refused(startOver()))).toBe('workspace_opened');
    expect(refusals()).toBe(4);
    expect(demo.calls).not.toContain('end');
  });

  it('is asked again whether it is still there, before the first change of a page', async () => {
    window.localStorage.setItem(MARK, 'opened');
    const demo = new Demo('live');
    let refusals = 0;
    server.use(
      http.get(`${W}/status`, () => {
        if (refusals === 2) return undefined;
        refusals += 1;
        return refusal(409, 'workspace_busy');
      }),
    );
    // What the page shows is not known, so the change is not made; and not for being busy.
    expect(await waited(refused(plan()))).toBe('workspace_opened');
    expect(refusals).toBe(2);
    expect(demo.saved).toBe(0);
  });

  it('each wait is about a second, and another one for each read', () => {
    const random = vi.spyOn(Math, 'random');
    random.mockReturnValueOnce(0).mockReturnValueOnce(0.999);
    expect(busyDelay()).toBe(1000);
    expect(busyDelay()).toBeCloseTo(1499.5);
    random.mockRestore();
  });
});
