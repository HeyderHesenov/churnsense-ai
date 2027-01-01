/**
 * The Portfolio page of V2.5 (release 1) against the summary's own responses: every figure
 * and the field it is, what stands when a field, the accounts or the answer is missing, the
 * currency chosen, and that no two currencies ever meet.
 */
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import type { Lang } from '../../../i18n/lang';
import { renderAt } from '../../../test/render';
import { recordRequests, server } from '../../../test/server';
import type { CurrencySummary, PortfolioSummary } from '../../api';
import { SUMMARY, summary, v2Answer, v2Refuse, v2Respond } from '../../test/v2Api';
import { exposedShare } from './figures';

const CODES = [
  ['payment_past_due', 'Payment past due'],
  ['renewal_due', 'Renewal approaching'],
  ['inactivity', 'No recent product activity'],
  ['sessions_decline', 'Fewer sessions'],
  ['key_actions_decline', 'Fewer key product actions'],
  ['low_active_user_coverage', 'Low active-user coverage'],
] as const;
const NAME = new Map<string, string>(CODES);

/** The demo's own answer: three currencies and six rules. */
function demo(): PortfolioSummary {
  const base = summary();
  return {
    ...base,
    currencies: [
      ...base.currencies.slice(0, 1),
      {
        currency: 'GBP',
        accounts: 46,
        eligible_accounts: 38,
        excluded_accounts: 8,
        levels: { attention: 17, watch: 10, no_signals: 11 },
        active_mrr: '346123.46',
        attention_mrr: '116887.37',
        watch_mrr: '94058.14',
        no_signals_mrr: '135177.95',
        exposed_mrr: '210945.51',
      },
      ...base.currencies.slice(1),
    ],
    methodology: {
      ...base.methodology,
      rules: CODES.map(([code]) => ({
        code,
        rule: base.methodology.rules.find((rule) => rule.code === code)?.rule ?? `Rule ${code}.`,
      })),
    },
    rule_counts: [
      { code: 'payment_past_due', accounts: 49 },
      { code: 'renewal_due', accounts: 100 },
      { code: 'inactivity', accounts: 40 },
      { code: 'sessions_decline', accounts: 101 },
      { code: 'key_actions_decline', accounts: 102 },
      { code: 'low_active_user_coverage', accounts: 83 },
    ],
  };
}

/** Another book, no figure of it the demo's. */
function another(): PortfolioSummary {
  const other = demo();
  const [eur, gbp, usd] = other.currencies as [CurrencySummary, CurrencySummary, CurrencySummary];
  return {
    ...other,
    dataset: { ...other.dataset, as_of_date: '2027-02-03' },
    total_accounts: 1003,
    eligible_accounts: 907,
    excluded_accounts: 96,
    not_assessed: { trialing: 13, paused: 24, canceled: 59 },
    levels: { attention: 211, watch: 307, no_signals: 389 },
    currencies: [
      {
        ...eur,
        ...{ accounts: 600, eligible_accounts: 547, excluded_accounts: 53 },
        levels: { attention: 121, watch: 197, no_signals: 229 },
        ...{ active_mrr: '1000.01', exposed_mrr: '333.34' },
        ...{ attention_mrr: '111.11', watch_mrr: '222.23', no_signals_mrr: '666.67' },
      },
      {
        ...gbp,
        ...{ accounts: 400, eligible_accounts: 359, excluded_accounts: 41 },
        levels: { attention: 89, watch: 110, no_signals: 160 },
        ...{ active_mrr: '2000.02', exposed_mrr: '1500.05' },
        ...{ attention_mrr: '700.02', watch_mrr: '800.03', no_signals_mrr: '499.97' },
      },
      {
        ...usd,
        ...{ accounts: 3, eligible_accounts: 1, excluded_accounts: 2 },
        levels: { attention: 1, watch: 0, no_signals: 0 },
        ...{ active_mrr: '0.00', exposed_mrr: '0.00' },
        ...{ attention_mrr: '0.00', watch_mrr: '0.00', no_signals_mrr: '0.00' },
      },
    ],
    renewals: [
      { from_days: 0, to_days: 14, severity: 'attention', accounts: 64 },
      { from_days: 15, to_days: 45, severity: 'watch', accounts: 32 },
    ],
    rule_counts: CODES.map(([code], i) => ({ code, accounts: 141 + i * 2 })),
  };
}

