import 'dotenv/config';
import { defineConfig, devices } from '@playwright/test';
import useLocalDatabaseDefaults from './tests/support/localDatabases';
import { checkoutId } from './tests/support/testDatabases.js';

// The web server (seed and server.js) inherits these, so e2e runs work in a
// clone without a .env.
useLocalDatabaseDefaults();

// End-to-end tests against the built site (build/) served by the real Express
// server. Run `npm run build` first; `npm run test:e2e` does both.
//
// Projects:
//   functional  - behavior checks; runs in CI
//   visual      - full-page screenshot comparisons; local only, because font
//                 rendering differs between operating systems
// Each checkout gets a port in 3100–3999; E2E_PORT resolves rare collisions.
const PORT = Number(process.env.E2E_PORT) || 3100 + (parseInt(checkoutId().slice(0, 4), 16) % 900);

export default defineConfig({
  testDir: './tests/e2e',
  // Serial: the demo apps share one database, and screenshots must not catch
  // data another test created a moment ago.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}-{projectName}{-platform}{ext}',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  expect: {
    toHaveScreenshot: { animations: 'disabled', maxDiffPixelRatio: 0.001 },
  },
  projects: [
    {
      name: 'functional',
      testIgnore: /visual\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } },
    },
    {
      name: 'visual-desktop',
      testMatch: /visual\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'visual-mobile',
      testMatch: /visual\.spec\.ts/,
      use: { ...devices['Pixel 7'] },
    },
  ],
  webServer: {
    command: 'node tests/e2e/seed.js && node --require ./tests/e2e/e2eEnv.js server.js',
    url: `http://localhost:${PORT}/api/fitness/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      NODE_ENV: 'development',
      HTTP_PORT: String(PORT),
      // The scents API creates its Stripe client at startup and throws without
      // a key. A dummy key also keeps a real one from .env out of e2e runs.
      STRIPE_KEY: 'sk_test_e2e_dummy',
      // Login and registration sign tokens with this. Keep an exported key (CI
      // sets one); otherwise use a test-only key, as Jest does.
      JWT_SECRET: process.env.JWT_SECRET || 'e2e-jwt-secret',
      CW_SHOWCASE_USERNAME: 'sandra',
      DEALS_SOURCES: 'gsa=www.gsaauctions.gov,shop=shop.example.com',
      DEALS_SHOWCASE: 'true',
      ACME_WEBROOT: 'tests/e2e/fixtures/acme',
    },
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
