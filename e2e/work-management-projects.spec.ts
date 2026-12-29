import { test, expect, Page } from '@playwright/test';
import type { AuthResponseDto } from '../src/app/core/auth/models/dto/auth-response.dto';
import type {
  ProjectDetailDto,
  ProjectListItemDto,
} from '../src/app/modules/work/models/dto/project.dto';
import type { ObjectiveTreeItemDto } from '../src/app/modules/work/models/dto/objective-tree.dto';

/**
 * End-to-end coverage for the Work Management Projects module: nav gating on the Work modules,
 * the project list (with filters), Create Project, Project Detail, and the read-only milestone
 * drill-down. All API calls are mocked via page.route — only real browser navigation/rendering
 * is exercised, matching the auth-happy-path.spec.ts convention in this same folder.
 */

const WORKSPACE = { slug: 'acme', display_name: 'Acme Corp' };
const USER_EMAIL = 'lead@acme.com';

function authResponse(overrides: Partial<AuthResponseDto> = {}): AuthResponseDto {
  return {
    authenticated: true,
    user: { email: USER_EMAIL },
    permissions: ['projects:access'],
    active_modules: ['worksync_foundation', 'projects', 'objectives_milestones'],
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

async function mockJson(page: Page, urlPattern: string, body: unknown): Promise<void> {
  await page.route(urlPattern, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) }),
  );
}

/** Mocks the two calls every authenticated layout render makes, regardless of which page loads, and fails the rest. */
async function mockSessionAndLayout(page: Page, auth: AuthResponseDto): Promise<void> {
  // Any API or realtime-hub call a test does not mock fails, as it would with no backend running:
  // nothing reaches a real server. Routes registered later take precedence over these.
  await page.route('**/api/v1/**', (route) => route.abort());
  await page.route('**/hubs/**', (route) => route.abort());
  await mockJson(page, '**/api/v1/auth/me', auth);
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
}

/** A workspace with none of the Work modules switched on: the Work nav item and /work are gated on them. */
const NO_WORK_MODULES = { active_modules: ['leave'] };

const PROJECT_LEAD: ProjectListItemDto = {
  id: 'p1',
  name: 'Website Revamp',
  identifier: 'WEB',
  categoryId: 'cat1',
  description: 'Rebuild the site',
  leadId: 'u1',
  startDate: '2026-08-01',
  targetDate: '2026-12-01',
  color: null,
  isActive: true,
  allocatedHours: 40,
  completedHours: 10,
  isLead: true,
  isAchieved: false,
  achievedAt: null,
  updatedAt: null,
  logoFileId: null,
  labels: [],
  members: [],
  memberCount: 1,
};

const PROJECT_DETAIL: ProjectDetailDto = {
  ...PROJECT_LEAD,
  actualHours: 0,
  createdAt: '2026-08-01T00:00:00Z',
};

const DEFAULT_OBJECTIVE: ObjectiveTreeItemDto = {
  id: 'o1',
  parentObjectiveId: null,
  isDefault: true,
  title: 'Default',
  ownerId: 'u1',
  startDate: '2026-08-01',
  endDate: '2026-12-01',
  allocatedHours: 40,
  completedHours: 10,
  isActive: true,
  isAchieved: false,
  progress: 25,
  ownerName: 'Jane Doe',
  isOwner: false,
};

const CATEGORIES = [{ id: 'cat1', name: 'Backend' }];

