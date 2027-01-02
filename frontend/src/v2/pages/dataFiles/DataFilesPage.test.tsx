/**
 * The Data Hub of release 2 (``DataFilesPage``) on the server's own answers, as
 * ``tests/data_files_csv.py`` captured them: what is sent, what an old or a refused answer
 * leaves on the page, and that one file's check is still there. The figures themselves, the
 * example and the layout are ``e2e/public-v2-files.spec.ts``'s.
 */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { Shell } from '../../../components/shell/Shell';
import { renderAt } from '../../../test/render';
import { recordRequests, server } from '../../../test/server';
import type { FilesCheck } from '../../api';
import captured from '../../test/dataFiles.fixtures.json';
import { summary, SUMMARY, v2Answer, v2Refuse } from '../../test/v2Api';
import DataFilesPage from './DataFilesPage';

const answers = captured as unknown as Record<
  'waiting' | 'chosen' | 'required' | 'unmapped' | 'not_linked',
  FilesCheck
>;
const FILES = '/api/v2/imports/files';
const csv = (name: string) => new File([`${name}\n1\n`], `${name}.csv`, { type: 'text/csv' });
const both = () => [csv('accounts'), csv('subscriptions')];

const open = (at = '') =>
  renderAt(
    <Shell>
      <DataFilesPage />
    </Shell>,
    `/v2/data-hub${at}`,
  );
const add = (files: File[]) =>
  userEvent.upload(screen.getByLabelText('Choose one or more CSV files'), files);
const tab = (name: RegExp) => userEvent.click(screen.getByRole('tab', { name }));
const row = (name: string) =>
  screen.getByRole('rowheader', { name: (is) => is.startsWith(name) }).closest('[role="row"]');

/** Every form the page sends; ``answer`` says what each gets. */
function answering(answer: (form: FormData, nth: number) => FilesCheck | Promise<FilesCheck>) {
  const forms: FormData[] = [];
  server.use(
    http.post(FILES, async ({ request }) => {
      const form = await request.formData();
      forms.push(form);
      return HttpResponse.json(await answer(form, forms.length));
    }),
  );
  return forms;
}

beforeEach(() => {
  server.use(v2Answer('get', SUMMARY, summary()));
});

describe('the seven files', () => {
  it('opens with none, sends none, and asks for the two it cannot do without', async () => {
    const seen = recordRequests();
    open();
    expect(screen.getByText('0 of 7 files added')).toBeInTheDocument();
    expect(screen.getByText('Add the two required files to begin.')).toBeInTheDocument();
    await add([csv('accounts')]);
    expect(screen.getByText(/One required file is missing/)).toHaveTextContent('subscriptions');
    await tab(/^Check result/);
    expect(screen.getByText(/^Still needed/)).toHaveTextContent('subscriptions');
    expect(seen.filter(({ pathname }) => pathname === FILES)).toEqual([]);
  });

  it('offers no example where the server has none', async () => {
    open();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Use the seven example files' })).toBeNull(),
    );
    expect(screen.queryByRole('link', { name: /Download/ })).toBeNull();
  });

  it('sends the files under their own names, and a choice with the same files', async () => {
    const forms = answering((_, nth) => (nth === 1 ? answers.waiting : answers.chosen));
    open();
    await add([...both(), csv('invoices')]);
    expect(await screen.findByText(/Two checks need your choice/)).toBeInTheDocument();
    expect([...(forms[0]?.keys() ?? [])]).toEqual(['accounts', 'subscriptions', 'invoices']);
    await tab(/^Check result/);
    await userEvent.click(screen.getByRole('button', { name: 'Day first' }));
    await waitFor(() => expect(forms).toHaveLength(2));
    expect(forms[1]?.get('date_order')).toBe('day_first');
    expect([...(forms[1]?.keys() ?? [])]).toContain('invoices');
    expect(await screen.findByText(/Both choices are made/)).toBeInTheDocument();
  });

  it('maps one file by itself, and says what stands in the way until then', async () => {
    const forms = answering((_, nth) => (nth === 1 ? answers.unmapped : answers.required));
    open();
    await add(both());
    await userEvent.click(
      await screen.findByRole('button', { name: 'See what to fix in subscriptions' }),
    );
    expect(screen.getByText(/There is no result yet/)).toHaveTextContent('subscriptions');
    expect(screen.queryByText('Problems found')).toBeNull();
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: /^begin day/ }),
      'started_at',
    );
    const its = within(screen.getByRole('group', { name: 'subscriptions' }));
    await userEvent.click(its.getByRole('button', { name: 'Check the file with this mapping' }));
    await waitFor(() => expect(forms).toHaveLength(2));
    const sent = JSON.parse(forms[1]?.get('mapping.subscriptions') as string) as object;
    expect(sent).toMatchObject({ 'begin day': 'started_at', account_id: 'account_id' });
    expect(forms[1]?.has('mapping.accounts')).toBe(false);
    expect(await screen.findByText('Problems found')).toBeInTheDocument();
  });

  it('calls no file matched while there is no result', async () => {
    answering(() => answers.unmapped);
    open();
    await add(both());
    await screen.findByRole('button', { name: 'See what to fix in subscriptions' });
    expect(row('accounts')).toHaveTextContent('Added');
    expect(row('accounts')).not.toHaveTextContent('Matched');
    expect(row('subscriptions')).toHaveTextContent('To fix');
  });

  it('names the column at fault in a file that does not link', async () => {
    answering(() => answers.not_linked);
    open();
    await add([...both(), csv('nps_surveys')]);
    await userEvent.click(
      await screen.findByRole('button', { name: 'See what to fix in nps_surveys' }),
    );
    const said = screen.getAllByText(/does not link: its column/)[0];
    expect(said).toHaveTextContent('account_id');
    expect(said).toHaveTextContent(/are in its column customer/);
  });

  it('names the dates the history is measured without, by file and column, and only then', async () => {
    const { result } = answers.required;
    if (!result) throw new Error('the captured answer has a result');
    const stray_dates = [
      { file: 'invoices' as const, field: 'issued_at', before: 1, after: 2 },
      { file: 'nps_surveys' as const, field: 'sent_at', before: 0, after: 1 },
    ];
    answering((_, nth) =>
      nth === 1 ? answers.required : { ...answers.required, result: { ...result, stray_dates } },
    );
    open();
    await add(both());
    await tab(/^Check result/);
    await screen.findByText('Problems found');
    expect(screen.queryByText('Dates left out of the history')).toBeNull();
    await tab(/^Files/);
    await add([csv('invoices')]);
    await tab(/^Check result/);
    const told = await screen.findByRole('region', { name: 'Dates left out of the history' });
    expect(
      within(told)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      'invoices.csv, column issued_at: 1 row before it, 2 rows after it',
      'nps_surveys.csv, column sent_at: 1 row after it',
    ]);
  });

  it('says of a check without its file that it was not checked, never zero', async () => {
    answering(() => answers.required);
    open();
    await add(both());
    await screen.findByText(/Both required files are here/);
    await tab(/^Check result/);
    for (const check of answers.required.result?.checks ?? []) {
      if (check.state === 'checked') continue;
      expect(check.found).toBeNull();
    }
    const invoices = screen.getByRole('rowheader', { name: 'Negative invoice amounts' });
    expect(invoices.closest('[role="row"]')).toHaveTextContent(/—.*Not checked. Needs invoices/);
  });
});

