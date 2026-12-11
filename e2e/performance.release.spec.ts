import { test, expect, Page } from '@playwright/test';

/**
 * @release performance budgets on the PRODUCTION build (dist/, served by scripts/serve-dist.mjs on :4300).
 * Measures what a first-time visitor downloads and waits for on the public pages. Chromium only.
 * Lighthouse (lighthouserc.json) adds scored audits in the release gate; this spec is the hard gate.
 */

const PROD = 'http://127.0.0.1:4300';

/**
 * Budgets. Measured 2026-12-07 on Development (developer laptop, production build):
 *   /            FCP 580 ms, LCP 712 ms, DCL 165 ms, TBT 232 ms, CLS 0, JS 528 KB, 29 requests
 *   /auth/login  FCP 304 ms, LCP 304 ms, DCL 149 ms, TBT  14 ms, CLS 0, JS 424 KB, 31 requests
 * Timings leave room for slower CI runners (Core Web Vitals "good" limits for FCP/LCP/CLS); JS size and
 * request count are tight so bundle growth is caught. Each run logs its numbers in the test annotations.
 */
const BUDGET = {
  fcpMs: 1_800,
  lcpMs: 2_500,
  domContentLoadedMs: 1_500,
  totalBlockingMs: 600,
  cls: 0.1,
  /** Uncompressed JS executed before the page is usable (initial + lazy chunks of the route). */
  scriptKb: 700,
  requests: 45,
};

interface Vitals {
  fcpMs: number;
  lcpMs: number;
  domContentLoadedMs: number;
  totalBlockingMs: number;
  cls: number;
  scriptKb: number;
  requests: number;
}

async function measure(page: Page, path: string): Promise<Vitals> {
  await page.addInitScript(() => {
    const w = window as unknown as { __lcp: number; __cls: number; __tbt: number };
    w.__lcp = 0;
    w.__cls = 0;
    w.__tbt = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) w.__lcp = e.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[]) {
        if (!e.hadRecentInput) w.__cls += e.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) w.__tbt += Math.max(0, e.duration - 50);
    }).observe({ type: 'longtask', buffered: true });
  });
  // The public pages call a few APIs (e.g. Google sign-in config); answer them so no request leaves.
  await page.route(/\/api\//, (route) =>
    route.fulfill({ status: 404, contentType: 'application/problem+json', body: '{"status":404}' }),
  );

  await page.goto(`${PROD}${path}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  return page.evaluate(() => {
    const w = window as unknown as { __lcp: number; __cls: number; __tbt: number };
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const scriptBytes = resources
      .filter((r) => r.initiatorType === 'script' || /\.m?js(\?|$)/.test(r.name))
      .reduce((sum, r) => sum + (r.decodedBodySize || 0), 0);
    return {
      fcpMs: Math.round(fcp),
      lcpMs: Math.round(w.__lcp),
      domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd),
      totalBlockingMs: Math.round(w.__tbt),
      cls: +w.__cls.toFixed(3),
      scriptKb: Math.round(scriptBytes / 1024),
      requests: resources.length + 1,
    };
  });
}

for (const path of ['/', '/auth/login']) {
  test(`@release ${path} stays within its performance budget`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Chromium-only performance APIs');
    test.skip(
      !process.env.E2E_PROD_PREVIEW,
      'needs the production build: npx ng build, then E2E_PROD_PREVIEW=1 npm run e2e:release',
    );
    const vitals = await measure(page, path);
    test.info().annotations.push({ type: 'performance', description: JSON.stringify(vitals) });
    console.log(`performance ${path}:`, vitals);

    for (const key of Object.keys(BUDGET) as (keyof Vitals)[]) {
      expect(vitals[key], `${key} on ${path}`).toBeLessThanOrEqual(BUDGET[key]);
    }
  });
}
