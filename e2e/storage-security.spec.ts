import { test, expect, Page } from '@playwright/test';
import { mockSignedInSession, navigateInApp } from './support/mock-session';

/**
 * Browser storage and client-side security, checked on every PR into Development.
 * All API calls are mocked (see support/mock-session.ts); no backend is needed.
 */

/** Keys that hold data about the signed-in user or tenant and must not outlive the session. */
const USER_SPECIFIC_KEYS = [
  'crownus.selected_legal_entity_id',
  'crownus.quick_search_recent',
  'crownus.singleHostTenant',
];

/** Total size budget for localStorage + sessionStorage, in characters (UTF-16 code units). */
const STORAGE_BUDGET = 50_000;

const SECRET_LIKE =
  /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}|bearer\s|password|refresh_?token|access_?token|id_?token/i;

async function dumpStorage(page: Page): Promise<Record<string, string>> {
  return page.evaluate(() => {
    const out: Record<string, string> = {};
    for (const store of [localStorage, sessionStorage]) {
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i)!;
        out[key] = store.getItem(key) ?? '';
      }
    }
    return out;
  });
}

function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

test.describe('Storage & client security', () => {
  test('no secrets in Web Storage or script-readable cookies after sign-in', async ({ page }) => {
    await mockSignedInSession(page);
    await page.goto('/dashboard');
    await expect(page.getByRole('button', { name: 'Profile and settings' })).toBeVisible({
      timeout: 15_000,
    });

    for (const path of ['/time-off', '/calendar', '/work']) await navigateInApp(page, path);

    const storage = await dumpStorage(page);
    for (const [key, value] of Object.entries(storage)) {
      expect(`${key}=${value}`, `storage key "${key}" looks like a secret`).not.toMatch(
        SECRET_LIKE,
      );
    }
    const cookies = await page.evaluate(() => document.cookie);
    expect(cookies, 'auth cookies must be HttpOnly (not readable from script)').not.toMatch(
      SECRET_LIKE,
    );
  });

  test('storage stays under its size budget', async ({ page }) => {
    await mockSignedInSession(page);
    await page.goto('/dashboard');
    await expect(page.getByRole('button', { name: 'Profile and settings' })).toBeVisible({
      timeout: 15_000,
    });
    for (const path of ['/time-off', '/calendar', '/work', '/dashboard'])
      await navigateInApp(page, path);

    const storage = await dumpStorage(page);
    const size = Object.entries(storage).reduce((sum, [k, v]) => sum + k.length + v.length, 0);
    expect(size).toBeLessThan(STORAGE_BUDGET);
  });

  test('corrupt or oversized stored values do not break the app', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.addInitScript(() => {
      const garbage = '{not json';
      for (const key of [
        'crownus.color.mode',
        'crownus.theme.preset',
        'crownus.sub_sidebar_collapsed',
        'crownus.mobile_nav_pinned',
        'crownus.mobile_nav_recent',
        'crownus.quick_search_recent',
        'crownus.teamProgress.period',
        'crownus.selected_legal_entity_id',
        'employee_list_columns',
        'projects_view_mode',
        'inbox.detailsHidden',
      ]) {
        localStorage.setItem(key, garbage);
      }
      sessionStorage.setItem('crownus.sessionLossReloadAt', 'NaN');
    });
    await mockSignedInSession(page);

    await page.goto('/dashboard');
    await expect(page.getByRole('button', { name: 'Profile and settings' })).toBeVisible({
      timeout: 15_000,
    });
    await navigateInApp(page, '/work');
    await navigateInApp(page, '/inbox');

    expect(errors, 'uncaught errors from corrupt storage').toEqual([]);
  });

  test('the app still starts when Web Storage throws (private mode / quota)', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.addInitScript(() => {
      const fail = () => {
        throw new DOMException('Storage disabled in e2e', 'SecurityError');
      };
      for (const store of [Storage.prototype]) {
        store.getItem = fail;
        store.setItem = fail;
        store.removeItem = fail;
      }
    });
    await mockSignedInSession(page);

    await page.goto('/dashboard');
    await expect(page.getByRole('button', { name: 'Profile and settings' })).toBeVisible({
      timeout: 15_000,
    });

    expect(errors, 'uncaught errors when storage is unavailable').toEqual([]);
  });

  test('logging out clears user-specific storage', async ({ page }) => {
    // AuthStore.logout() clears these via clearUserScopedStorage() (core/auth/utils/user-scoped-storage.ts).
    await mockSignedInSession(page);
    await page.goto('/dashboard');
    await expect(page.getByRole('button', { name: 'Profile and settings' })).toBeVisible({
      timeout: 15_000,
    });
    await page.evaluate(() => {
      localStorage.setItem('crownus.quick_search_recent', JSON.stringify(['person-1']));
      localStorage.setItem('crownus.selected_legal_entity_id', 'legal-1');
      localStorage.setItem('crownus.color.mode', 'dark');
    });

    await page.getByRole('button', { name: 'Profile and settings' }).click();
    await page
      .getByRole('menuitem', { name: 'Log out' })
      .or(page.getByRole('button', { name: 'Log out' }))
      .click();
    await expect(page).toHaveURL(/\/auth\/login|\/$/, { timeout: 15_000 });

    const storage = await dumpStorage(page);
    const left = Object.keys(storage).filter((k) => USER_SPECIFIC_KEYS.includes(k));
    expect(left, 'user-specific keys left after logout').toEqual([]);
    expect(storage['crownus.color.mode'], 'device preferences survive logout').toBe('dark');
  });
});
