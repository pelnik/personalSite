import { test, expect } from './fixtures';
import { STATS_LINKS } from '../../src/components/Utilities/stats_links';

const PROJECT_LINKS = [
  '/portfolio/ZooClicker/index.html',
  '/fitness',
  '/scents',
  '/snake',
  '/juicebox',
  '/stranger',
  '/api/fitness/docs',
  '/api/juicebox/docs',
  '/portfolio/DeucesWild/index.html',
  '/cw',
];

test.describe('main site', () => {
  for (const path of ['/', '/portfolio']) {
    test(`${path} shows the intro and the project list`, async ({ page }) => {
      await page.goto(path);

      await expect(page).toHaveTitle(/^Homepage - Matthew Pelnik/);
      await expect(page.getByRole('link', { name: 'Matthew Pelnik' })).toBeVisible();
      await expect(page.locator('img.personal-pic')).toBeVisible();
      await expect(page.locator('.about-text')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Web Projects' })).toBeVisible();

      const hrefs = await page
        .locator('#project-container a[href^="/"]')
        .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
      expect(hrefs.at(-1)).toBe('/cw');
      expect(new Set(hrefs)).toEqual(new Set(PROJECT_LINKS));

      // Every image, including the project screenshots, actually loaded.
      const images = page.locator('img');
      expect(await images.count()).toBeGreaterThan(10);
      for (const image of await images.all()) {
        await image.scrollIntoViewIfNeeded();
        await expect
          .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
          .toBeGreaterThan(0);
      }
    });
  }

  test('/about shows the photo and the links', async ({ page }) => {
    await page.goto('/about');

    await expect(page).toHaveTitle(/^About - Matthew Pelnik/);
    await expect(page.locator('img.about-page-pic')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Links' })).toBeVisible();
    await expect(page.locator('.about-link-card').first()).toBeVisible();
  });

  test('the header About button opens /about', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('link', { name: 'About', exact: true }).click();

    await expect(page).toHaveURL('/about');
    await expect(page.getByRole('heading', { name: 'Links' })).toBeVisible();
  });

  test('Stats opens an overlay at /about/stats, and the X closes it', async ({ page }) => {
    await page.goto('/about');

    await page.getByRole('link', { name: 'Stats' }).click();
    await expect(page).toHaveURL('/about/stats');
    await expect(page).toHaveTitle(/^Stats - Matthew Pelnik/);
    const overlay = page.getByRole('dialog', { name: 'Stats' });
    await expect(overlay).toBeVisible();
    await expect(overlay.getByRole('heading', { name: 'Links' })).toBeVisible();

    const items = overlay.getByRole('list', { name: 'Links' }).getByRole('listitem');
    await expect(items).toHaveCount(STATS_LINKS.length);
    for (const [index, { label, href }] of STATS_LINKS.entries()) {
      const item = items.nth(index);
      const profile = item.locator('a.stats-link');
      await expect(profile).toHaveText(label);
      await expect(profile).toHaveAttribute('href', href);
      await expect(profile).toHaveAttribute('target', '_blank');

      const archive = item.locator('a.archive-link');
      await expect(archive).toHaveText('archived');
      await expect(archive).toHaveAttribute('href', `https://web.archive.org/web/${href}`);
      await expect(archive).toHaveAttribute('target', '_blank');
    }

    await page.getByRole('link', { name: 'Close stats' }).click();
    await expect(page).toHaveURL('/about');
    await expect(page).toHaveTitle(/^About - Matthew Pelnik/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('/about/stats loads directly over the About page, and Escape closes it', async ({ page }) => {
    await page.goto('/about/stats');

    await expect(page).toHaveTitle(/^Stats - Matthew Pelnik/);
    await expect(page.getByRole('dialog', { name: 'Stats' })).toBeVisible();
    await expect(page.locator('img.about-page-pic')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page).toHaveURL('/about');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('an unknown path shows the 404 page', async ({ page }) => {
    await page.goto('/this/page/does-not-exist');

    await expect(page).toHaveTitle(/^Oh no 404!/);
    await expect(page.getByRole('heading', { name: 'Page Not Found' })).toBeVisible();

    await page.getByRole('link', { name: 'here' }).first().click();
    await expect(page).toHaveURL('/');
  });

  test('the header name links home', async ({ page }) => {
    await page.goto('/about');
    await page.goto('/this-is-not-a-page');

    await page.getByRole('link', { name: 'Matthew Pelnik' }).click();

    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { name: 'Web Projects' })).toBeVisible();
  });

  test('API docs pages render', async ({ page }) => {
    await page.goto('/api/fitness/docs');
    await expect(page).toHaveTitle(/^Fitness Tracker API Documentation/);
    await expect(
      page.getByRole('heading', { name: 'Fitness Tracker API Documentation' })
    ).toBeVisible();

    await page.goto('/api/juicebox/docs');
    await expect(page).toHaveTitle(/^JuiceBox API Documentation/);
    await expect(page.getByRole('heading', { name: 'Juicebox API Documentation' })).toBeVisible();
  });

  test('the Snake game starts and draws the board', async ({ page }) => {
    await page.goto('/snake');

    await expect(page).toHaveTitle(/^Classic Snake Game/);
    await expect(page.getByRole('heading', { name: 'Classic Snake' })).toBeVisible();
    await expect(page.locator('#game-content > *').first()).toBeAttached();

    await page.getByRole('button', { name: 'Start' }).click();
    await expect(page.locator('#points')).toHaveText(/^Points: \d+$/);
  });

  test('the Snake home button goes back to the portfolio', async ({ page }) => {
    await page.goto('/snake');

    await page.getByAltText('home icon').click();

    await expect(page).toHaveURL('/portfolio');
  });
});

test.describe('site menu', () => {
  test('lists sections and closes after navigating to Diagnostics', async ({ page }) => {
    await page.goto('/');
    const button = page.getByRole('button', { name: 'Menu' });
    const panel = page.locator('#site-menu-panel');

    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(panel).toHaveCount(0);
    await expect(page.locator('#right-navbar').getByRole('link', { name: 'About' })).toBeVisible();
    await expect(page.locator('#footer-parent').getByRole('link', { name: 'Diagnostics' })).toHaveCount(0);

    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(panel.getByRole('link')).toHaveText(['Home', 'About', 'Diagnostics', 'Log in']);
    await expect(panel.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    await panel.getByRole('link', { name: 'Diagnostics' }).click();
    await expect(page).toHaveURL('/diagnostics');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(panel).toHaveCount(0);
  });

  test('opens by keyboard and Escape closes it and focuses the button', async ({ page }) => {
    await page.goto('/about');
    const button = page.getByRole('button', { name: 'Menu' });
    await page.locator('#right-navbar').getByRole('link', { name: 'About' }).focus();
    await page.keyboard.press('Tab');
    await expect(button).toBeFocused();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Home', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await expect(button).toBeFocused();
  });

  test('clicking outside closes the menu', async ({ page }) => {
    await page.goto('/about');
    const button = page.getByRole('button', { name: 'Menu' });
    await button.click();
    await page.getByRole('heading', { name: 'Links' }).click();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  test('fits in a 360px viewport', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/about');
    await page.getByRole('button', { name: 'Menu' }).click();
    const panel = page.getByRole('navigation', { name: 'Site' });
    await expect(panel).toBeInViewport({ ratio: 1 });
  });
});

// Every project has a way back to the main site, on any of its pages. The ones
// with their own navbar say "pelnik.dev"; a few older ones have a home icon.
test.describe('projects link to the main site', () => {
  const MAIN_SITE_LINK = 'a[href="/"], a[href="/portfolio"]';
  const PAGES = [
    ...PROJECT_LINKS,
    '/portfolio/qwirty/index.html',
    '/fitness/activities',
    '/juicebox/post',
    '/scents/cart',
    '/stranger/login',
  ];

  for (const width of [1280, 360]) {
    for (const path of PAGES) {
      test(`${path} at ${width}px`, async ({ page, allowErrors }) => {
        // KNOWN BUG: at phone width snakeGame.js looks up a board square that
        // doesn't exist and throws.
        if (path === '/snake' && width === 360) allowErrors(/reading 'classList'/);
        await page.setViewportSize({ width, height: 800 });
        await page.goto(path);

        const link = page.locator(MAIN_SITE_LINK).first();
        await expect(link).toBeInViewport({ ratio: 1 });
        await link.click();

        await expect(page).toHaveURL(/^https?:\/\/[^/]+\/(portfolio)?$/);
        await expect(page.getByRole('heading', { name: 'Web Projects' })).toBeVisible();
      });
    }
  }
});

test.describe('legacy static pages', () => {
  for (const path of [
    '/portfolio/ZooClicker/index.html',
    '/portfolio/DeucesWild/index.html',
    '/portfolio/qwirty/index.html',
  ]) {
    test(`${path} loads with all of its assets`, async ({ page }) => {
      const response = await page.goto(path);

      expect(response?.status()).toBe(200);
      await expect(page.locator('body')).not.toBeEmpty();
      await page.waitForLoadState('networkidle');
    });
  }
});