test.describe('Work Management - Projects', () => {
  test('Work nav item is visible when a Work module is on, and opens the project list', async ({
    page,
  }) => {
    await mockSessionAndLayout(page, authResponse());
    await mockJson(page, '**/api/v1/work/projects/mine*', {
      items: [PROJECT_LEAD],
      pageNumber: 1,
      pageSize: 20,
      totalCount: 1,
      totalPages: 1,
      hasNext: false,
      hasPrevious: false,
    });
    await mockJson(page, '**/api/v1/work/project-categories*', CATEGORIES);

    await page.goto('/dashboard');
    const workLink = page.getByRole('link', { name: 'Work' });
    await expect(workLink).toBeVisible();
    await workLink.click();

    await expect(page).toHaveURL(/\/work$/);
    await expect(page.getByTestId('project-row-name')).toHaveText('Website Revamp');
    await expect(
      page.getByTestId('project-list-row').getByText('WEB', { exact: true }),
    ).toBeVisible();
  });

  test('Work nav item is hidden when no Work module is on', async ({ page }) => {
    await mockSessionAndLayout(page, authResponse(NO_WORK_MODULES));

    await page.goto('/dashboard');
    // Wait for the nav to render, so the count below is not read off an empty page.
    await expect(page.getByRole('link', { name: 'Home' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Work' })).toHaveCount(0);
  });

  test('redirects away from /work when navigated directly with no Work module on', async ({
    page,
  }) => {
    await mockSessionAndLayout(page, authResponse(NO_WORK_MODULES));

    await page.goto('/work');
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test('shows the empty state when the caller has no projects', async ({ page }) => {
    await mockSessionAndLayout(page, authResponse());
    await mockJson(page, '**/api/v1/work/projects/mine*', {
      items: [],
      pageNumber: 1,
      pageSize: 20,
      totalCount: 0,
      totalPages: 0,
      hasNext: false,
      hasPrevious: false,
    });
    await mockJson(page, '**/api/v1/work/project-categories*', CATEGORIES);

    await page.goto('/work');
    await expect(page.getByText('No projects yet')).toBeVisible();
    // Without projects:create the server would reject the wizard, so it is not offered.
    await expect(page.getByRole('button', { name: '+ Create project' })).toHaveCount(0);
  });

  test('creates a project via the Create popup and the new project appears in the list', async ({
    page,
  }) => {
    await mockSessionAndLayout(
      page,
      authResponse({ permissions: ['projects:access', 'projects:create'] }),
    );

    let created = false;
    await page.route('**/api/v1/work/projects/mine*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: created ? [PROJECT_LEAD] : [],
          pageNumber: 1,
          pageSize: 20,
          totalCount: created ? 1 : 0,
          totalPages: created ? 1 : 0,
          hasNext: false,
          hasPrevious: false,
        }),
      }),
    );
    await mockJson(page, '**/api/v1/work/project-categories*', CATEGORIES);
    await page.route('**/api/v1/work/projects', (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      created = true;
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ project: { id: 'p1', name: 'Website Revamp' } }),
      });
    });

    // The team's max hours for the picked dates: 1 person (the creator) x 9 working days x 8h.
    let capacityBody: unknown;
    await page.route('**/api/v1/work/projects/capacity-check', (route) => {
      capacityBody = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          dailyHours: 8,
          workingDays: 9,
          memberCount: 1,
          maxAllocatedHours: 72,
        }),
      });
    });

    await page.clock.setFixedTime(new Date('2026-09-01T09:00:00'));
    await page.goto('/work');
    await expect(page.getByText('No projects yet')).toBeVisible();

    await page.getByRole('button', { name: '+ Create project' }).first().click();

    // Step 1: category.
    await page.locator('[data-testid="category-pill"][data-category-id="cat1"]').click();
    await page.locator('[data-testid="next-button"] button').click();

    // Step 2: members (none).
    await expect(page.getByTestId('wizard-step-members')).toBeVisible();
    await page.locator('[data-testid="next-button"] button').click();

    // Step 3: details. The date range picker opens on the (fixed) current month, September 2026.
    await page.locator('[data-testid="name-field"] input').fill('Website Revamp');
    await page.locator('[data-testid="identifier-field"] input').fill('WEB');
    await page.locator('[data-testid="date-range-field"] .drp-trigger').click();
    await page
      .locator('.drp-day-btn:not(.drp-day-btn--outside)')
      .filter({ hasText: /^10$/ })
      .click();
    await page
      .locator('.drp-day-btn:not(.drp-day-btn--outside)')
      .filter({ hasText: /^20$/ })
      .click();
    // Picking the dates suggests the team's max; more than that is blocked, up to it is allowed.
    const hours = page.locator('[data-testid="allocated-hours-field"] input');
    await expect(hours).toHaveValue('72');
    expect(capacityBody).toEqual({
      startDate: '2026-09-10',
      endDate: '2026-09-20',
      memberEmployeeIds: [],
    });
    await hours.fill('80');
    await page.locator('[data-testid="next-button"] button').click();
    await expect(
      page.getByText("Allocated hours cannot exceed the team's max of 72h."),
    ).toBeVisible();
    await hours.fill('40');
    await page.locator('[data-testid="next-button"] button').click();

    // Step 4: preview.
    await expect(page.getByTestId('wizard-step-preview')).toBeVisible();
    await page.locator('[data-testid="submit-button"] button').click();

    await expect(page.getByTestId('project-row-name')).toHaveText('Website Revamp');
  });

  test('View opens the project on its first milestone tree, with the milestone details', async ({
    page,
  }) => {
    await mockSessionAndLayout(page, authResponse());
    await mockJson(page, '**/api/v1/work/projects/mine*', {
      items: [PROJECT_LEAD],
      pageNumber: 1,
      pageSize: 20,
      totalCount: 1,
      totalPages: 1,
      hasNext: false,
      hasPrevious: false,
    });
    await mockJson(page, '**/api/v1/work/project-categories*', CATEGORIES);
    await mockJson(page, '**/api/v1/work/projects/p1', PROJECT_DETAIL);
    await mockJson(page, '**/api/v1/work/projects/p1/objectives/mine', [
      {
        objectiveId: 'o1',
        projectId: 'p1',
        parentObjectiveId: null,
        isDefault: true,
        title: 'Default',
        ownerId: 'u1',
        ownerName: 'Jane Doe',
        reportingManagerId: null,
        reportingManagerName: null,
        startDate: '2026-08-01',
        endDate: '2026-12-01',
        allocatedHours: 40,
        completedHours: 10,
        objectiveIsActive: true,
        isAchieved: false,
        achievedAt: null,
        membershipIsActive: true,
        membershipRemovedAt: null,
      },
    ]);
    await mockJson(page, '**/api/v1/work/projects/p1/objectives', [DEFAULT_OBJECTIVE]);

    await page.goto('/work');
    // The list selects the first project and shows its summary card, which has the View button.
    await page
      .locator('[data-testid="project-explanation-card"] [data-testid="view-button"] button')
      .click();

    // The project page opens its first milestone's tree.
    await expect(page).toHaveURL(/\/work\/p1\/milestones\/o1\/tree$/);
    await expect(
      page
        .getByRole('navigation', { name: 'Breadcrumb' })
        .getByRole('button', { name: 'Website Revamp' }),
    ).toBeVisible();

    // The milestone tree lists the default milestone with its progress and owner...
    const milestoneRow = page.getByTestId('tree-row').filter({ hasText: 'Default' });
    await expect(milestoneRow).toContainText('25%');
    await expect(milestoneRow.getByRole('img', { name: "Jane Doe's avatar" })).toBeVisible();

    // ...and the details panel beside it shows the selected milestone.
    await expect(page.getByRole('heading', { name: 'Default', level: 2 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Milestone Information' })).toBeVisible();
  });
});
