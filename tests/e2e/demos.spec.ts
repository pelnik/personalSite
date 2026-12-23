import { test, expect } from './fixtures';

test.describe('Juicebox demo', () => {
  test('returns to the new post form after login', async ({ page }) => {
    await page.goto('/juicebox/post');
    await page.getByRole('button', { name: 'Please Log In' }).click();
    await expect(page).toHaveURL('/login?next=%2Fjuicebox%2Fpost');

    await page.getByLabel('Username').fill('albert');
    await page.getByLabel('Password').fill('bertie99');
    await page.getByRole('button', { name: 'Log in', exact: true }).click();

    await expect(page).toHaveURL('/juicebox/post');
    await expect(page.getByRole('heading', { name: 'Create New Post' })).toBeVisible();
  });

  test('shows the seeded posts', async ({ page }) => {
    await page.goto('/juicebox');

    await expect(page.getByRole('heading', { name: 'JuiceBox' })).toBeVisible();
    for (const title of ['First Post', 'Second Post', 'Third Post']) {
      await expect(page.getByRole('heading', { name: title })).toBeVisible();
    }
  });

  test('logs in, creates a post, then deletes it', async ({ page }) => {
    const title = `E2E post ${Date.now()}`;

    await page.goto('/juicebox/login');
    await expect(page).toHaveURL('/login?next=/juicebox');
    await page.getByLabel('Username').fill('albert');
    await page.getByLabel('Password').fill('bertie99');
    await page.getByRole('button', { name: 'Log in', exact: true }).click();

    await expect(page).toHaveURL('/juicebox');
    await page.getByText('New Post').click();
    await expect(page.getByRole('heading', { name: 'Create New Post' })).toBeVisible();

    await page.getByLabel('Title').fill(title);
    await page.getByLabel('Content').fill('Written by the end-to-end tests.');
    await page.getByRole('button', { name: 'Post' }).click();

    const post = page.locator('.post-list > *').filter({
      has: page.getByRole('heading', { name: title }),
    });
    await expect(post).toBeVisible();

    // Clean up so the post doesn't appear in screenshots.
    await post.getByLabel('Delete').click();
    await expect(page.getByRole('heading', { name: title })).toHaveCount(0);

    await page.getByLabel('Log Out').click();
    await expect(page.getByLabel('Log In')).toBeVisible();
  });
});

test.describe('Fitness Tracker demo', () => {
  for (const path of ['/fitness', '/fitness/routines']) {
    test(`${path} shows the public routines`, async ({ page }) => {
      await page.goto(path);

      await expect(page).toHaveTitle(/^FitnessTrackr/);
      await expect(page.getByRole('heading', { name: 'Routines', level: 1 })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Name: Chest Day' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Name: Cardio Day' })).toBeVisible();
      // Private routines stay hidden.
      await expect(page.getByRole('heading', { name: 'Name: Leg Day' })).toHaveCount(0);
    });
  }

  // The nav links are absolute, so a nested page doesn't change where they
  // point (#18).
  test('nav links point at the fitness pages from a nested page', async ({ page }) => {
    await page.goto('/fitness/routines');

    await expect(page.getByRole('link', { name: 'Activities' })).toHaveAttribute(
      'href',
      '/fitness/activities'
    );
  });

  test('lists activities', async ({ page }) => {
    await page.goto('/fitness');
    await page.getByRole('link', { name: 'Activities' }).click();

    await expect(page).toHaveURL('/fitness/activities');
    await expect(page.getByText('bench press').first()).toBeVisible();
  });

  test('logs in from the navbar and shows My Routines', async ({ page }) => {
    await page.goto('/fitness');
    await page.getByLabel('Log In').click();
    await expect(page).toHaveURL('/login?next=/fitness/my-routines');

    await page.getByLabel('Username').fill('albert');
    await page.getByLabel('Password').fill('bertie99');
    await page.getByRole('button', { name: 'Log in', exact: true }).click();

    await expect(page).toHaveURL('/fitness/my-routines');
    await expect(page.getByRole('button', { name: 'Log Out' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'My Routines', level: 1 })).toBeVisible();
    // Both of albert's routines, including the private Leg Day, and no one else's.
    await expect(page.getByRole('heading', { name: 'Name: Chest Day' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Name: Leg Day' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^Creator: / })).toHaveText([
      'Creator: albert',
      'Creator: albert',
    ]);
  });

  for (const path of ['/fitness/users/login', '/fitness/users/register']) {
    test(`${path} redirects to the shared login and lands on My Routines`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL('/login?next=/fitness/my-routines');
      await page.getByLabel('Username').fill('albert');
      await page.getByLabel('Password').fill('bertie99');
      await page.getByRole('button', { name: 'Log in', exact: true }).click();

      await expect(page).toHaveURL('/fitness/my-routines');
    });
  }

  test('loading My Routines directly stays there when signed in', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Username').fill('albert');
    await page.getByLabel('Password').fill('bertie99');
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await expect(page).toHaveURL('/');

    await page.goto('/fitness/my-routines');
    await expect(page).toHaveURL('/fitness/my-routines');
    await expect(page.getByRole('heading', { name: 'Name: Leg Day' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Log Out' })).toBeVisible();
  });

  test('adds an activity to a private routine from My Routines', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Username').fill('albert');
    await page.getByLabel('Password').fill('bertie99');
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
    await expect(page).toHaveURL('/');

    await page.goto('/fitness/my-routines');
    // Leg Day is private, so this doesn't change the public routines screenshot.
    const legDay = page
      .locator('.my-routine-container')
      .filter({ has: page.getByRole('heading', { name: 'Name: Leg Day' }) });
    await legDay.getByRole('button', { name: 'Add Activity to Routine' }).click();

    // Take whichever activity the form offers first, so a retry against the same
    // database picks one that isn't on the routine yet.
    const select = legDay.locator('select[name="add-activity"]');
    const activityName = (await select.locator('option').first().textContent()) ?? '';
    expect(activityName).not.toBe('');
    await select.selectOption({ label: activityName });
    await legDay.locator('input[name="count"]').fill('5');
    await legDay.locator('input[name="duration"]').fill('10');
    await legDay.getByRole('button', { name: 'Submit' }).click();

    await expect(legDay.getByRole('heading', { name: `Name: ${activityName}` })).toBeVisible();
  });

  test('rejects a wrong password', async ({ page, allowErrors }) => {
    allowErrors(/HTTP 400: .*\/api\/auth\/login$/, /status of 400 \(Bad Request\)/);
    await page.goto('/login');

    await page.getByLabel('Username').fill('albert');
    await page.getByLabel('Password').fill('wrongpassword');
    await page.getByRole('button', { name: 'Log in', exact: true }).click();

    await expect(page.getByRole('alert')).toHaveText('Username or password is incorrect');
  });
});

test.describe("Stranger's Things demo", () => {
  test('shows posts from the (mocked) external API', async ({ page }) => {
    await page.goto('/stranger');

    await expect(page.getByRole('heading', { name: "Stranger's Things" })).toBeVisible();
    await expect(page.getByText('Gently used canoe')).toBeVisible();
    await expect(page.getByText('Vintage record player')).toBeVisible();
  });
});
