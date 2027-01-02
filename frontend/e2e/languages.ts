/**
 * The interface languages, as a reader meets them: chosen in the header's
 * selector or the menu, remembered for the next visit, and leaving the page, its address
 * and its figures where they were. Shared by ``i18n.spec.ts`` (the dashboard)
 * and ``v2-i18n.spec.ts`` (the V2 Prototype).
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

export const LANGS = ['en', 'az', 'ru'] as const;
export type Lang = (typeof LANGS)[number];
export const NAMES: Record<Lang, string> = { en: 'English', az: 'Azərbaycan', ru: 'Русский' };

/** Where the choice is kept (src/lib/preferences.ts). */
const KEY = 'churnsense:language';

/** Start every document of ``page`` in ``lang``, as a returning reader would. */
export async function rememberLanguage(page: Page, lang: Lang): Promise<void> {
  await page.addInitScript(
    ([key, value]) => {
      // A test arranges what a past visit saved; the app itself reads it through lib/preferences.
      // eslint-disable-next-line no-restricted-properties
      window.localStorage.setItem(key, value);
    },
    [KEY, lang] as const,
  );
}

/**
 * Choose ``lang`` where the page offers it: in the header's list, or, on a page of an open V2.5
 * release, at the foot of the menu, which a phone opens first.
 */
export async function chooseLanguage(page: Page, lang: Lang): Promise<void> {
  const list = page.locator('[aria-haspopup="listbox"]');
  const press = page.locator(`#navigation button[lang="${lang}"]`);
  await list.or(press).first().waitFor({ state: 'attached' });
  if ((await list.count()) > 0) {
    await list.first().click();
    await page.getByRole('option', { name: NAMES[lang] }).click();
    return;
  }
  const open = page.locator('header [aria-controls="navigation"]');
  const phone = await open.isVisible();
  if (phone) await open.click();
  await press.click();
  if (phone) await page.keyboard.press('Escape');
}

/**
 * Words the Russian interface may show in Latin letters: product and data
 * names, codes, units and identifiers (the same list as src/i18n/catalog.test.ts).
 */
const KEPT = new Set(
  (
    'ChurnSense AI ID IDs CSV MRR API ECE SHAP PR AUC ROC DSL URL JSON DEMO ACC IBM Telco README ' +
    'V1 V2 UTF KB MB USD EUR GBP AZN RUB ISO SaaS Fiber optic F1 pp max min Geist en az ru ' +
    'EN AZ RU English Azərbaycan TV PDF ok Predictor seed Lift SQLite'
  ).split(' '),
);

/** A file's own name (accounts.csv) is never translated. */
const FILE_NAME = /\b[a-z_]+\.csv\b/g;

/**
 * Latin words in the visible text of the page's main region, outside anything
 * marked as English (``lang="en"``: what the API wrote), as never translated
 * (``translate="no"``: field names, IDs, codes - LOCALIZATION §5) or shown as code.
 */
