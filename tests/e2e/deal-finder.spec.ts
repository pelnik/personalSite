import type { Page } from '@playwright/test';
import { test, expect, loginAs } from './fixtures';
import { showcase } from './fixtures/showcase';

const serve = (page: Page, value: object | null) =>
  page.route('**/api/deals/showcase', (route) => route.fulfill({ json: { showcase: value } }));

test('visitors see a rated lot that has ended until it is kept private', async ({ page, browser }) => {
  // Not the admin's page: a visitor in a browser of their own.
  const context = await browser.newContext();
  const visitor = await context.newPage();
  const visitorLot = visitor.getByRole('listitem').filter({ hasText: 'Map cabinet' });

  await loginAs(page, 'e2e-admin', 'adminpass1');
  await page.goto('/deals/all?status=all&search=Map+cabinet');
  const card = page.getByRole('article', { name: 'Map cabinet' });
  // Nothing to choose until it's rated.
  await expect(card).toBeVisible();
  await expect(card.getByRole('button', { name: 'Keep private' })).toHaveCount(0);
  const saved = (path: string) => page.waitForResponse((response) => response.url().endsWith(path) && response.ok());
  let save = saved('/votes');
  await card.getByRole('button', { name: 'Thumbs up' }).click();
  await save;
  try {
    await expect(card.getByText('Public', { exact: true })).toBeVisible();
    await visitor.goto('/deal-finder');
    await expect(visitorLot).toContainText('Last bid seen: $75');
    await expect(visitorLot).toContainText('Furniture · Worth about $300');
    await expect(visitorLot).toContainText('I liked it');
    await expect(visitor.getByText('So far it has 1 vote to learn from.')).toBeVisible();
    // Too little data for these.
    await expect(visitor.getByRole('heading', { name: 'Is it learning?' })).toHaveCount(0);
    await expect(visitor.locator('a[href^="/deals"], a[href*="gsaauctions"]')).toHaveCount(0);

    save = saved('/public');
    await card.getByRole('button', { name: 'Keep private' }).click();
    await save;
    await expect(card.getByText('Private', { exact: true })).toBeVisible();
    await visitor.reload();
    await expect(visitor.getByText('So far it has 1 vote to learn from.')).toBeVisible();
    await expect(visitorLot).toHaveCount(0);

    await page.goto('/deal-finder');
    await expect(page.getByRole('link', { name: "Today's report" })).toHaveAttribute('href', '/deals');
  } finally {
    await page.goto('/deals/all?status=all&search=Map+cabinet');
    save = saved('/votes');
    await card.getByRole('button', { name: 'Thumbs up' }).click();
    await save;
    await context.close();
  }
});

test("an auction still running says it isn't public yet", async ({ page }) => {
  await loginAs(page, 'e2e-admin', 'adminpass1');
  await page.route('**/votes', (route) => route.fulfill({ json: {} }));
  await page.goto('/deals/all?search=Pallet+jack');
  const card = page.getByRole('article', { name: 'Pallet jack' });
  await card.getByRole('button', { name: 'Thumbs down' }).click();
  await expect(card.getByText('Public once the auction ends')).toBeVisible();
});

test('with the showcase off, shows only the description', async ({ page }) => {
  await serve(page, null);
  const answered = page.waitForResponse('**/api/deals/showcase');
  await page.goto('/deal-finder');
  await answered;
  await expect(page).toHaveTitle('Deal Finder - Matthew Pelnik');
  await expect(page.getByText('I like a good deal')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Collect' })).toBeVisible();
  await expect(page.locator('.deals-page').getByRole('heading')).toHaveText(['Deal Finder']);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('says so when the results cannot be loaded', async ({ page, allowErrors }) => {
  allowErrors(/500/);
  await page.route('**/api/deals/showcase', (route) => route.fulfill({ status: 500, json: { message: 'down' } }));
  await page.goto('/deal-finder');
  await expect(page.getByRole('alert')).toContainText("couldn't be loaded");
  await expect(page.getByText('I like a good deal')).toBeVisible();
});

test('shows the charts on a phone without scrolling sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await serve(page, { ...showcase, takeover: '2026-10-14T12:00:00Z' });
  await page.goto('/deal-finder');
  for (const name of ['From listing to like', 'Is it learning?', 'What I like', 'Claude against the model']) {
    await expect(page.getByRole('region', { name, exact: true })).toBeVisible();
  }
  await expect(page.getByText('It took over on October 14, 2026')).toBeVisible();
  const learning = page.getByRole('region', { name: 'Is it learning?', exact: true });
  await learning.getByRole('button', { name: 'Show numbers' }).click();
  await expect(learning.getByRole('columnheader')).toHaveText(['Week', 'Top', 'Random']);
  await expect(learning.locator('tbody tr').first()).toHaveText(/64% of 70\s*7% of 14/);
  const sideways = await page.locator('.site-full-window').evaluate((root) => root.scrollWidth - root.clientWidth);
  expect(sideways).toBe(0);
});
