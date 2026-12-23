import { test, expect, loginAs } from './fixtures';

test.beforeEach(async ({ page }) => { await loginAs(page, 'e2e-admin', 'adminpass1'); });

test('lists interests with their limits, last search and counts', async ({ page }) => {
  await page.goto('/deals');
  await page.getByRole('navigation', { name: 'Deals' }).getByRole('link', { name: 'Interests' }).click();
  await expect(page).toHaveURL('/deals/interests');
  await expect(page.getByRole('article').getByRole('heading')).toHaveText(['Garden things', 'Bookcases']);
  const garden = page.getByRole('article', { name: 'Garden things' });
  await expect(garden).toContainText('High priority · Home · shop');
  await expect(garden).toContainText('Searches for “garden bench”, “planter”, “watering can”');
  await expect(garden).toContainText('Up to $60 · Within 40 mi');
  await expect(garden).toContainText('Last searched: shop 5 hours ago');
  await expect(garden).toContainText('3 found');
  await expect(page.getByRole('article', { name: 'Bookcases' })).toContainText('Last searched: shop never');
});

test('adds, edits, pauses and deletes an interest', async ({ page }) => {
  await page.goto('/deals/interests');
  await page.getByRole('button', { name: 'Add an interest' }).click();
  const form = page.getByRole('form', { name: 'Add an interest' });
  await expect(form.getByLabel('Name')).toBeFocused();
  await expect(form.getByRole('checkbox', { name: 'gsa' })).toHaveCount(0);

  // The browser stops the form until the required fields are filled in.
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeVisible();
  await form.getByLabel('Name').fill('Rain coats');
  await form.getByLabel('Chart category').selectOption('Clothing');
  await form.getByLabel('Search words').fill('rain coat\n\nwax jacket\n');
  await form.getByRole('checkbox', { name: 'shop' }).check();
  await form.getByLabel('Category on shop (optional)').fill('Outerwear');
  await form.getByLabel('Highest price in dollars (optional)').fill('75');
  await form.getByLabel('Sizes (optional)').fill('medium, 2XL');
  await form.getByLabel('Department').selectOption('womens');
  await form.getByRole('button', { name: 'Save' }).click();

  const coats = page.getByRole('article', { name: 'Rain coats' });
  await expect(coats).toContainText('Normal priority · Clothing · shop');
  await expect(coats).toContainText('Searches for “rain coat”, “wax jacket”');
  await expect(coats).toContainText("Up to $75 · Sizes M, XXL · Women's");
  await expect(coats).toContainText('0 found, 0 shown, 0 liked');

  await coats.getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByRole('form', { name: 'Edit Rain coats' });
  await expect(edit.getByLabel('Category on shop (optional)')).toHaveValue('Outerwear');
  await expect(edit.getByLabel('Sizes (optional)')).toHaveValue('M, XXL');
  await edit.getByLabel('Highest price in dollars (optional)').fill('');
  await edit.getByLabel('Priority').selectOption('high');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(coats).toContainText('High priority');
  await expect(coats).not.toContainText('Up to');

  await coats.getByRole('button', { name: 'Delete' }).click();
  await coats.getByRole('button', { name: 'Pause instead' }).click();
  await expect(coats).toContainText('Paused · Clothing');
  await page.reload();
  await expect(page.getByRole('article').getByRole('heading')).toHaveText(['Garden things', 'Bookcases', 'Rain coats']);
  await expect(coats).toContainText('Paused · Clothing');

  await coats.getByRole('button', { name: 'Delete' }).click();
  await expect(coats.getByRole('button', { name: 'Pause instead' })).toHaveCount(0);
  await coats.getByRole('button', { name: 'Delete it' }).click();
  await expect(coats).toHaveCount(0);
});

test('a refused interest keeps the form, with the reason', async ({ page, allowErrors }) => {
  allowErrors(/400/);
  await page.goto('/deals/interests');
  await page.getByRole('button', { name: 'Add an interest' }).click();
  const form = page.getByRole('form', { name: 'Add an interest' });
  await form.getByLabel('Name').fill('garden THINGS');
  await form.getByLabel('Chart category').selectOption('Home');
  await form.getByLabel('Search words').fill('rake');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('alert')).toHaveText('There is already an interest with that name');
  await expect(form.getByLabel('Search words')).toHaveValue('rake');
  await form.getByRole('button', { name: 'Cancel' }).click();
  await expect(form).toHaveCount(0);
});

test('the form fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/deals/interests');
  await page.getByRole('article', { name: 'Garden things' }).getByRole('button', { name: 'Edit' }).click();
  await expect(page.getByRole('form', { name: 'Edit Garden things' })).toBeVisible();
  const sideways = await page.locator('.site-full-window').evaluate((root) => root.scrollWidth - root.clientWidth);
  expect(sideways).toBe(0);
});