describe('an answer that is late or refused', () => {
  it('is never shown once the files are others, or gone', async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    answering(async (_, nth) => {
      if (nth === 1) await held;
      return nth === 1 ? answers.waiting : answers.unmapped;
    });
    open();
    await add(both());
    await add([csv('subscriptions')]);
    await screen.findByRole('button', { name: 'See what to fix in subscriptions' });
    await act(async () => {
      release();
      await held;
    });
    expect(screen.queryByText(/Two checks need your choice/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Discard the files' }));
    expect(screen.getByText('0 of 7 files added')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Files' })).toHaveFocus();
  });

  it('is abandoned when the page is left', async () => {
    let aborted = false;
    server.use(
      http.post(FILES, async ({ request }) => {
        await new Promise<void>((resolve) => {
          request.signal.addEventListener('abort', () => {
            aborted = true;
            resolve();
          });
        });
        return HttpResponse.json(answers.required);
      }),
    );
    const { unmount } = open();
    await add(both());
    expect(screen.getByText('Checking the files.')).toBeInTheDocument();
    unmount();
    await waitFor(() => expect(aborted).toBe(true));
  });

  it('leaves the last answer and its choice in place, and is asked again on request', async () => {
    const forms = answering((_, nth) => (nth === 1 ? answers.waiting : answers.chosen));
    open();
    await add(both());
    await screen.findByText(/Two checks need your choice|Both required files/);
    await tab(/^Check result/);
    server.use(v2Refuse('post', FILES, 429, 'rate_limited'));
    await userEvent.click(screen.getByRole('button', { name: 'Day first' }));
    const alert = await screen.findByRole('alert');
    expect(screen.getByText('Problems found')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Day first' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    server.use(
      http.post(FILES, async ({ request }) => {
        forms.push(await request.formData());
        return HttpResponse.json(answers.chosen);
      }),
    );
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/Both choices are made/)).toBeInTheDocument();
    expect(forms.at(-1)?.get('date_order')).toBe('day_first');
  });

  it('says how many rows are too many in the server’s figure, and offers no second try', async () => {
    server.use(
      v2Refuse('post', FILES, 422, 'schema_validation_error', [
        'the files have more than 150,000 data rows together',
      ]),
    );
    open();
    await add(both());
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Together the files have more than 150,000 rows');
    expect(within(alert).queryByRole('button')).toBeNull();
  });
});

describe('the check of one file', () => {
  it('stands apart, with a way there and back', async () => {
    open();
    const link = screen.getByRole('link', { name: /^Check one file/ });
    fireEvent.click(link);
    expect(await screen.findByLabelText('Choose a CSV file to check')).toBeInTheDocument();
    expect(window.location.search).toBe('?check=snapshot');
    const back = screen.getByRole('link', { name: /Back to the seven files/ });
    expect(back).toHaveFocus();
    fireEvent.click(back);
    expect(await screen.findByText('0 of 7 files added')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Check one file/ })).toHaveFocus();
  });
});
