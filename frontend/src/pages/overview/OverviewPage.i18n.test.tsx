/**
 * The executive overview in Azerbaijani and Russian: every word each tab
 * shows has a translation, figures follow the language, Russian counts take
 * their plural forms, and switching changes neither the address (the tab, the
 * queue's filters) nor what the page asked the server. Also the "/" shortcut
 * to the search (v80 SH-19).
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../app/App';
import { englishWordsIn, expectNothingUntranslated, useLanguageInTest } from '../../test/i18n';
import { overviewApi } from '../../test/overviewApi';
import { renderAt } from '../../test/render';
import { recordRequests, server } from '../../test/server';

const NBSP = ' ';
const H1 = 'Where retention risk sits in the book today';

async function showOverview(path = '/') {
  server.use(...overviewApi());
  renderAt(<App />, path);
  await screen.findByRole('heading', { level: 1, name: H1 });
}

/** The main region's text, leaving out what the API wrote (marked ``lang="en"``). */
function ownText(): string {
  const main = screen.getByRole('main').cloneNode(true) as HTMLElement;
  for (const node of main.querySelectorAll('[lang="en"]')) node.remove();
  return main.textContent;
}

/**
 * Latin words a Russian page keeps: the product's name, customer IDs, the
 * dataset's name ("IBM Telco Customer Churn") and the method names. The band names come from the shared ``BandLabel``
 * (components/ui/Badges), which still writes English: the lead's to change.
 */
const KEPT = [
  'ChurnSense',
  'DEMO',
  'Customer',
  'Churn',
  'IBM',
  'Telco',
  'SHAP',
  'ECE',
  'CSV',
  'API',
  'DSL',
];

/** A tab's region, once its figures are in. */
async function tabShown(tab: string) {
  switch (tab) {
    case 'distribution':
      await screen.findByRole('region', { name: 'Where the book sits on the probability scale' });
      break;
    case 'associations':
      await screen.findByRole('region', { name: 'Churn by segment' });
      break;
    case 'queue':
      await screen.findByRole('link', { name: 'Explain DEMO-0001' });
      break;
    default:
      await screen.findByRole('region', { name: 'Key figures' });
  }
}

describe('the overview in Azerbaijani', () => {
  it('translates the heading, the tabs and the figures, and keeps the address', async () => {
    await showOverview();
    await tabShown('summary');
    const before = window.location.search;
    const asked = recordRequests();
    useLanguageInTest('az');

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Saxlama riski bu gün bazada harada cəmlənib',
      }),
    ).toBeInTheDocument();
    const tabs = within(screen.getByRole('tablist', { name: 'İcmal bölmələri' })).getAllByRole(
      'tab',
    );
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      '1Xülasə Baza bir baxışda',
      '2Risk paylanması Müştərilər harada yerləşir',
      '3Amillər Risk nə ilə müşayiət olunur',
      '4Saxlama növbəsi İlk növbədə kimlə əlaqə saxlamalı 1.900 növbədə',
    ]);
    expect(screen.getByRole('region', { name: 'Əsas göstəricilər' })).toBeInTheDocument();
    expectNothingUntranslated();
    expect(window.location.search).toBe(before);
    expect(asked).toEqual([]);
  });

  it.each(['distribution', 'associations', 'queue'])(
    'translates everything on the %s tab',
    async (tab) => {
      await showOverview(`/?tab=${tab}`);
      await tabShown(tab);
      const before = window.location.search;
      useLanguageInTest('az');
      expect(
        screen.getByRole('heading', {
          level: 1,
          name: 'Saxlama riski bu gün bazada harada cəmlənib',
        }),
      ).toBeInTheDocument();
      expectNothingUntranslated();
      expect(window.location.search).toBe(before);
    },
  );
});

describe('the overview in Russian', () => {
  it.each(['summary', 'distribution', 'associations', 'queue'])(
    'shows the %s tab in Russian, with Russian figures and no stray English',
    async (tab) => {
      await showOverview(`/?tab=${tab}`);
      await tabShown(tab);
      const before = window.location.search;
      const asked = recordRequests();
      useLanguageInTest('ru');

      expect(
        screen.getByRole('heading', {
          level: 1,
          name: 'Где сегодня в базе сосредоточен риск оттока',
        }),
      ).toBeInTheDocument();
      // Thousands grouped by a no-break space.
      expect(screen.getAllByRole('tab')[3]?.textContent).toContain(`1${NBSP}900 в очереди`);
      expectNothingUntranslated();
      expect(englishWordsIn(ownText(), KEPT)).toEqual([]);
      expect(window.location.search).toBe(before);
      // Switching asks the server for nothing new.
      await waitFor(() => expect(asked).toEqual([]));
    },
  );

  it('marks the dataset’s name in the footer as an English name never translated', async () => {
    await showOverview();
    await tabShown('summary');
    useLanguageInTest('ru');
    const footer = screen.getByRole('main').querySelector('footer');
    const name = footer?.querySelector('[lang="en"][translate="no"]');
    expect(name?.textContent).toBe('IBM Telco Customer Churn');
    expect(footer?.textContent).toContain(`IBM Telco Customer Churn · 7${NBSP}000 строк`);
  });

  it('counts customers in Russian plural forms', async () => {
    await showOverview('/?tab=distribution');
    await tabShown('distribution');
    useLanguageInTest('ru');
    // 7,000 customers: "many" (клиентов).
    expect(screen.getByRole('main').textContent).toContain(`7${NBSP}000 клиентов`);
  });
});

describe('the overview search shortcut', () => {
  it('focuses the search on "/", but not while the reader types in a field', async () => {
    await showOverview();
    await tabShown('summary');
    const search = screen.getByRole('searchbox');
    expect(search).toHaveAttribute('aria-keyshortcuts', '/');
    const user = userEvent.setup({ delay: null });
    await user.keyboard('/');
    expect(document.activeElement).toBe(search);
    // Typed into the field, "/" is no shortcut: the cursor stays where it is, nothing selected.
    await user.keyboard('DEMO/');
    const box = search as HTMLInputElement;
    expect(box.selectionStart).toBe(box.value.length);
    expect(box.selectionEnd).toBe(box.value.length);
  });
});
