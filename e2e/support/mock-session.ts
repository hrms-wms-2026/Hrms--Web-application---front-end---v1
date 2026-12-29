import { Page } from '@playwright/test';
import type { AuthResponseDto } from '../../src/app/core/auth/models/dto/auth-response.dto';

/**
 * A signed-in session with no backend: every API, SignalR and backend-port request is answered here, so
 * nothing reaches https://localhost:7229. Unknown API calls get an empty 404 problem response, which the
 * app must survive; tests register specific mocks after this one (later routes win in Playwright).
 */

export const WORKSPACE = { slug: 'acme', display_name: 'Acme Corp' };

/** Broad enough for every main route guard (dashboard, work, time-off, calendar, inbox, people, organization). */
export const ALL_MODULES = [
  'worksync_foundation',
  'projects',
  'objectives_milestones',
  'tasks',
  'boards',
  'planning_sprints',
  'core_hr',
  'calendar',
  'leave',
  'org_structure',
];

export const ALL_PERMISSIONS = [
  'employees:write',
  'calendar:read',
  'leave:read-own',
  'leave:read-team',
  'org:read',
  'inbox:read',
];

export function signedInUser(overrides: Partial<AuthResponseDto> = {}): AuthResponseDto {
  return {
    authenticated: true,
    user: { email: 'employee@acme.com' },
    permissions: ALL_PERMISSIONS,
    active_modules: ALL_MODULES,
    must_change_password: false,
    mfa_required: false,
    legal_acceptance_required: false,
    pending_legal_documents: null,
    expires_at: null,
    continue_url: null,
    workspace: WORKSPACE,
    ...overrides,
  };
}

const isBackendCall = (url: URL): boolean =>
  url.port === '7229' ||
  url.pathname.startsWith('/api/') ||
  url.pathname.startsWith('/ws') ||
  url.pathname.startsWith('/hubs/');

export async function mockJson(
  page: Page,
  urlPattern: string,
  body: unknown,
  status = 200,
): Promise<void> {
  await page.route(urlPattern, (route) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }),
  );
}

/** Signs the user in (via /auth/me) and answers every other backend call. Returns a logout switch. */
export async function mockSignedInSession(
  page: Page,
  user: AuthResponseDto = signedInUser(),
): Promise<{ signOut: () => void }> {
  let signedIn = true;

  await page.route(isBackendCall, (route) =>
    route.fulfill({
      status: 404,
      contentType: 'application/problem+json',
      body: JSON.stringify({ status: 404, title: 'Not mocked in e2e' }),
    }),
  );
  await page.routeWebSocket(/\/(ws|hubs)\//, () => {
    /* never connect: realtime is not under test */
  });

  await page.route('**/api/v1/auth/me', (route) =>
    signedIn
      ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(user) })
      : route.fulfill({
          status: 401,
          contentType: 'application/problem+json',
          body: '{"status":401}',
        }),
  );
  await page.route('**/api/v1/auth/logout', (route) => {
    signedIn = false;
    return route.fulfill({ status: 204 });
  });
  await mockJson(page, '**/api/v1/org/legal-entities*', [
    {
      id: 'legal-1',
      name: 'Acme Corp',
      companyCode: 'ACME',
      logoFileId: null,
      isActive: true,
      isPrimary: true,
    },
  ]);

  return { signOut: () => (signedIn = false) };
}

/** In-app navigation (no reload), so heap and listeners carry over between pages like a real session. */
export async function navigateInApp(page: Page, path: string): Promise<void> {
  await page.evaluate((target) => {
    window.history.pushState({}, '', target);
    window.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, path);
  await page.waitForURL((url) => url.pathname === path);
  await page.waitForLoadState('networkidle');
}
