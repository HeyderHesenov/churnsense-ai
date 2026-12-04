/**
 * The customer explorer in Azerbaijani and Russian: every word it shows has a
 * translation (the filters, the summary, the list, the open customer and its
 * attributions), figures follow the language, Russian counts take their
 * plural forms, and switching changes neither the address (filters, sort,
 * open customer) nor what the page asked the server.
 */
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../app/App';
import { explorerApi } from '../../test/explorerApi';
import { englishWordsIn, expectNothingUntranslated, useLanguageInTest } from '../../test/i18n';
import { renderAt } from '../../test/render';
import { recordRequests, server } from '../../test/server';

const NBSP = ' ';
/** Flagged customers, by tenure, with one of them open. */
const ADDRESS = '/explorer?flagged=true&sort=tenure&dir=asc&id=DEMO-0002';

async function showExplorer() {
  server.use(...explorerApi());
  renderAt(<App />, ADDRESS);
  await screen.findByRole('heading', { level: 1, name: 'Every customer, scored and filterable' });
  const table = await screen.findByRole('table', { name: 'Customers' });
  await within(table).findAllByRole('button', { name: /^DEMO-/ });
  const detail = screen.getByRole('complementary', { name: 'Customer detail' });
  await within(detail).findByText('Total charges');
  // The selection's figures, once they are in.
  await screen.findByText('24 customers match, 24 flagged.');
}

/** The main region's text, leaving out what the API wrote (marked ``lang="en"``). */
function ownText(): string {
  const main = screen.getByRole('main').cloneNode(true) as HTMLElement;
  for (const node of main.querySelectorAll('[lang="en"]')) node.remove();
  return main.textContent;
}

/**
 * Latin words a Russian page keeps: customer IDs and the API. Two shared
 * components still write English and are the lead's to change: ``BandLabel``
 * (components/ui/Badges) the band names, and ``Pagination`` its visible
 * "Rows" caption. The page's own band chips and hints are translated.
 */
const KEPT = ['DEMO', 'API', 'DSL'];

describe('the explorer in Azerbaijani', () => {
  it('translates the filters, the summary, the list and the open customer', async () => {
    await showExplorer();
    const before = window.location.search;
    const asked = recordRequests();
    useLanguageInTest('az');

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Hər müştəri, qiymətləndirilmiş və filtrlənə bilən',
      }),
    ).toBeInTheDocument();
    const filters = screen.getByRole('region', { name: 'Filtrlər' });
    expect(within(filters).getByRole('group', { name: 'Diapazon' })).toHaveTextContent(
      'AşağıOrtaYüksəkKritik',
    );
    expect(within(filters).getByRole('button', { name: 'İşarələnib' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('group', { name: 'Saxlanmış görünüşlər' })).toHaveTextContent(
      'Bütün müştərilər',
    );
    const summary = screen.getByRole('region', { name: 'Seçim xülasəsi' });
    // 24 of 37: a decimal comma, the percent sign straight after.
    expect(within(summary).getByText('bazadan 64,9%')).toBeInTheDocument();
    expect(within(summary).getByText('0,36 həddində işarələnib')).toBeInTheDocument();
    expect(within(summary).getByRole('status')).toHaveTextContent(
      'Uyğun müştəri: 24, işarələnib: 24.',
    );
    const list = screen.getByRole('region', { name: 'Müştərilər' });
    expect(within(list).getByRole('heading', { name: 'Qiymətləndirilmiş müştərilər' }));
    expect(
      within(list).getByText('API tərəfindən sıralanıb: müddət, əvvəlcə ən aşağı'),
    ).toBeInTheDocument();
    expect(within(list).getByRole('button', { name: /^Müddət/ })).toBeInTheDocument();

    const detail = screen.getByRole('complementary', { name: 'Müştəri təfərrüatı' });
    expect(within(detail).getByText('İtki ehtimalı')).toBeInTheDocument();
    expect(within(detail).getByText('0,36 həddində işarələnib')).toBeInTheDocument();
    expect(within(detail).getByRole('button', { name: 'DEMO-0002 kopyala' })).toBeInTheDocument();
    expect(within(detail).getByText('Ümumi ödəniş')).toBeInTheDocument();
    expectNothingUntranslated();

    expect(window.location.search).toBe(before);
    expect(asked).toEqual([]);
  });
});

describe('the explorer in Russian', () => {
  it('counts in Russian plural forms, with Russian figures and no stray English', async () => {
    await showExplorer();
    const before = window.location.search;
    const asked = recordRequests();
    useLanguageInTest('ru');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Все клиенты, с оценкой и фильтрами' }),
    ).toBeInTheDocument();
    // 37 rows (many), 24 customers (few), and the export's 24 rows (few).
    expect(
      screen.getByText(/^Все 37 строк с выдаваемой вероятностью\. Исходы показаны/),
    ).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: 'Сводка по выборке' });
    expect(within(summary).getByRole('status')).toHaveTextContent(
      '24 клиента подходят, отмечено: 24.',
    );
    expect(within(summary).getByText(`64,9${NBSP}% от базы`)).toBeInTheDocument();
    // A selection's customers are several ("Отмечены"); the open one is one ("Отмечен").
    expect(within(summary).getByText('Отмечены при пороге 0,36')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Экспорт: 24 строки$/ })).toBeInTheDocument();
    expect(screen.getByText('Показано 1–15 из 24')).toBeInTheDocument();

    const detail = screen.getByRole('complementary', { name: 'Подробности о клиенте' });
    expect(within(detail).getByText('Отмечен при 0,36')).toBeInTheDocument();
    await userEvent.click(within(detail).getByRole('button', { name: 'Объяснить этого клиента' }));
    const bars = await within(detail).findByRole('list', { name: 'Атрибуции' });
    expect(within(bars).getAllByRole('listitem')[0]).toHaveTextContent(/^Срок\+/);
    expect(within(detail).getByText(/^база 26,5\s%/)).toBeInTheDocument();
    expect(
      within(detail).getByText(/на 100 клиентах обучения.* с 10 перестановками признаков/),
    ).toBeInTheDocument();
    expectNothingUntranslated();

    expect(englishWordsIn(ownText(), KEPT)).toEqual([]);
    expect(window.location.search).toBe(before);
    // Only the explanation the reader asked for: no listing, no count asked again.
    expect(asked.map((url) => url.pathname)).toEqual(['/api/explain']);
  });

  it('keeps the filters and the open customer when the language changes back', async () => {
    await showExplorer();
    const before = window.location.search;
    useLanguageInTest('ru');
    useLanguageInTest('en');
    expect(window.location.search).toBe(before);
    expect(screen.getByRole('complementary', { name: 'Customer detail' })).toBeInTheDocument();
    expect(screen.getByText('24 customers match, 24 flagged.')).toBeInTheDocument();
  });
});
