/**
 * The Preview home, Portfolio, Accounts and Account pages in Azerbaijani and
 * Russian: every word the page shows is translated, the API's figures keep
 * their values in the reader's number and date formats, the signal sentences
 * are rebuilt by code from the response's own values, Russian plurals follow
 * the API's counts, and switching the language neither asks the API again nor
 * touches the address.
 */
import { screen, within } from '@testing-library/react';
import type { AccountDetail, Indicator } from '../api';
import { useLanguage, type Lang } from '../../i18n/lang';
import { englishWordsIn, expectNothingUntranslated, useLanguageInTest } from '../../test/i18n';
import { renderAt } from '../../test/render';
import { recordRequests, server } from '../../test/server';
import {
  ACCOUNT,
  accountDetail,
  accountPage,
  accountRow,
  ACCOUNTS,
  pausedRow,
  renewalIndicator,
  SUMMARY,
  summary,
  v2Answer,
  workflowOff,
} from '../test/v2Api';
import { STATUSES } from '../fields';
import Workspace from '../Workspace';

/** The workspace under a root that follows the language, as the app's own ``App`` does. */
function Root() {
  useLanguage();
  return <Workspace />;
}

/** The main region's text without what is kept as it was sent: identifiers and server English. */
function shownText(): string {
  const main = screen.getByRole('main').cloneNode(true) as HTMLElement;
  for (const kept of main.querySelectorAll('[lang="en"], [translate="no"]')) kept.remove();
  const texts: string[] = [];
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) texts.push(walker.currentNode.textContent ?? '');
  return texts.join(' ');
}

/**
 * Words a Russian page keeps: product and unit names, codes and currencies, and
 * the synthetic accounts' own names (data, shown as the API sent them; the
 * header's crumb repeats one).
 */
const KEPT = [
  'ChurnSense',
  'SaaS',
  'CSV',
  'MRR',
  'API',
  'ID',
  'EUR',
  'USD',
  'Synthetic',
  'Copper',
  'Works',
  'Pine',
  'Labs',
  // The generator's seed: the design keeps the word in every language (banner source line).
  'seed',
  // A status value a rule names inside its sentence (``{=0}``), such as ``past_due``.
  ...STATUSES.flatMap((status) => status.split('_')),
];

/** Each page's English words before a switch, and its request count, to compare after. */
function serveAll(detail: AccountDetail = accountDetail()) {
  server.use(
    v2Answer('get', SUMMARY, summary()),
    v2Answer('get', ACCOUNTS, accountPage()),
    v2Answer('get', ACCOUNT, detail),
  );
  return recordRequests();
}

/** Switch, and check the address and the API were left alone. */
function useLanguageLeavingState(lang: Lang, seen: readonly URL[]) {
  const before = window.location.href;
  const asked = seen.length;
  useLanguageInTest(lang);
  expect(window.location.href).toBe(before);
  expect(seen).toHaveLength(asked);
}

function indicator(overrides: Partial<Indicator>): Indicator {
  return { ...renewalIndicator(), ...overrides };
}

// The preview's API without its workflow switch: the M2 pages as they were.
beforeEach(() => server.use(workflowOff()));

describe('the Preview home', () => {
  it.each([
    ['az', 'Saxlama iş sahəsinin önizləməsi', 'Məlumat mərkəzini aç', 'Portfeli aç'],
    [
      'ru',
      'Предпросмотр рабочего пространства удержания',
      'Открыть центр данных',
      'Открыть портфель',
    ],
  ] as const)('reads in %s', async (lang, title, hub, portfolio) => {
    const seen = serveAll();
    renderAt(<Root />, '/v2');
    await screen.findByRole('heading', { level: 1, name: 'Retention workspace preview' });
    useLanguageLeavingState(lang, seen);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title);
    expect(screen.getByRole('link', { name: hub })).toHaveAttribute('href', '/v2/data-hub');
    expect(screen.getByRole('link', { name: portfolio })).toHaveAttribute('href', '/v2/portfolio');
    expect(seen.filter((url) => url.pathname.startsWith('/api/v2'))).toEqual([]);
    expectNothingUntranslated();
    if (lang === 'ru') expect(englishWordsIn(shownText(), KEPT)).toEqual([]);
  });
});

