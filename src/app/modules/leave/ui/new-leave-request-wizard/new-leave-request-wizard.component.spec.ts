import { openSelect } from '../../../../shared/ui/select/select.testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, input, output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ModalComponent } from '../../../../shared/ui/modal/modal.component';
import { LeaveBalanceResponse } from '../../models/leave-balance.model';
import { LeaveRequestResponse } from '../../models/leave-request.model';
import { LeaveTypeResponse } from '../../models/leave-type.model';
import {
  TaskCoverPickerComponent,
  TaskCoverSelection,
} from '../task-cover-picker/task-cover-picker.component';
import {
  NewLeaveRequestWizardComponent,
  halfDayWindows,
} from './new-leave-request-wizard.component';

/** The picker has its own spec; by default nothing needs cover. */
@Component({ selector: 'app-task-cover-picker', standalone: true, template: '' })
class CoverPickerStub {
  startAt = input<string | null>(null);
  endAt = input<string | null>(null);
  changed = output<TaskCoverSelection>();
}

describe('NewLeaveRequestWizardComponent', () => {
  let fixture: ComponentFixture<NewLeaveRequestWizardComponent>;

  const leaveTypes: LeaveTypeResponse[] = [
    {
      id: 'type-1',
      name: 'Annual Leave',
      code: 'ANNUAL',
      description: null,
      color: '#2563EB',
      isPaid: true,
      applicableGender: 'all',
      requiresDocument: false,
      documentRequiredAfterHours: null,
      acceptedDocumentTypes: [],
      isActive: true,
      createdAt: '2026-08-21T00:00:00Z',
      policyCount: 1,
    },
  ];
  const balances: LeaveBalanceResponse[] = [
    {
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
      usedHours: 40,
      pendingHours: 0,
      remainingHours: 120,
      isNegative: false,
      carryForwardExpiresOn: null,
    },
  ];

  function preview(overrides: Partial<LeaveRequestResponse> = {}): LeaveRequestResponse {
    return {
      totalHours: 8,
      paidHours: 8,
      unpaidHours: 0,
      noticePeriodMissed: false,
      exceedsBalanceByHours: 0,
      balanceImpact: {
        currentRemainingHours: 120,
        pendingAfterSubmitHours: 8,
        remainingAfterSubmitHours: 112,
      },
      approvers: [],
      conflictSnapshot: { warnings: [], calendarConflicts: [], teamAbsencePercent: null },
      ...overrides,
    } as unknown as LeaveRequestResponse;
  }

  function submitButton(): HTMLButtonElement {
    return fixture.nativeElement.querySelector(
      '[data-testid="submit-request"] button',
    ) as HTMLButtonElement;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NewLeaveRequestWizardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    })
      .overrideComponent(NewLeaveRequestWizardComponent, {
        remove: { imports: [TaskCoverPickerComponent] },
        add: { imports: [CoverPickerStub] },
      })
      .compileComponents();
    fixture = TestBed.createComponent(NewLeaveRequestWizardComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('leaveTypes', leaveTypes);
    fixture.componentRef.setInput('balances', balances);
    fixture.componentRef.setInput('workStartTime', '09:00');
    fixture.componentRef.setInput('workEndTime', '18:00');
    fixture.componentRef.setInput('timezone', 'UTC');
  });

  it('looks up tasks for the chosen days, waits for cover and sends it with the request', () => {
    fixture.componentInstance.draft.update((d) => ({ ...d, leaveTypeId: 'type-1' }));
    fixture.componentInstance.onStartDateChange('2026-09-10');
    fixture.detectChanges();
    const picker = fixture.debugElement.query(By.directive(CoverPickerStub))
      .componentInstance as CoverPickerStub;
    expect(picker.startAt()).toContain('2026-09-10T09:00');
    expect(picker.endAt()).toContain('2026-09-10T18:00');

    picker.changed.emit({ choice: null, ready: false });
    fixture.detectChanges();
    expect(submitButton().disabled).toBe(true);

    const sent = vi.fn();
    fixture.componentInstance.submitRequested.subscribe(sent);
    const choice = { picks: [], replacements: [], withoutCoverReason: 'Sick' };
    picker.changed.emit({ choice, ready: true });
    fixture.componentInstance.onSubmit();
    expect(sent).toHaveBeenCalledWith(expect.objectContaining({ cover: choice }));
  });

  it('shows every field on one screen, with no steps', () => {
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Time off type');
    expect(text).toContain('Date range');
    expect(text).toContain('Full Day');
    expect(text).toContain('Half Day');
    expect(text).toContain('Custom Hours');
    expect(text).toContain('Reason');
    // Times are only asked for with Custom Hours.
    expect(text).not.toContain('To time');
    expect(text).not.toContain('Step 1 of 5');
    expect(submitButton().textContent).toContain('Submit Request');
  });

  it('constrains the completed form to the viewport and keeps its actions sticky', () => {
    fixture.detectChanges();
    const modal = fixture.debugElement.query(By.directive(ModalComponent))
      .componentInstance as ModalComponent;
    const actions = fixture.nativeElement.querySelector('.nlw-actions') as HTMLElement;

    expect(modal.dialogClass()).toContain('modal-dialog--constrained');
    expect(getComputedStyle(actions).position).toBe('sticky');
  });

  it('shows only the leading calendar icon on the date fields, no calendar button', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('app-date-picker').length).toBe(2);
    expect(fixture.nativeElement.querySelector('app-date-picker .ui-field__trailing')).toBeNull();
  });

  it('shows the first three time off types as chips and picks one on click', () => {
    fixture.detectChanges();
    const chips = fixture.nativeElement.querySelectorAll(
      '[data-testid="leave-type-chip"]',
    ) as NodeListOf<HTMLButtonElement>;
    expect(chips.length).toBe(1);
    expect(chips[0].textContent).toContain('Annual Leave');
    expect(chips[0].title).toContain('120 hours remaining');
    expect(fixture.nativeElement.querySelector('[data-testid="leave-type-select"]')).toBeNull();
    chips[0].click();
    expect(fixture.componentInstance.draft().leaveTypeId).toBe('type-1');
  });

  it('puts time off types beyond the first three in the dropdown, with remaining hours', () => {
    const more = ['type-2', 'type-3', 'type-4'].map((id, i) => ({
      ...leaveTypes[0],
      id,
      name: `Type ${i + 2}`,
      code: `T${i + 2}`,
    }));
    fixture.componentRef.setInput('leaveTypes', [...more, leaveTypes[0]]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('[data-testid="leave-type-chip"]').length).toBe(
      3,
    );
    const host = fixture.nativeElement.querySelector(
      '[data-testid="leave-type-select"]',
    ) as HTMLElement;
    const options = openSelect(host, () => fixture.detectChanges());
    expect(
      options.some(
        (o) =>
          o.textContent?.includes('Annual Leave') && o.textContent?.includes('120 hours remaining'),
      ),
    ).toBe(true);
  });

  it('keeps Submit disabled until a time off type and dates are filled', () => {
    fixture.detectChanges();
    expect(fixture.componentInstance.canSubmit()).toBe(false);
    fixture.componentInstance.draft.update((d) => ({ ...d, leaveTypeId: 'type-1' }));
    expect(fixture.componentInstance.canSubmit()).toBe(false);
    fixture.componentInstance.onStartDateChange('2026-09-10');
    expect(fixture.componentInstance.canSubmit()).toBe(true);
  });

  it('previews as soon as the type and dates are valid, without halfDayPeriod, and not again for a reason edit', () => {
    const emitted: unknown[] = [];
    fixture.componentInstance.previewRequested.subscribe((e: unknown) => emitted.push(e));
    fixture.detectChanges();
    fixture.componentInstance.onDurationChange('custom');
    fixture.componentInstance.draft.update((d) => ({
      ...d,
      leaveTypeId: 'type-1',
      startDate: '2026-09-09',
      startTime: '14:00',
      endDate: '2026-09-09',
      endTime: '18:00',
    }));
    fixture.detectChanges();
    expect(emitted).toEqual([
      {
        leaveTypeId: 'type-1',
        startAt: '2026-09-09T14:00:00.000Z',
        endAt: '2026-09-09T18:00:00.000Z',
        reason: null,
        fileRecordIds: [],
      },
    ]);
    expect(JSON.stringify(emitted[0])).not.toContain('halfDayPeriod');

    fixture.componentInstance.draft.update((d) => ({ ...d, reason: 'Trip' }));
    fixture.detectChanges();
    expect(emitted.length).toBe(1);
  });

  it('blocks Submit and explains when the work window is unset', () => {
    fixture.componentRef.setInput('workStartTime', null);
    fixture.componentRef.setInput('workEndTime', null);
    fixture.componentInstance.draft.update((d) => ({
      ...d,
      leaveTypeId: 'type-1',
      startDate: '2026-09-09',
      endDate: '2026-09-09',
    }));
    fixture.detectChanges();
    expect(fixture.componentInstance.canSubmit()).toBe(false);
    expect(
      fixture.nativeElement.querySelector('[data-testid="work-window-required"]')?.textContent,
    ).toContain('Set work start and end in General Settings first');
  });

  it('drops the work-window error once the work hours arrive after opening', () => {
    fixture.componentRef.setInput('workStartTime', null);
    fixture.componentRef.setInput('workEndTime', null);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="work-window-required"]'),
    ).not.toBeNull();
    fixture.componentRef.setInput('workStartTime', '09:00');
    fixture.componentRef.setInput('workEndTime', '18:00');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="work-window-required"]')).toBeNull();
  });

  it('disables Submit and shows the error when the preview failed', () => {
    fixture.componentRef.setInput(
      'previewError',
      'No approver found in your reporting line. Please contact HR',
    );
    fixture.componentInstance.draft.update((d) => ({
      ...d,
      leaveTypeId: 'type-1',
      startDate: '2026-09-10',
      endDate: '2026-09-10',
    }));
    fixture.detectChanges();
    expect(fixture.componentInstance.canSubmit()).toBe(false);
    expect(submitButton().disabled).toBe(true);
    expect(
      fixture.nativeElement.querySelector('[data-testid="preview-error"]')?.textContent,
    ).toContain('No approver found');
  });

  it('disables Submit while the preview is still calculating', () => {
    fixture.componentRef.setInput('previewing', true);
    fixture.componentInstance.draft.update((d) => ({
      ...d,
      leaveTypeId: 'type-1',
      startDate: '2026-09-10',
      endDate: '2026-09-10',
    }));
    fixture.detectChanges();
    expect(fixture.componentInstance.canSubmit()).toBe(false);
  });

  it('requires an employee to be picked in on-behalf mode', () => {
    fixture.componentRef.setInput('onBehalf', true);
    fixture.detectChanges();
    fixture.componentInstance.draft.update((d) => ({
      ...d,
      leaveTypeId: 'type-1',
      startDate: '2026-09-10',
      endDate: '2026-09-10',
    }));
    expect(fixture.componentInstance.canSubmit()).toBe(false);
    fixture.componentInstance.onEmployeePicked('emp-2');
    expect(fixture.componentInstance.canSubmit()).toBe(true);
  });

  it('emits submit with the on-behalf shape in on-behalf mode', () => {
    fixture.componentRef.setInput('onBehalf', true);
    fixture.detectChanges();
    fixture.componentInstance.onEmployeePicked('emp-2');
    fixture.componentInstance.draft.update((d) => ({
      ...d,
      leaveTypeId: 'type-1',
      startDate: '2026-09-10',
      endDate: '2026-09-12',
      reason: 'Trip',
    }));
    const emitted: unknown[] = [];
    fixture.componentInstance.submitRequested.subscribe((e: unknown) => emitted.push(e));
    fixture.componentInstance.onSubmit();
    expect(emitted).toEqual([
      {
        employeeId: 'emp-2',
        leaveTypeId: 'type-1',
        startAt: '2026-09-10T09:00:00.000Z',
        endAt: '2026-09-12T18:00:00.000Z',
        reason: 'Trip',
        fileRecordIds: [],
      },
    ]);
  });

  it('hides the document note when the selected type does not require a document', () => {
    fixture.componentInstance.draft.update((d) => ({ ...d, leaveTypeId: 'type-1' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="document-note"]')).toBeNull();
  });

  it('explains the document rule when the selected type requires a document', () => {
    fixture.componentRef.setInput('leaveTypes', [
      { ...leaveTypes[0], requiresDocument: true, documentRequiredAfterHours: 24 },
    ]);
    fixture.componentInstance.draft.update((d) => ({ ...d, leaveTypeId: 'type-1' }));
    fixture.detectChanges();
    const note = fixture.nativeElement.querySelector(
      '[data-testid="document-note"]',
    ) as HTMLElement;
    expect(note.textContent).toContain('longer than 24 hours');
    expect(fixture.nativeElement.querySelector('[data-testid="document-input"]')).toBeTruthy();
  });

  it('offers an optional upload before a type is picked and for a type with no document rule', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="document-input"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="document-optional"]')).toBeTruthy();

    fixture.componentInstance.draft.update((d) => ({
      ...d,
      leaveTypeId: 'type-1',
      startDate: '2026-09-10',
      endDate: '2026-09-10',
    }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="document-optional"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="document-required"]')).toBeNull();
    expect(fixture.componentInstance.canSubmit()).toBe(true);
  });

  it('sends an optional document with the request', () => {
    fixture.componentRef.setInput('uploadedDocuments', [
      { id: 'file-1', originalFileName: 'note.pdf' },
    ]);
    fixture.componentInstance.draft.update((d) => ({
      ...d,
      leaveTypeId: 'type-1',
      startDate: '2026-09-10',
      endDate: '2026-09-10',
    }));
    fixture.detectChanges();
    const emitted: { fileRecordIds: string[] | null }[] = [];
    fixture.componentInstance.submitRequested.subscribe((e) => emitted.push(e));
    fixture.componentInstance.onSubmit();
    expect(emitted[0].fileRecordIds).toEqual(['file-1']);
  });

  it('blocks Submit until a mandatory document is attached', () => {
    fixture.componentRef.setInput('leaveTypes', [{ ...leaveTypes[0], requiresDocument: true }]);
    fixture.componentInstance.draft.update((d) => ({
      ...d,
      leaveTypeId: 'type-1',
      startDate: '2026-09-10',
      endDate: '2026-09-10',
    }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="document-required"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="document-optional"]')).toBeNull();
    expect(fixture.componentInstance.canSubmit()).toBe(false);

    fixture.componentRef.setInput('uploadedDocuments', [
      { id: 'file-1', originalFileName: 'note.pdf' },
    ]);
    fixture.detectChanges();
    expect(fixture.componentInstance.canSubmit()).toBe(true);
  });

  it('treats the document as optional once the preview is within the hours limit', () => {
    fixture.componentRef.setInput('leaveTypes', [
      { ...leaveTypes[0], requiresDocument: true, documentRequiredAfterHours: 24 },
    ]);
    fixture.componentInstance.draft.update((d) => ({
      ...d,
      leaveTypeId: 'type-1',
      startDate: '2026-09-10',
      endDate: '2026-09-10',
    }));
    fixture.detectChanges();
    expect(fixture.componentInstance.documentRequired()).toBe(true);

    fixture.componentRef.setInput('previewResult', preview({ totalHours: 8 }));
    fixture.detectChanges();
    expect(fixture.componentInstance.documentRequired()).toBe(false);
    expect(fixture.componentInstance.canSubmit()).toBe(true);

    fixture.componentRef.setInput('previewResult', preview({ totalHours: 32 }));
    fixture.detectChanges();
    expect(fixture.componentInstance.documentRequired()).toBe(true);
    expect(fixture.componentInstance.canSubmit()).toBe(false);
  });

  it('previews again when a document is attached or removed, so a missing-document error clears', () => {
    const emitted: { fileRecordIds: string[] | null }[] = [];
    fixture.componentInstance.previewRequested.subscribe((e) => emitted.push(e));
    fixture.componentInstance.draft.update((d) => ({
      ...d,
      leaveTypeId: 'type-1',
      startDate: '2026-09-10',
      endDate: '2026-09-10',
    }));
    fixture.detectChanges();
    expect(emitted.map((e) => e.fileRecordIds)).toEqual([[]]);

    fixture.componentRef.setInput('uploadedDocuments', [
      { id: 'file-1', originalFileName: 'note.pdf' },
    ]);
    fixture.detectChanges();
    expect(emitted.map((e) => e.fileRecordIds)).toEqual([[], ['file-1']]);

    // A new array with the same files is not a change.
    fixture.componentRef.setInput('uploadedDocuments', [
      { id: 'file-1', originalFileName: 'note.pdf' },
    ]);
    fixture.detectChanges();
    expect(emitted.length).toBe(2);

    fixture.componentRef.setInput('uploadedDocuments', []);
    fixture.detectChanges();
    expect(emitted.map((e) => e.fileRecordIds)).toEqual([[], ['file-1'], []]);
  });

  it('fills type, dates, times and reason from the initial inputs (Planner create popover)', () => {
    fixture.componentRef.setInput('initialLeaveTypeId', 'type-1');
    fixture.componentRef.setInput('initialStartDate', '2026-11-10');
    fixture.componentRef.setInput('initialEndDate', '2026-11-10');
    fixture.componentRef.setInput('initialStartTime', '09:00');
    fixture.componentRef.setInput('initialEndTime', '11:00');
    fixture.componentRef.setInput('initialReason', 'Doctor');
    fixture.detectChanges();
    expect(fixture.componentInstance.draft()).toEqual({
      leaveTypeId: 'type-1',
      startDate: '2026-11-10',
      startTime: '09:00',
      endDate: '2026-11-10',
      endTime: '11:00',
      reason: 'Doctor',
    });
  });

  it('prefills start and end dates from initialStartDate and initialEndDate', () => {
    fixture.componentRef.setInput('initialStartDate', '2026-09-10');
    fixture.componentRef.setInput('initialEndDate', '2026-09-10');
    fixture.detectChanges();
    expect(fixture.componentInstance.draft().startDate).toBe('2026-09-10');
    expect(fixture.componentInstance.draft().endDate).toBe('2026-09-10');
  });

  it('moves the To date along with the From date and explains why Submit is disabled', () => {
    fixture.detectChanges();
    fixture.componentInstance.draft.update((d) => ({ ...d, leaveTypeId: 'type-1' }));
    expect(fixture.componentInstance.dateRangeHint()).toBe('Choose the date your time off starts.');
    fixture.componentInstance.onStartDateChange('2026-10-07');
    expect(fixture.componentInstance.draft().endDate).toBe('2026-10-07');
    expect(fixture.componentInstance.canSubmit()).toBe(true);
    fixture.componentInstance.draft.update((d) => ({ ...d, endDate: '2026-10-05' }));
    expect(fixture.componentInstance.dateRangeHint()).toBe(
      'The end date must be on or after the start date.',
    );
    expect(fixture.componentInstance.canSubmit()).toBe(false);
  });

  it('shows each policy warning once, in the warning banner', () => {
    fixture.componentRef.setInput(
      'previewResult',
      preview({
        noticePeriodMissed: true,
        conflictSnapshot: {
          warnings: [
            {
              code: 'notice_period_missed',
              message:
                'This request does not meet the minimum notice period of 1 days. Your manager will be informed.',
            },
          ],
          calendarConflicts: [],
          teamAbsencePercent: null,
        },
      } as Partial<LeaveRequestResponse>),
    );
    fixture.detectChanges();
    const warnings = fixture.nativeElement.querySelectorAll(
      '[data-testid="policy-warning"]',
    ) as NodeListOf<HTMLElement>;
    expect(warnings.length).toBe(1);
    expect(warnings[0].textContent).toContain('minimum notice period of 1 days');
  });

  it('warns, but still allows submitting, when the request is more than the balance', () => {
    fixture.componentRef.setInput('previewResult', preview({ exceedsBalanceByHours: 24 }));
    fixture.componentInstance.draft.update((d) => ({
      ...d,
      leaveTypeId: 'type-1',
      startDate: '2026-09-10',
      endDate: '2026-09-10',
    }));
    fixture.detectChanges();
    const warning = fixture.nativeElement.querySelector(
      '[data-testid="over-balance"]',
    ) as HTMLElement;
    expect(warning.textContent).toContain(
      'This is 24 h more than your balance. If approved, your balance goes negative.',
    );
    expect(fixture.componentInstance.canSubmit()).toBe(true);
  });

  it('shows no over-balance warning when the request fits', () => {
    fixture.componentRef.setInput('previewResult', preview());
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="over-balance"]')).toBeNull();
  });

  it('Full Day asks for the whole work window on each date', () => {
    const emitted: { startAt: string; endAt: string }[] = [];
    fixture.componentInstance.previewRequested.subscribe((e) => emitted.push(e));
    fixture.detectChanges();
    fixture.componentInstance.draft.update((d) => ({
      ...d,
      leaveTypeId: 'type-1',
      startDate: '2026-09-10',
      endDate: '2026-09-11',
    }));
    fixture.detectChanges();
    expect(emitted.at(-1)).toMatchObject({
      startAt: '2026-09-10T09:00:00.000Z',
      endAt: '2026-09-11T18:00:00.000Z',
    });
  });

  it('Half Day leaves the break between the halves, so each half is half a work day', () => {
    fixture.componentRef.setInput('breakMinutes', 60);
    const emitted: { startAt: string; endAt: string }[] = [];
    fixture.componentInstance.previewRequested.subscribe((e) => emitted.push(e));
    fixture.detectChanges();
    fixture.componentInstance.draft.update((d) => ({
      ...d,
      leaveTypeId: 'type-1',
      startDate: '2026-09-10',
      endDate: '2026-09-10',
    }));
    fixture.componentInstance.onDurationChange('half');
    fixture.detectChanges();
    expect(emitted.at(-1)).toMatchObject({
      startAt: '2026-09-10T09:00:00.000Z',
      endAt: '2026-09-10T13:00:00.000Z',
    });
    fixture.componentInstance.half.set('second');
    fixture.detectChanges();
    expect(emitted.at(-1)).toMatchObject({
      startAt: '2026-09-10T14:00:00.000Z',
      endAt: '2026-09-10T18:00:00.000Z',
    });
  });

  it('Half Day keeps to one date and takes the first or second half of the work window', () => {
    const emitted: { startAt: string; endAt: string }[] = [];
    fixture.componentInstance.previewRequested.subscribe((e) => emitted.push(e));
    fixture.detectChanges();
    fixture.componentInstance.draft.update((d) => ({
      ...d,
      leaveTypeId: 'type-1',
      startDate: '2026-09-10',
      endDate: '2026-09-12',
    }));
    fixture.componentInstance.onDurationChange('half');
    fixture.detectChanges();
    expect(fixture.componentInstance.draft().endDate).toBe('2026-09-10');
    expect(emitted.at(-1)).toMatchObject({
      startAt: '2026-09-10T09:00:00.000Z',
      endAt: '2026-09-10T13:30:00.000Z',
    });

    fixture.componentInstance.half.set('second');
    fixture.detectChanges();
    expect(emitted.at(-1)).toMatchObject({
      startAt: '2026-09-10T13:30:00.000Z',
      endAt: '2026-09-10T18:00:00.000Z',
    });

    fixture.componentInstance.onStartDateChange('2026-09-15');
    expect(fixture.componentInstance.draft().endDate).toBe('2026-09-15');
  });

  it('lets Custom Hours submit without a work window', () => {
    fixture.componentRef.setInput('workStartTime', null);
    fixture.componentRef.setInput('workEndTime', null);
    fixture.detectChanges();
    fixture.componentInstance.onDurationChange('custom');
    fixture.componentInstance.draft.update((d) => ({
      ...d,
      leaveTypeId: 'type-1',
      startDate: '2026-09-10',
      endDate: '2026-09-10',
      startTime: '10:00',
      endTime: '12:00',
    }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="work-window-required"]')).toBeNull();
    expect(fixture.componentInstance.canSubmit()).toBe(true);
  });

  it('shows chargeable hours and the balance after the request from the preview', () => {
    fixture.componentRef.setInput(
      'previewResult',
      preview({
        totalHours: 16,
        balanceImpact: {
          currentRemainingHours: 96,
          pendingAfterSubmitHours: 16,
          remainingAfterSubmitHours: 80,
        },
      }),
    );
    fixture.componentInstance.draft.update((d) => ({ ...d, leaveTypeId: 'type-1' }));
    fixture.detectChanges();
    const summary = fixture.nativeElement.querySelector(
      '[data-testid="request-summary"]',
    ) as HTMLElement;
    expect(summary.textContent).toContain('16 h');
    expect(summary.textContent).toContain('80 h');
    expect(summary.textContent).toContain('Annual Leave balance');
  });

  it('names the first approver once the preview knows them', () => {
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="approver-note"]')?.textContent,
    ).toContain('your manager');
    fixture.componentRef.setInput(
      'previewResult',
      preview({
        approvers: [
          {
            approverEmployeeId: 'm-1',
            approverName: 'Priya Nair',
            sequenceOrder: 1,
            status: 'pending',
            delegatedFromApproverId: null,
          },
        ],
      }),
    );
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="approver-note"]')?.textContent,
    ).toContain('Priya Nair');
  });

  describe("the hours in force on the time off's own dates", () => {
    const windowFor =
      (date: string, employeeId: string | null = null) =>
      (r: { url: string; params: { get(n: string): string | null } }) =>
        r.url.endsWith('/leave/balances/work-window') &&
        r.params.get('date') === date &&
        r.params.get('employeeId') === employeeId;
    const window = (start: string, end: string, breakMinutes = 0) => ({
      workStartTime: start,
      workEndTime: end,
      breakDurationMinutes: breakMinutes,
      timezone: 'UTC',
    });

    it("starts on the start day hours and ends on the end day hours, not today's", async () => {
      const httpMock = TestBed.inject(HttpTestingController);
      fixture.detectChanges();
      fixture.componentInstance.draft.update((d) => ({
        ...d,
        leaveTypeId: 'type-1',
        startDate: '2027-02-01',
        endDate: '2027-02-02',
      }));
      fixture.detectChanges();
      httpMock.expectOne(windowFor('2027-02-01')).flush(window('07:00', '15:00'));
      httpMock.expectOne(windowFor('2027-02-02')).flush(window('08:00', '12:00'));
      await fixture.whenStable();

      expect(fixture.componentInstance.toSubmitPayload()).toEqual(
        expect.objectContaining({
          startAt: '2027-02-01T07:00:00.000Z',
          endAt: '2027-02-02T12:00:00.000Z',
        }),
      );
    });

    it("splits a half day from that day's hours and break", async () => {
      const httpMock = TestBed.inject(HttpTestingController);
      fixture.detectChanges();
      fixture.componentInstance.onDurationChange('half');
      fixture.componentInstance.draft.update((d) => ({
        ...d,
        leaveTypeId: 'type-1',
        startDate: '2027-02-01',
        endDate: '2027-02-01',
      }));
      fixture.detectChanges();
      for (const req of httpMock.match(windowFor('2027-02-01')))
        req.flush(window('08:00', '13:00', 60));
      await fixture.whenStable();

      expect(fixture.componentInstance.toSubmitPayload()).toEqual(
        expect.objectContaining({
          startAt: '2027-02-01T08:00:00.000Z',
          endAt: '2027-02-01T10:00:00.000Z',
        }),
      );
    });

    it("asks for the chosen employee's hours when booking on their behalf", async () => {
      const httpMock = TestBed.inject(HttpTestingController);
      fixture.componentRef.setInput('onBehalf', true);
      fixture.detectChanges();
      fixture.componentInstance.onEmployeePicked('emp-2');
      fixture.componentInstance.draft.update((d) => ({
        ...d,
        leaveTypeId: 'type-1',
        startDate: '2027-02-01',
        endDate: '2027-02-01',
      }));
      fixture.detectChanges();
      for (const req of httpMock.match(windowFor('2027-02-01', 'emp-2')))
        req.flush(window('10:00', '14:00'));
      await fixture.whenStable();

      expect(fixture.componentInstance.toSubmitPayload()).toEqual(
        expect.objectContaining({
          startAt: '2027-02-01T10:00:00.000Z',
          endAt: '2027-02-01T14:00:00.000Z',
        }),
      );
    });
  });

  describe('company blackout days (MTG-12)', () => {
    const calendarUrl = (r: { url: string }) => r.url.endsWith('/leave/blackouts/calendar');

    it('loads the employee calendar and marks the days for the chosen time off type', async () => {
      const httpMock = TestBed.inject(HttpTestingController);
      fixture.detectChanges();
      httpMock.expectOne(calendarUrl).flush([
        {
          id: 'b1',
          name: 'Audit week',
          startDate: '2026-12-07',
          endDate: '2026-12-08',
          reason: null,
          leaveTypeIds: [],
        },
        {
          id: 'b2',
          name: 'Sick only',
          startDate: '2026-12-10',
          endDate: '2026-12-10',
          reason: null,
          leaveTypeIds: ['type-other'],
        },
      ]);
      await fixture.whenStable();
      fixture.componentInstance.onLeaveTypeChange('type-1');
      fixture.detectChanges();

      expect(fixture.componentInstance.blackoutMarks()).toEqual({
        '2026-12-07': 'Blackout: Audit week',
        '2026-12-08': 'Blackout: Audit week',
      });
      expect(fixture.nativeElement.querySelector('[data-testid="blackout-hint"]')).not.toBeNull();
    });

    it('does not load the calendar for an on-behalf request', () => {
      const httpMock = TestBed.inject(HttpTestingController);
      fixture.componentRef.setInput('onBehalf', true);
      fixture.detectChanges();
      httpMock.expectNone(calendarUrl);
      expect(fixture.nativeElement.querySelector('[data-testid="blackout-hint"]')).toBeNull();
    });

    it('renders the company_blackout preview warning like the other warnings', () => {
      fixture.componentRef.setInput(
        'previewResult',
        preview({
          conflictSnapshot: {
            warnings: [
              {
                code: 'company_blackout',
                message:
                  'These dates fall in a blackout period: Audit week (2026-12-07 to 2026-12-08). Your approver may reject this request.',
              },
            ],
            calendarConflicts: [],
            teamAbsencePercent: null,
          },
        } as Partial<LeaveRequestResponse>),
      );
      fixture.detectChanges();
      const warnings = Array.from(
        fixture.nativeElement.querySelectorAll('[data-testid="policy-warning"]'),
      ) as HTMLElement[];
      expect(warnings.map((w) => w.textContent)).toEqual([
        expect.stringContaining('Your approver may reject this request.'),
      ]);
      expect(submitButton()).toBeTruthy();
    });
  });
});

describe('halfDayWindows', () => {
  it('gives each half half of the working hours, with the break between them', () => {
    expect(halfDayWindows('09:00', '18:00', 60)).toEqual({
      first: ['09:00', '13:00'],
      second: ['14:00', '18:00'],
    });
    expect(halfDayWindows('08:00', '16:00', null)).toEqual({
      first: ['08:00', '12:00'],
      second: ['12:00', '16:00'],
    });
  });

  it('handles a window that runs past midnight', () => {
    expect(halfDayWindows('22:00', '06:00', 0)).toEqual({
      first: ['22:00', '02:00'],
      second: ['02:00', '06:00'],
    });
  });
});
