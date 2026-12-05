/**
 * Churn patterns in Azerbaijani and Russian: every word the page shows has a
 * translation (the controls, the breakdown, the ranking, the associations and
 * the tenure and watch cards moved here from the overview), figures follow the
 * language, Russian counts take their plural forms, and switching changes
 * neither the address (the view, the measure, a pinned group) nor what the
 * page asked the server.
 */
import { screen, waitFor } from '@testing-library/react';
import { App } from '../../app/App';
import { englishWordsIn, expectNothingUntranslated, useLanguageInTest } from '../../test/i18n';
import { overview } from '../../test/overviewFixtures';
import { patternsApi } from '../../test/patternsApi';
import { renderAt } from '../../test/render';
import { answer, recordRequests, server } from '../../test/server';

const NBSP = ' ';
/** Contract by tenure on the lift measure, one group pinned. */
const ADDRESS = '/patterns?show=lift&pr=One+year&pc=4-72';

/** The page with both lifecycle cards loaded, looked up afresh as they replace their skeletons. */
async function showPatterns() {
  server.use(...patternsApi(), answer('get', '/api/overview', overview()));
  renderAt(<App />, ADDRESS);
  await screen.findByRole('heading', {
    level: 1,
    name: 'Where did churn concentrate, and in which combinations?',
  });
  await waitFor(
    () => {
      for (const name of ['Churn by tenure', 'Segments to watch']) {
        const card = screen.getByText(name, { selector: 'h2' }).closest('section');
        expect(card?.querySelector('[role="status"]')).toBeNull();
      }
      expect(screen.getByText('TRAIN · 4,200')).toBeInTheDocument();
    },
    { timeout: 6000 },
  );
}

/** The main region's text, leaving out what the API wrote (marked ``lang="en"``). */
function ownText(): string {
  const main = screen.getByRole('main').cloneNode(true) as HTMLElement;
  for (const node of main.querySelectorAll('[lang="en"]')) node.remove();
  return main.textContent;
}

/**
 * Latin words a Russian page keeps: the product's name, the API, the attribute
 * values the data holds (DSL, Fiber), and "Lift", which the v80 catalog keeps
 * as the measure's name in every language.
 */
const KEPT = ['ChurnSense', 'API', 'DSL', 'Lift', 'lift'];

describe('churn patterns in Azerbaijani', () => {
  it('translates the controls, the breakdown and the cards, and keeps the address', async () => {
    await showPatterns();
    const before = window.location.search;
    const asked = recordRequests();
    useLanguageInTest('az');

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'İtki harada və hansı birləşmələrdə cəmləşib?',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Təklif olunan görünüşlər' })).toBeInTheDocument();
    expect(screen.getByText('Müddətə görə itki', { selector: 'h2' })).toBeInTheDocument();
    expect(
      screen.getByText('Diqqət yetirilməli seqmentlər', { selector: 'h2' }),
    ).toBeInTheDocument();
    // A dot groups thousands, a comma separates decimals.
    expect(screen.getByText(/^TƏLİM HİSSƏSİ · 4\.000 · İTKİ 25,0%$/)).toBeInTheDocument();
    expectNothingUntranslated();
    expect(window.location.search).toBe(before);
    await waitFor(() => expect(asked).toEqual([]));
  });
});

describe('churn patterns in Russian', () => {
  it('counts in Russian plural forms, with Russian figures and no stray English', async () => {
    await showPatterns();
    const before = window.location.search;
    const asked = recordRequests();
    useLanguageInTest('ru');

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Где сосредоточился отток и в каких сочетаниях?',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Отток по сроку', { selector: 'h2' })).toBeInTheDocument();
    expect(screen.getByText('Сегменты под наблюдением', { selector: 'h2' })).toBeInTheDocument();
    // A no-break space groups thousands, and one comes before the percent sign.
    const text = screen.getByRole('main').textContent;
    expect(text).toContain(`ОБУЧАЮЩАЯ ВЫБОРКА · 4${NBSP}000 · ОТТОК 25,0${NBSP}%`);
    // 7,000 and 988 customers: the "many" form; 3 groups: the "few" form.
    expect(text).toContain(`из 7${NBSP}000 клиентов`);
    expect(text).toContain('988 клиентов, ушли 148');
    expect(text).toContain('Наибольшие из 3 показанных групп');
    expectNothingUntranslated();
    expect(englishWordsIn(ownText(), KEPT)).toEqual([]);
    expect(window.location.search).toBe(before);
    await waitFor(() => expect(asked).toEqual([]));
  });
});
