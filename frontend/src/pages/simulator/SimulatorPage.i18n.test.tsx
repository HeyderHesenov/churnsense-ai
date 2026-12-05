/**
 * The simulator in Azerbaijani and Russian: every word it shows has a
 * translation, figures follow the language, Russian counts take their plural
 * forms, and switching changes neither the address (assumptions, cut, tab)
 * nor what the page asked the server.
 */
import { screen, within } from '@testing-library/react';
import { App } from '../../app/App';
import { press } from '../../test/keyboard';
import { englishWordsIn, expectNothingUntranslated, useLanguageInTest } from '../../test/i18n';
import { renderAt } from '../../test/render';
import { server } from '../../test/server';
import { sweepApi } from '../../test/simulatorApi';

const NBSP = ' ';
const PATH = '/api/threshold/sweep';

/** The sweeps asked for from now on. */
function sweepsAsked(): string[] {
  const asked: string[] = [];
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url);
    if (url.pathname === PATH) asked.push(url.search);
  });
  return asked;
}

async function showSimulator(path: string) {
  server.use(sweepApi());
  renderAt(<App />, path);
  await screen.findByRole('heading', { level: 1, name: 'Where should the cut-off sit?' });
  // Every tab names the assumptions its figures are for once they arrive.
  await screen.findAllByText(/^For \$/);
}

/** The main region's text, leaving out what the API wrote (marked ``lang="en"``). */
function ownText(): string {
  const main = screen.getByRole('main').cloneNode(true) as HTMLElement;
  for (const node of main.querySelectorAll('[lang="en"]')) node.remove();
  return main.textContent;
}

/** Latin words a Russian page keeps: metric names, the API, and the fixture's server text. */
const KEPT = ['API', 'F1'];

describe('the simulator in Azerbaijani', () => {
  it('translates the controls and the results, in Azerbaijani figures', async () => {
    await showSimulator('/simulator?cost=80&t=0.40');
    const before = window.location.search;
    const asked = sweepsAsked();
    useLanguageInTest('az');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Hədd harada olmalıdır?' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /^Simulyasiya/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tab', { name: /^Ssenariləri müqayisə et/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '0,40 həddində' })).toBeInTheDocument();
    // The echo line: 1,250 customers with a dot for thousands, the offer after its amount.
    expect(
      screen.getByText(/^Göstəricilər 80 \$ dəyərində təklif, 30% uğur, 12 aylıq üfüq/, {
        selector: 'p',
      }),
    ).toHaveTextContent('1.250 validasiya müştərisi üzrədir (310 ayrılıb)');
    expect(screen.getByText(/^Qərar həddi 0,40, əl ilə təyin olunub/)).toBeInTheDocument();
    expectNothingUntranslated();

    expect(window.location.search).toBe(before);
    expect(asked).toEqual([]);
  });

  it('translates the compare tab with a pin, and the method tab', async () => {
    await showSimulator('/simulator');
    useLanguageInTest('az');
    await press(screen.getByRole('button', { name: 'Ssenarini bərkit' }));
    await press(screen.getByRole('tab', { name: /^Ssenariləri müqayisə et/ }));
    expect(screen.getByRole('tab', { name: /bərkidilib: 1/ })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Bərkidilmiş ssenarilər' })).toBeInTheDocument();
    const threeCuts = screen.getByRole('heading', {
      name: 'Xidmətdəki, tövsiyə olunan və seçilmiş',
    });
    // E-11: the served, recommended and selected cuts stay, under the pin grid.
    const pinGrid = screen.getByRole('heading', { name: 'Ssenariləri müqayisə et' });
    expect(
      pinGrid.compareDocumentPosition(threeCuts) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expectNothingUntranslated();

    await press(screen.getByRole('tab', { name: /^Metod/ }));
    expect(
      screen.getByRole('heading', { name: 'Simulyasiya nəyi nəzərə almır' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Xalis fayda necə qurulur' })).toBeInTheDocument();
    expectNothingUntranslated();
    expect(new URLSearchParams(window.location.search).get('tab')).toBe('method');
  });
});

describe('the simulator in Russian', () => {
  it('translates every word, counts in Russian and writes figures the Russian way', async () => {
    await showSimulator('/simulator?t=0.40');
    const before = window.location.search;
    useLanguageInTest('ru');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Где должен быть порог?' }),
    ).toBeInTheDocument();
    // 1,250 customers (the "many" dative form) and 310 churners (the "many" form).
    // (``textContent``: ``toHaveTextContent`` would fold the non-breaking space.)
    expect(
      screen.getByText(/^Показатели для предложения стоимостью 50/, { selector: 'p' }).textContent,
    ).toContain(`по 1${NBSP}250 клиентам валидации (310 ушли).`);
    const results = screen.getByRole('region', { name: 'При 0,40' });
    expect(within(results).getByText('Точность')).toBeInTheDocument();
    expect(within(results).getByText(/^Рекомендуемый при этих допущениях:/)).toBeInTheDocument();
    // 101 cuts take the "one" form: "на 101 пороге", not "порогах".
    expect(
      screen.getByRole('img', { name: /^Смоделированная чистая выгода на 101 пороге от 0 до 1/ }),
    ).toBeInTheDocument();
    // The success rate fader writes its value with the Russian percent.
    expect(screen.getByRole('slider', { name: 'Доля успешных предложений' })).toHaveAttribute(
      'aria-valuetext',
      `30${NBSP}%`,
    );
    expectNothingUntranslated();
    expect(englishWordsIn(ownText(), KEPT)).toEqual([]);
    expect(window.location.search).toBe(before);
  });

  it('leaves no English on the compare and method tabs', async () => {
    await showSimulator('/simulator?tab=compare');
    useLanguageInTest('ru');
    expect(
      screen.getByRole('heading', { name: 'Рабочий, рекомендуемый и выбранный' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/^Количества, точность, полнота и F1 измерены на 1/).textContent,
    ).toContain(`1${NBSP}250 клиентах валидации`);
    expectNothingUntranslated();
    expect(englishWordsIn(ownText(), KEPT)).toEqual([]);

    await press(screen.getByRole('tab', { name: /^Метод/ }));
    expect(screen.getByRole('heading', { name: 'Что симуляция не учитывает' })).toBeInTheDocument();
    expectNothingUntranslated();
    expect(englishWordsIn(ownText(), KEPT)).toEqual([]);
  });
});
