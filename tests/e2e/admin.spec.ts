import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

async function login(page: Page, username: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page).toHaveURL('/');
}

test('admin redirects logged-out visitors to login', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL('/login?next=/admin');
});

test('non-admins see the not-found page and have no Admin link', async ({ page }) => {
  await login(page, 'albert', 'bertie99');
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Page Not Found' })).toBeVisible();
  await page.goto('/login');
  await expect(page.getByText('Logged in as albert')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);
});

test('an admin can issue a reset link that signs in the recipient', async ({ page, request }) => {
  const username = `reset-${Date.now()}`;
  const response = await request.post('/api/auth/register', { data: { username, password: 'password123' } });
  expect(response.ok()).toBe(true);
  await login(page, 'e2e-admin', 'adminpass1');
  await page.goto('/login');
  await page.getByRole('link', { name: 'Admin', exact: true }).click();
  await expect(page).toHaveURL('/admin');
  await page.getByRole('row', { name: new RegExp(username) }).getByRole('button', { name: 'Reset link' }).click();
  const input = page.getByRole('textbox', { name: 'Reset link' });
  await expect(input).toHaveValue(/\/reset#[\w-]+$/);
  const url = await input.inputValue();

  await page.goto('/login');
  await page.getByRole('button', { name: 'Log out' }).click();
  await page.goto(url);
  await expect(page.getByText(`Set a new password for ${username}`)).toBeVisible();
  await expect(page).toHaveURL('/reset');
  await page.getByLabel('New password').fill('newpass123');
  await page.getByRole('button', { name: 'Set password' }).click();
  await expect(page).toHaveURL('/');
  await page.goto('/login');
  await expect(page.getByText(`Logged in as ${username}`)).toBeVisible();
});

test('invalid reset links show an error and no form', async ({ page, allowErrors }) => {
  allowErrors(/HTTP 400: .*\/api\/auth\/reset\/check$/, /status of 400 \(Bad Request\)/);
  await page.goto('/reset#nope');
  await expect(page.getByRole('alert')).toHaveText('This reset link is invalid or has expired.');
  await expect(page.getByLabel('New password')).toHaveCount(0);
});

test('the Server section displays diagnostics and refreshes independently', async ({ page }) => {
  let requests = 0;
  await page.route('**/api/admin/diagnostics', async (route) => {
    requests += 1;
    await route.fulfill({
      json: {
        hostname: `fixture-server-${requests}`,
        networkAddresses: [{ interface: 'eth0', family: 'IPv4', address: '192.0.2.1' }],
        pm2: { id: 0, restarts: 2 },
        nodeEnv: 'production',
        env: { AUTH_DATABASE_URL: true, ADMIN_TOKEN: false },
        databasePools: { auth: { total: 2, idle: 1, waiting: 0 } },
        activeResources: 5,
        postgresVersions: { auth: '16.11' },
      },
    });
  });
  await login(page, 'e2e-admin', 'adminpass1');
  await page.goto('/admin');

  const server = page.getByRole('region', { name: 'Server' });
  await expect(server.getByText('fixture-server-1')).toBeVisible();
  await expect(server.getByText('AUTH_DATABASE_URL')).toBeVisible();
  await expect(server.getByRole('img', { name: 'Set', exact: true })).toHaveText('✓');
  await expect(server.getByRole('img', { name: 'Unset', exact: true })).toHaveText('✗');
  await expect(server.getByRole('cell', { name: '16.11' })).toBeVisible();
  await server.getByRole('button', { name: 'Refresh' }).click();
  await expect(server.getByText('fixture-server-2')).toBeVisible();
});