describe('the portfolio', () => {
  it('reads in Azerbaijani, the chosen currency kept in the address', async () => {
    const seen = serveAll();
    renderAt(<Root />, '/v2/portfolio?currency=EUR');
    await screen.findByText('Monthly recurring revenue by currency');
    useLanguageLeavingState('az', seen);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Portfel');
    const levels = screen.getByRole('region', { name: 'Qayda səviyyəsinə görə hesablar' });
    // The switch still shows EUR: the summary's EUR counts, and EUR in the level links.
    expect(within(levels).getByRole('button', { name: 'EUR' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const rows = within(levels).getByRole('group', { name: 'Qayda səviyyəsinə görə hesablar' });
    expect(within(rows).getByText('Diqqət').closest('a')).toHaveAttribute(
      'href',
      '/v2/accounts?level=attention&currency=EUR',
    );
    expect(within(rows).getByText('33')).toBeInTheDocument();
    expect(screen.getByRole('note', { name: 'Bu məlumatlar haqqında' })).toHaveTextContent(
      '31 oktyabr 2026',
    );
    const eur = screen.getByRole('article', { name: 'EUR üzrə təkrarlanan gəlir' });
    expect(eur).toHaveTextContent('797.292,43 €');
    // An Azerbaijani noun after a number stays singular.
    expect(eur).toHaveTextContent('96 hesab');
    expectNothingUntranslated();
  });

  it('reads in Russian, with plurals on the API’s counts', async () => {
    const seen = serveAll();
    renderAt(<Root />, '/v2/portfolio');
    await screen.findByText('Monthly recurring revenue by currency');
    useLanguageLeavingState('ru', seen);

    expect(screen.getByRole('heading', { name: 'Кто оценивается' })).toBeInTheDocument();
    expect(screen.getByRole('note', { name: 'Об этих данных' })).toHaveTextContent(
      'Срез 31 октября 2026 г.',
    );
    const eur = screen.getByRole('article', { name: 'Регулярная выручка в EUR' });
    expect(eur).toHaveTextContent('797 292,43 €');
    expect(eur).toHaveTextContent('MRR «Внимание» · 33 аккаунта');
    expect(eur).toHaveTextContent('MRR «Наблюдение» · 16 аккаунтов');
    expect(eur).toHaveTextContent('MRR «Нет сигналов» · 31 аккаунт');
    // PO-4: each renewal window under its level's badge, in Russian.
    const [soon] = within(screen.getByRole('list', { name: 'Окна продления' })).getAllByRole(
      'listitem',
    );
    expect(soon).toHaveTextContent('Внимание50 аккаунтовдо продления 0–30 дней');
    // PO-7: a rule the API wrote in its known words is shown in Russian; its code stays.
    const rules = screen.getByRole('list', { name: 'Правила' });
    expect(rules).toHaveTextContent('Внимание, если статус аккаунта — past_due.');
    expect(within(rules).getByText('payment_past_due')).toHaveAttribute('translate', 'no');
    // An identifier inside the API's translated sentence stays marked as never translated.
    expect(within(rules).getByText('past_due')).toHaveAttribute('translate', 'no');
    expectNothingUntranslated();
    expect(englishWordsIn(shownText(), KEPT)).toEqual([]);
  });
});

describe('the account list', () => {
  it('reads in Russian: chips with the summary’s counts, signals by code, renewal days', async () => {
    const decline = indicator({
      code: 'sessions_decline',
      title: 'Fewer sessions',
      explanation: 'A sentence the page has never seen.',
      observed: '45.3',
      unit: 'percent',
    });
    const coverage = indicator({
      code: 'low_active_user_coverage',
      severity: 'watch',
      title: 'Low active-user coverage',
      explanation: 'Another sentence the page has never seen.',
      observed: '0.0',
      unit: 'percent',
    });
    const seen = serveAll();
    server.use(
      v2Answer(
        'get',
        ACCOUNTS,
        accountPage({
          total: 22,
          pages: 1,
          rows: [
            accountRow(),
            accountRow({
              account_id: 'DEMO-ACC-000404',
              account_name: 'Synthetic Copper Works #404',
              days_to_renewal: 21,
              renewal_date: '2026-11-21',
              assessment: {
                ...accountRow().assessment,
                indicators: [decline, renewalIndicator(), coverage],
              },
            }),
            pausedRow(),
          ],
        }),
      ),
    );
    renderAt(<Root />, '/v2/accounts?level=attention&sort=renewal_asc');
    await screen.findByRole('button', { name: 'Attention 184' });
    useLanguageLeavingState('ru', seen);

    // AC-1: the level chip keeps its state and the summary's own count.
    expect(screen.getByRole('button', { name: 'Внимание 184' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Пробный период 22' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('group', { name: 'Порядок' })).getByRole('button', {
        name: 'Ближайшее продление',
      }),
    ).toHaveAttribute('aria-pressed', 'true');
    // AC-4: the caption's count, in a Russian plural.
    expect(screen.getByText(/^Найдено: 22 аккаунта\./)).toBeInTheDocument();
    expect(screen.getByText('Страница 1 из 1 · 22 аккаунта')).toBeInTheDocument();

    const today = screen.getByRole('row', { name: /Synthetic Copper Works #188/ });
    expect(within(today).getByText('сегодня')).toBeInTheDocument();
    expect(within(today).getByText('31 окт. 2026 г.')).toBeInTheDocument();
    expect(within(today).getByText('2 890,38 €')).toBeInTheDocument();

    // AC-2: two chips, by code, then "+1" naming the rest; AC-3: "in N days" in Russian.
    const busy = screen.getByRole('row', { name: /Synthetic Copper Works #404/ });
    const chips = within(within(busy).getByRole('list', { name: 'Сигналы' })).getAllByRole(
      'listitem',
    );
    expect(chips).toHaveLength(3);
    expect(chips[0]).toHaveTextContent(/^Меньше сессий/);
    expect(chips[1]).toHaveTextContent(/^Приближается продление/);
    expect(chips[2]).toHaveTextContent(/^ещё \+1/);
    expect(chips[2]).toHaveAttribute(
      'data-tip',
      'Наблюдение · Низкий охват активными пользователями',
    );
    // An explanation the page does not know stays as the API sent it, marked English.
    expect(chips[0]?.getAttribute('data-tip')).toBe(
      'Внимание · A sentence the page has never seen.',
    );
    expect(within(busy).getByText('через 21 день')).toBeInTheDocument();

    const paused = screen.getByRole('row', { name: /Synthetic Pine Labs #7/ });
    expect(within(paused).getAllByText('Не оценено')).toHaveLength(2);
    // A generated account's name is data, never translated (LOCALIZATION §5).
    expect(within(paused).getByText('Synthetic Pine Labs #7')).toHaveAttribute('translate', 'no');

    expectNothingUntranslated();
    expect(
      englishWordsIn(shownText(), [...KEPT, 'sentence', 'the', 'page', 'has', 'never', 'seen']),
    ).toEqual([]);
  });

  it('reads in Azerbaijani, and the empty search names what was searched', async () => {
    const seen = serveAll();
    server.use(v2Answer('get', ACCOUNTS, accountPage({ total: 0, pages: 0, rows: [] })));
    renderAt(<Root />, '/v2/accounts?q=acme');
    await screen.findByText('No account matches');
    useLanguageLeavingState('az', seen);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Hesablar');
    expect(screen.getByRole('searchbox')).toHaveValue('acme');
    expect(screen.getAllByRole('button', { name: 'Filtrləri təmizlə' })).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Axtarışı təmizlə' })).toBeInTheDocument();
    expect(screen.getByText(/“acme”/)).toBeInTheDocument();
    expectNothingUntranslated();
  });
});

describe('an account', () => {
  it('reads in Russian: signals rebuilt from the response, dates and plurals', async () => {
    const seen = serveAll();
    renderAt(<Root />, '/v2/account?id=DEMO-ACC-000188&metric=key_actions_30d');
    await screen.findByRole('heading', { level: 1, name: 'Synthetic Copper Works #188' });
    useLanguageLeavingState('ru', seen);
    expect(screen.getByRole('heading', { level: 1 })).toHaveAttribute('translate', 'no');
    const crumbs = screen.getByRole('navigation', { name: 'Навигационная цепочка' });
    expect(within(crumbs).getByText('Synthetic Copper Works #188')).toHaveAttribute(
      'translate',
      'no',
    );

    expect(screen.getByRole('heading', { name: 'Почему этот уровень' })).toBeInTheDocument();
    // AD-4: the MRR in the header, labelled with its currency code.
    expect(screen.getByText('MRR · EUR')).toBeInTheDocument();
    // AD-2/AD-8: the title by code, the explanation rebuilt with the API's date, one full stop.
    const signals = screen.getByRole('list', { name: 'Сигналы' });
    expect(signals).toHaveTextContent('Приближается продление');
    expect(
      within(signals).getByText('Следующее продление — сегодня, 31 октября 2026 г.'),
    ).toBeInTheDocument();
    // AD-7: the observed value with its unit, as the API's exact text.
    expect(within(signals).getByText('0 дней')).toBeInTheDocument();
    // AD-3: no threshold track; the rule says the thresholds, in Russian when known.
    expect(signals).toHaveTextContent(
      'Правило: Внимание, если до продления 0–30 дней; наблюдение — 31–60 дней.',
    );
    expect(screen.getByText('Куда смотреть в первую очередь.').parentElement).toHaveTextContent(
      'Внимание: Подготовьтесь к продлению 31 октября 2026 г.',
    );
    // AD-5: the history's count in a Russian plural; the metric kept from the address.
    expect(
      screen.getByText('2 среза, у каждого — уровень, который правила присвоили тогда.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ключевые действия' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const history = screen.getByRole('table', { name: 'Таблица истории срезов' });
    expect(within(history).getAllByRole('row')[1]).toHaveTextContent('1 сент. 2026 г.');
    expect(within(history).getAllByRole('row')[1]).toHaveTextContent('5 255');

    expectNothingUntranslated();
    expect(englishWordsIn(shownText(), KEPT)).toEqual([]);
  });

  it('reads a not-assessed account in Azerbaijani, its reason by status', async () => {
    const base = accountDetail();
    const detail: AccountDetail = {
      ...base,
      subscription: { ...base.subscription, status: 'paused' },
      assessment: {
        ...base.assessment,
        eligibility: 'not_assessed',
        level: null,
        indicators: [],
        rules_not_applied: [],
        not_assessed_reason:
          'Paused: the account has no active paid subscription, so these retention rules do not apply.',
      },
      next_step_context: 'No review indicated by these rules: the account is paused.',
    };
    const seen = serveAll(detail);
    renderAt(<Root />, '/v2/account?id=DEMO-ACC-000188');
    await screen.findByRole('heading', { level: 1, name: 'Synthetic Copper Works #188' });
    useLanguageLeavingState('az', seen);

    expect(screen.getByText('Qiymətləndirilməyib.').parentElement).toHaveTextContent(
      'Dayandırılıb: hesabın aktiv ödənişli abunəsi yoxdur, ona görə də bu saxlama qaydaları tətbiq olunmur.',
    );
    expect(screen.getByText('İlk növbədə hara baxmalı.').parentElement).toHaveTextContent(
      'Bu qaydalara görə yoxlama tələb olunmur: hesab dayandırılıb.',
    );
    expectNothingUntranslated();
  });
});
