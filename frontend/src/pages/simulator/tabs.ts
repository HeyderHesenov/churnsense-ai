/**
 * The simulator's three tabs, and the address they share with the
 * assumptions and the cut. ``?tab=`` names the tab (Simulate when absent); a
 * tab change is one history entry, so Back returns to the tab before, with
 * the assumptions and the cut as they were. Labels and hints are English
 * source: the page draws them through ``t`` (``localTabs``).
 */
import { pageTabs } from '../../components/ui/PageTabs';
import { t } from './messages';
import { SIMULATOR_PARAMS } from './simulator';

export const SIMULATOR_TABS = pageTabs([
  { value: 'simulate', label: 'Simulate', hint: 'Set assumptions, read the result' },
  { value: 'compare', label: 'Compare scenarios', hint: 'Pin and compare' },
  { value: 'method', label: 'Method', hint: 'Why this cut-off' },
]);

export type SimulatorTab = (typeof SIMULATOR_TABS.tabs)[number]['value'];

export const SIMULATOR_PAGE_PARAMS = { ...SIMULATOR_TABS.schema, ...SIMULATOR_PARAMS };

/** The tabs in the reader's language: the same schema, only the words drawn through ``t``. */
export function localTabs(): typeof SIMULATOR_TABS {
  return {
    ...SIMULATOR_TABS,
    tabs: SIMULATOR_TABS.tabs.map((tab) => ({ ...tab, label: t(tab.label), hint: t(tab.hint) })),
  };
}
