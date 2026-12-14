/**
 * The public demo's session, as the browser takes part in it (``session``): one ``POST``
 * however many requests wait for it; a request refused for its session is sent again once,
 * after one new ``POST``, and never more; a 401 of another code, or an aborted request, is
 * not sent again; a new session only when asked; and never more workflow requests open at
 * once than the server lets wait on one workspace.
 */
import { http, HttpResponse } from 'msw/http';
import { ApiError } from '../../api/client';
import { server } from '../../test/server';
import {
  forgetSessionForTests,
  MAX_IN_FLIGHT,
  onSessionReplaced,
  sessionRequest,
  startNewSession,
  withSession,
} from './session';

const W = '/api/v2/workflow';
const SESSION = '/api/v2/session';

interface Log {
  calls: string[];
}

function session(log: Log, { created = true } = {}) {
  return [
    http.post(SESSION, ({ request }) => {
      log.calls.push(`POST session ${request.credentials}`);
      return HttpResponse.json(
        { status: 'active', created, idle_seconds_left: 1800, seconds_left: 7200 },
        { status: created ? 201 : 200 },
      );
    }),
    http.delete(SESSION, () => {
      log.calls.push('DELETE session');
      return new HttpResponse(null, { status: 204 });
    }),
  ];
}

function refusal(status: number, error: string, retryAfter?: number) {
  return HttpResponse.json(
    { error, detail: 'Refused by a test.', problems: [] },
    { status, headers: retryAfter === undefined ? {} : { 'Retry-After': String(retryAfter) } },
  );
}

/** ``GET W/status`` answered by ``answers`` in turn (the last one again after that). */
function status(log: Log, ...answers: (() => Response)[]) {
  let n = 0;
  return http.get(`${W}/status`, () => {
    log.calls.push('GET status');
    const answer = answers[Math.min(n, answers.length - 1)] ?? (() => HttpResponse.json({}));
    n += 1;
    return answer();
  });
}

const ok = () => HttpResponse.json({ mode: 'public_demo' });

beforeEach(() => forgetSessionForTests());
afterEach(() => forgetSessionForTests());

