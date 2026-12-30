import { test, expect, Page } from '@playwright/test';
import type { AuthResponseDto } from '../src/app/core/auth/models/dto/auth-response.dto';
import type {
  ConversationDto,
  InboxItemDetailDto,
  InboxItemDto,
} from '../src/app/modules/inbox/models/inbox.dto';
import type { InboxChatRowDto } from '../src/app/modules/inbox/models/inbox-chat.dto';

/**
 * Golden path for Leave Management: an employee submits a request, a manager approves it,
 * and the employee's balance reflects the approval. All API calls are mocked via page.route —
 * matching e2e/work-management-projects.spec.ts's convention — no real backend/database.
 */

const WORKSPACE = { slug: 'acme', display_name: 'Acme Corp' };

function authResponse(overrides: Partial<AuthResponseDto> = {}): AuthResponseDto {
  return {
    authenticated: true,
    user: { email: 'employee@acme.com' },
    permissions: ['leave:read-own'],
    active_modules: ['worksync_foundation', 'leave'],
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

const LEAVE_TYPE = {
  id: 'type-1',
  name: 'Annual Leave',
  code: 'ANNUAL',
  description: null,
  category: 'annual',
  isPaid: true,
  requiresApproval: true,
  requiresDocument: false,
  documentRequiredAfterDays: null,
  acceptedDocumentTypes: [],
  maxConsecutiveDays: null,
  defaultDaysPerYear: 20,
  carryForwardAllowed: true,
  maxCarryForwardDays: 5,
  carryForwardExpiryMonths: 3,
  proRataForNewJoiners: true,
  applicableGender: 'all',
  minimumNoticeDays: 0,
  isActive: true,
  createdAt: '2026-08-21T00:00:00Z',
};

const BALANCE_BEFORE = {
  employeeId: 'emp-1',
  employeeNumber: 'EMP-001',
  employeeName: 'Anu Raman',
  departmentId: null,
  departmentName: null,
  legalEntityId: null,
  legalEntityName: null,
  leaveTypeId: 'type-1',
  leaveTypeName: 'Annual Leave',
  leaveTypeCode: 'ANNUAL',
  year: 2026,
  entitledHours: 160,
  annualHours: 160,
  carriedForwardHours: 0,
  usedHours: 0,
  pendingHours: 0,
  remainingHours: 160,
  isNegative: false,
  carryForwardExpiresOn: null,
};

test.describe('Leave Management - golden path', () => {
  test('employee sees their leave balance on the Time Off hub', async ({ page }) => {
    await mockSessionAndLayout(page, authResponse());
    await mockJson(page, '**/api/v1/leave/types*', [LEAVE_TYPE]);
    await mockJson(page, '**/api/v1/leave/balances/my*', [BALANCE_BEFORE]);
    await mockJson(page, '**/api/v1/leave/requests/my*', []);

    await page.goto('/time-off');
    const card = page.getByTestId('balance-card').filter({ hasText: 'Annual Leave' });
    await expect(card.locator('.hub-balance__value strong')).toHaveText('160.00 h');
  });

  test('employee can open the New Request wizard', async ({ page }) => {
    await mockSessionAndLayout(page, authResponse());
    await mockJson(page, '**/api/v1/leave/types*', [LEAVE_TYPE]);
    await mockJson(page, '**/api/v1/leave/balances/my*', [BALANCE_BEFORE]);
    await mockJson(page, '**/api/v1/leave/requests/my*', []);
    await mockJson(page, '**/api/v1/leave/balances/work-window*', {
      workStartTime: '09:00',
      workEndTime: '18:00',
      breakDurationMinutes: 60,
      timezone: 'UTC',
    });

    await page.goto('/time-off');
    await page.getByTestId('new-request-button').click();
    const dialog = page.getByRole('dialog', { name: 'New Time Off Request' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('leave-type-chip')).toHaveText('Annual Leave');
    await expect(dialog.getByRole('button', { name: 'Submit Request' })).toBeDisabled();
  });

  test('manager opening the old Team Approvals link lands on the leave requests in the Inbox', async ({
    page,
  }) => {
    await mockSessionAndLayout(
      page,
      authResponse({ user: { email: 'manager@acme.com' }, permissions: ['leave:approve'] }),
    );
    await mockInbox(page);

    await page.goto('/time-off/team-approvals');
    await expect(page).toHaveURL(/\/inbox\?source=leave&tab=requests$/);
    await expect(page.getByText('Anu Raman').first()).toBeVisible();
  });

  test('manager can open and approve a pending request from the Inbox', async ({ page }) => {
    await mockSessionAndLayout(
      page,
      authResponse({ user: { email: 'manager@acme.com' }, permissions: ['leave:approve'] }),
    );
    const approved = await mockInbox(page);

    // The old deep link opens the request in the chat with the person who asked for it.
    await page.goto('/time-off/team-approvals?requestId=req-1');
    await expect(page).toHaveURL(
      /\/inbox\/direct\/direct\/pair-1\?case=leave(:|%3A)request(:|%3A)req-1$/,
    );
    await page.getByRole('button', { name: 'Approve', exact: true }).first().click();
    await expect.poll(approved).toBe(true);
    await expect(page.getByRole('status').filter({ hasText: 'Done' })).toBeVisible();
  });

  test('employee can submit a leave request through the wizard', async ({ page }) => {
    const preview = {
      id: 'req-new',
      employeeId: 'emp-1',
      leaveTypeId: 'type-1',
      leaveTypeName: 'Annual Leave',
      leaveTypeCode: 'ANNUAL',
      startAt: '2026-09-10T09:00:00.000Z',
      endAt: '2026-09-12T18:00:00.000Z',
      totalHours: 24,
      paidHours: 24,
      unpaidHours: 0,
      status: 'pending',
      noticePeriodMissed: false,
      submittedOnBehalfOfBy: null,
      balanceImpact: {
        currentRemainingHours: 160,
        pendingAfterSubmitHours: 24,
        remainingAfterSubmitHours: 136,
      },
      approvers: [],
      conflictSnapshot: { warnings: [], calendarConflicts: [], teamAbsencePercent: null },
      createdAt: '2026-09-01T00:00:00Z',
    };

    await mockSessionAndLayout(page, authResponse());
    await mockJson(page, '**/api/v1/leave/types*', [LEAVE_TYPE]);
    await mockJson(page, '**/api/v1/leave/balances/my*', [BALANCE_BEFORE]);
    await mockJson(page, '**/api/v1/leave/requests/my*', []);
    await mockJson(page, '**/api/v1/leave/balances/work-window*', {
      workStartTime: '09:00',
      workEndTime: '18:00',
      breakDurationMinutes: 60,
      timezone: 'UTC',
    });
    await page.route('**/api/v1/leave/requests/preview', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(preview),
      }),
    );
    await page.route('**/api/v1/leave/requests', (route) => {
      if (
        route.request().method() === 'POST' &&
        !route.request().url().includes('/preview') &&
        !route.request().url().includes('/my')
      ) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(preview),
        });
      }
      return route.fallback();
    });

    // The date pickers open on the current month: pin it to September 2026 so the picked days are fixed.
    await page.clock.setFixedTime(new Date('2026-09-01T09:00:00'));
    await page.goto('/time-off');
    await page.getByTestId('new-request-button').click();
    const dialog = page.getByRole('dialog', { name: 'New Time Off Request' });
    await dialog.getByTestId('leave-type-chip').filter({ hasText: 'Annual Leave' }).click();
    await pickDate(page, 'From date', 10);
    await pickDate(page, 'To date', 12);

    // The form previews the request as soon as type and dates are valid.
    await expect(dialog.getByTestId('request-summary')).toContainText('Annual Leave balance');
    await dialog.getByRole('button', { name: 'Submit Request' }).click();
    await expect(dialog).toHaveCount(0);
  });

  test('employee balance drops after approval', async ({ page }) => {
    const balanceAfter = { ...BALANCE_BEFORE, usedHours: 24, remainingHours: 136 };
    await mockSessionAndLayout(page, authResponse());
    await mockJson(page, '**/api/v1/leave/types*', [LEAVE_TYPE]);
    await mockJson(page, '**/api/v1/leave/balances/my*', [balanceAfter]);
    await mockJson(page, '**/api/v1/leave/requests/my*', []);

    await page.goto('/time-off');
    const card = page.getByTestId('balance-card').filter({ hasText: 'Annual Leave' });
    await expect(card.locator('.hub-balance__value strong')).toHaveText('136.00 h');
  });
});

