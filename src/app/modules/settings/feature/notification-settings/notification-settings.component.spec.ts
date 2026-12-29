import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationSettingsComponent } from './notification-settings.component';
import { NotificationSettingsApiService } from '../../data-access/notification-settings-api.service';
import { NotificationSetting } from '../../models/notification-setting.model';
import { UnsavedChangesService } from '../../../../shared/services/unsaved-changes.service';
import { unsavedChangesGuard } from '../../../../core/guards/unsaved-changes.guard';

function setting(overrides: Partial<NotificationSetting> = {}): NotificationSetting {
  return {
    eventKey: 'work_approval_requested',
    module: 'work_management',
    displayName: 'Work approval requested',
    supportedChannels: ['in_app', 'email', 'tray'],
    requiredChannels: [],
    defaultChannels: ['in_app'],
    enabledChannels: ['in_app'],
    templateId: null,
    recipientRule: 'default',
    recipientRules: ['default'],
    templates: [
      { id: 'tpl-default', name: 'Default', isProductDefault: true },
      { id: 'tpl-friendly', name: 'Friendly', isProductDefault: false },
    ],
    isOverridden: false,
    revision: null,
    configurable: true,
    group: 'work_approval_requests',
    groupLabel: 'Approval requests',
    emailAlwaysSent: false,
    ...overrides,
  };
}

const legacy = setting({
  eventKey: 'leave_request_approved',
  module: 'leave',
  displayName: 'Leave request approved',
  supportedChannels: ['in_app'],
  defaultChannels: ['in_app'],
  enabledChannels: ['in_app'],
  configurable: false,
  templates: [],
  group: 'leave_decisions',
  groupLabel: 'Leave approved or rejected',
});
const securityLike = setting({
  eventKey: 'required_event',
  displayName: 'Required event',
  supportedChannels: ['in_app', 'email'],
  requiredChannels: ['email'],
  defaultChannels: ['email'],
  enabledChannels: ['email'],
  group: 'required_group',
  groupLabel: 'Required event',
});

const alwaysSent = [
  {
    key: 'employee_invite',
    name: 'Employee invitation',
    description: "A new employee's invitation to set up their account.",
  },
];

type Api = { [K in keyof NotificationSettingsApiService]: ReturnType<typeof vi.fn> };

