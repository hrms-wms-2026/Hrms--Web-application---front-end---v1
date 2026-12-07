import { defineConfig, devices } from '@playwright/test';

/**
 * Local: `npm run e2e` starts `npm start` (crownus.test certs) or reuses a running dev server.
 * CI:    the workflow writes a throwaway self-signed cert to .certs/ and the dev server is started with
 *        plain `ng serve` (same HTTPS, no crownus.test host binding).
 *
 * E2E_ALL_BROWSERS=1 adds Firefox and WebKit (the release gate does this).
 * Tests tagged @release (memory) run only in the release gate: `npm run e2e:release`.
 */
const allBrowsers = !!process.env.E2E_ALL_BROWSERS;

/**
 * Quarantine: specs that already fail on origin/Development because the UI moved on (2026-12-07). CI skips
 * them so the pipeline gates new breakage; they still run locally and with E2E_RUN_QUARANTINED=1.
 * Fix a spec, then delete its line here. This list may only shrink.
 */
const QUARANTINED: RegExp[] = [];
const quarantine = process.env.CI && !process.env.E2E_RUN_QUARANTINED ? QUARANTINED : [];

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'html',
  use: {
    // Local dev (`npm start`) is HTTPS-only (ng serve --ssl true); the self-signed cert requires
    // ignoreHTTPSErrors since Chromium doesn't trust it by default.
    baseURL: 'https://localhost:4200',
    ignoreHTTPSErrors: true,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      grepInvert: quarantine.length ? quarantine : undefined,
    },
    ...(allBrowsers
      ? [
          {
            name: 'firefox',
            use: { ...devices['Desktop Firefox'] },
            grepInvert: [/@release/, ...quarantine],
          },
          {
            name: 'webkit',
            use: { ...devices['Desktop Safari'] },
            grepInvert: [/@release/, ...quarantine],
          },
        ]
      : []),
  ],
  webServer: [
    {
      command: process.env.CI ? 'npx ng serve --port 4200' : 'npm start',
      url: 'https://localhost:4200',
      ignoreHTTPSErrors: true,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    // E2E_PROD_PREVIEW=1: also serve the production build (dist/) for the @release performance spec.
    ...(process.env.E2E_PROD_PREVIEW
      ? [
          {
            command: 'node scripts/serve-dist.mjs 4300',
            url: 'http://127.0.0.1:4300',
            reuseExistingServer: !process.env.CI,
            timeout: 30_000,
          },
        ]
      : []),
  ],
});
