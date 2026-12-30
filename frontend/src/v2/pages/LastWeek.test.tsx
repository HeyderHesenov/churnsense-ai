/**
 * "Last 7 days" of Actions (V2.5, release 1): the period and the part of the page kept in the
 * address, the figures as the API counted them, and every state of the list. The API here
 * holds two weeks of calls and answers a period as the real one does (``workflow.py``).
 */
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import type { JsonBodyType } from 'msw';
import { renderAt } from '../../test/render';
import { recordRequests, server } from '../../test/server';
import { fx, W, workflowApi } from '../test/workflowApi';
import type { PeriodEvent, PeriodEventPage } from '../workflow/api';

const WEEK = '/v2/actions?tab=week';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function open(address = WEEK, releases = '1') {
  vi.resetModules();
  vi.stubEnv('VITE_CHURNSENSE_V2_PREVIEW', '1');
  vi.stubEnv('VITE_CHURNSENSE_V25_RELEASES', releases);
  const { App } = await import('../../app/App');
  return renderAt(<App />, address);
}

/** The scenario's calls stand in the week to Oct 31, 2026; ``earlier`` in the one before. */
function calls({
  earlier = [],
  size = 25,
  change = () => undefined,
}: {
  earlier?: PeriodEvent[];
  size?: number;
  change?: (data: ReturnType<typeof fx>) => void;
} = {}) {
  const data = fx();
  change(data);
  const all = [...data.week.rows, ...earlier];
  server.use(
    http.get(`${W}/events`, ({ request }) => {
      const query = new URL(request.url).searchParams;
      const first = query.get('first_day') ?? data.week.first_day;
      const last = query.get('last_day') ?? data.week.last_day;
      const day = ({ event }: PeriodEvent) => event.occurred_at.slice(0, 10);
      const found = all.filter((row) => first <= day(row) && day(row) <= last);
      const by = (key: 'result' | 'said', name: string) =>
        found.filter(({ event }) => event[key] === name).length;
      const pages = Math.max(1, Math.ceil(found.length / size));
      const page = Math.min(Number(query.get('page') ?? 1), pages);
      const talks = found.filter(({ event }) => event.result === 'talked');
      const answer: PeriodEventPage = {
        first_day: first,
        last_day: last,
        calls_only: true,
        calls: {
          total: found.length,
          accounts_talked_to: new Set(talks.map((row) => row.account_id)).size,
          by_result: {
            talked: by('result', 'talked'),
            call_back: by('result', 'call_back'),
            no_answer: by('result', 'no_answer'),
          },
          by_said: {
            plans_to_stay: by('said', 'plans_to_stay'),
            not_sure: by('said', 'not_sure'),
            plans_to_leave: by('said', 'plans_to_leave'),
          },
        },
        total: found.length,
        page,
        page_size: size,
        pages,
        rows: found.slice((page - 1) * size, page * size),
      };
      return HttpResponse.json(answer as JsonBodyType);
    }),
    ...workflowApi([], data),
  );
  return data;
}

/** A call of the week before, on this day of October 2026. */
function call(day: number, about: Partial<PeriodEvent['event']> = {}, row = {}): PeriodEvent {
  const [first] = fx().week.rows;
  if (!first) throw new Error('the fixture has no call');
  return {
    ...first,
    ...row,
    event: {
      ...first.event,
      event_id: `00000000-0000-4000-8000-${String(day).padStart(12, '0')}`,
      occurred_at: `2026-10-${String(day)}T09:00:00Z`,
      ...about,
    },
  };
}

const button = (name: string) => screen.getByRole('button', { name });
/** The figures as they are read: the number, then its words. */
const figures = () =>
  screen
    .getAllByRole('definition')
    .map((n) => `${n.textContent} ${n.previousElementSibling?.textContent ?? ''}`);
const lines = () =>
  within(screen.getByRole('list', { name: 'How each one went' })).getAllByRole('listitem');
const heading = (name: string) => screen.findByRole('heading', { name });
const asked = (seen: URL[], path: string) => seen.filter((url) => url.pathname === `${W}${path}`);

