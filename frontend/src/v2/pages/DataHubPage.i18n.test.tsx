/**
 * The Data Hub in Azerbaijani and Russian: every word the page shows is
 * translated, the row problems are worded by their code with the server's
 * values, the server's own English stays as it was sent (marked ``lang="en"``),
 * and switching the language neither re-sends the file nor touches the URL.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import type { ImportPreview } from '../api';
import { server } from '../../test/server';
import { englishWordsIn, expectNothingUntranslated, useLanguageInTest } from '../../test/i18n';
import { CSV, mappingRequired, partlyValid, PREVIEW, v2Refuse } from '../test/v2Api';
import { useLanguage } from '../../i18n/lang';
import { renderAt } from '../../test/render';
import Workspace from '../Workspace';
import { CANONICAL_FIELDS, STATUSES } from '../fields';
import { issueWords, WORDED_CODES } from './dataHub/issues';

/**
 * The workspace under a root that follows the language, as the app's own
 * ``App`` does: a change re-renders the page in place, its state kept.
 */
function Root() {
  useLanguage();
  return <Workspace />;
}

const renderV2 = (path: string) => renderAt(<Root />, path);

const file = () => new File([CSV], 'accounts.csv', { type: 'text/csv' });

async function upload() {
  const input = await screen.findByLabelText('Choose a CSV file to check');
  await userEvent.upload(input, file());
}

/** A result whose problems and notes are written exactly as the server writes them. */
function checked(): ImportPreview {
  const base = partlyValid();
  return {
    ...base,
    problems: [
      {
        row: 2,
        field: 'as_of_date',
        code: 'invalid_date',
        message:
          'as_of_date must be a calendar date written YYYY-MM-DD, between 1900-01-01 and 2199-12-31',
      },
      {
        row: 3,
        field: 'account_external_id',
        code: 'duplicate_account_snapshot',
        message:
          'the same account_external_id and as_of_date are also in row(s) 4, 1205 and 12 more; give each account one row per date',
      },
      {
        row: 4,
        field: null,
        code: 'row_width_mismatch',
        message:
          'row has 5 fields but the header has 7; check for an unquoted comma or a missing field',
      },
      {
        row: 5,
        field: 'mrr',
        code: 'mrr_inconsistent_with_status',
        message:
          'mrr must be above 0 when status is active: the account has an active paid subscription',
      },
      ...base.problems,
      { row: 7, field: 'mrr', code: 'a_code_not_known_here', message: 'mrr is odd' },
    ],
    warning_details: [{ row: 9, field: null, code: 'blank_row', message: 'blank row skipped' }],
    notes: [
      ...base.notes,
      '2 status value(s) were translated by status_mapping.',
      'A note the page has never seen.',
    ],
  };
}

/** The main region's text without what is kept as it was sent: identifiers and server English. */
function shownText(): string {
  const main = screen.getByRole('main').cloneNode(true) as HTMLElement;
  for (const kept of main.querySelectorAll('[lang="en"], [translate="no"]')) kept.remove();
  // Text node by text node, so two cells' words never run together.
  const texts: string[] = [];
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) texts.push(walker.currentNode.textContent ?? '');
  return texts.join(' ');
}

/** Words a Russian page keeps: names, codes and units the design does not translate. */
const KEPT = [
  'ChurnSense',
  'CSV',
  'UTF',
  'MRR',
  'API',
  'YYYY',
  'EUR',
  'USD',
  'ID',
  // Field names and status values inside a sentence (``{=0}``), and ``status_mapping``.
  ...CANONICAL_FIELDS.flatMap((field) => field.split('_')),
  ...STATUSES.flatMap((status) => status.split('_')),
  'mapping',
];

async function checkedPage() {
  let calls = 0;
  server.use(
    http.post(PREVIEW, () => {
      calls += 1;
      return HttpResponse.json(checked());
    }),
  );
  renderV2('/v2/data-hub');
  await upload();
  await screen.findByText('Some rows were rejected');
  return () => calls;
}

describe('the Data Hub before a file is chosen', () => {
  it.each([
    ['az', 'Hesab müqaviləsi (20 sahə)', 'Fayla nə olur', 'İki ayrı alət.'],
    ['ru', 'Контракт аккаунта (20 полей)', 'Что происходит с файлом', 'Два отдельных инструмента.'],
  ] as const)('reads in %s', async (lang, contract, steps, boundary) => {
    renderV2('/v2/data-hub?keep=1');
    await screen.findByLabelText('Choose a CSV file to check');
    const before = window.location.href;
    useLanguageInTest(lang);

    expect(await screen.findByText(contract)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      lang === 'az' ? 'Məlumat mərkəzi' : 'Центр данных',
    );
    expect(screen.getByRole('heading', { name: steps })).toBeInTheDocument();
    expect(screen.getByText(boundary)).toBeInTheDocument();
    // The endpoint is code, kept as it is.
    expect(screen.getByText('POST /api/v2/imports/preview')).toHaveAttribute('translate', 'no');
    expectNothingUntranslated();
    expect(window.location.href).toBe(before);
    if (lang === 'ru') expect(englishWordsIn(shownText(), KEPT)).toEqual([]);
  });
});

