import { test, expect } from './fixtures';
import { STATS_LINKS } from '../../src/components/Utilities/stats_links';

// The files crawlers look for, and the structured data on /about.
test.describe('crawler files', () => {
  test('robots.txt allows everything and points to the sitemap', async ({ request }) => {
    const response = await request.get('/robots.txt');

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/plain');
    const text = await response.text();
    expect(text).toMatch(/^User-agent: \*$/m);
    expect(text).not.toMatch(/^Disallow: \S/m);
    expect(text).toMatch(/^Sitemap: https:\/\/pelnik\.dev\/sitemap\.xml$/m);
  });

  test('every page in sitemap.xml exists', async ({ request, page }) => {
    const response = await request.get('/sitemap.xml');

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('xml');
    const urls = [...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (match) => match[1]
    );
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(url).toMatch(/^https:\/\/pelnik\.dev\//);
      const path = new URL(url).pathname;
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), url).toBe(200);

      // The server answers 200 for any path; only the app knows a page is
      // missing. Wait for the app to render first: toHaveCount(0) doesn't
      // wait, so on the empty shell it would pass before React renders.
      await page.goto(path);
      await expect(page.locator('.site-full-window'), url).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Page Not Found' }), url).toHaveCount(0);
    }
  });

  test('llms.txt is served as text with a title, summary and Stats profiles', async ({ request }) => {
    const response = await request.get('/llms.txt');

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/plain');
    const text = await response.text();
    expect(text).toMatch(/^# Matthew Pelnik$/m);
    expect(text).toMatch(/^> \S/m);
    const profiles = text.split(/^## Profiles$/m)[1]?.split(/^## /m)[0].trim();
    expect(profiles).toBe(STATS_LINKS.map(({ label, href }) => `- [${label}](${href})`).join('\n'));
  });

  test('/about has Person structured data linking to the same profiles', async ({ page }) => {
    await page.goto('/about');

    const json = await page.locator('script[type="application/ld+json"]').textContent();
    const person = JSON.parse(json ?? '');
    expect(person['@context']).toBe('https://schema.org');
    expect(person['@type']).toBe('Person');
    expect(person.name).toBe('Matthew Pelnik');

    await page.goto('/about/stats');
    const aboutLinks = await page.locator('a.about-link')
      .evaluateAll((anchors) => anchors.map((a) => a.getAttribute('href')));
    const statsLinks = await page.locator('a.stats-link')
      .evaluateAll((anchors) => anchors.map((a) => a.getAttribute('href')));
    expect(person.sameAs).toEqual([...new Set([...aboutLinks, ...statsLinks])]);
  });
});
