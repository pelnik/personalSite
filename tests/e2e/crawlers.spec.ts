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

  test('llms.txt is served as text with a title, summary and the Stats links by kind', async ({ request }) => {
    const response = await request.get('/llms.txt');

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/plain');
    const text = await response.text();
    expect(text).toMatch(/^# Matthew Pelnik$/m);
    expect(text).toMatch(/^> \S/m);
    expect(text).not.toContain('{{LINKS}}');
    for (const [heading, kind] of [['Profiles', 'profile'], ['Mentions', 'mention']] as const) {
      const section = text.split(new RegExp(`^## ${heading}$`, 'm'))[1]?.split(/^## /m)[0].trim();
      const expected = STATS_LINKS.filter((link) => link.kind === kind)
        .map(({ label, href }) => `- [${label}](${href})`)
        .join('\n');
      expect(section, heading).toBe(expected || undefined);
    }
  });

  test('/about has Person structured data linking to the profiles, not mentions', async ({ page }) => {
    await page.goto('/about');

    const json = await page.locator('script[type="application/ld+json"]').textContent();
    const person = JSON.parse(json ?? '');
    expect(person['@context']).toBe('https://schema.org');
    expect(person['@type']).toBe('Person');
    expect(person.name).toBe('Matthew Pelnik');

    const aboutLinks = await page.locator('a.about-link')
      .evaluateAll((anchors) => anchors.map((a) => a.getAttribute('href')));
    const profiles = STATS_LINKS.filter((link) => link.kind === 'profile').map((link) => link.href);
    expect(person.sameAs).toEqual([...new Set([...aboutLinks, ...profiles])]);
    for (const mention of STATS_LINKS.filter((link) => link.kind === 'mention')) {
      expect(person.sameAs).not.toContain(mention.href);
    }
  });
});
