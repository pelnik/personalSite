import type { Locator, Page } from '@playwright/test';
import { test, expect, loginAs } from './fixtures';

const card = (page: Page, title: string) => page.getByRole('article', { name: title });
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });
// Resolves once the next vote or ignore has been saved.
const saved = (page: Page) => page.waitForResponse(/\/api\/deals\/listings\/\d+\/(votes|ignored)$/);

test.describe('access', () => {
  test('logged-out visitors log in and come back, filters included', async ({ page }) => {
    await page.goto('/deals/all?status=unrated&sort=price');
    await expect(page).toHaveURL('/login?next=/deals/all%3Fstatus%3Dunrated%26sort%3Dprice');
    await page.getByLabel('Username').fill('e2e-admin');
    await page.getByLabel('Password', { exact: true }).fill('adminpass1');
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await expect(page).toHaveURL('/deals/all?status=unrated&sort=price');
    await expect(page.getByRole('heading', { name: 'All listings' })).toBeVisible();
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('navigation', { name: 'Site' }).getByRole('link', { name: 'Deals' }).click();
    await expect(page).toHaveURL('/deals');
  });

  test('other accounts see the not-found page and no Deals link', async ({ page }) => {
    await loginAs(page, 'albert', 'bertie99');
    for (const path of ['/deals', '/deals/all', '/deals/interests', '/deals/diagnostics']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: 'Page Not Found' })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(page.getByRole('navigation', { name: 'Site' }).getByRole('link')).toHaveText(['Home', 'About', 'Diagnostics', 'Account']);
  });
});