const PENDING_LEAVE_ITEM: InboxItemDto = {
  source: 'leave',
  kind: 'request',
  id: 'req-1',
  category: 'request',
  actionType: 'approve',
  title: 'Annual Leave',
  subtitle: 'Sep 10 - Sep 12',
  status: 'pending',
  direction: 'received',
  severity: null,
  contextType: 'leave',
  contextId: null,
  contextName: null,
  requestedBy: { id: 'emp-1', name: 'Anu Raman' },
  requestedTo: { id: 'mgr-1', name: 'Manager' },
  createdAt: '2026-08-30T00:00:00Z',
  updatedAt: '2026-08-30T00:00:00Z',
  availableActions: [
    { key: 'approve', label: 'Approve', tone: 'primary', needsComment: false, needsPayload: false },
    { key: 'reject', label: 'Reject', tone: 'danger', needsComment: true, needsPayload: false },
  ],
  unreadMessages: 0,
  isPending: true,
  facets: {},
};

/** The manager's 1-on-1 chat with Anu Raman, where her leave request arrives as a card. */
const CHAT_WITH_ANU: InboxChatRowDto = {
  conversationId: 'conv-1',
  source: 'direct',
  kind: 'direct',
  subjectId: 'pair-1',
  type: 'direct',
  title: 'Anu Raman',
  otherEmployeeId: 'emp-1',
  avatarFileId: null,
  memberCount: 2,
  preview: 'Annual Leave',
  lastMessageAt: '2026-08-30T00:00:00Z',
  unread: 1,
  pending: [{ source: 'leave', kind: 'request', id: 'req-1', title: 'Annual Leave' }],
  caseItem: null,
};

