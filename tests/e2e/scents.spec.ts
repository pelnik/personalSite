import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

// The Makes Scents storefront. The products come from seed.js: Blue Jasmine in
// two sizes, Cedar Smoke and Sea Breeze.

// Signs in as a new account, so tests don't share a cart. The store creates
// its profile, which has no email, on the first request.
async function signInAsNewShopper(page: Page) {
  const username = `shopper-${crypto.randomUUID()}`;
  const response = await page.request.post('/api/auth/register', {
    data: { username, password: 'password123' },
  });
  expect(response.ok()).toBe(true);
  const { token } = await response.json();
  await page.goto('/robots.txt');
  await page.evaluate((value) => localStorage.setItem('authToken', value), token);
  return username;
}

async function logIn(page: Page, username: string, password: string) {
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
}

const card = (page: Page, name: string) =>
  page.locator('.products-container').filter({ has: page.getByRole('heading', { name }) });

async function addToCart(page: Page, name: string, quantity: number) {
  await page.getByRole('button', { name: `Add ${name} to cart` }).click();
  await card(page, name).getByLabel('Quantity').fill(String(quantity));
  await card(page, name).getByRole('button', { name: 'Add', exact: true }).click();
  await expect(card(page, name).getByLabel('Quantity')).toHaveCount(0);
}

