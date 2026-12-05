/**
 * The single-customer page in Azerbaijani and Russian: every word it shows
 * has a translation (the prediction, the waterfall, the sentences, the
 * profile, the form and its messages, the API panel), figures follow the
 * language, Russian counts take their plural forms, contributions are named
 * by their feature code, and switching changes neither the address nor what
 * the page sends: the request keeps the API's English values.
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../app/App';
import { customerApi, README_RECORD } from '../../test/customerApi';
import { englishWordsIn, expectNothingUntranslated, useLanguageInTest } from '../../test/i18n';
import { renderAt } from '../../test/render';
import { recordRequests, server } from '../../test/server';

const NBSP = ' ';

async function showCustomer(path: string, settled: RegExp) {
  server.use(...customerApi());
  renderAt(<App />, path);
  await screen.findByRole('heading', { level: 1, name: 'What moved this estimate' });
  await screen.findByText(settled);
  // The attributions too, so the sentences are in.
  const sentences = screen.getByRole('region', { name: 'In plain sentences' });
  await within(sentences).findAllByRole('listitem');
}

/**
 * The main region's text, leaving out what the API wrote (marked
 * ``lang="en"``) and what is shown as code (``translate="no"``: the JSON).
 */
function ownText(): string {
  const main = screen.getByRole('main').cloneNode(true) as HTMLElement;
  for (const node of main.querySelectorAll('[lang="en"], [translate="no"]')) node.remove();
  // Text node by text node, so words of neighbouring elements are not run together.
  const words: string[] = [];
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) words.push(walker.currentNode.textContent ?? '');
  return words.join(' ');
}

/**
 * Latin words a Russian page keeps: customer IDs, the endpoints, the library's
 * names (Predictor, SHAP, README, seed) and the address the browser used.
 */
const KEPT = ['DEMO', 'API', 'POST', 'api', 'predict', 'explain', 'Predictor', 'SHAP', 'README'];
const KEPT_TOO = ['seed', 'localhost', 'CSV', 'OK'];

describe('the single-customer page in Azerbaijani', () => {
  it('translates a book customer’s prediction, waterfall, sentences and profile', async () => {
    await showCustomer('/customer?id=DEMO-0005', /^DEMO-0005: /);
    const before = window.location.search;
    const asked = recordRequests();
    useLanguageInTest('az');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Bu təxmini nə dəyişdi' }),
    ).toBeInTheDocument();
    const prediction = screen.getByRole('region', { name: 'Proqnoz' });
    expect(within(prediction).getByText('Təxmini itki ehtimalı')).toBeInTheDocument();
    // A decimal comma, the percent sign straight after.
    expect(within(prediction).getByText(/^\d+,\d+%$/)).toBeInTheDocument();
    expect(
      within(prediction).getByText(/həddində (işarələnib|işarələnməyib)$/),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Töhfələr şəlaləsi' })).toBeInTheDocument();
    const rows = within(screen.getByRole('list', { name: 'Töhfələr' })).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent(/^Orta müştəri baza/);
    expect(rows[1]).toHaveTextContent(/^Müddət · \d+ ay/);
    const sentences = screen.getByRole('region', { name: 'Sadə cümlələrlə' });
    const [first] = within(sentences).getAllByRole('listitem');
    expect(first?.textContent).toMatch(
      /^Müddət \(\d+ ay\) orta müştəri ilə müqayisədə təxmini riski \d+,\d f\.b\. (artırır|azaldır)\.$/,
    );
    const profile = screen.getByRole('region', { name: 'Profil' });
    expect(within(profile).getByText('18 model girişi')).toBeInTheDocument();
    expect(within(profile).getByText('Xidmətlər')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'API cavabı' })).toBeInTheDocument();
    expectNothingUntranslated();

    expect(window.location.search).toBe(before);
    expect(asked).toEqual([]);
  });
});