describe('the Data Hub with a checked file', () => {
  it('words each row problem by its code in Russian, with the server’s values', async () => {
    const calls = await checkedPage();
    const before = window.location.href;
    useLanguageInTest('ru');

    const problems = screen.getByRole('table', { name: 'Отклонённые строки' });
    // Dates from the message, in the reader's format.
    expect(
      within(problems).getByText(
        'as_of_date должна быть календарной датой в формате YYYY-MM-DD, от 1 января 1900 г. до 31 декабря 2199 г.',
      ),
    ).toBeInTheDocument();
    // Other rows, in Russian numbers.
    expect(
      within(problems).getByText(
        'те же account_external_id и as_of_date есть и в строках: 4, 1 205 и ещё 12; для каждого аккаунта укажите одну строку на дату',
      ),
    ).toBeInTheDocument();
    // A plural from the message's count.
    expect(
      within(problems).getByText(
        'в строке 5 полей, а в заголовке — 7; проверьте, нет ли запятой без кавычек или пропущенного поля',
      ),
    ).toBeInTheDocument();
    expect(
      within(problems).getByText(
        'mrr должно быть больше 0, если status равен active: у аккаунта есть активная платная подписка',
      ),
    ).toBeInTheDocument();
    // A known code whose message has another shape: the plain sentence, and the server's words.
    const status = within(problems).getByText(
      'status должен быть одним из статусов контракта (в любом регистре) или значением, которое читают переводы статусов',
    );
    expect(
      within(status).getByText("status 'live' is not one of the contract statuses."),
    ).toHaveAttribute('lang', 'en');
    // An unknown code: a sentence of the page's own, and the server's words as English.
    const unknown = within(problems).getByText('Эта строка не соответствует контракту аккаунта.');
    expect(within(unknown).getByText('mrr is odd')).toHaveAttribute('lang', 'en');
    // The code itself stays visible, untranslated.
    expect(within(problems).getByText('a_code_not_known_here')).toHaveAttribute('translate', 'no');

    const warnings = screen.getByRole('table', { name: 'Предупреждения' });
    expect(within(warnings).getByText('пустая строка пропущена')).toBeInTheDocument();
    expect(within(warnings).getByText('вся строка')).toBeInTheDocument();

    // Russian plurals on the response's counts.
    expect(
      screen.getByText('1 строка так, как их читает контракт, в порядке файла.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Не показано ещё 3 итога.')).toBeInTheDocument();
    expect(screen.getByText('1 аккаунт')).toBeInTheDocument();
    // Amounts and dates in the reader's format, each in its own currency.
    expect(screen.getAllByText('200,00 €')).toHaveLength(2);
    expect(screen.getAllByText('31 окт. 2026 г.').length).toBeGreaterThan(0);

    // The server's notes: a fixed one translated, a counted one filled in, an unknown one as sent.
    const notes = screen.getByRole('list', { name: 'Примечания сервера' });
    expect(
      within(notes).getByText(/^Только предпросмотр: ничего не сохранено/),
    ).toBeInTheDocument();
    expect(
      within(notes).getByText('Значений статуса, переведённых через status_mapping: 2.'),
    ).toBeInTheDocument();
    expect(within(notes).getByText('A note the page has never seen.')).toHaveAttribute(
      'lang',
      'en',
    );
    expectNothingUntranslated();
    expect(englishWordsIn(shownText(), KEPT)).toEqual([]);
    // The language changed nothing the page holds: no new request, the same address.
    expect(calls()).toBe(1);
    expect(window.location.href).toBe(before);
  });

  it('reads in Azerbaijani, the verdict, counts and mapping included', async () => {
    await checkedPage();
    useLanguageInTest('az');
    expect(screen.getByText('Bəzi sətirlər rədd edildi')).toBeInTheDocument();
    const counts = screen.getByRole('group', { name: 'Sətir sayları' });
    expect(within(counts).getByText('Qəbul edilib')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Oxunan 2 sətirdən 1 qəbul edilib, 1 rədd edilib' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Sütunların uyğunlaşdırılması' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Müqavilə tələb edir · 5 sahədən 5 seçilib')).toBeInTheDocument();
    expect(screen.getAllByText('açıq uyğunlaşdırma').length).toBeGreaterThan(0);
    expect(screen.getAllByText('200,00 €')).toHaveLength(2);
    expect(screen.getAllByText('31 okt 2026').length).toBeGreaterThan(0);
    expectNothingUntranslated();
  });

  it('filters the rejected rows by field, in the reader’s language', async () => {
    await checkedPage();
    useLanguageInTest('ru');
    const filter = screen.getByRole('group', {
      name: 'Показать отклонённые строки по одному полю',
    });
    await userEvent.click(within(filter).getByRole('button', { name: 'MRR' }));
    const problems = screen.getByRole('table', { name: 'Отклонённые строки' });
    expect(within(problems).getAllByRole('row')).toHaveLength(3); // the header and two rows
    await userEvent.click(within(filter).getByRole('button', { name: 'Все' }));
    expect(within(problems).getAllByRole('row')).toHaveLength(7);
    expectNothingUntranslated();
  });
});

describe('the Data Hub when a check cannot finish', () => {
  it.each([
    [422, 'az', '422 · fayl rədd edildi', 'Server bu faylı oxuya bilmədi.'],
    [413, 'ru', '413 · слишком большой', 'Файл больше, чем принимает локальный сервер.'],
    [
      404,
      'ru',
      '404 · переключатель предпросмотра выключен',
      'На локальном сервере не включён предпросмотр центра данных.',
    ],
    [503, 'az', '429 / 503 · məşğuldur', 'Nəsə alınmadı'],
  ] as const)('a %i reads in %s', async (status, lang, label, words) => {
    server.use(
      v2Refuse('post', PREVIEW, status, 'refused', status === 422 ? ['file is empty'] : []),
    );
    renderV2('/v2/data-hub');
    await upload();
    const alert = await screen.findByRole('alert');
    useLanguageInTest(lang);
    expect(alert).toHaveTextContent(label);
    expect(alert).toHaveTextContent(words);
    if (status === 422) {
      // The server's reason has no code: shown as it wrote it, marked as English.
      expect(within(alert).getByText('file is empty')).toHaveAttribute('lang', 'en');
    }
    expectNothingUntranslated();
  });

  it('an unreachable server, in Russian, can be retried', async () => {
    let calls = 0;
    server.use(
      http.post(PREVIEW, () => {
        calls += 1;
        return calls === 1 ? HttpResponse.error() : HttpResponse.json(mappingRequired());
      }),
    );
    renderV2('/v2/data-hub');
    await upload();
    await screen.findByRole('alert');
    useLanguageInTest('ru');
    expect(
      screen.getByText('Не удалось проверить файл. Локальный сервер может быть недоступен.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(await screen.findByText('Сопоставьте обязательные поля')).toBeInTheDocument();
    await waitFor(() => expect(calls).toBe(2));
    expectNothingUntranslated();
  });
});

describe('the row problems worded by code', () => {
  it('in English are the server’s own sentences', () => {
    const issue = {
      row: 2,
      field: 'mrr',
      code: 'negative_value',
      message: 'mrr must not be negative',
    };
    expect(issueWords(issue, 'problem')).toEqual({
      text: 'mrr must not be negative',
      detail: null,
    });
  });

  it('cover every code the server writes', () => {
    expect([...WORDED_CODES].sort()).toEqual(
      [
        'after_snapshot',
        'blank_row',
        'canceled_before_customer_since',
        'duplicate_account_name',
        'duplicate_account_snapshot',
        'forbidden_for_status',
        'invalid_characters',
        'invalid_choice',
        'invalid_currency',
        'invalid_date',
        'invalid_decimal',
        'invalid_integer',
        'invalid_status',
        'mrr_inconsistent_with_status',
        'negative_value',
        'personal_identifier_value',
        'reason_without_cancellation',
        'renewal_before_snapshot',
        'renewal_without_paid_subscription',
        'required',
        'required_for_canceled',
        'row_width_mismatch',
        'too_long',
        'usage_period_incomplete',
        'usage_period_order',
      ].sort(),
    );
  });

  it.each([
    ['required', 'currency', 'currency is required', 'currency — обязательное поле'],
    [
      'too_long',
      'segment',
      'segment must be at most 120 characters',
      'segment может содержать не более 120 символов',
    ],
    [
      'invalid_integer',
      'seats_purchased',
      'seats_purchased must be a whole number from 0 to 999,999,999, digits only',
      'seats_purchased должно быть целым числом от 0 до 999\u00a0999\u00a0999, только цифры',
    ],
    [
      'invalid_choice',
      'company_size_band',
      "company_size_band must be one of ['1-10', '11-50']",
      "company_size_band должно быть одним из значений: ['1-10', '11-50']",
    ],
    [
      'renewal_without_paid_subscription',
      'renewal_date',
      'renewal_date is given but status is paused, which has no active paid subscription',
      'renewal_date указана, но status — paused, у которого нет активной платной подписки',
    ],
    [
      'duplicate_account_name',
      'account_name',
      'account_name is also used by another account_external_id in row(s) 7',
      'account_name используется и другим account_external_id в строках: 7',
    ],
    [
      'usage_period_incomplete',
      'usage_period_end',
      'usage_period_start and usage_period_end must be given together',
      'usage_period_start и usage_period_end должны быть указаны вместе',
    ],
  ])('%s in Russian', (code, field, message, russian) => {
    useLanguageInTest('ru');
    expect(issueWords({ row: 2, field, code, message }, 'problem')).toEqual({
      text: russian,
      detail: null,
    });
    expectNothingUntranslated();
  });
});