// The test server has a dummy Stripe key, so both the payment secret and
// Stripe's own script are stubbed. Paying succeeds at once.
async function stubStripe(page: Page) {
  await page.route('**/api/scents/carts/stripe-secret', (route) =>
    route.fulfill({ json: { success: true, client_secret: 'pi_e2e_secret_e2e' } })
  );
  await page.route('https://js.stripe.com/**', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
        window.Stripe = () => {
          const element = { mount() {}, on() {}, off() {}, update() {}, destroy() {} };
          const elements = { create: () => element, getElement: () => element, update() {} };
          return {
            elements: () => elements,
            createToken() {},
            createPaymentMethod() {},
            confirmCardPayment() {},
            confirmPayment: ({ confirmParams }) => {
              const url = new URL(confirmParams.return_url);
              url.searchParams.set('payment_intent_client_secret', 'pi_e2e_secret_e2e');
              window.location.assign(url);
              return new Promise(() => {});
            },
            retrievePaymentIntent: async () => ({ paymentIntent: { status: 'succeeded' } }),
          };
        };
      `,
    })
  );
}

test.describe('Makes Scents store', () => {
  test('lists the products, with a size selector for the one in two sizes', async ({ page }) => {
    const stripeRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('js.stripe.com')) stripeRequests.push(request.url());
    });

    await page.goto('/scents');
    await expect(page).toHaveTitle(/^Makes Scents: Candles and Home Fragrances - Matthew Pelnik/);
    await expect(page.getByText('Showing 3 results')).toBeVisible();

    const images = page.locator('.product-pic');
    await expect(images).toHaveCount(3);
    for (const image of await images.all()) {
      await expect
        .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
        .toBeGreaterThan(0);
    }

    await expect(card(page, 'Blue Jasmine')).toContainText('$10.99');
    await page.getByLabel('Size for Blue Jasmine').selectOption({ label: 'Medium' });
    await expect(card(page, 'Blue Jasmine')).toContainText('$14.99');

    // Only the checkout pages need Stripe's script.
    await page.waitForLoadState('networkidle');
    expect(stripeRequests).toEqual([]);
  });

  test('a product page survives a refresh', async ({ page }) => {
    await page.goto('/scents/products/2');
    await expect(page.getByRole('heading', { name: 'Cedar Smoke' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Cedar Smoke' })).toBeVisible();
  });

  test('opens from its home page card, in the same tab', async ({ page }) => {
    await page.goto('/');
    await page.locator('a.project-link-container[href="/scents"] .img-container').click();
    await expect(page).toHaveURL('/scents');
    await expect(page.getByRole('heading', { name: 'Products' })).toBeVisible();
    expect(page.context().pages()).toHaveLength(1);
  });

  test("leaves the site's other pages looking the same", async ({ page }) => {
    const styles = () =>
      page.getByRole('heading', { name: 'Web Projects' }).evaluate((heading) => {
        const { font, color, margin } = getComputedStyle(heading);
        const { backgroundColor } = getComputedStyle(document.querySelector('.site-full-window')!);
        return { font, color, margin, backgroundColor };
      });

    await page.goto('/');
    const before = await styles();
    await page.locator('a.project-link-container[href="/scents"] .img-container').click();
    await expect(page.getByRole('heading', { name: 'Products' })).toBeVisible();
    await page.goBack();
    expect(await styles()).toEqual(before);
  });

  test("signs in and out with the site's login", async ({ page }) => {
    await page.goto('/scents/loginregister');
    await expect(page).toHaveURL('/login?next=/scents');

    await page.goto('/scents');
    await page.getByRole('link', { name: 'Log In' }).click();
    await expect(page).toHaveURL('/login?next=/scents');
    await logIn(page, 'glamgal', 'glamgal123');
    await expect(page).toHaveURL('/scents');
    await expect(page.getByRole('link', { name: 'Profile' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Log Out' }).click();
    await expect(page.getByRole('link', { name: 'Log In' })).toBeVisible();
    await page.goto('/login');
    await expect(page.getByLabel('Username')).toBeVisible();
  });

  test('pages that need a user come back after login', async ({ page }) => {
    await page.goto('/scents/stripe-payment-status?cart-id=1');
    await expect(page).toHaveURL('/login?next=%2Fscents%2Fstripe-payment-status%3Fcart-id%3D1');

    await page.goto('/scents/profile');
    await expect(page).toHaveURL('/login?next=%2Fscents%2Fprofile');
    await logIn(page, 'glamgal', 'glamgal123');
    await expect(page).toHaveURL('/scents/profile');
    await expect(page.getByText('joshua@email.com')).toBeVisible();
    await page.reload();
    await expect(page.getByText('joshua@email.com')).toBeVisible();
  });

  test('shows why the store profile could not be loaded', async ({ page }) => {
    await signInAsNewShopper(page);
    await page.route('**/api/scents/users/me', (route) =>
      route.fulfill({ json: { name: 'ProfileInactive', message: 'Your profile is no longer active' } })
    );
    await page.goto('/scents/profile');
    await expect(page.getByRole('alert')).toHaveText('Your profile is no longer active');
    await expect(page.getByRole('heading', { name: 'My Profile' })).toHaveCount(0);
  });

  test('the cart follows added, changed and removed items', async ({ page }) => {
    await signInAsNewShopper(page);
    await page.goto('/scents');
    await addToCart(page, 'Cedar Smoke', 2);

    const badge = page.locator('#shopping-cart-number');
    await expect(badge).toHaveText('2');
    await page.getByRole('link', { name: 'Cart' }).click();
    await expect(page).toHaveURL('/scents/cart');
    await expect(page.getByText('Total: $49.00', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Update Quantity' }).click();
    await page.locator('.quantity-input').fill('3');
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByText('Quantity: 3')).toBeVisible();
    await expect(page.getByText('Total: $73.50', { exact: true })).toBeVisible();
    await expect(badge).toHaveText('3');

    await page.reload();
    await expect(page.getByText('Quantity: 3')).toBeVisible();

    await page.locator('.delete-icon').click();
    await expect(page.getByText('No items in cart!')).toBeVisible();
    await expect(page.getByText('Total: $0.00')).toBeVisible();
    await expect(badge).toHaveCount(0);
  });

  test('adds to the cart from a product page', async ({ page }) => {
    await signInAsNewShopper(page);
    await page.goto('/scents/products/3');
    await expect(page.getByRole('heading', { name: 'Sea Breeze' })).toBeVisible();
    await page.locator('.add-shopping-cart-icon').click();
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.locator('#shopping-cart-number')).toHaveText('1');
  });

  test('checkout with an empty cart asks for items', async ({ page }) => {
    await signInAsNewShopper(page);
    await page.goto('/scents/stripe-checkout');
    await expect(page.getByText('You need some items!')).toBeVisible();
  });

  test('checkout shows why a payment could not be started', async ({ page }) => {
    await signInAsNewShopper(page);
    await page.route('**/api/scents/carts/stripe-secret', (route) =>
      route.fulfill({ json: { name: 'StripeError', message: 'Payments are down' } })
    );
    await page.goto('/scents');
    await addToCart(page, 'Sea Breeze', 1);
    await page.getByRole('link', { name: 'Cart' }).click();
    await page.getByRole('button', { name: 'Checkout' }).click();
    await expect(page.getByRole('alert')).toHaveText('Payments are down');
  });

  test('checks out, once, and lists the order on the profile', async ({ page }) => {
    await stubStripe(page);
    await signInAsNewShopper(page);
    await page.goto('/scents');
    await addToCart(page, 'Cedar Smoke', 2);
    await page.getByRole('link', { name: 'Cart' }).click();
    await page.getByRole('button', { name: 'Checkout' }).click();

    await expect(page.getByText('Your total today is $49.00')).toBeVisible();
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page).toHaveURL(/\/scents\/stripe-payment-status\?cart-id=\d+/);
    await expect(page.getByText("You're checked out!")).toBeVisible();
    await expect(page.locator('#shopping-cart-number')).toHaveCount(0);

    await page.reload();
    await expect(page.getByText('This order has already been placed.')).toBeVisible();

    await page.getByRole('link', { name: 'Profile' }).click();
    await expect(page.locator('.OrderCard')).toHaveCount(1);
    await expect(page.locator('.OrderCard')).toContainText('Cedar Smoke');
    await expect(page.locator('.OrderCard')).toContainText('Order Status: Completed');

    await page.getByRole('link', { name: 'Cart' }).click();
    await expect(page.getByText('No items in cart!')).toBeVisible();
  });

  test('an account with no email can add one', async ({ page }) => {
    const username = await signInAsNewShopper(page);
    await page.goto('/scents/profile');
    await page.getByRole('link', { name: 'Edit Email' }).click();
    await expect(page).toHaveURL('/scents/profile/edit');
    await expect(page.getByLabel('Change Email:')).toHaveValue('');
    await page.getByLabel('Change Email:').fill(`${username}@example.com`);
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page).toHaveURL('/scents/profile');
    await expect(page.getByText(`${username}@example.com`)).toBeVisible();
  });

  test('admin pages work, and survive a refresh', async ({ page }) => {
    // An account with no email, which used to crash the search.
    const shopper = await signInAsNewShopper(page);
    await page.goto('/scents/profile');
    await expect(page.getByRole('heading', { name: 'My Profile' })).toBeVisible();
    await page.getByRole('button', { name: 'Log Out' }).click();

    await page.goto('/login?next=/scents');
    await logIn(page, 'sandra', 'sandra123');
    await page.getByRole('link', { name: 'Admin' }).click();
    await expect(page.getByText(shopper).first()).toBeVisible();
    await page.getByPlaceholder('Search for User').fill('zzz');
    await expect(page.locator('.UserCard')).toHaveCount(0);
    await page.getByPlaceholder('Search for User').fill('joshua@');
    await expect(page.locator('.UserCard')).toHaveCount(1);
    await page.getByRole('link', { name: 'Edit User Status' }).click();
    await expect(page.getByRole('heading', { name: 'Name: Joshua' })).toBeVisible();

    // Opened directly, there's no user to edit.
    await page.goto('/scents/admin-users/edit-user/1');
    await expect(page).toHaveURL('/scents/admin-users');

    await page.getByRole('link', { name: 'Store' }).click();
    await card(page, 'Cedar Smoke').getByRole('button', { name: 'Edit' }).click();
    await expect(page.getByRole('heading', { name: 'Edit Product' })).toBeVisible();
    await expect(page.getByLabel('Name:')).toHaveValue('Cedar Smoke');
    await page.reload();
    await expect(page).toHaveURL('/scents');

    await page.goto('/scents/products/new');
    await expect(page.getByLabel('Category:').getByRole('option')).toHaveText(['Candle', 'Diffuser']);
  });
});