describe('the session', () => {
  it('is asked for once, before the first request, however many wait for it', async () => {
    const log: Log = { calls: [] };
    server.use(...session(log), status(log, ok));
    await Promise.all([
      sessionRequest('/v2/workflow/status'),
      sessionRequest('/v2/workflow/status'),
      sessionRequest('/v2/workflow/status'),
    ]);
    // Sent with the page's own cookies only: same origin.
    expect(log.calls).toEqual([
      'POST session same-origin',
      'GET status',
      'GET status',
      'GET status',
    ]);
    await sessionRequest('/v2/workflow/status');
    expect(log.calls.filter((call) => call.startsWith('POST'))).toHaveLength(1);
  });

  it('a request refused for its session is sent again once, after one new session', async () => {
    const log: Log = { calls: [] };
    const replaced = vi.fn();
    onSessionReplaced(replaced);
    server.use(
      ...session(log),
      status(log, ok, () => refusal(401, 'session_expired'), ok),
    );
    await sessionRequest('/v2/workflow/status');
    await expect(sessionRequest('/v2/workflow/status')).resolves.toEqual({ mode: 'public_demo' });
    expect(log.calls).toEqual([
      'POST session same-origin',
      'GET status',
      'GET status',
      'POST session same-origin',
      'GET status',
    ]);
    // What was read from the old workspace is dropped: the listeners are told, once.
    await vi.waitFor(() => expect(replaced).toHaveBeenCalledTimes(1));
  });

  it.each(['session_required', 'session_invalid', 'session_expired'])(
    'refused again (%s), the refusal is the caller’s: no loop',
    async (code) => {
      const log: Log = { calls: [] };
      server.use(
        ...session(log),
        status(log, () => refusal(401, code)),
      );
      const refused = await sessionRequest('/v2/workflow/status').catch((e: unknown) => e);
      expect(refused).toBeInstanceOf(ApiError);
      expect((refused as ApiError).code).toBe(code);
      expect(log.calls).toEqual([
        'POST session same-origin',
        'GET status',
        'POST session same-origin',
        'GET status',
      ]);
    },
  );

  it('a 401 of another code is not taken for a session’s', async () => {
    const log: Log = { calls: [] };
    server.use(
      ...session(log),
      status(log, () => refusal(401, 'unauthorized')),
    );
    await expect(sessionRequest('/v2/workflow/status')).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    });
    expect(log.calls).toEqual(['POST session same-origin', 'GET status']);
  });

  it.each([
    [409, 'workspace_busy'],
    [429, 'rate_limited'],
    [503, 'storage_unavailable'],
    [507, 'workspace_full'],
  ])('a %i %s is not retried, nor a session asked for again', async (code, error) => {
    const log: Log = { calls: [] };
    server.use(
      ...session(log),
      status(log, () => refusal(code, error, 2)),
    );
    await expect(sessionRequest('/v2/workflow/status')).rejects.toMatchObject({
      status: code,
      code: error,
    });
    expect(log.calls).toEqual(['POST session same-origin', 'GET status']);
  });

  it('a session that cannot be made fails the request, and no workflow request is sent', async () => {
    const log: Log = { calls: [] };
    server.use(
      http.post(SESSION, () => {
        log.calls.push('POST session');
        return refusal(503, 'session_capacity_exceeded', 30);
      }),
      status(log, ok),
    );
    await expect(sessionRequest('/v2/workflow/status')).rejects.toMatchObject({
      status: 503,
      code: 'session_capacity_exceeded',
      retryAfter: 30,
    });
    expect(log.calls).toEqual(['POST session']);
  });

  it('a request aborted while its new session is made is not sent again', async () => {
    const log: Log = { calls: [] };
    const stop = new AbortController();
    let posts = 0;
    server.use(
      http.post(SESSION, () => {
        log.calls.push('POST session');
        posts += 1;
        // The page leaves (the query is cancelled) while the second session is made.
        if (posts === 2) stop.abort();
        return HttpResponse.json(
          { status: 'active', created: true, idle_seconds_left: 1800, seconds_left: 7200 },
          { status: 201 },
        );
      }),
      status(log, () => refusal(401, 'session_expired')),
    );
    await expect(
      sessionRequest('/v2/workflow/status', { signal: stop.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(log.calls).toEqual(['POST session', 'GET status', 'POST session']);
  });

  it('a request refused for its session after it was aborted asks for no new session', async () => {
    const log: Log = { calls: [] };
    server.use(...session(log));
    const stop = new AbortController();
    const send = vi.fn(() => {
      // Aborted as its refusal arrives: the page has left, and nothing more is asked.
      stop.abort();
      return Promise.reject(new ApiError(401, 'session_expired'));
    });
    await expect(withSession(send, stop.signal)).rejects.toMatchObject({
      code: 'session_expired',
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(log.calls).toEqual(['POST session same-origin']);
  });

  it('two requests refused together make one new session between them', async () => {
    const log: Log = { calls: [] };
    let refused = 0;
    server.use(
      ...session(log),
      http.get(`${W}/status`, async () => {
        log.calls.push('GET status');
        if (refused < 2) {
          refused += 1;
          await new Promise((resolve) => setTimeout(resolve, 10));
          return refusal(401, 'session_expired');
        }
        return ok();
      }),
    );
    await Promise.all([
      sessionRequest('/v2/workflow/status'),
      sessionRequest('/v2/workflow/status'),
    ]);
    expect(log.calls.filter((call) => call.startsWith('POST'))).toHaveLength(2);
    expect(log.calls.filter((call) => call === 'GET status')).toHaveLength(4);
  });

  it('a new session only when asked: the old one ended, then a new one made', async () => {
    const log: Log = { calls: [] };
    server.use(...session(log), status(log, ok));
    await sessionRequest('/v2/workflow/status');
    await startNewSession();
    expect(log.calls).toEqual([
      'POST session same-origin',
      'GET status',
      'DELETE session',
      'POST session same-origin',
    ]);
    // The next request uses the new session as it is: no further POST.
    await sessionRequest('/v2/workflow/status');
    expect(log.calls.filter((call) => call.startsWith('POST'))).toHaveLength(2);
  });
});

describe('the requests in flight', () => {
  it(`are never more than ${String(MAX_IN_FLIGHT)} at once; the rest wait their turn`, async () => {
    const log: Log = { calls: [] };
    let open = 0;
    let most = 0;
    server.use(
      ...session(log),
      http.get(`${W}/tasks`, async () => {
        open += 1;
        most = Math.max(most, open);
        await new Promise((resolve) => setTimeout(resolve, 5));
        open -= 1;
        return HttpResponse.json({ rows: [] });
      }),
    );
    const all = await Promise.all(
      Array.from({ length: 3 * MAX_IN_FLIGHT }, () => sessionRequest('/v2/workflow/tasks')),
    );
    expect(all).toHaveLength(3 * MAX_IN_FLIGHT);
    expect(most).toBe(MAX_IN_FLIGHT);
  });

  it('a request aborted while it waits for its turn is never sent', async () => {
    const log: Log = { calls: [] };
    let sent = 0;
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      ...session(log),
      http.get(`${W}/tasks`, async () => {
        sent += 1;
        await held;
        return HttpResponse.json({ rows: [] });
      }),
    );
    const first = Array.from({ length: MAX_IN_FLIGHT }, () => sessionRequest('/v2/workflow/tasks'));
    const stop = new AbortController();
    const waiting = sessionRequest('/v2/workflow/tasks', { signal: stop.signal });
    await vi.waitFor(() => expect(sent).toBe(MAX_IN_FLIGHT));
    stop.abort();
    await expect(waiting).rejects.toBeDefined();
    release();
    await Promise.all(first);
    expect(sent).toBe(MAX_IN_FLIGHT);
    // Its place was never taken: the next request goes at once.
    await sessionRequest('/v2/workflow/tasks');
    expect(sent).toBe(MAX_IN_FLIGHT + 1);
  });
});