async function open(address = '/v2/portfolio', releases = '1') {
  vi.resetModules();
  vi.stubEnv('VITE_CHURNSENSE_V2_PUBLIC', '1');
  vi.stubEnv('VITE_CHURNSENSE_V25_RELEASES', releases);
  const { App } = await import('../../../app/App');
  const { setLanguage, resetLanguage } = await import('../../../i18n/lang');
  const { missingMessages } = await import('../../../i18n/translate');
  resetLanguage();
  return {
    ...renderAt(<App />, address),
    speak: (lang: Lang) => act(() => setLanguage(lang)),
    missing: missingMessages,
  };
}

async function shown(data: PortfolioSummary, address?: string, releases?: string) {
  server.use(v2Answer('get', SUMMARY, data));
  const page = await open(address, releases);
  await screen.findByRole('heading', { name: 'How accounts are assessed' });
  return page;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  window.localStorage.clear();
});

const region = (name: string) => screen.getByRole('region', { name });
const text = (node: Element) => node.textContent.replaceAll(/\s+/g, ' ').trim();
const headline = () => screen.getByRole('heading', { name: /The rules see a signal/ });
const top = () => screen.getByRole('region', { name: /The rules see a signal/ });
const levels = () => within(top()).getByRole('group', { name: 'Accounts by rule level' });
const cells = () =>
  within(screen.getByRole('table', { name: 'Monthly recurring revenue by currency' }))
    .getAllByRole('row')
    .map((row) =>
      Array.from(row.children, (cell) => {
        const copy = cell.cloneNode(true) as Element;
        // The code beside an amount is the column's name again, for narrow windows.
        copy.querySelectorAll('[aria-hidden="true"]').forEach((node) => node.remove());
        return text(copy);
      }),
    );
const rule = (code: string) =>
  within(screen.getByRole('list', { name: 'Rules' }))
    .getAllByRole('listitem')
    .find((item) => text(item).startsWith(NAME.get(code) ?? '?')) as HTMLElement;
const summaryOf = (item: HTMLElement) => item.querySelector('summary') ?? item;
const en = (value: string, code: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: code }).format(Number(value));
const accounts = (value: number) => `${String(value)} account${value === 1 ? '' : 's'}`;

