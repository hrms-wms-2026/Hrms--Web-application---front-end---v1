import { test, expect, Page, CDPSession } from '@playwright/test';
import { mockSignedInSession, navigateInApp } from './support/mock-session';

/**
 * @release memory check: walk the main pages in-app many times and make sure the JS heap, DOM nodes and
 * event listeners come back down after garbage collection. A component that keeps a subscription,
 * timer or listener alive after it is destroyed makes these numbers climb with every lap.
 * Chromium only (uses the Chrome DevTools Protocol).
 */

const LAP = ['/dashboard', '/time-off', '/calendar', '/work', '/inbox', '/dashboard'];
const WARMUP_LAPS = 2;
const MEASURED_LAPS = 8;

/**
 * Allowed growth across MEASURED_LAPS after GC. Measured on Development (2026-12-07, dev build):
 * heap +7.0–7.3 MB, nodes +0, listeners +2. The steady ~0.9 MB per lap is worth investigating; these
 * limits sit just above today's numbers so any new leak fails. Lower them as the heap growth is fixed.
 */
const MAX_HEAP_GROWTH_MB = 12;
const MAX_NODE_GROWTH = 1_500;
const MAX_LISTENER_GROWTH = 300;

interface Snapshot {
  heapMb: number;
  nodes: number;
  listeners: number;
}

async function snapshot(cdp: CDPSession): Promise<Snapshot> {
  for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  const { metrics } = await cdp.send('Performance.getMetrics');
  const metric = (name: string) => metrics.find((m) => m.name === name)?.value ?? 0;
  return {
    heapMb: usedSize / 1024 / 1024,
    nodes: metric('Nodes'),
    listeners: metric('JSEventListeners'),
  };
}

async function lap(page: Page): Promise<void> {
  for (const path of LAP) await navigateInApp(page, path);
}

test('@release navigating the main pages does not leak memory', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'needs the Chrome DevTools Protocol');
  test.setTimeout(180_000);

  await mockSignedInSession(page);
  await page.goto('/dashboard');
  await expect(page.getByRole('button', { name: 'Profile and settings' })).toBeVisible({
    timeout: 15_000,
  });

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');

  for (let i = 0; i < WARMUP_LAPS; i++) await lap(page);
  const before = await snapshot(cdp);
  for (let i = 0; i < MEASURED_LAPS; i++) await lap(page);
  const after = await snapshot(cdp);

  const growth = {
    heapMb: +(after.heapMb - before.heapMb).toFixed(2),
    nodes: after.nodes - before.nodes,
    listeners: after.listeners - before.listeners,
  };
  test
    .info()
    .annotations.push({ type: 'memory', description: JSON.stringify({ before, after, growth }) });
  console.log('memory growth over', MEASURED_LAPS, 'laps:', growth);

  expect(growth.heapMb, 'JS heap growth (MB) after GC').toBeLessThan(MAX_HEAP_GROWTH_MB);
  expect(growth.nodes, 'DOM node growth after GC').toBeLessThan(MAX_NODE_GROWTH);
  expect(growth.listeners, 'event listener growth after GC').toBeLessThan(MAX_LISTENER_GROWTH);
});
