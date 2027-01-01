/**
 * What the Portfolio page (V2.5) works out from the summary: places and orders for drawing,
 * and one share. Every figure it writes is the API's own; an amount is only ever set against
 * another amount of the same currency.
 */
import type { CurrencySummary, PortfolioSummary } from '../../api';
import { cents, cutPercent } from '../../percent';

/** The levels in the order they are drawn and listed. */
export const LEVELS = ['attention', 'watch', 'no_signals'] as const;
export type LevelKey = (typeof LEVELS)[number];
export type LevelCounts = PortfolioSummary['levels'];

/** 85 dots in a row, and as many rows as all of them need. */
export const COLUMNS = 85;
/** The side of one dot's square, in the drawing's own units. */
export const STEP = 11;

/** The most dots drawn: with more accounts, one dot stands for several of them. */
const MOST_DOTS = 1100;

/** How many accounts one dot stands for: 1, 2, 5, 10, 20, ... */
export function perDot(accounts: number): number {
  for (let ten = 1; ; ten *= 10) {
    const fits = [1, 2, 5].find((n) => accounts <= n * ten * MOST_DOTS);
    if (fits !== undefined) return fits * ten;
  }
}

/** The dots of each level. A level that has an account has a dot. */
export function dotsOf(counts: LevelCounts, per: number): LevelCounts {
  const dot = (n: number) => (n === 0 ? 0 : Math.max(1, Math.round(n / per)));
  return {
    attention: dot(counts.attention),
    watch: dot(counts.watch),
    no_signals: dot(counts.no_signals),
  };
}

export function rowsFor(accounts: number): number {
  return Math.max(1, Math.ceil(accounts / COLUMNS));
}

/** The dots of each level, column by column: a line of no length, its cap round. */
export function dots(counts: LevelCounts, rows: number): Record<LevelKey, string> {
  const line = (from: number, many: number) =>
    Array.from({ length: many }, (_, i) => {
      const [column, row] = [Math.floor((from + i) / rows), (from + i) % rows];
      return `M${String((column + 0.5) * STEP)} ${String((row + 0.5) * STEP)}h0`;
    }).join('');
  const { attention, watch, no_signals } = counts;
  return {
    attention: line(0, attention),
    watch: line(attention, watch),
    no_signals: line(attention + watch, no_signals),
  };
}

/**
 * One currency's exposed MRR as a share of its own active MRR, or nothing where nothing is
 * active. It takes one currency's summary, so two currencies cannot meet in it.
 */
export function exposedShare({ exposed_mrr, active_mrr }: CurrencySummary): string | null {
  const active = cents(active_mrr);
  return active > 0 ? cutPercent(cents(exposed_mrr), active) : null;
}

export interface Rule {
  code: PortfolioSummary['methodology']['rules'][number]['code'];
  /** The API's text. */
  text: string;
  /** How many accounts it marks: nothing when the API does not say, never a zero in its place. */
  accounts: number | undefined;
}

/** The rules, the one that marks most first; those without a count stay last, in the API's order. */
export function rankedRules({ methodology, rule_counts }: PortfolioSummary): Rule[] {
  const counts = new Map(rule_counts?.map(({ code, accounts }) => [code, accounts]));
  return methodology.rules
    .map(({ code, rule }) => ({ code, text: rule, accounts: counts.get(code) }))
    .sort((a, b) => (b.accounts ?? -1) - (a.accounts ?? -1));
}

/** How long a bar is beside the longest of its group, as an SVG length. */
export function barWidth(value: number, longest: number): string {
  return `${String(longest > 0 ? (value / longest) * 100 : 0)}%`;
}