test.describe('for an admin', () => {
  let token: string;
  test.beforeEach(async ({ page }) => { token = await loginAs(page, 'e2e-admin', 'adminpass1'); });

  // Leaves the listings unrated, as the other tests and the screenshot expect.
  test.afterEach(async ({ request }) => {
    const headers = { Authorization: `Bearer ${token}` };
    const { listings } = await (await request.get('/api/deals/listings?status=all', { headers })).json();
    for (const { id, vote, ignoredAt } of listings) {
      if (vote) await request.post(`/api/deals/listings/${id}/votes`, { headers, data: { value: 'cleared' } });
      if (ignoredAt) await request.put(`/api/deals/listings/${id}/ignored`, { headers, data: { ignored: false } });
    }
  });

  test('the report keeps its order and votes after a reload', async ({ page }) => {
    await page.goto('/deals');
    const titles = page.getByRole('article').getByRole('heading');
    await expect(titles).toHaveCount(20);
    await expect(page.getByText('0 of 20 rated')).toBeVisible();
    const before = await titles.allTextContents();
    expect(before[0]).toBe('Office chairs, lot of 6');
    await expect(page.getByText('Uncertain pick')).toHaveCount(3);
    await expect(page.getByText('Random pick')).toHaveCount(3);

    const chairs = card(page, 'Office chairs, lot of 6');
    await expect(chairs).toContainText('Current bid $45');
    await expect(chairs).toContainText('gsa · Denver, CO · 12 mi away · Good condition · Worth about $300');
    await expect(chairs).toContainText('High match');
    const link = chairs.getByRole('link');
    await expect(link).toHaveAttribute('href', 'https://www.gsaauctions.gov/item/1000');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');

    const response = saved(page);
    await button(chairs, 'Thumbs up').click();
    await expect(page.getByText('1 of 20 rated')).toBeVisible();
    await response;

    await page.reload();
    await expect(titles).toHaveText(before);
    await expect(button(chairs, 'Thumbs up')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('1 of 20 rated')).toBeVisible();
  });

  test('shows how collection is going', async ({ page }) => {
    await page.goto('/deals');
    const tasks = page.getByRole('listitem').filter({ hasText: 'finished' });
    await expect(tasks).toHaveText([
      'gsa finished 2 hours ago with 21 listings',
      'shop finished 3 days ago with 0 listings. Quiet for two days or more. Problem: Page layout changed',
    ]);
  });

  test('a thumbs down offers reasons, and pressing it again clears it', async ({ page }) => {
    await page.goto('/deals/all');
    const chairs = card(page, 'Office chairs, lot of 6');
    const down = button(chairs, 'Thumbs down');
    const reasons = chairs.getByRole('group', { name: 'Why not?' });

    let response = saved(page);
    await down.click();
    expect((await response).request().postDataJSON()).toEqual({ value: 'down', reason: null });
    await expect(reasons.getByRole('button')).toHaveText(['Not interested', 'Too expensive', 'Bad condition', 'Too far', 'Have one']);

    response = saved(page);
    await button(reasons, 'Too far').click();
    expect((await response).request().postDataJSON()).toEqual({ value: 'down', reason: 'too_far' });
    await expect(button(reasons, 'Too far')).toHaveAttribute('aria-pressed', 'true');

    response = saved(page);
    await down.click();
    expect((await response).request().postDataJSON()).toEqual({ value: 'cleared' });
    await expect(down).toHaveAttribute('aria-pressed', 'false');
    await expect(reasons).toHaveCount(0);
  });

  test('ignoring can be undone, and restored later from the full list', async ({ page }) => {
    await page.goto('/deals');
    const chairs = card(page, 'Office chairs, lot of 6');
    await button(chairs, 'Ignore').click();
    await expect(chairs).toContainText('Ignored');
    await expect(button(chairs, 'Thumbs up')).toHaveCount(0);
    await button(chairs, 'Undo').click();
    await expect(button(chairs, 'Thumbs up')).toBeVisible();

    const response = saved(page);
    await button(chairs, 'Ignore').click();
    await response;
    await page.goto('/deals/all?status=ignored');
    await expect(page.getByText('1 listing', { exact: true })).toBeVisible();
    await button(chairs, 'Restore').click();
    await expect(button(chairs, 'Ignore')).toBeVisible();
  });

  test('a vote that fails is taken back, with the error on that listing', async ({ page, allowErrors }) => {
    allowErrors(/request failed: .*\/votes/, /net::ERR_FAILED/);
    await page.goto('/deals/all');
    const chairs = card(page, 'Office chairs, lot of 6');
    await page.route('**/votes', (route) => route.abort());
    await button(chairs, 'Thumbs up').click();
    await expect(chairs.getByRole('alert')).toHaveText("Not saved. Couldn't reach the server. Try again.");
    await expect(button(chairs, 'Thumbs up')).toHaveAttribute('aria-pressed', 'false');

    await page.unroute('**/votes');
    const response = saved(page);
    await button(chairs, 'Thumbs up').click();
    await response;
    await expect(chairs.getByRole('alert')).toHaveCount(0);
    await expect(button(chairs, 'Thumbs up')).toHaveAttribute('aria-pressed', 'true');
  });

  test('shows HTML in a title and note as plain text', async ({ page }) => {
    await page.goto('/deals/all?search=desk+lamp');
    const lamp = page.getByRole('article');
    await expect(lamp.getByRole('heading')).toHaveText('<img src="/missing.png" onerror="alert(1)"> Desk lamp');
    await expect(lamp).toContainText('<b>Not bold</b>');
    await expect(lamp.locator('img, b')).toHaveCount(0);
  });

  test('filters survive a reload and Back', async ({ page }) => {
    await page.goto('/deals/all');
    await expect(page.getByText('25 listings')).toBeVisible();
    await page.getByLabel('Source').selectOption('shop');
    await expect(page.getByText('4 listings')).toBeVisible();
    await page.getByLabel('Sort by').selectOption('price');
    const titles = page.getByRole('article').getByRole('heading');
    await expect(titles).toHaveText(['Copper watering can', 'Garden bench', 'Cast iron planter', 'Oak bookcase']);
    await expect(page.getByRole('article').first()).toContainText('$28 + $6.99 shipping');
    await expect(page.getByRole('article').nth(1)).toContainText('$50 with free shipping');
    await page.getByLabel('Search titles').fill('garden');
    await page.getByLabel('Search titles').press('Enter');
    await expect(titles).toHaveText(['Garden bench']);
    await expect(page).toHaveURL('/deals/all?source=shop&sort=price&search=garden');

    await page.reload();
    await expect(titles).toHaveText(['Garden bench']);
    await expect(page.getByLabel('Source')).toHaveValue('shop');
    await page.goBack();
    await expect(page.getByText('4 listings')).toBeVisible();
    await expect(page.getByLabel('Search titles')).toHaveValue('');
  });

  test('pages of listings are links', async ({ page }) => {
    await page.route('**/api/deals/listings?*', async (route) => {
      const number = Number(new URL(route.request().url()).searchParams.get('page') ?? 1);
      const data = await (await route.fetch({ url: route.request().url().replace(/page=\d+/, 'page=1') })).json();
      return route.fulfill({ json: { ...data, total: 101, page: number } });
    });
    await page.goto('/deals/all?sort=price');
    const pages = page.getByRole('navigation', { name: 'Pages' });
    await expect(pages).toHaveText('Page 1 of 3Next');
    await pages.getByRole('link', { name: 'Next' }).click();
    await expect(page).toHaveURL('/deals/all?sort=price&page=2');
    await expect(pages).toHaveText('PreviousPage 2 of 3Next');
    await page.goBack();
    await expect(pages).toHaveText('Page 1 of 3Next');
  });

  test('fits a phone, with buttons big enough to tap', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // Two different listings, because pressing the button again would clear the vote.
    for (const [path, title] of [['/deals', 'Office chairs, lot of 6'], ['/deals/all', 'Riding mower']]) {
      await page.goto(path);
      await button(card(page, title), 'Thumbs down').click();
      await expect(card(page, title).getByRole('group', { name: 'Why not?' })).toBeVisible();
      const { sideways, small } = await page.evaluate(() => {
        const root = document.querySelector('.site-full-window')!;
        const controls = [...root.querySelectorAll('.deals-page :is(button, select, input)')];
        return {
          sideways: root.scrollWidth - root.clientWidth,
          small: controls.filter((control) => {
            const { width, height } = control.getBoundingClientRect();
            return width < 44 || height < 44;
          }).map((control) => control.outerHTML),
        };
      });
      expect(sideways).toBe(0);
      expect(small).toEqual([]);
    }
  });

  // Last, because it uses up the listings that haven't been shown.
  test('a new report warns about unrated listings, then says when nothing is new', async ({ page }) => {
    await page.goto('/deals');
    await button(page, 'New report').click();
    const confirm = page.getByRole('group', { name: 'New report' });
    await expect(confirm).toContainText('20 not rated. You can still find them in All listings, under Unrated.');
    await button(confirm, 'Cancel').click();
    await expect(page.getByText('0 of 20 rated')).toBeVisible();

    await button(page, 'New report').click();
    await button(confirm, 'Make a new report').click();
    await expect(page.getByText('0 of 5 rated')).toBeVisible();
    await expect(page.getByRole('article')).toHaveCount(5);

    await button(page, 'New report').click();
    await button(confirm, 'Make a new report').click();
    await expect(page.getByText('Nothing new to show yet.')).toBeVisible();
    await expect(page.getByRole('article')).toHaveCount(5);
  });
});