/**
 * Mocks the Inbox with one pending leave request in the chat with its requester.
 * Returns a probe that turns true once the request has been approved.
 */
async function mockInbox(page: Page): Promise<() => boolean> {
  let approved = false;
  const api = (path: string) => (url: URL) => url.pathname === `/api/v1${path}`;
  const conversation: ConversationDto = {
    id: 'conv-1',
    source: 'direct',
    kind: 'direct',
    subjectId: 'pair-1',
    title: 'Anu Raman',
    projectId: null,
    participants: [
      {
        employeeId: 'emp-1',
        name: 'Anu Raman',
        avatarFileId: null,
        joinReason: 'base',
        addedByEmployeeId: null,
        addedAt: null,
      },
      {
        employeeId: 'mgr-1',
        name: 'Manager',
        avatarFileId: null,
        joinReason: 'base',
        addedByEmployeeId: null,
        addedAt: null,
      },
    ],
    messages: [
      {
        id: 'm1',
        conversationId: 'conv-1',
        authorEmployeeId: null,
        authorName: null,
        authorAvatarFileId: null,
        kind: 'case',
        bodyHtml: '',
        mentionEmployeeIds: [],
        createdAt: '2026-08-30T00:00:00Z',
        systemEventJson: JSON.stringify({
          type: 'case',
          source: 'leave',
          kind: 'request',
          id: 'req-1',
          title: 'Annual Leave - Anu Raman',
        }),
      },
    ],
    hasMoreMessages: false,
    lastReadAt: null,
  };

  await page.route(api('/inbox/chats'), (route) => route.fulfill({ json: [CHAT_WITH_ANU] }));
  await page.route(api('/inbox/chats/for-item/leave/request/req-1'), (route) =>
    route.fulfill({ json: CHAT_WITH_ANU }),
  );
  await page.route(api('/conversations/open'), (route) => route.fulfill({ json: conversation }));
  await page.route(api('/conversations/conv-1/messages'), (route) =>
    route.fulfill({ json: { items: conversation.messages, hasMore: false } }),
  );
  await page.route(api('/inbox/kinds'), (route) =>
    route.fulfill({
      json: [
        {
          source: 'leave',
          kind: 'request',
          label: 'Leave request',
          category: 'request',
          capabilities: 0,
          detailRenderer: null,
        },
      ],
    }),
  );
  await page.route(api('/inbox/counts'), (route) =>
    route.fulfill({ json: { pendingReceived: 1, unreadMessages: 1, openAlerts: 0 } }),
  );
  await page.route(api('/inbox/leave/request/req-1'), (route) =>
    route.fulfill({
      json: {
        item: PENDING_LEAVE_ITEM,
        steps: [],
        summary: null,
        changeSet: [],
        explanation: null,
        explanationDetails: null,
        target: null,
        editablePayloadJson: null,
      } satisfies InboxItemDetailDto,
    }),
  );
  await page.route(api('/inbox/leave/request/req-1/actions/approve'), (route) => {
    approved = true;
    return route.fulfill({ json: { affectedEmployeeIds: ['emp-1'], message: null } });
  });
  return () => approved;
}

async function pickDate(page: Page, label: string, dayOfMonth: number): Promise<void> {
  await page.getByRole('textbox', { name: label }).click();
  // The calendar opens in the CDK overlay, outside the field.
  await page
    .locator('.dp-popover .dp-day-btn:not(.dp-day-btn--outside)')
    .filter({ hasText: new RegExp(`^${dayOfMonth}$`) })
    .click();
}
