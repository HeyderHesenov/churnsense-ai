/**
 * The explainability page's two tabs and the address they share. ``?tab=``
 * names the tab (the global attributions when absent); ``?f=`` and ``?id=``
 * keep their meaning on both. One schema, so a tab change is one history
 * entry and Back steps through tabs, attributes and customers alike.
 */
import { pageTabs, type PageTabsDef } from '../../components/ui/PageTabs';
import { EXPLAIN_PARAMS } from './explain';

export const EXPLAIN_TABS = pageTabs([
  {
    value: 'global',
    label: 'Attributions',
    hint: 'Every attribute, every customer',
  },
  {
    value: 'rankings',
    label: 'Two rankings',
    hint: 'Alone versus inside the model',
  },
]);

/** The tabs in the reader's language: the values (the address) stay as they are. */
export function localTabs<T extends string>(
  def: PageTabsDef<T>,
  t: (source: string) => string,
): PageTabsDef<T> {
  return {
    ...def,
    tabs: def.tabs.map((tab) => ({ ...tab, label: t(tab.label), hint: t(tab.hint) })),
  };
}

export type ExplainTab = (typeof EXPLAIN_TABS.tabs)[number]['value'];

export const EXPLAIN_PAGE_PARAMS = { ...EXPLAIN_TABS.schema, ...EXPLAIN_PARAMS };
