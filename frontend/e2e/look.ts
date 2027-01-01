/**
 * The V2.5 look (LOOK.md of the design), read from the page as the browser drew it: its type
 * sizes, its colours, controls at least 40 px high, fields in 16 px on a phone, nothing wider
 * than the window, and axe's rules. Shared by the specs that open pages of an open release.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, finished } from './fixtures';
import { overflow } from './languages';

const SIZES = ['12px', '14px', '16px', '20px', '32px', '56px'];

/** Grounds, lines, text, and the colours that mean something; the last row is the wordmark's ring and the veil behind an open menu. */
const COLOURS = [
  ...['#0a0d12', '#0f141b', '#151c25', '#1d3038', '#141c25', '#10161e', '#212c38'],
  ...['#1a222c', '#26303b', '#3a4654'],
  ...['#eef2f6', '#a9b4c0', '#8e99a6', '#c4eef6', '#04141a'],
  ...['#1c9fb7', '#38bcd4', '#7fd3e3', '#9fe6f2', '#f0b45c', '#7fcf98', '#f08a7b'],
  ...['#3a4552', '#05080c/0.62'],
  // The outlines and the grounds of a task's status (RulesActions).
  ...['#56667b', '#66768a', '#334050', '#c3ccd6', '#56667b/0.24'],
];

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** What of the drawn page is outside the look: one line for each kind, with an example. */
function strays(page: Page, sizes: string[], colours: string[]): Promise<string[]> {
  return page.evaluate(
    ({ sizes, colours }) => {
      const hex = (value: string) => {
        const [r = 0, g = 0, b = 0, a = 1] = (value.match(/[\d.]+/g) ?? []).map(Number);
        const text = [r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');
        return a === 0 ? null : a < 1 ? `#${text}/${String(a)}` : `#${text}`;
      };
      const found = new Map<string, string>();
      const name = (el: Element) =>
        `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''} "${el.textContent.trim().slice(0, 30)}"`;
      const note = (kind: string, el: Element) => {
        if (!found.has(kind)) found.set(kind, name(el));
      };
      for (const el of Array.from(document.querySelectorAll('[data-look] *'))) {
        const box = el.getBoundingClientRect();
        if (box.width <= 1 || box.height <= 1 || !el.checkVisibility()) continue;
        const style = getComputedStyle(el);
        const writes = Array.from(el.childNodes).some(
          (node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '',
        );
        const painted: [string, string][] = [['ground', style.backgroundColor]];
        if (writes) {
          if (!sizes.includes(style.fontSize)) note(`size ${style.fontSize}`, el);
          painted.push(['text', style.color]);
        }
        for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) {
          if (parseFloat(style[`border${side}Width`]) > 0) {
            painted.push(['line', style[`border${side}Color`]]);
          }
        }
        for (const [what, value] of painted) {
          const colour = hex(value);
          if (colour !== null && !colours.includes(colour)) note(`${what} ${colour}`, el);
        }
        // A control by itself; a link or a button inside a sentence or a cell is text.
        if (
          el.matches(
            'button, select, input:not([type="file"]), nav a[class], a[class*="button"]',
          ) &&
          style.display !== 'inline' &&
          box.height < 40
        ) {
          note(`control ${String(Math.round(box.height))}px high`, el);
        }
        // An iPhone enlarges the page when a field with smaller words is touched, and leaves it so.
        if (
          window.innerWidth <= 860 &&
          el.matches(
            'textarea, select, input:not([type="file"], [type="checkbox"], [type="radio"])',
          ) &&
          parseFloat(style.fontSize) < 16
        ) {
          note(`field ${style.fontSize} on a phone`, el);
        }
      }
      return Array.from(found, ([kind, example]) => `${kind}: ${example}`);
    },
    { sizes, colours },
  );
}

/** The page, once it is finished, wears the look's values only, fits its window and passes axe. */
export async function wearsTheLook(page: Page, where: string): Promise<void> {
  await finished(page);
  await wearsItNow(page, where);
}

/** The same of a page as it stands, while an answer it waits for is held back. */
export async function wearsItNow(page: Page, where: string): Promise<void> {
  expect.soft(await strays(page, SIZES, COLOURS), where).toEqual([]);
  expect.soft(await overflow(page), `${where}: wider than the window`).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page })
    .options({ rules: { 'label-content-name-mismatch': { enabled: true } } })
    .withTags(TAGS)
    .analyze();
  const findings = violations.flatMap((v) =>
    v.nodes.map((node) => `${v.id}: ${node.target.join(' ')}`),
  );
  expect.soft(findings, where).toEqual([]);
}
