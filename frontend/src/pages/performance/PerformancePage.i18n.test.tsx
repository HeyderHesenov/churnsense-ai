/**
 * The performance page in Azerbaijani and Russian: every word it shows has a
 * translation, counts take the language's plural forms, figures follow the
 * language, and switching changes neither the address nor what the page
 * asked the server. Its dictionaries hold the same values in every language
 * and make no causal claim.
 */
import { screen, within } from '@testing-library/react';
import { App } from '../../app/App';
import { placeholders, type Messages } from '../../i18n/translate';
import { modelInfo } from '../../test/fixtures';
import { englishWordsIn, expectNothingUntranslated, useLanguageInTest } from '../../test/i18n';
import { performance, performanceApi, recorded } from '../../test/performanceApi';
import { renderAt } from '../../test/render';
import { answer, recordRequests, server } from '../../test/server';
import { CAUSAL, CAUSAL_AZ, CAUSAL_RU } from '../../test/wording';
import { TITLE } from './copy';
import { PERFORMANCE, PERFORMANCE_SERVER } from './messages';

/** How the served cut was set, as the API words it (``models/train.THRESHOLD_SOURCE``). */
const SOURCE =
  "highest threshold whose simulated net benefit on the validation partition is within one retention offer's cost of the best, under the business assumptions recorded in business_assumptions";

const RECORDED = performance({ test: recorded(), test_reason: null });
const NBSP = ' ';

/** The page at ``path``, its model described with the API's own sentence. */
async function showPerformance(path = '/performance', body = performance()) {
  server.use(
    performanceApi(body),
    answer('get', '/api/model-info', modelInfo({ threshold_source: SOURCE })),
  );
  const shown = renderAt(<App />, path);
  await screen.findByRole('heading', { level: 1, name: TITLE });
  return shown;
}

/** The words a Russian page keeps in Latin letters: metric codes, the command, the artifact. */
const KEPT = [
  'PR',
  'AUC',
  'ROC',
  'ECE',
  'make',
  'evaluate',
  'CONFIRM',
  'yes',
  'business',
  'assumptions',
  /^a+$/,
];

/** Every tab, each partition where it has one. */
const VIEWS = [
  '/performance',
  '/performance?part=test',
  '/performance?tab=choice',
  '/performance?tab=errors',
  '/performance?tab=errors&part=test',
  '/performance?tab=calibration',
];

describe('the performance page in Azerbaijani', () => {
  it('translates the summary, writes its figures the Azerbaijani way, and counts in the singular', async () => {
    await showPerformance();
    useLanguageInTest('az');

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Sıralama nə qədər yaxşıdır və harada kordur?',
      }),
    ).toBeInTheDocument();
    const tabs = screen.getByRole('tablist', { name: 'Keyfiyyət bölmələri' });
    expect(within(tabs).getByRole('tab', { selected: true })).toHaveTextContent(
      'Xülasə Əsas göstəricilər',
    );
    // The model's own name from its description, translated (PF-2).
    expect(within(tabs).getByRole('tab', { name: /Model seçimi/ })).toHaveTextContent(
      'Niyə logistik reqressiya',
    );
    // "1.250 müştəri": a dot between thousands, the noun singular after a number.
    const group = screen.getByRole('group', { name: 'Validasiya göstəriciləri' });
    expect(group).toHaveTextContent(/^VALİDASİYA 1\.250 müştəri, canlı ölçülüb/);
    expect(within(group).getByText('0,654')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 }).nextElementSibling).toHaveTextContent(
      /^Model 4\.225 təlim müştərisi üzrə 5 qatlı çarpaz validasiya ilə seçilib;/,
    );
    expectNothingUntranslated();
  });

  it.each(VIEWS)('leaves no word of %s untranslated', async (path) => {
    await showPerformance(path, RECORDED);
    useLanguageInTest('az');
    expect(screen.getByRole('tablist', { name: 'Keyfiyyət bölmələri' })).toBeInTheDocument();
    expectNothingUntranslated();
  });

  it('translates the API’s sentence on how the cut was set, and its reason for no test record', async () => {
    await showPerformance('/performance?tab=errors&part=test');
    useLanguageInTest('az');
    const card = screen.getByRole('region', { name: 'Qeydə alınmış həddə səhvlər' });
    expect(card).toHaveTextContent('Xidmətdəki 0,36 həddi necə müəyyənləşdirilib: “validasiya');
    expect(card).toHaveTextContent('Bu model üçün test qiymətləndirməsi qeydə alınmayıb.');
    expect(card.querySelector('[lang="en"]')).toBeNull();
    expectNothingUntranslated();
  });
});