describe.each([
  ['the demo', demo, ['USD', 'EUR', 'GBP'], 'October 31, 2026'],
  ['another book', another, ['EUR', 'GBP', 'USD'], 'February 3, 2027'],
] as const)('the figures of %s', (_name, make, order, date) => {
  it('are the summary’s, each from its field', async () => {
    const data = make();
    const { rule_counts: counts, levels: of, not_assessed: not } = data;
    await shown(data);

    expect(text(screen.getByRole('note', { name: 'About this data' }))).toBe(
      `Synthetic demo data${String(data.eligible_accounts)} paying accounts${date}`,
    );
    expect(text(headline())).toBe(
      `The rules see a signal in ${String(of.attention + of.watch)} of ${String(data.eligible_accounts)} paying accounts.`,
    );
    expect(
      screen.getByRole('img', {
        name: `Attention ${String(of.attention)}, Watch ${String(of.watch)}, No signals ${String(of.no_signals)}`,
      }),
    ).toBeInTheDocument();
    expect(within(levels()).getAllByRole('link').map(text)).toEqual([
      `${String(of.attention)} Attention →`,
      `${String(of.watch)} Watch →`,
      `${String(of.no_signals)} No signals →`,
    ]);
    const late = counts?.find((r) => r.code === 'payment_past_due')?.accounts ?? NaN;
    expect(top()).toHaveTextContent(
      `Assessed: the ${String(data.eligible_accounts)} that pay (${String(data.eligible_accounts - late)} active, ${String(late)} past due). ` +
        `Not assessed: ${String(data.excluded_accounts)} with no paid subscription (${String(not.canceled)} canceled, ${String(not.paused)} paused, ${String(not.trialing)} on trial).`,
    );

    const by = order.flatMap((code) => data.currencies.filter((c) => c.currency === code));
    const row = (
      name: string,
      value: (c: CurrencySummary) => string,
      note: (c: CurrencySummary) => string,
    ) => [name, ...by.map((c) => `${en(value(c), c.currency)} ${note(c)}`.trim())];
    expect(cells()).toEqual([
      ['Amount', ...order],
      row(
        'Active MRR',
        (c) => c.active_mrr,
        (c) => accounts(c.eligible_accounts),
      ),
      row(
        'Exposed MRR: Attention and Watch',
        (c) => c.exposed_mrr,
        (c) => (exposedShare(c) === null ? '' : `${exposedShare(c) ?? ''} of active MRR`),
      ),
      row(
        'Attention',
        (c) => c.attention_mrr,
        (c) => accounts(c.levels.attention),
      ),
      row(
        'Watch',
        (c) => c.watch_mrr,
        (c) => accounts(c.levels.watch),
      ),
      row(
        'No signals',
        (c) => c.no_signals_mrr,
        (c) => accounts(c.levels.no_signals),
      ),
    ]);

    const windows = within(region('Upcoming renewals')).getAllByRole('listitem');
    expect(windows.map(text)).toEqual(
      data.renewals.map(
        (w) =>
          `${String(w.accounts)}${w.severity === 'attention' ? 'Attention' : 'Watch'}renew in ${String(w.from_days)} to ${String(w.to_days)} days`,
      ),
    );

    const ranked = [...(counts ?? [])].sort((a, b) => b.accounts - a.accounts);
    const drawn = within(screen.getByRole('list', { name: 'Rules' })).getAllByRole('listitem');
    expect(drawn.map((item) => text(summaryOf(item)))).toEqual(
      ranked.map((r) => `${NAME.get(r.code) ?? ''}${String(r.accounts)}${accounts(r.accounts)}`),
    );
    const widths = drawn.map((item) =>
      parseFloat(item.querySelector('rect')?.getAttribute('width') ?? ''),
    );
    ranked.forEach((r, i) =>
      expect(widths[i]).toBeCloseTo((r.accounts / (ranked[0]?.accounts ?? NaN)) * 100, 6),
    );
    for (const { code, rule: said } of data.methodology.rules) {
      expect(rule(code)).toHaveTextContent(said);
    }
  });

  it('never bring two currencies together', async () => {
    const data = make();
    await shown(data);
    const page = text(screen.getByRole('main'));
    const pairs = data.currencies.flatMap((a, i) =>
      data.currencies.slice(i + 1).map((b) => [a, b] as const),
    );
    for (const field of [
      'active_mrr',
      'exposed_mrr',
      'attention_mrr',
      'watch_mrr',
      'no_signals_mrr',
    ] as const) {
      const all = data.currencies.reduce((sum, c) => sum + Number(c[field]), 0);
      const sums = [all, ...pairs.map(([a, b]) => Number(a[field]) + Number(b[field]))];
      for (const sum of sums) {
        // A currency that pays nothing adds nothing: the other's own amount is no sum.
        if (data.currencies.some((c) => Math.abs(Number(c[field]) - sum) < 0.005)) continue;
        expect(page).not.toContain(
          sum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        );
      }
    }
  });
});

