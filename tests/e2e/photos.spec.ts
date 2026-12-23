import { test, expect } from './fixtures';

// Photos are built in several widths and formats (`photos()` in
// vite.config.mts) and rendered by <Picture>. Runs at 1280x720, 1x.

test('project photos are served as AVIF at a size that fits the card', async ({ page }) => {
  await page.goto('/');
  const images = page.locator('.individual-project img');
  await expect(images.first()).toBeAttached();

  // Offscreen images too, as waitUntilSettled does in visual.spec.ts.
  await images.evaluateAll((elements) => {
    for (const img of elements as HTMLImageElement[]) img.loading = 'eager';
  });
  await expect
    .poll(() =>
      images.evaluateAll((elements) =>
        (elements as HTMLImageElement[])
          .filter((img) => !img.complete || img.naturalWidth === 0)
          .map((img) => img.alt)
      )
    )
    .toEqual([]);

  const photos = await images.evaluateAll((elements) =>
    (elements as HTMLImageElement[]).map((img) => {
      const srcset = img.closest('picture')?.querySelector<HTMLSourceElement>('source[type="image/avif"]')?.srcset ?? '';
      const widths = Object.fromEntries(
        srcset.split(', ').map((candidate) => {
          const [url, width] = candidate.split(' ');
          return [url, parseInt(width, 10)];
        })
      );
      return {
        alt: img.alt,
        inPicture: Boolean(img.closest('picture')),
        file: new URL(img.currentSrc).pathname,
        servedWidth: widths[new URL(img.currentSrc).pathname],
        hasSize: img.hasAttribute('width') && img.hasAttribute('height'),
        // With a srcset, `sizes` sets the natural width, which the carousel's
        // layout follows. It must not exceed the photo's real width.
        extraNaturalWidth: Math.max(0, img.naturalWidth - Number(img.getAttribute('width'))),
      };
    })
  );

  expect(photos.length).toBeGreaterThan(0);
  for (const photo of photos) {
    expect.soft(photo.inPicture, photo.alt).toBe(true);
    expect.soft(photo.file, photo.alt).toMatch(/\.avif$/);
    expect.soft(photo.servedWidth, photo.alt).toBeLessThanOrEqual(960);
    expect.soft(photo.hasSize, photo.alt).toBe(true);
    expect.soft(photo.extraNaturalWidth, photo.alt).toBe(0);
  }
});

for (const path of ['/', '/about']) {
  test(`the profile photo on ${path} renders through <Picture>`, async ({ page }) => {
    await page.goto(path);

    const photo = page.locator('picture > img.personal-pic');
    await expect(photo).toHaveAttribute('alt', /\S/);
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.currentSrc)).toMatch(/\.avif$/);
  });
}
