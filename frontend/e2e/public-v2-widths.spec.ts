/**
 * Every page of the public V2 demo, in every language, from a phone to a desktop: nothing stands
 * past the window, past the card it is in, or past a box that would scroll or cut it, and no word
 * runs out of its column or goes on in the next line without a hyphen. The pages
 * are those of ``src/v2/routes.ts`` and their parts are the tabs they show, so a new page or a new
 * tab is looked at without a word here. What a page is like while it loads or has failed is the
 * matter of its own tests.
 */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { parseReleases, RELEASES_SWITCH } from '../src/app/releaseList';
import { HISTORY, ONE_FILE } from './demoDay';
import { expect, press, settled, test } from './fixtures';
import { LANGS, rememberLanguage } from './languages';
import { ask, type Schemas } from './publicV2';

// Closed, the addresses show the pages these replace.
test.skip(!HISTORY, 'releases 1 and 2 are closed in this build');
// Late answers change when a page is ready, not how wide it is.
test.skip(Boolean(process.env['E2E_DELAY_SEED']), 'the widths are looked at without the delays');
// Every test has its own visitor.
test.describe.configure({ mode: 'parallel' });

const OPEN = parseReleases(process.env[RELEASES_SWITCH]);
const FROM = 320;
const TO = 1440;
/** Well within the narrowest range anything was found in: 861 to 879 px. */
const STEP = 8;

/** The addresses this build has, read where the app keeps them: a part of a closed release has none. */
function addresses(): string[] {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- one fixed path of this repository
  const source = readFileSync(new URL('../src/v2/routes.ts', import.meta.url), 'utf8');
  const routes = source.split(/^ +path: '/m).slice(1);
  expect(routes).toHaveLength(source.match(/^ +page: lazy/gm)?.length ?? 0);
  return routes.flatMap((route) => {
    const path = /^[^']+/.exec(route)?.[0];
    if (!path) throw new Error(`no address in: ${route.slice(0, 60)}`);
    const release = /^ +release: (\d)/m.exec(route)?.[1];
    return release && ![...OPEN].map(String).includes(release) ? [] : [path];
  });
}

/** What an address needs to show something: an account, a task. */
async function complete(page: Page, path: string): Promise<string[]> {
  if (path === '/v2/account') {
    const first = async (query: string) => {
      const list = await ask<Schemas['AccountPage']>(
        page,
        `/api/v2/accounts?page_size=100&${query}`,
      );
      return list.rows[0]?.account_id ?? '';
    };
    const ids = [await first('level=attention'), await first('level=not_assessed')];
    expect(ids).not.toContain('');
    return ids.map((id) => `${path}?id=${id}`);
  }
  if (path === '/v2/actions/task') {
    await page.goto('/v2/actions');
    await settled(page);
    const task = await page.locator(`main a[href*="${path}"]`).first().getAttribute('href');
    expect(task).toContain(path);
    return [task ?? ''];
  }
  return path === '/v2/data-hub' ? [path, ONE_FILE] : [path];
}

interface Past {
  /** What kind of thing it is and what is wrong: the cells of one column are told as one. */
  kind: string;
  words: string;
  by: number;
}

/** What stands past its place now, in one walk from the page's first element to its last. */
const past = (page: Page): Promise<Past[]> =>
  page.evaluate(() => {
    const main = document.querySelector('main');
    if (!main) throw new Error('the page has no main');
    const window_ = document.documentElement.clientWidth;
    /** What an element passes on to those in it: where its card ends, and whether it is cut. */
    interface Place {
      card: number;
      cut: boolean;
      told: boolean;
    }
    const places = new Map<Element, Place>([[main, { card: Infinity, cut: false, told: false }]]);
    const found: { kind: string; words: string; by: number }[] = [];
    const named = (el: Element) => {
      const name = (el.getAttribute('class') ?? '').split(' ')[0] ?? '';
      return `${el.tagName.toLowerCase()}${name && `.${name}`}`;
    };
    const range = document.createRange();
    /**
     * The words written in an element itself: a word may not stand past the box its lines are
     * broken in, and may go on in the next line only after a hyphen, one of its own or a soft
     * one, so what is between two of them has to stand in one line.
     */
    const words = (el: HTMLElement, style: CSSStyleDeclaration) => {
      const breaks =
        style.overflowWrap !== 'normal' ||
        !['normal', 'keep-all', 'auto-phrase'].includes(style.wordBreak) ||
        style.lineBreak === 'anywhere';
      for (const node of Array.from(el.childNodes)) {
        if (!(node instanceof Text) || !node.data.trim()) continue;
        range.selectNodeContents(node);
        let lines: Element = el;
        while (getComputedStyle(lines).display.startsWith('inline') && lines.parentElement)
          lines = lines.parentElement;
        const by = range.getBoundingClientRect().right - lines.getBoundingClientRect().right;
        if (by > 1 && style.textOverflow !== 'ellipsis')
          found.push({
            kind: `${named(el)} has a word past its column`,
            words: node.data.trim().slice(0, 40),
            by: Math.round(by),
          });
        if (!breaks || range.getClientRects().length < 2) continue;
        // Between spaces, hyphens of every kind and slashes: there a line may end.
        for (const word of node.data.matchAll(/[^\s\u00AD\-‐–—/]+/gu)) {
          range.setStart(node, word.index);
          range.setEnd(node, word.index + word[0].length);
          const tops = Array.from(range.getClientRects(), ({ top }) => top);
          if (Math.max(...tops) - Math.min(...tops) > 2)
            found.push({ kind: `${named(el)} breaks a word`, words: word[0], by: 0 });
        }
      }
    };
    for (const el of Array.from(main.querySelectorAll<HTMLElement>('*'))) {
      const at = el.parentElement && places.get(el.parentElement);
      // In something a reader does not see, or in a drawing, which its own box stands for.
      if (!at) continue;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.clipPath.includes('inset(50%')) continue;
      const box = el.getBoundingClientRect();
      const drawn =
        style.backgroundColor !== 'rgba(0, 0, 0, 0)' ||
        (parseFloat(style.borderLeftWidth) > 0 && parseFloat(style.borderRightWidth) > 0);
      const holds = style.overflowX !== 'visible';
      const fault = (): [string, number] | null => {
        if (box.width <= 2 && !el.textContent.trim()) return null;
        // What a box cuts is that box's own fault, and what its parent told is the parent's.
        if (!at.cut && !at.told) {
          if (box.right > window_ + 1) return ['is past the window', box.right - window_];
          if (box.right > at.card + 1) return ['is past its card', box.right - at.card];
        }
        const over = el.scrollWidth - el.clientWidth;
        return holds && over > 1 && style.textOverflow !== 'ellipsis'
          ? ['does not hold what is in it', over]
          : null;
      };
      const wrong = fault();
      const seen = wrong && el.checkVisibility({ visibilityProperty: true });
      if (seen) {
        found.push({
          kind: `${named(el)} ${wrong[0]}`,
          words: (el.getAttribute('aria-label') ?? el.textContent).trim().slice(0, 40),
          by: Math.round(wrong[1]),
        });
      }
      // What a box cuts or an ancestor told is not told again word by word.
      if (
        !seen &&
        !at.told &&
        !at.cut &&
        !el.closest('svg') &&
        el.checkVisibility({ visibilityProperty: true })
      )
        words(el, style);
      if (!el.closest('svg'))
        places.set(el, {
          card: drawn ? box.right : at.card,
          cut: at.cut || holds,
          told: at.told || Boolean(seen),
        });
    }
    return found;
  });

/** Every width at which something is past its place, told once for each kind of thing. */
async function sweep(page: Page, where: string): Promise<string[]> {
  const seen = new Map<string, { from: number; to: number; most: number; words: Set<string> }>();
  for (let width = FROM; width <= TO; width += STEP) {
    await page.setViewportSize({ width, height: 900 });
    if ((await past(page)).length === 0) continue;
    // A part that answers to the window's width from its own code does so a moment later.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    for (const { kind, words, by } of await past(page)) {
      const one = seen.get(kind) ?? { from: width, to: width, most: by, words: new Set() };
      seen.set(kind, one);
      one.to = width;
      one.most = Math.max(one.most, by);
      one.words.add(words);
    }
  }
  return [...seen].map(([kind, { from, to, most, words }]) => {
    const told = [...words].slice(0, 8).join('", "');
    const more = words.size > 8 ? ` and ${String(words.size - 8)} more` : '';
    const by = most > 0 ? `, by up to ${String(most)} px` : '';
    return `${where}, ${String(from)}-${String(to)} px: ${kind}${by}: "${told}"${more}`;
  });
}