describe('the last 7 days', () => {
  it('opens from its tab with four figures, each read once', async () => {
    calls();
    const seen = recordRequests();
    await open('/v2/actions');
    const tabs = await screen.findByRole('tablist', { name: 'Actions sections' });
    expect(within(tabs).getAllByRole('tab')).toHaveLength(2);
    expect(within(tabs).getByRole('tab', { name: 'Tasks' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await screen.findByRole('table', { name: 'Retention tasks' });
    seen.length = 0;
    await userEvent.click(screen.getByRole('tab', { name: 'Last 7 days' }));
    await heading('Oct 25, 2026 to Oct 31, 2026');
    await screen.findByText('How each one went');
    expect(figures()).toEqual([
      '3 customers talked to',
      '2 calls without a talk',
      '1 agreed next call',
      '11 tasks still open',
    ]);
    expect(window.location.search).toBe('?tab=week');
    expect(asked(seen, '/events').map((url) => url.search)).toEqual(['?calls_only=true&page=1']);
    expect(asked(seen, '/tasks')).toHaveLength(0);
    expect(screen.queryByRole('table')).toBeNull();
  });

  it.each([
    ['en', 1, ['1 customer talked to', '1 call without a talk']],
    ['ru', 1, ['1 клиент, с кем поговорили', '1 звонок без разговора']],
    ['ru', 2, ['2 клиента, с кем поговорили', '2 звонка без разговора']],
    ['ru', 5, ['5 клиентов, с кем поговорили', '5 звонков без разговора']],
    ['az', 1, ['1 müştəri ilə danışılıb', '1 zəngdə söhbət alınmayıb']],
    ['az', 5, ['5 müştəri ilə danışılıb', '5 zəngdə söhbət alınmayıb']],
  ] as const)('in %s the words of a figure agree with %i', async (lang, n, words) => {
    const { counts, week } = fx();
    week.calls.accounts_talked_to = n;
    week.calls.by_result = { talked: n, call_back: 0, no_answer: n };
    Object.assign(counts, { agreed: n, agreed_overdue: 0, overdue: 0 });
    Object.assign(counts, { proposed: n, approved: 0, in_progress: 0 });
    server.use(...workflowApi());
    server.use(
      http.get(`${W}/events`, () => HttpResponse.json(week as JsonBodyType)),
      http.get(`${W}/tasks/counts`, () => HttpResponse.json(counts as JsonBodyType)),
    );
    await open();
    const { setLanguage } = await import('../../i18n/lang');
    setLanguage(lang);
    await waitFor(() => expect(figures().slice(0, 2)).toEqual(words));
    const [, , agreed, still] = figures();
    const today = {
      en: { 1: ['1 agreed next call', '1 task still open'] },
      ru: {
        1: ['1 согласованный следующий звонок', '1 задача ещё открыта'],
        2: ['2 согласованных следующих звонка', '2 задачи ещё открыты'],
        5: ['5 согласованных следующих звонков', '5 задач ещё открыто'],
      },
      az: {
        1: ['1 razılaşdırılmış növbəti zəng', '1 tapşırıq hələ açıqdır'],
        5: ['5 razılaşdırılmış növbəti zəng', '5 tapşırıq hələ açıqdır'],
      },
    } as Record<string, Record<number, string[]>>;
    expect([agreed, still]).toEqual(today[lang]?.[n]);
  });

  it('tells of each call who made it, how it went, the note and the day', async () => {
    calls({
      change: ({ week }) => {
        if (week.rows[4]) week.rows[4].assigned_to = null;
      },
    });
    await open();
    await heading('How each one went');
    expect(
      screen.getByText('Plans to stay: 1 · Not sure yet: 1 · Plans to leave: 1'),
    ).toBeVisible();
    const said = lines().map((line) =>
      Array.from(line.children, (part) => part.textContent).join(' | '),
    );
    expect(said).toEqual([
      'Basalt Learning #48Demo CSM 2 (fictional) | No answer | No note | Oct 30, 2026',
      'Willow Robotics #107Demo CSM 1 (fictional) | We talked · Plans to leave | The price is too high (synthetic). | Oct 30, 2026',
      'Lumen Learning #14Demo account manager (fictional) | Asked to call back | Asked for a call on Thursday (synthetic). | Oct 29, 2026',
      "Ember Supply #15Demo account manager (fictional) | We talked · Not sure yet | Waiting for next year's budget (synthetic). | Oct 29, 2026",
      'Ember Works #24Nobody yet | We talked · Plans to stay | They want to renew (synthetic). | Oct 28, 2026',
    ]);
    const [first] = lines();
    expect(within(first as HTMLElement).getByRole('link')).toHaveAttribute(
      'href',
      `/v2/actions/task?id=${fx().week.rows[0]?.event.task_id ?? ''}`,
    );
    expect(screen.getByRole('link', { name: /See the outcomes in Measure/ })).toHaveAttribute(
      'href',
      '/v2/measure?tab=outcomes', // not the part Measure opens by itself: how many stayed
    );
    // What was said is no outcome and no rate, and nothing here is about a message.
    const words = screen.getByRole('tabpanel').textContent;
    expect(words).not.toMatch(/%|message/i);
  });

  it('an earlier week has its own figures, and none of today’s', async () => {
    const talk = { result: 'talked', said: 'not_sure', next_call_on: null } as const;
    // Two talks with one account: one customer.
    calls({ earlier: [call(24), call(19, talk), call(18, talk), call(17)] });
    const seen = recordRequests();
    await open();
    await heading('How each one went');
    await userEvent.click(button('Earlier 7 days'));
    await heading('Oct 18, 2026 to Oct 24, 2026');
    expect(window.location.search).toBe('?tab=week&back=1');
    expect(figures()).toEqual(['1 customer talked to', '1 call without a talk']);
    expect(lines()).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Show the agreed calls' })).toBeNull();
    expect(button('Earlier 7 days')).toHaveFocus();
    expect(asked(seen, '/events').at(-1)?.search).toBe(
      '?calls_only=true&page=1&first_day=2026-10-18&last_day=2026-10-24',
    );
    // Back steps through the weeks as they were opened; the last step forward keeps the focus.
    await userEvent.click(button('Earlier 7 days'));
    await heading('Oct 11, 2026 to Oct 17, 2026');
    act(() => window.history.back());
    await heading('Oct 18, 2026 to Oct 24, 2026');
    await userEvent.click(button('Later 7 days'));
    const now = await heading('Oct 25, 2026 to Oct 31, 2026');
    expect(now).toHaveFocus();
    expect(figures()).toHaveLength(4);
    expect(screen.queryByRole('button', { name: 'Later 7 days' })).toBeNull();
  });

  it('opened at an earlier week, it does not ask what is agreed today', async () => {
    calls({ earlier: [call(20)] });
    const seen = recordRequests();
    await open(`${WEEK}&back=1`);
    await heading('Oct 18, 2026 to Oct 24, 2026');
    await heading('How each one went');
    expect(screen.getByText('Nobody has said yet whether they plan to stay.')).toBeVisible();
    expect(figures()).toHaveLength(2);
    expect(asked(seen, '/tasks/counts')).toHaveLength(0);
    expect(asked(seen, '/events')).toHaveLength(1);
  });

  it('says in words that nothing was written down', async () => {
    calls();
    await open(`${WEEK}&back=3`);
    await heading('Nothing was written down in these days');
    expect(
      screen.getByText('When a call is made, its result is written in the task.'),
    ).toBeVisible();
    expect(figures()).toEqual(['0 customers talked to', '0 calls without a talk']);
    expect(screen.queryByText('How each one went')).toBeNull();
  });

  it('names what is overdue only when something is', async () => {
    calls({
      change: ({ counts }) => Object.assign(counts, { agreed: 4, agreed_overdue: 2, overdue: 5 }),
    });
    await open();
    await heading('How each one went');
    expect(figures().slice(2)).toEqual([
      '4 agreed next calls, 2 overdue',
      '11 tasks still open, 5 overdue',
    ]);
  });

  it('"Show the agreed calls" opens the list with exactly them, and its title takes focus', async () => {
    calls();
    const seen = recordRequests();
    const person = fx().status.assignees[0]?.member_id ?? '';
    await open(`${WEEK}&status=proposed&sort=newest&assignee=${person}&page=2&finished=shown`);
    await heading('How each one went');
    await userEvent.click(button('Show the agreed calls'));
    expect(window.location.search).toBe('?calls=agreed');
    await waitFor(() => expect(screen.getByRole('heading', { name: '16 tasks' })).toHaveFocus());
    const list = asked(seen, '/tasks').filter((url) => !url.searchParams.has('to_continue'));
    expect(list).toHaveLength(1);
    expect(list[0]?.searchParams.get('agreed')).toBe('true');
    expect(list[0]?.searchParams.has('assignee_id')).toBe(false);
    expect(list[0]?.searchParams.getAll('status')).toEqual(['proposed', 'approved', 'in_progress']);
    act(() => window.history.back());
    await heading('How each one went');
  });

  it('without an agreed call there is nothing to show', async () => {
    calls({ change: ({ counts }) => Object.assign(counts, { agreed: 0 }) });
    await open();
    await heading('How each one went');
    expect(screen.queryByRole('button', { name: 'Show the agreed calls' })).toBeNull();
  });

  it('counts the whole week whichever page of the list is shown', async () => {
    calls({ size: 2, earlier: [call(24), call(23), call(22)] });
    await open();
    await heading('How each one went');
    const whole = figures();
    expect(screen.getByText('2 calls shown of 5')).toBeVisible();
    await userEvent.click(button('Next page'));
    await screen.findByText('Lumen Learning #14');
    expect(window.location.search).toBe('?tab=week&wpage=2');
    expect(figures()).toEqual(whole);
    expect(
      screen.getByText('Plans to stay: 1 · Not sure yet: 1 · Plans to leave: 1'),
    ).toBeVisible();
    // Another week starts at its first page.
    await userEvent.click(button('Earlier 7 days'));
    await heading('Oct 18, 2026 to Oct 24, 2026');
    expect(window.location.search).toBe('?tab=week&back=1');
  });

  it('a week that cannot be read says so, and is read again on request', async () => {
    calls({ earlier: [call(20)] });
    await open();
    await heading('How each one went');
    server.use(http.get(`${W}/events`, () => HttpResponse.error()));
    await userEvent.click(button('Earlier 7 days'));
    const again = await screen.findByRole('button', { name: 'Try again' }, { timeout: 4000 });
    await heading('Oct 18, 2026 to Oct 24, 2026');
    expect(screen.queryAllByRole('definition')).toHaveLength(0);
    expect(screen.queryByText('How each one went')).toBeNull();
    calls({ earlier: [call(20)] });
    await userEvent.click(again);
    await heading('How each one went');
    expect(figures()).toEqual(['0 customers talked to', '1 call without a talk']);
  });

  it('when only today’s figures cannot be read, the calls stand', async () => {
    calls();
    server.use(http.get(`${W}/tasks/counts`, () => HttpResponse.error()));
    await open();
    await screen.findByRole('button', { name: 'Try again' }, { timeout: 4000 });
    expect(figures()).toHaveLength(2);
    expect(lines()).toHaveLength(5);
  });

  it.each(['?tab=week', '?tab=week&back=1&wpage=2'])(
    'with the release closed %s is the list as before',
    async (query) => {
      calls();
      const seen = recordRequests();
      await open(`/v2/actions${query}`, '');
      await screen.findByRole('table', { name: 'Retention tasks' });
      expect(screen.queryByRole('tab')).toBeNull();
      expect(screen.queryByText('Last 7 days')).toBeNull();
      expect(asked(seen, '/events')).toHaveLength(0);
    },
  );
});