describe('a currency chosen', () => {
  it('changes the top alone, stays in the address and goes into its links', async () => {
    await shown(demo());
    const rest = () =>
      ['What they pay each month', 'Upcoming renewals'].map((name) => text(region(name)));
    const before = [...rest(), text(screen.getByRole('list', { name: 'Rules' }))];
    const group = within(top()).getByRole('group', { name: 'Currency' });
    // The order is the number of accounts, not the API's and not the alphabet's.
    expect(within(group).getAllByRole('button').map(text)).toEqual(['All', 'USD', 'EUR', 'GBP']);
    await userEvent.click(within(group).getByRole('button', { name: 'GBP' }));

    expect(window.location.search).toBe('?currency=GBP');
    expect(text(headline())).toBe('The rules see a signal in 27 of 38 paying accounts in GBP.');
    expect(
      screen.getByRole('img', { name: 'Attention 17, Watch 10, No signals 11' }),
    ).toBeVisible();
    // No split by status that the API does not give.
    expect(top()).toHaveTextContent(
      'Assessed: the 38 that pay. Not assessed: 8 with no paid subscription.',
    );
    expect(
      within(top())
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual([
      '/v2/accounts?level=attention&currency=GBP',
      '/v2/accounts?level=watch&currency=GBP',
      '/v2/accounts?level=no_signals&currency=GBP',
      '/v2/accounts?level=not_assessed&currency=GBP',
    ]);
    expect([...rest(), text(screen.getByRole('list', { name: 'Rules' }))]).toEqual(before);
    for (const name of ['Upcoming renewals', 'How accounts are assessed']) {
      expect(region(name)).toHaveTextContent('across all currencies');
    }
  });

  it('keeps the size of a dot and the rows of all accounts', async () => {
    await shown(demo(), '/v2/portfolio?currency=GBP');
    const image = screen.getByRole('img', { name: /Attention 17/ });
    expect(image).toHaveAttribute('viewBox', '0 0 935 55');
    expect(image.querySelectorAll('*')).toHaveLength(4);
  });

  it('that the summary does not have is all of them', async () => {
    await shown(demo(), '/v2/portfolio?currency=CHF');
    expect(text(headline())).toBe('The rules see a signal in 263 of 395 paying accounts.');
    expect(within(top()).getByRole('button', { name: 'All' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      within(top())
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual([
      '/v2/accounts?level=attention',
      '/v2/accounts?level=watch',
      '/v2/accounts?level=no_signals',
      '/v2/accounts?level=not_assessed',
    ]);
  });
});

describe('what the answer leaves out', () => {
  it('a count of the rules is not shown, nor a bar, nor a zero, nor a split by status', async () => {
    const data = demo();
    delete data.rule_counts;
    await shown(data);
    const rules = screen.getByRole('list', { name: 'Rules' });
    expect(rules.querySelectorAll('rect')).toHaveLength(0);
    expect(Array.from(rules.querySelectorAll('summary'), (summary) => text(summary))).toEqual(
      CODES.map(([, name]) => name),
    );
    expect(region('How accounts are assessed')).toHaveTextContent('Open a rule to read it.');
    expect(region('How accounts are assessed')).not.toHaveTextContent('how many');
    expect(top()).toHaveTextContent('Assessed: the 395 that pay. Not assessed: 105');
  });

  it('a rule it marks no account with says so: a zero the API gave is a figure', async () => {
    const data = demo();
    data.rule_counts = (data.rule_counts ?? []).map((r) =>
      r.code === 'inactivity' ? { ...r, accounts: 0 } : r,
    );
    await shown(data);
    expect(rule('inactivity').querySelector('summary')).toHaveTextContent('0 accounts');
    expect(rule('inactivity').querySelector('rect')).toHaveAttribute('width', '0%');
  });

  it('currencies and renewals: a sentence in the place of each', async () => {
    await shown({ ...demo(), currencies: [], renewals: [] });
    expect(region('What they pay each month')).toHaveTextContent('No account holds recurring');
    expect(region('Upcoming renewals')).toHaveTextContent('No assessed account renews');
    expect(screen.queryByRole('group', { name: 'Currency' })).toBeNull();
  });
});

describe('before the answer, without one, and with an empty one', () => {
  it('holds a place while the summary is read, and says nothing of the data', async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    server.use(
      v2Respond('get', SUMMARY, async () => {
        await held;
        return demo();
      }),
    );
    await open();
    expect(await screen.findByText('Loading the portfolio')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Portfolio' })).toBeVisible();
    expect(screen.getByRole('main').textContent).not.toMatch(/\d/);
    release();
    expect(await screen.findByRole('note', { name: 'About this data' })).toBeInTheDocument();
  });

  it('says that it could not be loaded, and loads it again with the title in focus', async () => {
    let calls = 0;
    server.use(
      http.get(SUMMARY, () => {
        calls += 1;
        return calls === 1 ? HttpResponse.error() : HttpResponse.json(demo());
      }),
    );
    await open();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Something went wrong');
    expect(alert).toHaveTextContent('The portfolio could not be loaded. Nothing was changed.');
    expect(screen.getByRole('main').textContent).not.toMatch(/\d/);
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    await screen.findByRole('heading', { name: /The rules see a signal/ });
    const { activeElement } = document;
    expect(screen.getByRole('heading', { level: 1 })).toContainElement(
      activeElement as HTMLElement,
    );
  });

  it('leads to Data Hub when the data holds no account', async () => {
    server.use(v2Answer('get', SUMMARY, { ...demo(), total_accounts: 0 }));
    await open();
    const empty = await screen.findByRole('region', { name: 'There is no portfolio yet' });
    expect(within(empty).getByRole('link', { name: 'Open Data Hub' })).toHaveAttribute(
      'href',
      '/v2/data-hub',
    );
    expect(screen.queryByRole('img')).toBeNull();
  });
});

describe('what is explained', () => {
  it.each([
    ['What is assessed?', /not an account without risk/],
    ['What is a level?', /The levels come from these rules/],
  ])('“%s” opens from the keyboard and closes with Escape', async (name, said) => {
    await shown(demo());
    const button = screen.getByRole('button', { name });
    act(() => button.focus());
    const tip = screen.getByRole('tooltip');
    expect(tip).toHaveTextContent(said);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
    // A tap keeps it open, a second one closes it.
    act(() => button.blur());
    await userEvent.click(button);
    expect(screen.getByRole('tooltip')).toHaveTextContent(said);
    await userEvent.click(button);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('keeps the API’s definitions, method and notes in one closed part', async () => {
    const data = demo();
    await shown(data);
    const part = screen.getByText('Definitions and notes').closest('details') as HTMLElement;
    expect(part).not.toHaveAttribute('open');
    for (const said of [
      ...Object.values(data.definitions),
      data.methodology.statement,
      data.methodology.method_version,
      ...data.notes,
    ]) {
      expect(part).toHaveTextContent(said);
    }
  });

  it('says how many of the nearest renewals are of the history’s first week, where it is shown', async () => {
    const data: PortfolioSummary = {
      ...demo(),
      first_week_renewals: {
        ...{ joined_from: '2030-07-01', joined_to: '2030-07-07', to_days: 21 },
        ...{ accounts: 1234, of: 4321 },
      },
    };
    const first = await shown(data, undefined, '1,2');
    const part = screen.getByText('Definitions and notes').closest('details') as HTMLElement;
    expect(part).toHaveTextContent(/Of the 4,321 accounts that renew within 21 days, 1,234 joined/);
    expect(part).toHaveTextContent('where the generated history begins');
    for (const lang of ['az', 'ru', 'en'] as const) first.speak(lang);
    expect(first.missing()).toEqual([]);
    first.unmount();
    await shown(data);
    expect(screen.getByRole('main')).not.toHaveTextContent('1,234 joined');
  });
});

describe('the page', () => {
  it.each(['az', 'ru'] as const)(
    'says every word in %s, with and without a currency',
    async (lang) => {
      const page = await shown(demo());
      const seen = recordRequests();
      page.speak(lang);
      const words = () => {
        const main = screen.getByRole('main').cloneNode(true) as HTMLElement;
        // A made-up rule of this test, and what is never translated.
        main.querySelectorAll('[lang="en"], [translate="no"]').forEach((node) => node.remove());
        return text(main);
      };
      const pressed = screen.getAllByRole('button', { name: /^(USD|EUR|GBP)$/ });
      for (const button of [null, ...pressed]) {
        if (button) await userEvent.click(button);
        expect(page.missing()).toEqual([]);
        expect(words()).not.toMatch(/\.\.|\{\d/);
        expect(words()).not.toMatch(/\b(the|and|accounts?|rules?|with|currency|signals?|level)\b/i);
      }
      expect(seen).toEqual([]);
    },
  );

  it('says a single account as one in three languages', async () => {
    const one = { ...another(), eligible_accounts: 1, excluded_accounts: 1 };
    const page = await shown(one, '/v2/portfolio?currency=USD');
    expect(text(headline())).toBe('The rules see a signal in 1 of 1 paying account in USD.');
    expect(top()).toHaveTextContent('Assessed: the 1 that pays.');
    page.speak('ru');
    expect(screen.getByRole('main')).toHaveTextContent('у 1 из 1 платящего аккаунта (USD).');
    expect(screen.getByRole('main')).toHaveTextContent('Одна точка — один аккаунт');
    page.speak('az');
    expect(screen.getByRole('main')).toHaveTextContent('Bir nöqtə bir hesabdır');
  });

  it('is today’s while release 1 is closed, and asks the same one question', async () => {
    const seen = recordRequests();
    server.use(v2Answer('get', SUMMARY, demo()));
    const closed = await open('/v2/portfolio', '');
    expect(await screen.findByRole('heading', { name: 'Who is assessed' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: /The rules see a signal/ })).toBeNull();
    closed.unmount();
    await open();
    await screen.findByRole('heading', { name: /The rules see a signal/ });
    expect(screen.queryByRole('heading', { name: 'Who is assessed' })).toBeNull();
    await waitFor(() => expect(seen.map((url) => url.pathname)).toEqual([SUMMARY, SUMMARY]));
  });

  // "Risk" is part of the measure's own name in Azerbaijani and Russian ("Risk altındakı MRR").
  it.each([
    ['en', 'Definitions and notes', /forecast|predict|probab|at risk|expected to/i],
    ['az', 'Təriflər və qeydlər', /proqnoz|ehtimal|gözlənil|öncəgör/i],
    ['ru', 'Определения и примечания', /прогноз|вероятн|предсказ|предскаж|ожидаем/i],
  ] as const)('speaks of no forecast, in %s', async (lang, notes, words) => {
    const { speak } = await shown(demo());
    speak(lang);
    const main = screen.getByRole('main').cloneNode(true) as HTMLElement;
    // The notes are the API's own: they say what the rules are not.
    const definitions = within(main).getByText(notes).closest('details');
    expect(definitions).not.toBeNull();
    definitions?.remove();
    expect(text(main).length).toBeGreaterThan(1000);
    expect(text(main)).not.toMatch(words);
  });
});

it('no code of the page works an amount out of another but the one share', () => {
  const sources = import.meta.glob<string>(['./*.ts', './*.tsx', '!./*.test.*'], {
    query: '?raw',
    import: 'default',
    eager: true,
  });
  expect(Object.keys(sources).length).toBeGreaterThan(4);
  const lines = Object.entries(sources).flatMap(([file, source]) =>
    source
      .replaceAll(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter((line) => /mrr/.test(line) || /reduce\(|parseFloat|Number\(|cents\(/.test(line))
      .filter((line) =>
        /reduce\(|parseFloat|Number\(|cents\(|[+*/-] *\w*\.?\w*_mrr|_mrr\)? *[+*/-]/.test(line),
      )
      .map((line) => `${file}: ${line.trim()}`),
  );
  expect(lines).toEqual([
    './figures.ts: const active = cents(active_mrr);',
    './figures.ts: return active > 0 ? cutPercent(cents(exposed_mrr), active) : null;',
  ]);
});

it('a refusal says nothing of the server’s own words', async () => {
  server.use(v2Refuse('get', SUMMARY, 503, 'unavailable'));
  await open();
  expect(await screen.findByRole('alert')).not.toHaveTextContent('Refused by a test.');
});