for (const lang of LANGS) {
  test(`every page fits at every width, in ${lang}`, async ({ page }) => {
    test.setTimeout(240_000);
    await rememberLanguage(page, lang);
    await page.goto('/v2/accounts');
    await settled(page);
    const faults: string[] = [];
    const looked: string[] = [];
    for (const route of addresses()) {
      for (const address of await complete(page, route)) {
        await page.setViewportSize({ width: TO, height: 900 });
        await page.goto(address);
        await settled(page);
        // The seven files of the example, and what was found in them.
        if (address === '/v2/data-hub') {
          await press(page.locator('#files-where button').first());
          await settled(page);
        }
        const tabs = page.locator('main [role="tablist"]').first().getByRole('tab');
        for (let part = 0; part < Math.max(1, await tabs.count()); part += 1) {
          let where = `${address}, ${lang}`;
          if ((await tabs.count()) > 0) {
            await page.setViewportSize({ width: TO, height: 900 });
            const tab = tabs.nth(part);
            where = `${address}, tab "${(await tab.innerText()).split('\n')[0] ?? ''}", ${lang}`;
            await press(tab);
            await expect(tab).toHaveAttribute('aria-selected', 'true');
            await settled(page);
          }
          looked.push(where);
          faults.push(...(await sweep(page, where)));
        }
      }
    }
    test.info().annotations.push({ type: 'looked at', description: looked.join('\n') });
    expect(faults, `${String(looked.length)} parts looked at`).toEqual([]);
  });
}
