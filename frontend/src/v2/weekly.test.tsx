/**
 * The generated history of V2.5, release 2, as the pages say it: use counted as an average
 * week, trials that ended, accounts that pay monthly, and one dot for several accounts.
 */
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RELEASES_SWITCH } from '../app/releaseList';
import type { Indicator } from './api';
import { dotsOf, perDot } from './pages/portfolio/figures';
import { accountDetail } from './test/v2Api';

const WEEKLY = { active_users: '6.50', sessions: '1284.25', key_actions: null };

async function at(releases: string) {
  vi.resetModules();
  vi.stubEnv(RELEASES_SWITCH, releases);
  const [usage, signals, messages, lang] = await Promise.all([
    import('./usage'),
    import('./pages/workbench/signals'),
    import('./messages'),
    import('../i18n/lang'),
  ]);
  return { ...usage, ...signals, ...messages, ...lang };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

const snapshot = () => ({ ...accountDetail().latest, active_users: 12, sessions_30d: 1300 });
const fell: Indicator = {
  code: 'sessions_decline',
  severity: 'attention',
  observed: '48.0',
  observed_on: '2026-10-25',
  rule: 'irrelevant',
  explanation:
    'Average weekly sessions fell from 1,284.25 to 6.50 (48.0% lower) against the 4 weeks to 2026-09-27.',
  evidence: [
    { field: 'weekly_sessions', value: '1284.25', as_of_date: '2026-09-27', as_of: '2026-09-27' },
    { field: 'weekly_sessions', value: '6.50', as_of_date: '2026-10-25', as_of: '2026-10-25' },
  ],
} as unknown as Indicator;

describe('use', () => {
  it('is the count of 30 days, or the average week where the snapshot has one', async () => {
    const open = await at('1,2');
    expect(open.used(snapshot(), 'sessions_30d')).toEqual({ size: 1300, text: '1,300' });
    const weekly = { ...snapshot(), weekly: WEEKLY };
    expect(open.used(weekly, 'sessions_30d')).toEqual({ size: 128425, text: '1,284.25' });
    expect(open.used(weekly, 'active_users')).toEqual({ size: 650, text: '6.50' });
    expect(open.used(weekly, 'key_actions_30d')).toBeNull();
    expect(open.metricName('sessions_30d', weekly)).toBe('Sessions a week');
    expect(open.metricName('sessions_30d', snapshot())).toBe('Sessions, 30 days');
  });

  it('is not read as weeks by a build that does not open release 2', async () => {
    const closed = await at('1');
    expect(closed.isWeekly({ ...snapshot(), weekly: WEEKLY })).toBe(false);
  });
});

describe('a fall of the weekly average', () => {
  it('is said in the three languages with the words of weeks', async () => {
    const open = await at('1,2');
    const said = (lang: 'en' | 'az' | 'ru') => {
      open.setLanguage(lang);
      return JSON.stringify(open.explanation(fell));
    };
    expect(said('en')).toContain('against the 4 weeks to September 27, 2026');
    expect(said('az')).toContain('Orta həftəlik sessiyalar');
    expect(said('ru')).toContain('Среднее число сессий в неделю');
    open.setLanguage('en');
  });
});

describe('the words of the generated history', () => {
  it('are in a dictionary only with release 2', async () => {
    for (const [releases, held] of [
      ['', false],
      ['1', false],
      ['1,2', true],
    ] as const) {
      const { V2_SHARED, V2_SERVER } = await at(releases);
      expect('Pays monthly' in V2_SHARED, releases).toBe(held);
      const rules = Object.keys(V2_SERVER).filter((said) => said.includes('4 weeks'));
      expect(rules.length > 0, releases).toBe(held);
    }
  });

  it('never speak of 30 days', async () => {
    const { WEEKLY: words, WEEKLY_SERVER } = await import('./weekly');
    const text = JSON.stringify([words, WEEKLY_SERVER]);
    expect(text).not.toMatch(/30[- ]day|30 gün|30 дн/);
  });
});

describe('a dot', () => {
  it('stands for one account until there are too many, then for a round number', () => {
    expect([0, 395, 1100, 1101, 2200, 2201, 5501, 10_097, 11_001].map(perDot)).toEqual([
      1, 1, 1, 2, 2, 5, 10, 10, 20,
    ]);
    for (const accounts of [1101, 3000, 10_097, 250_000]) {
      expect(accounts / perDot(accounts)).toBeLessThanOrEqual(1100);
      expect(accounts / perDot(accounts)).toBeGreaterThan(300);
    }
  });

  it('never leaves out a level that has an account', () => {
    expect(dotsOf({ attention: 2564, watch: 3, no_signals: 0 }, 10)).toEqual({
      attention: 256,
      watch: 1,
      no_signals: 0,
    });
  });
});

describe('the name of the rules', () => {
  it('is that of the weekly rules, and stays as the API writes it in every language', async () => {
    const said = (name: string) =>
      `Assessed by transparent rules (${name}), not by a model: there is no probability. The thresholds are initial operational heuristics, not validated against real churn outcomes, and a signal identifies no cause of churn.`;
    for (const [releases, name] of [
      ['1', 'workbench_rules.v1'],
      ['1,2', 'workbench_rules.v1-weekly'],
    ] as const) {
      await at(releases);
      const { ApiText } = await import('./parts');
      const { setLanguage } = await import('../i18n/lang');
      for (const lang of ['az', 'ru'] as const) {
        setLanguage(lang);
        const { container, unmount } = render(<ApiText text={said(name)} />);
        expect(container.querySelector('[lang="en"]'), `${releases} ${lang}`).toBeNull();
        expect(container.querySelector('[translate="no"]')?.textContent).toBe(name);
        unmount();
      }
      setLanguage('en');
    }
  });
});
