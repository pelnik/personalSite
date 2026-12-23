import type { Page } from '@playwright/test';
import { test, expect, loginAs } from './fixtures';

let token: string;
test.beforeEach(async ({ page }) => { token = await loginAs(page, 'e2e-admin', 'adminpass1'); });

const chart = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const square = (page: Page, task: string, result: string) =>
  page.getByRole('button', { name: new RegExp(`^${task}, .*: ${result}$`) });

test('clicking a day with a problem shows its runs', async ({ page }) => {
  await page.goto('/deals/diagnostics');
  await expect(page.getByRole('heading', { name: 'Last 50 runs' })).toBeVisible();
  const runs = page.getByRole('region', { name: 'Runs', exact: true }).locator('tbody tr');
  await expect(runs).toHaveCount(6);
  await expect(square(page, 'gsa', "didn't finish")).toHaveCount(1);

  // A failed run shows even though a later one that day worked, unless the two fell either side of midnight.
  await square(page, 'gsa', 'had a problem').click();
  await expect(square(page, 'gsa', 'had a problem')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: /^gsa on / })).toBeVisible();
  await expect(runs.filter({ hasText: 'Problem: Too few lots' })).toHaveCount(1);
  await expect(runs.filter({ hasText: 'shop' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show the last 50' }).click();
  await expect(runs).toHaveCount(6);
});

test('an error loading one day goes away when another day loads', async ({ page, allowErrors }) => {
  allowErrors(/500/);
  await page.route('**/api/deals/runs?*', (route) => route.fulfill({ status: 500, json: { message: 'Database is down' } }), { times: 1 });
  await page.goto('/deals/diagnostics');
  const runs = page.getByRole('region', { name: 'Runs', exact: true });
  await expect(runs).toBeVisible();
  await square(page, 'gsa', "didn't finish").click();
  await expect(page.getByRole('alert')).toHaveText('Database is down');
  await expect(runs).toHaveCount(0);
  await square(page, 'shop', 'had a problem').click();
  await expect(runs).toContainText('Page layout changed');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('the arrow keys move between days', async ({ page }) => {
  await page.goto('/deals/diagnostics');
  await square(page, 'gsa', "didn't finish").click();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator(':focus')).toHaveAccessibleName(/^shop, /);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  await expect(page.locator(':focus')).toHaveAccessibleName(/^gsa, /);
  await expect(page.locator('.run-calendar button[tabindex="0"]')).toHaveCount(1);
});

test('changing the range reloads the charts and stays after a reload', async ({ page }) => {
  await page.goto('/deals/diagnostics');
  const byCategory = chart(page, 'New listings by category');
  await byCategory.getByRole('button', { name: 'Show numbers' }).click();
  await expect(byCategory.getByRole('columnheader')).toHaveText(['Day', 'Furniture', 'Everything else', 'Unsorted']);

  await page.getByRole('button', { name: '365 days' }).click();
  await expect(page).toHaveURL('/deals/diagnostics?days=365');
  await expect(byCategory.getByRole('columnheader').first()).toHaveText('Week');
  await expect(byCategory.locator('tbody tr')).not.toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: '365 days' })).toHaveAttribute('aria-pressed', 'true');
  await expect(byCategory).toBeVisible();
});

test('charts votes, and says so when there is nothing yet', async ({ page, request }) => {
  await page.goto('/deals/diagnostics');
  const byInterest = chart(page, 'New listings by interest');
  await expect(byInterest.getByRole('row').nth(1)).toHaveText(/Garden things\s*3/);
  await expect(byInterest.getByRole('row').nth(2)).toHaveText(/Bookcases\s*1/);
  const [garden, bookcases] = await byInterest.locator('.deals-bar-line > span').evaluateAll(
    (bars) => bars.map((bar) => bar.getBoundingClientRect().width)
  );
  expect(garden / bookcases).toBeCloseTo(3, 1);
  await expect(chart(page, 'Accuracy of each ranking')).toContainText('Nothing yet');

  const headers = { Authorization: `Bearer ${token}` };
  const { listings } = await (await request.get('/api/deals/listings?search=drill+press', { headers })).json();
  const vote = async (data: object) => {
    expect((await request.post(`/api/deals/listings/${listings[0].id}/votes`, { headers, data })).ok()).toBe(true);
  };
  await vote({ value: 'down', reason: 'too_far' });
  try {
    await page.reload();
    await expect(chart(page, 'Why not').getByRole('row').nth(1)).toHaveText(/Too far\s*1/);
    const byCategory = chart(page, 'Likes by category').getByRole('row').nth(1);
    await expect(byCategory).toContainText('Unsorted');
    await expect(byCategory).toContainText('0% of 1');
    // The labels for screen readers don't make the document itself taller than the window.
    expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBe(0);
    const votes = chart(page, 'Votes over time');
    await votes.getByRole('button', { name: 'Show numbers' }).click();
    await expect(votes.locator('tbody tr').first()).toHaveText(/^Week of .*010$/);
  } finally {
    await vote({ value: 'cleared' });
  }
});

test('fits a phone, with only the calendar and tables scrolling sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/deals/diagnostics?days=365');
  await expect(chart(page, 'New listings by category').locator('svg.recharts-surface').first()).toBeVisible();
  const sideways = await page.locator('.site-full-window').evaluate((root) => root.scrollWidth - root.clientWidth);
  expect(sideways).toBe(0);
  // Opens at the latest days.
  await expect(page.locator('.run-calendar tbody tr').first().locator('button').last()).toBeInViewport();
});