describe('the single-customer page in Russian', () => {
  it('counts in Russian plural forms, with Russian figures and no stray English', async () => {
    await showCustomer('/customer', /^API example: 80\.3%/);
    const before = window.location.search;
    const asked = recordRequests();
    useLanguageInTest('ru');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Что сдвинуло эту оценку' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Пример API: 80,3' + NBSP + '%, Критический диапазон, отмечен при 0,36.'),
    ).toBeInTheDocument();
    const profile = screen.getByRole('region', { name: 'Профиль' });
    expect(within(profile).getByText('18 входов модели')).toBeInTheDocument();
    const waterfall = screen.getByRole('list', { name: 'Вклады' });
    // 18 attributions, 8 shown one by one: the other 10 (many) together.
    expect(within(waterfall).getByText(/^10 других входов/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Все 18' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Первые 5' })).toBeInTheDocument();
    expect(
      screen.getByText(/с 10 перестановками|10 перестановок/, { selector: 'p' }),
    ).toHaveTextContent('фоновая выборка обучения из 100 клиентов на всех страницах');
    const sentences = screen.getByRole('region', { name: 'Простыми словами' });
    for (const item of within(sentences).getAllByRole('listitem')) {
      expect(item.textContent).toMatch(
        /\) (повышает|понижает) оценку риска на \d+,\d п\.п\. относительно среднего клиента\.$/,
      );
    }
    // The requests the captions name are set as written, never translated.
    for (const request of screen.getAllByText(/^POST \/api\/(predict|explain)$/))
      expect(request).toHaveAttribute('translate', 'no');
    expect(screen.getAllByText(/^POST \/api\/(predict|explain)$/).length).toBeGreaterThanOrEqual(3);
    expectNothingUntranslated();

    expect(englishWordsIn(ownText(), [...KEPT, ...KEPT_TOO])).toEqual([]);
    expect(window.location.search).toBe(before);
    expect(asked).toEqual([]);
  });

  it('words the form and its messages in Russian, and sends the API its own values', async () => {
    await showCustomer('/customer', /^API example: 80\.3%/);
    const predicted: unknown[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'POST' && new URL(request.url).pathname === '/api/predict')
        void request
          .clone()
          .json()
          .then((body) => predicted.push(body));
    });
    useLanguageInTest('ru');
    await userEvent.click(screen.getByRole('button', { name: 'Оценить нового клиента' }));
    expect(window.location.search).toBe('?live=true');

    const form = screen.getByRole('region', { name: 'Новый клиент' });
    expect(within(form).getByRole('combobox', { name: 'Договор' })).toHaveDisplayValue(
      'Помесячный',
    );
    expect(within(form).getByRole('checkbox', { name: 'Пенсионер' })).not.toBeChecked();
    expect(within(form).getByText('оценено в реальном времени')).toBeInTheDocument();
    const tenure = within(form).getByRole('textbox', { name: 'Срок (мес.)' });
    await userEvent.clear(tenure);
    await userEvent.type(tenure, '500');
    expect(tenure).toHaveAccessibleDescription('Срок — от 0 до 120 мес.');
    const monthly = within(form).getByRole('textbox', { name: 'Ежемесячный платёж ($)' });
    await userEvent.clear(monthly);
    await userEvent.type(monthly, '5000');
    // An accessible description folds the non-breaking spaces into plain ones.
    expect(monthly).toHaveAccessibleDescription(
      /^Ежемесячный платёж — от 0,00\s\$ до 1\s000,00\s\$\.$/,
    );
    expect(within(form).getByText(/^Ежемесячный платёж — от/)).toHaveTextContent(
      `от 0,00${NBSP}$ до 1${NBSP}000,00${NBSP}$.`,
      { normalizeWhitespace: false },
    );
    expect(
      within(screen.getByRole('region', { name: 'Ответ API' })).getByText(
        'Для этих входов нет ответа.',
      ),
    ).toBeInTheDocument();
    expectNothingUntranslated();

    // Back to a record that can be scored: it goes out with the API's English values.
    await userEvent.click(within(form).getByRole('button', { name: 'Вернуть пример из README' }));
    await screen.findByText(/^Новый клиент: 80,3/);
    for (const body of predicted) expect(body).toEqual(README_RECORD);
  });
});