describe('the performance page in Russian', () => {
  it('translates the summary and counts with Russian plural forms', async () => {
    await showPerformance('/performance', RECORDED);
    useLanguageInTest('ru');

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Насколько хорошо ранжирование и где оно слепо?',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('tablist', { name: 'Разделы качества модели' })).toBeInTheDocument();
    // A recorded test release: the summary's hint says so.
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent(
      'Сводка Главные результаты теста',
    );
    // 1,250: the "many" form, with a non-breaking space between thousands.
    expect(screen.getByRole('group', { name: 'Показатели валидации' })).toHaveTextContent(
      `ВАЛИДАЦИЯ 1${NBSP}250 клиентов, измерено вживую`,
    );
    // Prepositional plural after a number: "на 4 225 обучающих клиентах".
    expect(screen.getByRole('heading', { level: 1 }).nextElementSibling).toHaveTextContent(
      `Выбрана 5-кратной кросс-валидацией на 4${NBSP}225 обучающих клиентах;`,
    );
    // The command in the footer is set as written and marked never translated.
    expect(screen.getByText('make evaluate CONFIRM=yes')).toHaveAttribute('translate', 'no');
    expectNothingUntranslated();
  });

  it('chooses "one" and "few" forms where the counts call for them', async () => {
    await showPerformance('/performance?tab=calibration');
    useLanguageInTest('ru');
    // Four drawn bins ("few"), one not drawn ("one", and its verb singular).
    expect(
      screen.getByRole('img', {
        name: 'Наблюдаемый отток против средней заявленной вероятности в 4 интервалах валидации; 1 интервал со слишком малым числом клиентов не показан.',
      }),
    ).toBeInTheDocument();
    // A bin of 14 customers: "many"; its edges with a decimal comma.
    expect(
      screen.getByText('Не показан: 0,8–0,9 (14 клиентов), меньше 20 клиентов.'),
    ).toBeInTheDocument();
    expectNothingUntranslated();
  });

  it('writes the test record’s counts in Russian, figure by figure', async () => {
    await showPerformance('/performance?part=test', RECORDED);
    useLanguageInTest('ru');
    const plain = screen.getByRole('region', { name: 'Простыми словами' });
    // 350 churners ("many", genitive), 250 flagged ("many": the plural verb).
    expect(plain).toHaveTextContent('Из 350 ушедших клиентов теста 250 были отмечены.');
    expect(plain).toHaveTextContent(
      '100 ушедших клиентов теста получили оценку ниже порога 0,40 и не были отмечены.',
    );
    expectNothingUntranslated();
  });

  it.each(VIEWS)('shows %s with no stray English word', async (path) => {
    await showPerformance(path, RECORDED);
    useLanguageInTest('ru');
    expect(screen.getByRole('tablist', { name: 'Разделы качества модели' })).toBeInTheDocument();
    expectNothingUntranslated();
    expect(englishWordsIn(screen.getByRole('main').textContent, KEPT)).toEqual([]);
  });

  it('keeps the address, the explored cut and the server’s answers when the language changes', async () => {
    const seen = recordRequests();
    await showPerformance('/performance?tab=errors&cut=0.40');
    const before = window.location.search;
    const asked = seen.length;

    useLanguageInTest('ru');
    expect(window.location.search).toBe(before);
    // The explored cut, now with a decimal comma, still the one in the address.
    expect(screen.getByRole('slider', { name: 'Исследуемый порог' })).toHaveAttribute(
      'aria-valuetext',
      expect.stringMatching(/^0,40\b/),
    );
    useLanguageInTest('az');
    expect(window.location.search).toBe(before);
    expect(screen.getByRole('slider', { name: 'Araşdırılan hədd' })).toHaveAttribute(
      'aria-valuetext',
      expect.stringMatching(/^0,40\b/),
    );
    expect(seen.length).toBe(asked);
  });
});

describe('the performance dictionaries', () => {
  const dictionaries: [string, Messages][] = [
    ['PERFORMANCE', PERFORMANCE],
    ['PERFORMANCE_SERVER', PERFORMANCE_SERVER],
  ];

  it.each(dictionaries)('%s: every entry shows the same values in every language', (_, dict) => {
    const wrong = Object.entries(dict).flatMap(([source, [az, ru]]) => {
      const expected = placeholders(source).join(' ');
      return [az, ru]
        .filter((text) => text.trim() === '' || placeholders(text).join(' ') !== expected)
        .map((text) => `${source} -> ${text}`);
    });
    expect(wrong).toEqual([]);
  });

  it.each(dictionaries)('%s: no entry makes a causal claim', (_, dict) => {
    const claims = Object.entries(dict).flatMap(([source, [az, ru]]) => [
      ...(CAUSAL.test(source) ? [`en: ${source}`] : []),
      ...(CAUSAL_AZ.test(az) ? [`az: ${az}`] : []),
      ...(CAUSAL_RU.test(ru) ? [`ru: ${ru}`] : []),
    ]);
    expect(claims).toEqual([]);
  });
});
