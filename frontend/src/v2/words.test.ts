/**
 * The words of V2.5 come with release 1 and not before it: every dictionary of the app is
 * read twice, as a build with the release closed and with it open would hold it. The test
 * is here because nothing outside ``src/v2`` may name a file of V2.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RELEASES_SWITCH } from '../app/releaseList';
import { AFTER, BEFORE, found } from '../test/words';
import type { Messages } from '../i18n/translate';

const files = import.meta.glob<Record<string, unknown>>([
  '../**/messages.ts',
  '../**/*Messages.ts',
  '../i18n/shared.ts',
]);

async function dictionaries(releases: string): Promise<Record<string, Messages>> {
  vi.resetModules();
  vi.stubEnv(RELEASES_SWITCH, releases);
  const all: Record<string, Messages> = {};
  for (const [file, load] of Object.entries(files)) {
    for (const [name, value] of Object.entries(await load())) {
      if (typeof value === 'object' && value !== null) all[`${file} ${name}`] = value as Messages;
    }
  }
  return all;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

const WORKFLOW = './workflow/messages.ts WORKFLOW';
const DATAHUB = './pages/dataHub/messages.ts DATAHUB';
const MEASURE = './pages/measure/messages.ts MEASURE';
const WORKBENCH = './pages/workbench/messages.ts WORKBENCH';
const BATCH = '../pages/batch/messages.ts BATCH';
const PATTERNS = '../pages/patterns/messages.ts PATTERNS';
const OVERVIEW = '../pages/overview/messages.ts OVERVIEW';
const EXPLAIN = '../pages/explainability/messages.ts EXPLAIN';
const LABELS = '../lib/labelMessages.ts LABELS';
const ANSWERS = '../lib/labelMessages.ts ANSWERS';

const MONTHS = '{0} {0|месяц|месяца|месяцев}';

/** The terms the design fixed, where the app already says them. */
const TERMS: [dictionary: string, source: string, before: string[], after: string[]][] = [
  [WORKFLOW, 'Enrollment', ['Qeydiyyat', 'Включение'], ['Hesabların qoşulması', 'Набор']],
  [
    WORKFLOW,
    'Enrollment starts',
    ['Qeydiyyat başlayır', 'Начало включения'],
    ['Qoşulma başlayır', 'Начало набора'],
  ],
  [
    WORKFLOW,
    'Enrollment ends',
    ['Qeydiyyat bitir', 'Конец включения'],
    ['Qoşulma bitir', 'Конец набора'],
  ],
  [
    WORKFLOW,
    'Outcome window, days',
    ['Nəticə pəncərəsi, gün', 'Окно исхода, дней'],
    ['Nəticə neçə gün gözlənilir', 'Сколько дней ждать исхода'],
  ],
  [
    WORKFLOW,
    'Tasks and outcomes, in time',
    ['Tapşırıqlar və nəticələr, zamanda', 'Задачи и исходы во времени'],
    ['Tapşırıqlar və nəticələr, zaman ardıcıllığı ilə', 'Задачи и исходы во времени'],
  ],
  [WORKFLOW, 'Account ID', ['Hesab ID', 'ID аккаунта'], ['Hesab ID-si', 'ID аккаунта']],
  [DATAHUB, 'Industry', ['Sahə (sənaye)', 'Отрасль'], ['Sahə', 'Отрасль']],
  [WORKBENCH, '{0} of {1}', ['{1} içindən {0}', '{0} из {1}'], ['{0} / {1}', '{0} из {1}']],
  [OVERVIEW, '{0} of {1}', ['{1} nəfərdən {0}', '{0} из {1}'], ['{0} / {1}', '{0} из {1}']],
  [OVERVIEW, '{0} months', ['{0} ay', '{0} мес.'], ['{0} ay', MONTHS]],
  [PATTERNS, '{0} months', ['{0} ay', '{0} мес.'], ['{0} ay', MONTHS]],
  [PATTERNS, 'customers', ['müştəri', 'клиенты'], ['müştəri', 'клиентов']],
  [
    BATCH,
    'Choose a CSV file',
    ['CSV faylı seçin', 'Выберите CSV-файл'],
    ['CSV faylı seç', 'Выбрать CSV-файл'],
  ],
  [EXPLAIN, 'Monthly', ['Aylıq', 'В месяц'], ['Aylıq', 'Помесячный']],
  [LABELS, 'Yes', ['Bəli', 'Да'], ['Var', 'Да']],
  [LABELS, 'No', ['Xeyr', 'Нет'], ['Yox', 'Нет']],
  // An answer to a question, and the amount a month, keep their words.
  [ANSWERS, 'Yes', ['Bəli', 'Да'], ['Bəli', 'Да']],
  [BATCH, 'No', ['Xeyr', 'Нет'], ['Xeyr', 'Нет']],
  [LABELS, 'Monthly', ['Aylıq', 'В месяц'], ['Aylıq', 'В месяц']],
];

describe('the words of V2.5', () => {
  it('are nowhere while release 1 is closed', async () => {
    for (const closed of ['', '2']) {
      const all = await dictionaries(closed);
      // The page Measure of the open release reads this one, and no page of the closed.
      const read = Object.entries(all).filter(([name]) => name !== MEASURE);
      const text = JSON.stringify(read.map(([, dict]) => Object.values(dict)));
      expect(found(AFTER, text)).toEqual([]);
      expect(found(BEFORE, text)).toEqual(BEFORE.map(String));
      for (const [dict, source, before] of TERMS)
        expect(all[dict]?.[source], source).toEqual(before);
    }
  });

  it('replace the old ones everywhere once it is open', async () => {
    const all = await dictionaries('1');
    const text = JSON.stringify(Object.values(all).map((dict) => Object.values(dict)));
    expect(found(BEFORE, text)).toEqual([]);
    expect(found(AFTER, text)).toEqual(AFTER.map(String));
    for (const [dict, source, , after] of TERMS) expect(all[dict]?.[source], source).toEqual(after);
  });

  it('change no English text, and add or lose no message', async () => {
    const keys = (all: Record<string, Messages>) =>
      Object.entries(all).map(([name, dict]) => [name, Object.keys(dict)]);
    expect(keys(await dictionaries('1'))).toEqual(keys(await dictionaries('')));
  });
});
