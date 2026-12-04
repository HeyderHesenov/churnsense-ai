/**
 * Layout at the widths people use: no page scrolls sideways, the longest ID the
 * API accepts fits a 320 px phone, and a keyboard user can always see focus.
 */
import { expect, settled, test, WIDTHS } from './fixtures';
import {
  EXPLAINABILITY_TABS,
  OVERVIEW_TABS,
  PAGES,
  PERFORMANCE_TABS,
  SIMULATOR_TABS,
} from './pages';

/** The longest customer ID the API accepts; the e2e server gives one customer it. */
const LONG_ID = `E2E-${'X'.repeat(28)}`;

async function overflow(page: import('@playwright/test').Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

/**
 * Every visible occurrence of ``id`` on the page that does not show in full:
 * past the viewport's edge, or cut by an ancestor that hides its overflow (an
 * ellipsis included). A scrolling ancestor keeps it reachable, so it counts as
 * shown; text only assistive technology reads (a 1 px clip) is not looked at.
 * Also returns how many occurrences were looked at, so none at all fails.
 */
async function clipped(
  page: import('@playwright/test').Page,
  id: string,
): Promise<{ seen: number; cut: string[] }> {
  return page.evaluate((text) => {
    const cut: string[] = [];
    let seen = 0;
    const edge = document.documentElement.clientWidth;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = (node as Text).data.indexOf(text);
      const parent = node.parentElement;
      if (at < 0 || !parent?.checkVisibility()) continue;
      const box = parent.getBoundingClientRect();
      if (box.width <= 1 || box.height <= 1) continue;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + text.length);
      const shown = range.getBoundingClientRect();
      seen += 1;
      const name = `${parent.tagName.toLowerCase()}.${parent.className}`;
      let scrolls = false;
      for (let el: Element | null = parent; el; el = el.parentElement) {
        const { overflowX } = getComputedStyle(el);
        if (overflowX === 'auto' || overflowX === 'scroll') {
          scrolls = true;
          break;
        }
        if (overflowX !== 'hidden' && overflowX !== 'clip') continue;
        const frame = el.getBoundingClientRect();
        if (shown.left < frame.left - 0.5 || shown.right > frame.right + 0.5) {
          cut.push(`${name} cut by ${el.tagName.toLowerCase()}.${el.className}`);
          break;
        }
      }
      if (!scrolls && (shown.left < -0.5 || shown.right > edge + 0.5)) {
        cut.push(`${name} passes the viewport`);
      }
    }
    return { seen, cut };
  }, id);
}

for (const width of WIDTHS) {
  test(`no page scrolls sideways at ${String(width)} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const { path, label } of [
      ...PAGES,
      ...OVERVIEW_TABS,
      ...PERFORMANCE_TABS,
      ...SIMULATOR_TABS,
      ...EXPLAINABILITY_TABS,
    ]) {
      await page.goto(path);
      await settled(page);
      expect(await overflow(page), label).toBeLessThanOrEqual(0);
    }
  });
}

test('the longest customer ID fits a 320 px phone on every page that names it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  for (const path of [
    `/customer?id=${LONG_ID}`,
    `/explorer?q=${LONG_ID}&id=${LONG_ID}`,
    `/explainability?id=${LONG_ID}`,
  ]) {
    await page.goto(path);
    await settled(page);
    await expect(page.getByText(LONG_ID).first()).toBeVisible();
    const { seen, cut } = await clipped(page, LONG_ID);
    expect(seen, path).toBeGreaterThan(0);
    expect(cut, path).toEqual([]);
    expect(await overflow(page), path).toBeLessThanOrEqual(0);
  }
});

test('focus is always visible to a keyboard user', async ({ page }) => {
  await page.goto('/explorer');
  await settled(page);
  // The skip link, the sidebar's links, the guide's, then the page's own controls.
  for (let step = 0; step < 20; step += 1) {
    await page.keyboard.press('Tab');
    // Every ring is an outline (src/styles/base.css :focus-visible); a row draws
    // its button's on itself (:has(:focus-visible)), so an ancestor's counts.
    const ring = await page.evaluate(() => {
      const element = document.activeElement;
      if (!element || element === document.body) return { name: 'body', visible: false };
      const drawn = (el: Element) => {
        const style = getComputedStyle(el);
        return (
          style.outlineStyle !== 'none' &&
          Number.parseFloat(style.outlineWidth) > 0 &&
          !/^(transparent|rgba\(.*,\s*0\))$/.test(style.outlineColor)
        );
      };
      let visible = false;
      for (let el: Element | null = element; el && !visible; el = el.parentElement) {
        visible = drawn(el);
      }
      return {
        name: `${element.tagName.toLowerCase()} ${element.textContent.trim().slice(0, 40)}`,
        visible,
      };
    });
    expect(ring.visible, `focus ring on ${ring.name}`).toBe(true);
  }
});

test('each page sits in its breadcrumb section and in its sidebar group', async ({ page }) => {
  for (const { path, label, section, navGroup } of PAGES) {
    await page.goto(path);
    await settled(page);
    const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' });
    await expect(crumbs.locator('span').first(), label).toHaveText(section);
    await expect(crumbs.locator('[aria-current="page"]'), label).toHaveText(label);
    const link = page
      .getByRole('navigation', { name: 'Sections' })
      .getByRole('group', { name: navGroup })
      .getByRole('link', { name: `${label}:` });
    await expect(link, label).toHaveAttribute('aria-current', 'page');
  }
});

test('the performance figures are asked for once, by their page, and never by the sidebar', async ({
  page,
}) => {
  let asked = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/performance') asked += 1;
  });
  await page.goto('/');
  await settled(page);
  const nav = page.getByRole('navigation', { name: 'Sections' });
  for (const { label } of [...PAGES.slice(1), PAGES[0]]) {
    await nav.getByRole('link', { name: `${label}:` }).click();
    await settled(page);
  }
  await page.goBack();
  await settled(page);
  const sidebar = page.getByRole('complementary', { name: 'Navigation' });
  await expect(sidebar).not.toContainText('ECE');
  await expect(sidebar).not.toContainText('Serving');
  expect(asked).toBe(1);
});

test('the collapsed wordmark glows, and is still under reduced motion', async ({ page }) => {
  // The suite runs with reduced motion (playwright.config.ts); this test asks for motion first.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await settled(page);
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  const tile = page
    .getByRole('complementary', { name: 'Navigation' })
    .getByRole('img', { name: 'ChurnSense AI' });
  const animation = () => tile.evaluate((node) => getComputedStyle(node).animationName);
  expect(await animation()).not.toBe('none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await animation()).toBe('none');
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
});
