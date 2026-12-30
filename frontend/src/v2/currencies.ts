/** The order of currencies on every page of V2.5: Portfolio's, wherever they are listed. */

/** The currencies with the most accounts first, then by code: an order no amount decides. */
export function mostAccountsFirst<T extends { currency: string }>(
  items: readonly T[],
  accounts: (item: T) => number,
): T[] {
  return [...items].sort((a, b) => accounts(b) - accounts(a) || (a.currency < b.currency ? -1 : 1));
}

/** Those of the portfolio's summary. */
export const byAccounts = <T extends { currency: string; accounts: number }>(
  currencies: readonly T[],
): T[] => mostAccountsFirst(currencies, (c) => c.accounts);
