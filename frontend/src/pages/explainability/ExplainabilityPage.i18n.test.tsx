/**
 * The explainability page in Azerbaijani and Russian: every word it shows has
 * a translation, figures follow the language, and switching changes neither
 * the address nor what the page asked the server.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../app/App';
import { explainApi, globalExplanation } from '../../test/explainApi';
import { placeholders, type Messages } from '../../i18n/translate';
import { englishWordsIn, expectNothingUntranslated, useLanguageInTest } from '../../test/i18n';
import { renderAt } from '../../test/render';
import { recordRequests, server } from '../../test/server';
import { CAUSAL, CAUSAL_AZ, CAUSAL_RU } from '../../test/wording';
import { TITLE } from './copy';
import { EXPLAIN, EXPLAIN_SERVER } from './messages';

const GLOBAL = globalExplanation();
const NBSP = ' ';

async function showExplain(path: string) {
  server.use(...explainApi());
  renderAt(<App />, path);
  await screen.findByRole('heading', { level: 1, name: TITLE });
}

/** The words a Russian page keeps in Latin letters: codes, commands, IDs and units. */
const KEPT = ['DEMO', 'make', 'explain', 'api', 'Cram', 'point', 'biserial', 'ChurnSense', 'SHAP'];

describe('the explainability page in Azerbaijani', () => {
  it('translates the attributions tab, its figures and a placed customer', async () => {
    await showExplain('/explainability?id=DEMO-0006');
    await screen.findByRole('table', { name: 'DEMO-0006: every contribution' });
    useLanguageInTest('az');

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Tətbiq olunan model hər atributdan necə istifadə edir',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /^Atribusiyalar/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tab', { name: /^İki sıralama/ })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Bir müştəri' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'DEMO-0006: bütün töhfələr' })).toBeInTheDocument();
    // The base value tile, with a decimal comma.
    expect(
      within(screen.getByRole('region', { name: 'Metod' })).getByText('Baza dəyəri')
        .nextElementSibling,
    ).toHaveTextContent(/^25,8%$/);
    expectNothingUntranslated();
  });

  it('translates the rankings tab', async () => {
    await showExplain('/explainability?tab=rankings');
    useLanguageInTest('az');
    expect(
      await screen.findByRole('region', { name: 'İki sıralama, hər ikisi dərc olunub' }),
    ).toBeInTheDocument();
    expect(screen.getByText('TƏKBAŞINA')).toBeInTheDocument();
    expectNothingUntranslated();
  });
});

describe('the explainability page in Russian', () => {
  it('translates every word, counts in Russian and writes figures the Russian way', async () => {
    await showExplain('/explainability?f=tenure&id=DEMO-0006');
    await screen.findByRole('table', { name: 'DEMO-0006: every contribution' });
    useLanguageInTest('ru');

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Как рабочая модель использует каждый признак',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /^Атрибуции/ })).toBeInTheDocument();
    // Twelve explained customers: the "many" form.
    expect(
      screen.getByRole('img', {
        name: `Вклад признака «Срок» в зависимости от его значения для ${String(GLOBAL.n_explained)} объяснённых клиентов`,
      }),
    ).toBeInTheDocument();
    // The slider reads a group with its count in the right form.
    const slider = screen.getByRole('slider', { name: 'Группа' });
    expect(slider.getAttribute('aria-valuetext')).toMatch(/\d+ (клиент|клиента|клиентов),/);
    // A percentage with a decimal comma and a non-breaking space before the sign.
    expect(
      within(screen.getByRole('region', { name: 'Метод' })).getByText('Базовое значение')
        .nextElementSibling?.textContent,
    ).toBe(`25,8${NBSP}%`);
    // The command and the endpoint the sentences name are set as written, never translated.
    expect(screen.getByText('make explain')).toHaveAttribute('translate', 'no');
    expect(screen.getByText('/api/explain')).toHaveAttribute('translate', 'no');
    expectNothingUntranslated();

    const main = screen.getByRole('main');
    expect(englishWordsIn(main.textContent, KEPT)).toEqual([]);
  });

  it('counts a group in the "few" and "many" forms', async () => {
    await showExplain('/explainability?f=InternetService');
    useLanguageInTest('ru');
    // Four customers: "few", and too few for a mean.
    expect(screen.getByRole('slider', { name: 'Группа' })).toHaveAttribute(
      'aria-valuetext',
      'Интернет-услуга DSL: 4 клиента, слишком мало для среднего',
    );
    useLanguageInTest('az');
    // Azerbaijani keeps the noun singular after a number.
    expect(screen.getByRole('slider', { name: 'Qrup' })).toHaveAttribute(
      'aria-valuetext',
      expect.stringMatching(/: 4 müştəri, /),
    );
    useLanguageInTest('ru');
    expect(screen.getByRole('slider', { name: 'Группа' })).toHaveAttribute(
      'aria-valuetext',
      'Интернет-услуга DSL: 4 клиента, слишком мало для среднего',
    );
    expectNothingUntranslated();
  });

  it('translates the rankings tab, with no stray English word', async () => {
    await showExplain('/explainability?tab=rankings');
    useLanguageInTest('ru');
    expect(await screen.findByRole('tab', { name: /^Два рейтинга/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expectNothingUntranslated();
    expect(englishWordsIn(screen.getByRole('main').textContent, KEPT)).toEqual([]);
  });

  it('keeps the address and asks the server nothing more when the language changes', async () => {
    const seen = recordRequests();
    await showExplain('/explainability?f=Contract&id=DEMO-0006');
    await screen.findByRole('table', { name: 'DEMO-0006: every contribution' });
    const before = window.location.search;
    const asked = seen.length;

    useLanguageInTest('ru');
    useLanguageInTest('az');
    expect(window.location.search).toBe(before);
    expect(screen.getByRole('button', { name: /^Müqavilə/, pressed: true })).toBeInTheDocument();

    // A tab change in another language still writes the same address.
    await userEvent.click(screen.getByRole('tab', { name: /^İki sıralama/ }));
    await waitFor(() => expect(window.location.search).toContain('tab=rankings'));
    expect(window.location.search).toContain('f=Contract');
    expect(within(screen.getByRole('main')).getAllByRole('heading').length).toBeGreaterThan(0);
    expect(seen.length).toBe(asked);
  });
});

describe('the explainability dictionaries', () => {
  const dictionaries: [string, Messages][] = [
    ['EXPLAIN', EXPLAIN],
    ['EXPLAIN_SERVER', EXPLAIN_SERVER],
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
