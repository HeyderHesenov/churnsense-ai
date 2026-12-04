/**
 * Batch scoring in Azerbaijani and Russian: every word the page writes has a
 * translation, figures follow the language, Russian counts take their plural
 * forms, a refusal is explained in the reader's language with the server's
 * lines kept as it wrote them (E-8), and switching keeps the address, the
 * file and its results, and sends nothing.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../app/App';
import { batchApi } from '../../test/batchApi';
import { englishWordsIn, expectNothingUntranslated, useLanguageInTest } from '../../test/i18n';
import { renderAt } from '../../test/render';
import { refuse, server } from '../../test/server';

const NBSP = '\u00a0';
const PATH = '/api/batch/score';
const CSV = 'customerID,tenure\nDEMO-00001,3\n';

function csvFile(): File {
  return new File([CSV], 'crm.csv', { type: 'text/csv' });
}

/** Every request the page makes from now on. */
function requestsMade(): string[] {
  const made: string[] = [];
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url);
    made.push(`${request.method} ${url.pathname}`);
  });
  return made;
}

async function showBatch(before: Parameters<typeof server.use> = []) {
  server.use(...batchApi());
  if (before.length) server.use(...before);
  renderAt(<App />, '/batch');
  await screen.findByRole('heading', { level: 1, name: 'Score a file of customers' });
  await screen.findByLabelText('Choose a CSV file to score');
  // The demo file's first rows, read from the bundled file.
  await screen.findByRole('heading', { name: 'What a file looks like' });
}

/** The validation panel, by its heading in the language shown. */
const validationPanel = () =>
  screen.getByRole('region', { name: /^(Validation|Yoxlama|Проверка)$/ });
const status = () => within(validationPanel()).getByRole('status');

/** Choose ``crm.csv`` and send it, in English (the fixture's answer: 30 rows, 21 columns). */
async function scoreFile() {
  await userEvent.upload(screen.getByLabelText('Choose a CSV file to score'), csvFile());
  await waitFor(() => expect(status()).toHaveTextContent('Ready to score crm.csv'));
  await userEvent.click(within(validationPanel()).getByRole('button', { name: 'Score file' }));
}

/** The main region's text, leaving out what is written as it is (marked ``lang="en"``). */
function ownText(): string {
  const main = screen.getByRole('main').cloneNode(true) as HTMLElement;
  for (const node of main.querySelectorAll('[lang="en"]')) node.remove();
  return main.textContent;
}

/**
 * Latin words a Russian page keeps: the format and the encoding, the API,
 * the file's name, customer IDs and the served model's name (data).
 */
const KEPT = ['CSV', 'UTF', 'API', 'crm', 'csv', 'DEMO', 'Logistic', 'Regression'];

describe('batch scoring in Azerbaijani', () => {
  it('translates the page before a file, in Azerbaijani figures', async () => {
    await showBatch();
    const before = window.location.pathname + window.location.search;
    const made = requestsMade();
    useLanguageInTest('az');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Müştəri faylını qiymətləndir' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Demo fayldan istifadə et' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Fayl necə görünür' })).toBeInTheDocument();
    // 10,000 rows and 1,000 columns with a dot for thousands; 5 MB as the limit is written.
    expect(
      screen.getByText(/^10\.000 sətrə, 1\.000 sütuna və 5 MB həcmə qədər\./),
    ).toBeInTheDocument();
    // The file's columns and values are data: kept as the file writes them.
    const preview = screen.getByRole('table', { name: 'Demo fayl, ilk altı sətir' });
    expect(within(preview).getByRole('columnheader', { name: 'customerID' })).toBeInTheDocument();
    expectNothingUntranslated();

    expect(window.location.pathname + window.location.search).toBe(before);
    expect(made).toEqual([]);
  });

  it('keeps the scored file across the switch, and words its results in Azerbaijani', async () => {
    await showBatch();
    await scoreFile();
    await waitFor(() => expect(status()).toHaveTextContent('Accepted: 30 rows, 21 columns'));
    const made = requestsMade();
    useLanguageInTest('az');

    expect(status()).toHaveTextContent('Qəbul edildi: 30 sətir, 21 sütun');
    const summary = screen.getByRole('region', { name: 'Nəticələrin xülasəsi' });
    expect(within(summary).getByText('Qiymətləndirilmiş sətirlər')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Qiymətləndirilmiş sətirlər' })).toBeInTheDocument();
    expectNothingUntranslated();
    expect(made).toEqual([]);
  });
});

describe('batch scoring in Russian', () => {
  it('translates every word before a file, counting in Russian', async () => {
    await showBatch();
    const before = window.location.pathname + window.location.search;
    useLanguageInTest('ru');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Оценить файл с клиентами' }),
    ).toBeInTheDocument();
    // 10,000 rows and 1,000 columns take the "many" forms, with a space for thousands.
    expect(screen.getByText(/^До 10.000 строк, 1.000 столбцов и 5/).textContent).toContain(
      `До 10${NBSP}000 строк, 1${NBSP}000 столбцов`,
    );
    // 21 columns takes the "one" form: "из 21 столбца", not "столбцов".
    const preview = screen.getByRole('heading', { name: 'Как выглядит файл' }).closest('section');
    expect(preview).toHaveTextContent('6 из 21 столбца.');
    expectNothingUntranslated();
    expect(englishWordsIn(ownText(), KEPT)).toEqual([]);
    expect(window.location.pathname + window.location.search).toBe(before);
  });

  it('leaves no English in the results, and counts rows and columns in Russian', async () => {
    await showBatch();
    await scoreFile();
    await waitFor(() => expect(status()).toHaveTextContent('Accepted: 30 rows, 21 columns'));
    useLanguageInTest('ru');

    // 30 rows ("many") and 21 columns ("one").
    expect(status()).toHaveTextContent('Принято: 30 строк, 21 столбец');
    const summary = screen.getByRole('region', { name: 'Сводка результатов' });
    expect(within(summary).getByText('Оценено строк')).toBeInTheDocument();
    // The label check's rates with the Russian decimal comma.
    expect(within(summary).getByText(/^P 0,\d{3} · R 0,\d{3}$/)).toBeInTheDocument();
    expectNothingUntranslated();
    expect(englishWordsIn(ownText(), KEPT)).toEqual([]);
  });

  it('explains a refusal in Russian, keeping the server’s lines as it wrote them (E-8)', async () => {
    const problems = [
      "missing columns: 'Contract', 'tenure'",
      'file has 12001 rows; the limit is 10000',
    ];
    await showBatch([refuse('post', PATH, 422, 'invalid_input', { problems })]);
    await scoreFile();
    await waitFor(() => expect(status()).toHaveTextContent('Refused: nothing was scored'));
    useLanguageInTest('ru');

    expect(status()).toHaveTextContent('Отклонено: ничего не оценено');
    expect(
      within(validationPanel()).getByText(
        'Технические подробности, как их написал сервер (на английском):',
      ),
    ).toBeInTheDocument();
    const listed = within(validationPanel())
      .getAllByRole('listitem')
      .map((item) => [item.textContent, item.getAttribute('lang')]);
    expect(listed).toEqual(problems.map((problem) => [problem, 'en']));
    expectNothingUntranslated();
    expect(englishWordsIn(ownText(), KEPT)).toEqual([]);
  });
});
