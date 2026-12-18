/**
 * Entrance motion in a real browser (lib/motion, styles/base.css): once a page's own
 * window has closed, choosing a tab lets that tab's cards rise and nothing around the
 * tabs replay; a reader who asked for less motion sees none at all.
 */
import type { Page } from '@playwright/test';
import { expect, settled, test } from './fixtures';

/** Opens the overview and waits until its own entrance window has closed. */
async function openStill(page: Page) {
  await page.goto('/');
  await settled(page);
  await expect(page.locator('main')).toHaveAttribute('data-anim', 'off');
  // The operating point's card, above the tabs: it rose when the page opened.
  const around = page.locator('main [data-rise]:not([role="tabpanel"] *)').first();
  await expect(around).toBeVisible();
  expect(await around.evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
}

/** Chooses the risk distribution tab, then reads what moves, inside the window it opens. */
async function chooseTab(page: Page) {
  await page
    .getByRole('tablist', { name: 'Overview sections' })
    .getByRole('tab', { name: /^Risk distribution/ })
    .click();
  const shown = page.locator('[role="tabpanel"] > :not([hidden]) [data-rise]').first();
  await expect(shown).toBeVisible();
  return page.evaluate(() => {
    const name = (node: Element | null) => (node ? getComputedStyle(node).animationName : null);
    return {
      main: document.querySelector('main')?.dataset['anim'],
      panel: document.querySelector<HTMLElement>('[role="tabpanel"]')?.dataset['anim'],
      around: name(document.querySelector('main [data-rise]:not([role="tabpanel"] *)')),
      // A card may rise by its own module's keyframes (a hashed name): any animation counts.
      inside: name(document.querySelector('[role="tabpanel"] > :not([hidden]) [data-rise]')),
    };
  });
}

test.describe('with motion', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('a new tab’s cards rise; the cards around the tabs never replay', async ({ page }) => {
    await openStill(page);
    const moving = await chooseTab(page);
    expect(moving).toMatchObject({ main: 'off', panel: 'on', around: 'none' });
    expect(moving.inside).toMatch(/rise/);
  });
});

test('a reader who asked for less motion sees none, a new tab’s cards included', async ({
  page,
}) => {
  await openStill(page);
  const moving = await chooseTab(page);
  expect(moving.around).toBe('none');
  expect(moving.inside).toBe('none');
});