describe('NotificationSettingsComponent', () => {
  let fixture: ComponentFixture<NotificationSettingsComponent>;
  let api: Api;
  let el: HTMLElement;

  async function setup(
    settings: NotificationSetting[] = [setting(), legacy, securityLike],
    listFails = false,
  ) {
    api = {
      list: vi.fn().mockReturnValue(listFails ? throwError(() => new Error('boom')) : of(settings)),
      update: vi.fn().mockImplementation((_key: string, req: { enabledChannels: string[] }) =>
        of(
          setting({
            enabledChannels: req.enabledChannels as NotificationSetting['enabledChannels'],
            isOverridden: true,
            revision: 1,
          }),
        ),
      ),
      reset: vi.fn().mockReturnValue(of(setting())),
      alwaysSentEmails: vi.fn().mockReturnValue(of(alwaysSent)),
    } as unknown as Api;
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [NotificationSettingsComponent],
      providers: [{ provide: NotificationSettingsApiService, useValue: api }],
    }).compileComponents();
    fixture = TestBed.createComponent(NotificationSettingsComponent);
    fixture.detectChanges();
    await settle();
    el = fixture.nativeElement;
  }

  async function settle() {
    await fixture.whenStable();
    // The store loads the settings and the always-sent list together; let both resolve.
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  const toggle = (eventKey: string, channel: string) =>
    el.querySelector<HTMLInputElement>(`[data-testid="toggle-${eventKey}-${channel}"]`)!;
  const button = (testId: string) =>
    el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"] button`)!;

  beforeEach(async () => setup());

  it('groups events by module and filters them by search', () => {
    expect(el.textContent).toContain('Work Management');
    expect(el.textContent).toContain('Leave');

    fixture.componentInstance.search.set('leave');
    fixture.detectChanges();

    expect(el.textContent).toContain('Leave approved or rejected');
    expect(el.textContent).not.toContain('Approval requests');
  });

  it('switches channels independently and saves only that event', async () => {
    toggle('work_approval_requests', 'in_app').click();
    toggle('work_approval_requests', 'email').click();
    fixture.detectChanges();

    button('ns-save').click();
    await settle();

    expect(api.update).toHaveBeenCalledWith('work_approval_requested', {
      enabledChannels: ['email'],
      templateId: null,
      recipientRule: 'default',
      revision: null,
    });
    expect(fixture.componentInstance.isDirty()).toBe(false);
    expect(el.textContent).toContain('Customized');
  });

  it('saves every changed row from the one top-bar Save button', async () => {
    api.update.mockImplementation((key: string, req: { enabledChannels: string[] }) =>
      of(
        key === 'required_event'
          ? {
              ...securityLike,
              enabledChannels: req.enabledChannels as NotificationSetting['enabledChannels'],
              isOverridden: true,
              revision: 1,
            }
          : setting({
              enabledChannels: req.enabledChannels as NotificationSetting['enabledChannels'],
              isOverridden: true,
              revision: 1,
            }),
      ),
    );
    expect(button('ns-save').disabled).toBe(true);

    toggle('work_approval_requests', 'email').click();
    toggle('required_group', 'in_app').click();
    fixture.detectChanges();
    expect(button('ns-save').textContent).toContain('Save 2 changes');

    button('ns-save').click();
    await settle();

    expect(api.update).toHaveBeenCalledTimes(2);
    expect(api.update).toHaveBeenCalledWith(
      'work_approval_requested',
      expect.objectContaining({ enabledChannels: ['in_app', 'email'] }),
    );
    expect(api.update).toHaveBeenCalledWith(
      'required_event',
      expect.objectContaining({ enabledChannels: ['in_app', 'email'] }),
    );
    expect(fixture.componentInstance.isDirty()).toBe(false);
  });

  it('opens the top-bar search from its icon, and closing it clears the filter', () => {
    expect(el.querySelector('[data-testid="ns-search"]')).toBeNull();
    el.querySelector<HTMLButtonElement>('[data-testid="ns-search-toggle"]')!.click();
    fixture.detectChanges();

    const input = el.querySelector<HTMLInputElement>('[data-testid="ns-search"] input')!;
    input.value = 'leave';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el.textContent).not.toContain('Approval requests');

    el.querySelector<HTMLButtonElement>('[data-testid="ns-search-close"]')!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Approval requests');
  });

  it('disables channels an event does not support, with an explanation', () => {
    const tray = toggle('leave_decisions', 'tray');
    expect(tray.disabled).toBe(true);
    expect(tray.closest('label')?.getAttribute('title')).toContain('Not available');
  });

  it('shows legacy-delivered events read-only', () => {
    expect(toggle('leave_decisions', 'in_app').disabled).toBe(true);
    expect(el.querySelector('[data-testid="reset-leave_decisions"]')).toBeNull();
    expect(el.textContent).toContain('built-in delivery');
  });

  it('locks required channels on', () => {
    const email = toggle('required_group', 'email');
    expect(email.checked).toBe(true);
    expect(email.disabled).toBe(true);
    expect(el.textContent).toContain('Required');
  });

  it('does not show a template picker to tenant users (templates are managed by the platform)', () => {
    expect(el.querySelector('[data-testid="template-work_approval_requests"]')).toBeNull();
    expect(el.textContent).not.toContain('Template');
  });

  it('tracks unsaved changes and registers them with the unsaved-changes guard', () => {
    const unsaved = TestBed.inject(UnsavedChangesService);
    expect(unsaved.hasDirtyForm()).toBe(false);

    toggle('work_approval_requests', 'email').click();
    fixture.detectChanges();

    expect(fixture.componentInstance.isDirty()).toBe(true);
    expect(unsaved.hasDirtyForm()).toBe(true);
    expect(button('ns-save').disabled).toBe(false);
  });

  it('makes the route guard prompt for a dirty row, and Discard clears the edits', async () => {
    const unsaved = TestBed.inject(UnsavedChangesService);
    toggle('work_approval_requests', 'email').click();
    fixture.detectChanges();

    const leaving = TestBed.runInInjectionContext(() =>
      unsavedChangesGuard(null as never, null as never, null as never, null as never),
    ) as Promise<boolean>;

    expect(unsaved.prompt()).not.toBeNull();
    unsaved.choose('discard');
    expect(await leaving).toBe(true);
    expect(fixture.componentInstance.isDirty()).toBe(false);
  });

  it('keeps edits and asks to reload when the save conflicts', async () => {
    api.update.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { detail: 'changed by someone else' } }),
      ),
    );
    toggle('work_approval_requests', 'email').click();
    fixture.detectChanges();

    button('ns-save').click();
    await settle();

    expect(el.textContent).toContain('Reload');
    expect(toggle('work_approval_requests', 'email').checked).toBe(true);
    expect(fixture.componentInstance.isDirty()).toBe(true);
  });

  it('keeps edits and shows the server message when a save is rejected', async () => {
    api.update.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 403, error: { detail: 'Access denied.' } })),
    );
    toggle('work_approval_requests', 'email').click();
    fixture.detectChanges();

    button('ns-save').click();
    await settle();

    expect(el.textContent).toContain('Access denied.');
    expect(toggle('work_approval_requests', 'email').checked).toBe(true);
  });

  it('resets an overridden event to defaults', async () => {
    await setup([setting({ isOverridden: true, revision: 2, enabledChannels: ['email'] })]);
    expect(el.textContent).toContain('Customized');

    button('reset-work_approval_requests').click();
    await settle();

    expect(api.reset).toHaveBeenCalledWith('work_approval_requested');
    expect(el.textContent).toContain('Default');
  });

  it('shows a group of events as one row and saves the change to every event of the group', async () => {
    const cancelledByEmployee = setting({
      eventKey: 'leave_request_cancelled_by_employee',
      module: 'leave',
      displayName: 'Leave request cancelled by employee',
      group: 'leave_cancellations',
      groupLabel: 'Leave cancelled',
      revision: 3,
      isOverridden: true,
    });
    const cancelledByHr = setting({
      eventKey: 'leave_request_cancelled_by_hr',
      module: 'leave',
      displayName: 'Leave request cancelled by hr',
      group: 'leave_cancellations',
      groupLabel: 'Leave cancelled',
    });
    await setup([cancelledByEmployee, cancelledByHr]);

    expect(el.querySelectorAll('[data-testid="toggle-leave_cancellations-in_app"]').length).toBe(1);
    expect(el.textContent).not.toContain('Leave request cancelled by hr');

    toggle('leave_cancellations', 'tray').click();
    fixture.detectChanges();
    expect(button('ns-save').textContent).not.toContain('2 changes');
    button('ns-save').click();
    await settle();

    expect(api.update).toHaveBeenCalledTimes(2);
    expect(api.update).toHaveBeenCalledWith('leave_request_cancelled_by_employee', {
      enabledChannels: ['in_app', 'tray'],
      templateId: null,
      recipientRule: 'default',
      revision: 3,
    });
    expect(api.update).toHaveBeenCalledWith('leave_request_cancelled_by_hr', {
      enabledChannels: ['in_app', 'tray'],
      templateId: null,
      recipientRule: 'default',
      revision: null,
    });
    expect(fixture.componentInstance.isDirty()).toBe(false);
  });

  it('finds a group row by the name of any event in it', async () => {
    await setup([
      setting({
        eventKey: 'leave_request_cancelled_by_hr',
        module: 'leave',
        displayName: 'Leave request cancelled by hr',
        group: 'leave_cancellations',
        groupLabel: 'Leave cancelled',
      }),
    ]);

    fixture.componentInstance.search.set('by hr');
    fixture.detectChanges();

    expect(el.textContent).toContain('Leave cancelled');
  });

  it('shows email locked on for events the product always emails', async () => {
    await setup([
      setting({
        eventKey: 'leave_request_approved',
        module: 'leave',
        displayName: 'Leave request approved',
        group: 'leave_decisions',
        groupLabel: 'Leave approved or rejected',
        supportedChannels: ['in_app', 'tray'],
        emailAlwaysSent: true,
      }),
    ]);

    const email = toggle('leave_decisions', 'email');
    expect(email.checked).toBe(true);
    expect(email.disabled).toBe(true);
    expect(email.closest('label')?.getAttribute('title')).toContain('Always emailed');
    expect(toggle('leave_decisions', 'tray').disabled).toBe(false);
  });

  it('lists the emails that are always sent, read-only', () => {
    const section = el.querySelector('[data-testid="ns-always-sent"]')!;
    expect(section.textContent).toContain('Always sent by email');
    expect(section.textContent).toContain('Employee invitation');
    expect(section.querySelector('input')).toBeNull();
  });

  it('still shows the settings when the always-sent list cannot be loaded', async () => {
    TestBed.resetTestingModule();
    const failing = {
      list: vi.fn().mockReturnValue(of([setting()])),
      update: vi.fn(),
      reset: vi.fn(),
      alwaysSentEmails: vi.fn().mockReturnValue(throwError(() => new Error('boom'))),
    };
    await TestBed.configureTestingModule({
      imports: [NotificationSettingsComponent],
      providers: [{ provide: NotificationSettingsApiService, useValue: failing }],
    }).compileComponents();
    fixture = TestBed.createComponent(NotificationSettingsComponent);
    fixture.detectChanges();
    await settle();
    el = fixture.nativeElement;

    expect(el.textContent).toContain('Approval requests');
    expect(el.querySelector('[data-testid="ns-always-sent"]')).toBeNull();
  });

  it('shows an error state when loading fails', async () => {
    await setup([], true);

    expect(el.textContent).toContain('Could not load notification settings');
  });
});
