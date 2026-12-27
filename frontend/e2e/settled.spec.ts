/**
 * The helpers every spec waits with (fixtures.ts), on a small page made here whose answers the
 * test gives: it reads ``first``, draws it, and only then knows what to read next. Between the
 * two nothing is on its way, and a check made there would look at half a page.
 */
import type { Page } from '@playwright/test';
import {
  expect,
  hold,
  PLACEHOLDER,
  press,
  readEnded,
  settled,
  stillLoading,
  test,
} from './fixtures';

const PAGE = `<!doctype html><html lang="en"><title>Two reads</title>
<h1>Two reads</h1><p id="first"></p><p id="second"></p><button>Again</button>
<script>
  const read = async (what) => {
    const answer = await (await fetch('/api/made-here/' + what)).json();
    document.getElementById(what).textContent = answer.text;
  };
  const both = () => read('first').then(() => setTimeout(() => read('second'), 60));
  document.querySelector('button').addEventListener('click', both);
  both();
</script>`;

/** Opens the page; the returned functions give the answers, each to every request for it. */
async function open(page: Page, html = PAGE) {
  const give = { first: () => {}, second: () => {} };
  const asked: string[] = [];
  await page.route('**/made-here', (route) =>
    route.fulfill({ contentType: 'text/html', body: html }),
  );
  for (const what of ['first', 'second'] as const) {
    const answered = new Promise<void>((resolve) => {
      give[what] = resolve;
    });
    await page.route(`**/api/made-here/${what}`, async (route) => {
      asked.push(what);
      await answered;
      await route.fulfill({ json: { text: `the ${what} answer` } });
    });
  }
  await page.goto('/made-here');
  return { give, asked };
}

/** Whether ``done`` has ended by now. */
function watch(done: Promise<void>): () => boolean {
  let ended = false;
  void done.then(() => {
    ended = true;
  });
  return () => ended;
}

/** Frames drawn meanwhile: a wait that would end too soon has ended by then. */
async function looksOn(page: Page): Promise<void> {
  for (let i = 0; i < 30; i += 1) {
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  }
}

for (const [name, wait] of [
  ['settled', settled],
  ['readEnded', readEnded],
] as const) {
  test(`${name} waits for a read that only an answer led to`, async ({ page }) => {
    const { give, asked } = await open(page);
    // Begun between the two reads: the first has ended, the second is not sent yet.
    const between = page.waitForEvent('requestfinished', (r) => r.url().endsWith('/first'));
    give.first();
    await between;
    const done = wait(page);
    const ended = watch(done);
    await expect.poll(() => asked).toEqual(['first', 'second']);
    await looksOn(page);
    expect(ended(), 'the second answer is not there').toBe(false);
    give.second();
    await done;
    expect(await page.locator('#second').textContent()).toBe('the second answer');
  });
}

test('settled waits for a placeholder that outlives its request', async ({ page }) => {
  const placeholder = '<div role="status"><span aria-hidden="true"></span></div>';
  const { give } = await open(page, PAGE.replace('</h1>', `</h1>${placeholder}`));
  give.first();
  give.second();
  await readEnded(page);
  const done = settled(page);
  const ended = watch(done);
  await looksOn(page);
  expect(ended(), 'the placeholder is still there').toBe(false);
  await page.locator('[role="status"]').evaluate((el) => {
    el.remove();
  });
  await done;
});

test('the app shows its placeholder where settled looks for it', async ({ page }) => {
  const release = await hold(page, (url) => url.pathname === '/api/customers');
  await page.goto('/explorer');
  await expect(page.locator(PLACEHOLDER)).not.toHaveCount(0);
  release();
  await settled(page);
});

test('settled waits for explanations the queue has not asked for yet', async ({ page }) => {
  await page.goto('/?tab=queue');
  await settled(page);
  await press(page.getByRole('button', { name: 'Next page' }));
  await expect(page).toHaveURL(/[?&]page=2\b/);
  await settled(page);
  expect(await page.getByText('Loading attributions').count()).toBe(0);
});

test('settled does not take a mark or an icon that stays for a placeholder', async ({ page }) => {
  const stays = `<div role="status"><span aria-hidden="true">!</span>Some rows were rejected</div>
    <div role="status"><svg aria-hidden="true"></svg>There is no such task</div>`;
  const { give } = await open(page, PAGE.replace('</h1>', `</h1>${stays}`));
  give.first();
  give.second();
  await settled(page);
  await expect(page.locator('#second')).toHaveText('the second answer');
});

test('stillLoading is for a page finished but for one answer', async ({ page }) => {
  const { give } = await open(page);
  const done = stillLoading(page, 'GET /api/made-here/second');
  const ended = watch(done);
  await looksOn(page);
  expect(ended(), 'another answer is awaited').toBe(false);
  give.first();
  await done;
  expect(await page.locator('#first').textContent()).toBe('the first answer');
  await expect(page.locator('#second')).toBeEmpty();
  give.second();
  await settled(page);
});

test('press comes after the page has read, the reads that follow from one too', async ({
  page,
}) => {
  const { give, asked } = await open(page);
  const pressed = press(page.getByRole('button', { name: 'Again' }));
  const ended = watch(pressed);
  give.first();
  await expect.poll(() => asked).toEqual(['first', 'second']);
  await looksOn(page);
  expect(ended(), 'the page still reads').toBe(false);
  give.second();
  await pressed;
  await settled(page);
  expect(asked).toEqual(['first', 'second', 'first', 'second']);
});
