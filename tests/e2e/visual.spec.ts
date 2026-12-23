import { test, expect, loginAs } from './fixtures';
import { showcase } from './fixtures/showcase';
import type { Page, Locator } from '@playwright/test';

// Full-page screenshots of every page, compared against baselines taken from
// the CRA build. Local only: baselines are platform-specific (-darwin), and
// font rendering differs between operating systems.
//
// Create or refresh baselines (only when a visual change is intended):
//   npx playwright test --project=visual-desktop --project=visual-mobile --update-snapshots

type Shot = {
  name: string;
  path: string;
  heading?: string | RegExp;
  // Parts of the page that change on every load.
  mask?: (page: Page) => Locator[];
  // Pre-existing errors, by Playwright project name.
  knownErrors?: Record<string, RegExp[]>;
};

const SHOTS: Shot[] = [
  { name: 'home', path: '/', heading: 'Web Projects' },
  { name: 'cw', path: '/cw', heading: 'CW Trainer' },
  { name: 'cw-feedback', path: '/cw?mode=feedback', heading: 'CW Trainer' },
  { name: 'about', path: '/about', heading: 'Links' },
  { name: 'about-stats', path: '/about/stats', heading: 'Stats' },
  { name: 'not-found', path: '/no-such-page', heading: 'Page Not Found' },
  {
    name: 'snake',
    path: '/snake',
    heading: 'Classic Snake',
    mask: (page) => [page.locator('#game-content')],
    // KNOWN BUG: at phone width snakeGame.js looks up a board square that
    // doesn't exist and throws.
    knownErrors: { 'visual-mobile': [/reading 'classList'/] },
  },
  { name: 'docs-fitness', path: '/api/fitness/docs', heading: 'Fitness Tracker API Documentation' },
  { name: 'docs-juicebox', path: '/api/juicebox/docs', heading: 'Juicebox API Documentation' },
  { name: 'juicebox', path: '/juicebox', heading: 'Third Post' },
  { name: 'juicebox-login', path: '/login?next=/juicebox', heading: 'Log in' },
  { name: 'fitness-routines', path: '/fitness', heading: 'Name: Chest Day' },
  { name: 'fitness-activities', path: '/fitness/activities' },
  { name: 'fitness-login', path: '/fitness/users/login', heading: 'Log in' },
  { name: 'scents', path: '/scents', heading: 'Products' },
  { name: 'scents-product', path: '/scents/products/1', heading: 'Blue Jasmine' },
  { name: 'stranger', path: '/stranger', heading: "Stranger's Things" },
  { name: 'legacy-zoo-clicker', path: '/portfolio/ZooClicker/index.html' },
  { name: 'legacy-deuces-wild', path: '/portfolio/DeucesWild/index.html' },
  { name: 'legacy-qwirty', path: '/portfolio/qwirty/index.html' },
];

async function waitUntilSettled(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  // Lazy and offscreen images: load them all before the full-page shot.
  await page.evaluate(async () => {
    await Promise.all(
      Array.from(document.images, (img) => {
        img.loading = 'eager';
        // Resolve on error too, so a broken image fails through the error
        // fixture with its URL instead of hanging until the timeout.
        return img.complete
          ? null
          : new Promise((done) => {
              img.addEventListener('load', done, { once: true });
              img.addEventListener('error', done, { once: true });
            });
      })
    );
  });
}

for (const shot of SHOTS) {
  test(shot.name, async ({ page, allowErrors }, testInfo) => {
    allowErrors(...(shot.knownErrors?.[testInfo.project.name] ?? []));
    await page.goto(shot.path);
    if (shot.heading) {
      await expect(page.getByRole('heading', { name: shot.heading }).first()).toBeVisible();
    }
    await waitUntilSettled(page);

    await expect(page).toHaveScreenshot(`${shot.name}.png`, {
      fullPage: true,
      mask: shot.mask?.(page),
    });
  });
}

test('cw-showcase', async ({ page }) => {
  await page.goto('/cw');
  const heading = page.getByRole('heading', { name: "Matt's practice" });
  await expect(heading).toBeVisible();
  await expect(page.getByRole('group', { name: 'Session accuracy' }).getByText('L2', { exact: true })).toBeVisible();
  await waitUntilSettled(page);
  if ((page.viewportSize()?.width ?? Infinity) <= 600) {
    const table = page.locator('.cw-stats-showcase .cw-stats-table-wrap');
    await expect(table.getByRole('columnheader', { name: 'vs baseline' })).toBeVisible();
    expect(await table.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  }
  await heading.evaluate((element) => element.scrollIntoView({ block: 'start' }));
  await expect(page).toHaveScreenshot('cw-showcase.png');
});

test('deals', async ({ page }) => {
  await loginAs(page, 'e2e-admin', 'adminpass1');
  await page.goto('/deals/all?sort=price');
  await expect(page.getByRole('article')).toHaveCount(25);
  await waitUntilSettled(page);
  await expect(page).toHaveScreenshot('deals.png', { fullPage: true, mask: [page.getByRole('article').locator('time')] });
});

test('deal-finder', async ({ page }) => {
  // Fixed numbers and dates, so the charts look the same every day.
  await page.route('**/api/deals/showcase', (route) => route.fulfill({ json: { showcase } }));
  await page.goto('/deal-finder');
  await expect(page.locator('svg.recharts-surface')).toHaveCount(2);
  // The page scrolls inside its own box, which `fullPage` doesn't see (#177),
  // so make the window tall enough for all of it.
  const height = await page.locator('.site-full-window').evaluate((root) => root.scrollHeight);
  await page.setViewportSize({ width: page.viewportSize()?.width ?? 1280, height });
  await waitUntilSettled(page);
  await expect(page).toHaveScreenshot('deal-finder.png');
});

test('menu-open', async ({ page }) => {
  await page.goto('/about');
  await waitUntilSettled(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('navigation', { name: 'Site' })).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot('menu-open.png');
});