export async function latinWords(page: Page): Promise<string[]> {
  const text = await page.locator('main').evaluate((main) => {
    const copy = main.cloneNode(true) as HTMLElement;
    copy
      .querySelectorAll(
        '[lang="en"], [translate="no"], code, kbd, pre, script, style, [aria-hidden="true"], .sr-only',
      )
      .forEach((node) => node.remove());
    return copy.innerText;
  });
  const words = text.replace(FILE_NAME, '').match(/[A-Za-z][A-Za-z'’]{2,}/g) ?? [];
  return [
    ...new Set(
      words.filter(
        (word) =>
          !KEPT.has(word) &&
          !/^[A-Z0-9]+$/.test(word) && // a code: DEMO, ACC, MRR
          !/[a-z][A-Z]/.test(word), // an identifier: MonthlyCharges, customerID
      ),
    ),
  ];
}

/** Common English words that never belong in Azerbaijani text. */
const ENGLISH =
  /\b(the|and|with|which|this|from|customers?|accounts?|shown|score[sd]?|churned)\b/gi;

export async function englishInAzerbaijani(page: Page): Promise<string[]> {
  const text = await page.locator('main').evaluate((main) => {
    const copy = main.cloneNode(true) as HTMLElement;
    copy
      .querySelectorAll('[lang="en"], [translate="no"], code, kbd, pre')
      .forEach((node) => node.remove());
    // Out of the document a clone's parts have no space between them: "ticarət" and "Heç" would
    // read as one word with an English "the" in it, and an English one glued to its neighbour
    // would be missed.
    const words: string[] = [];
    const parts = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
    while (parts.nextNode()) words.push(parts.currentNode.textContent ?? '');
    return words.join('\n');
  });
  return [...new Set(text.replace(FILE_NAME, '').match(ENGLISH) ?? [])];
}

/**
 * How far the page reaches past the window's right edge (0 when nothing does).
 * The page clips sideways overflow (``overflow-x: clip`` on html and body,
 * styles/base.css), so the document's width alone never shows it: every
 * visible element is measured too, except inside a box that scrolls or clips
 * sideways on purpose (a chart, a chip row, a tab strip). What a closed part holds
 * is measured too, but not in Firefox: it answers there with the box of the last time
 * it was laid out, in a wider window say.
 */
export function overflow(page: Page): Promise<number> {
  const stale = page.context().browser()?.browserType().name() === 'firefox';
  return page.evaluate((shownOnly) => {
    const edge = document.documentElement.clientWidth;
    const insideScroller = (node: Element) => {
      for (let up = node.parentElement; up && up !== document.body; up = up.parentElement) {
        if (getComputedStyle(up).overflowX !== 'visible') return true;
      }
      return false;
    };
    let worst = document.documentElement.scrollWidth - edge;
    document.body.querySelectorAll('*').forEach((node) => {
      const box = node.getBoundingClientRect();
      if (box.width === 0 || box.height === 0 || box.right <= edge) return;
      if (getComputedStyle(node).visibility === 'hidden' || insideScroller(node)) return;
      if (shownOnly && !node.checkVisibility()) return;
      worst = Math.max(worst, box.right - edge);
    });
    return Math.round(worst);
  }, stale);
}

/**
 * Every visible box that scrolls or cuts sideways inside the page (a table frame, a
 * chip row, a form field whose text runs past it), as ``"<tag>.<class> +<px>"``. The
 * window's own overflow is ``overflow`` above; this is what it leaves out on purpose.
 */
export function sidewaysInside(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    const shown = (node: Element) => {
      for (let up: Element | null = node; up; up = up.parentElement) {
        const style = getComputedStyle(up);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        if (style.clipPath.includes('inset(50%')) return false; // visually hidden on purpose
      }
      return true;
    };
    document.querySelectorAll('main *').forEach((node) => {
      const over = node.scrollWidth - node.clientWidth;
      if (over <= 1 || node.clientWidth <= 2 || !shown(node)) return;
      const style = getComputedStyle(node);
      const field = node instanceof HTMLInputElement && node.type !== 'hidden';
      if (!field && style.overflowX === 'visible') return;
      if (style.textOverflow === 'ellipsis') return; // a shortened label with its full text
      found.push(
        `${node.tagName.toLowerCase()}.${(node.getAttribute('class') ?? '').split(' ')[0] ?? ''} +${String(over)}`,
      );
    });
    return found;
  });
}

/**
 * The rows' own headers set in capitals (none expected): a row's header (an
 * account, a date, a column of the file) is shown as written, not like the
 * column headers above it.
 */
export function cappedRowHeaders(page: Page): Promise<string[]> {
  return page
    .locator('main tbody th')
    .evaluateAll((cells) =>
      cells
        .filter((cell) => getComputedStyle(cell).textTransform !== 'none')
        .map((cell) => cell.textContent),
    );
}

/** The sidebar's width: 264px in every language (LOCALIZATION §2, DESIGN_PROMPT §3.1). */
export function sidebarWidth(page: Page): Promise<number> {
  return page
    .locator('aside#navigation')
    .evaluate((side) => Math.round(side.getBoundingClientRect().width));
}

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

export async function axe(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return violations.flatMap((v) =>
    v.nodes.map((node) => `${v.id} (${v.impact ?? 'n/a'}): ${node.target.join(' ')}`),
  );
}

/**
 * Whether a Geist face covering ``codePoint`` (say "U+0400") has been fetched and applied.
 * The ranges are compared as numbers: the browser writes them its own way ("U+400-45F").
 */
export function fontLoaded(page: Page, codePoint: string): Promise<boolean> {
  return page.evaluate(async (wanted) => {
    await document.fonts.ready;
    const point = parseInt(wanted.replace(/^U\+/i, ''), 16);
    const covers = (ranges: string) =>
      ranges.split(',').some((range) => {
        const [from = '', to = from] = range.trim().replace(/^U\+/i, '').split('-');
        return parseInt(from, 16) <= point && point <= parseInt(to, 16);
      });
    let found = false;
    document.fonts.forEach((face) => {
      if (face.family.includes('Geist') && face.status === 'loaded' && covers(face.unicodeRange))
        found = true;
    });
    return found;
  }, codePoint);
}
